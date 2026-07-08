# 动画模式交互优化与新算法家族参数编辑器实现计划

<!--
Historical note: This document predates the render → view rename (ADR-0004).
References to `render`/`RenderSettings` as a canonical field or model name
should be read as `view`/`View`. Legacy payloads are still migrated at runtime.
-->


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 重写动画模式交互（可拖拽时间轴、关键帧检查器、动画模式下输出设置可用），并优化 IFS / L-System 参数编辑器的交互体验（预设模板、概率可视化、规则外置、触发模式真正生效）。

**Architecture:** 所有改动集中在前端 React/TypeScript 组件层，后端 API 与 schema 不变。动画相关状态由 `useTimeline`/`useAnimationPlayback` 扩展支撑；IFS/L-System 编辑器通过新增预设数据文件和子组件增强；L-System 预览计算从 `WebGLCanvas` 解耦到新的 `useLSystemPreview` hook，使触发模式与精度控制可测试、可复用。

**Tech Stack:** React 18 + TypeScript + Vite + 原生 WebGL2 + CSS 变量 + Vitest

## Global Constraints

- 不修改后端 API、`modules/*/schema.json`、后端渲染管线。
- 不引入新的 UI 组件库或图表库。
- 所有新增文件放在 `frontend/src/` 内；遵循现有目录结构（`components/ui`、`components/animation`、`components/panels`、`hooks`、`lib`）。
- 统一使用项目现有 CSS 变量，保持现有视觉风格。
- 每次 task 结束后必须提交，提交信息使用 conventional commits。
- 每个 task 必须通过 `pnpm test --run` 或 `pnpm exec tsc -b` 中相关检查后方可提交。
- L-System 线段硬上限 50 万段、字符串硬上限 1000 万字符、代数硬上限 9（沿用现有逻辑）。

---

## File Structure

新增/修改文件映射：

| 文件 | 职责 |
|---|---|
| `frontend/src/lib/types.ts` | 为 `LSystemPreviewSettings` 增加 `precision` 字段。 |
| `frontend/src/lib/paramBridge.ts` | 更新 L-System 默认 `lSystemPreview`。 |
| `frontend/src/lib/paramConvert.ts` | 序列化/反序列化 `lSystemPreview.precision`。 |
| `frontend/src/lib/familyPresets.ts` | IFS 与 L-System 内建预设数据。 |
| `frontend/src/components/ui/OutputRecipeFields.tsx` | 复用的输出配方编辑字段（被 RightPanel 和 AnimationOutputStrip 共用）。 |
| `frontend/src/components/animation/AnimationToolbar.tsx` | 动画顶部工具条（播放控制、添加关键帧、时长/FPS）。 |
| `frontend/src/components/animation/TimelineScrubber.tsx` | 增强为可拖拽播放头 + 可拖拽关键帧标记。 |
| `frontend/src/components/animation/KeyframeMarkers.tsx` | 关键帧标记组件（从 TimelineScrubber 拆出）。 |
| `frontend/src/components/animation/KeyframeInspector.tsx` | 关键帧参数检查器，支持按家族编辑关键帧参数。 |
| `frontend/src/components/animation/AnimationOutputStrip.tsx` | 动画模式下使用的输出配方快速编辑条。 |
| `frontend/src/components/panels/AnimationPanel.tsx` | 重新组装新布局。 |
| `frontend/src/hooks/useTimeline.ts` | 增加选中关键帧、修改关键帧时间、复制关键帧。 |
| `frontend/src/hooks/useAnimationPlayback.ts` | 增加拖拽时间轴时自动暂停。 |
| `frontend/src/hooks/useLSystemPreview.ts` | 新的 hook：按 triggerMode/precision 管理 L-System 预览线段。 |
| `frontend/src/components/panels/IFSShapeEditor.tsx` | 增加预设、概率可视化、自动归一化开关、复制变换。 |
| `frontend/src/components/panels/LSystemShapeEditor.tsx` | 增加预设、规则表格外置、预览触发与精度控制。 |
| `frontend/src/components/panels/RightPanel.tsx` | 使用 `OutputRecipeFields` 替换原有输出设置代码。 |
| `frontend/src/components/preview/WebGLCanvas.tsx` | 从 `useLSystemPreview` 读取 segments，移除内部 L-System 计算状态。 |
| `frontend/src/App.tsx` | 接入 `useLSystemPreview`，把 `segments`/`recalculate` 传给相应组件。 |

---

### Task 1: 共享类型、默认值与预设数据

**Files:**
- Modify: `frontend/src/lib/types.ts:169-173`
- Modify: `frontend/src/lib/paramBridge.ts:265-267`
- Modify: `frontend/src/lib/paramConvert.ts:35-39` 与 `238`
- Create: `frontend/src/lib/familyPresets.ts`
- Create: `frontend/src/lib/familyPresets.test.ts`

**Interfaces:**
- Consumes: 现有 `LSystemPreviewSettings`、`IFSTransform`、`LSystemRule` 类型。
- Produces: `LSystemPreviewSettings` 含 `precision: 'low' | 'medium' | 'high'`；`paramConvert.ts` 可读写该字段；`familyPresets.ts` 导出 `IFS_PRESETS` 和 `LSYSTEM_PRESETS`。

- [x] **Step 1: 为 LSystemPreviewSettings 增加 precision 字段**

修改 `frontend/src/lib/types.ts`：

```ts
export interface LSystemPreviewSettings {
  triggerMode: 'drag' | 'release' | 'manual';
  precision: 'low' | 'medium' | 'high';
}
```

- [x] **Step 2: 更新 paramBridge 默认值**

修改 `frontend/src/lib/paramBridge.ts` 中 L-System 默认值：

```ts
lSystemPreview: { triggerMode: 'release', precision: 'medium' },
```

- [x] **Step 3: 更新 paramConvert 序列化/反序列化**

在 `frontend/src/lib/paramConvert.ts` 中新增 precision 校验函数：

```ts
function validatePrecision(raw: string | undefined): 'low' | 'medium' | 'high' {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  return 'medium';
}
```

并在 `fromBackendParams` 的 L-System 分支中读取：

```ts
lSystemPreview: {
  triggerMode: validateTriggerMode((data['lSystemPreview'] as Record<string, string> | undefined)?.['triggerMode']),
  precision: validatePrecision((data['lSystemPreview'] as Record<string, string> | undefined)?.['precision']),
},
```

`toBackendParams` 中 L-System 分支已用展开 `{ ...preview }`，但 `lSystemPreview` 是前端独有字段，不会被序列化到后端，因此无需改动。

- [x] **Step 4: 创建 familyPresets.ts**

创建 `frontend/src/lib/familyPresets.ts`：

```ts
import type { IFSTransform, LSystemRule } from './types';

export interface IFSPreset {
  name: string;
  transforms: IFSTransform[];
}

export interface LSystemPreset {
  name: string;
  axiom: string;
  rules: LSystemRule[];
  angle: number;
  iterations: number;
}

export const IFS_PRESETS: Record<string, IFSPreset> = {
  barnsleyFern: {
    name: 'Barnsley 蕨',
    transforms: [
      { a: 0.0, b: 0.0, c: 0.0, d: 0.16, e: 0.0, f: 0.0, prob: 0.01 },
      { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0.0, f: 1.6, prob: 0.85 },
      { a: 0.2, b: -0.26, c: 0.23, d: 0.22, e: 0.0, f: 1.6, prob: 0.07 },
      { a: -0.15, b: 0.28, c: 0.26, d: 0.24, e: 0.0, f: 0.44, prob: 0.07 },
    ],
  },
  sierpinskiTriangle: {
    name: 'Sierpinski 三角',
    transforms: [
      { a: 0.5, b: 0.0, c: 0.0, d: 0.5, e: 0.0, f: 0.0, prob: 0.33 },
      { a: 0.5, b: 0.0, c: 0.0, d: 0.5, e: 0.5, f: 0.0, prob: 0.33 },
      { a: 0.5, b: 0.0, c: 0.0, d: 0.5, e: 0.25, f: 0.5, prob: 0.34 },
    ],
  },
  dragonCurve: {
    name: 'Dragon 曲线',
    transforms: [
      { a: 0.5, b: -0.5, c: 0.5, d: 0.5, e: 0.0, f: 0.0, prob: 0.5 },
      { a: -0.5, b: 0.5, c: 0.5, d: 0.5, e: 1.0, f: 0.0, prob: 0.5 },
    ],
  },
};

export const LSYSTEM_PRESETS: Record<string, LSystemPreset> = {
  kochCurve: {
    name: 'Koch 曲线',
    axiom: 'F',
    rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
    angle: 60,
    iterations: 4,
  },
  sierpinskiArrowhead: {
    name: 'Sierpinski 箭头',
    axiom: 'X',
    rules: [
      { symbol: 'X', replacement: 'YF+XF+Y' },
      { symbol: 'Y', replacement: 'XF-YF-X' },
    ],
    angle: 60,
    iterations: 5,
  },
  fractalPlant: {
    name: '分形植物',
    axiom: 'X',
    rules: [
      { symbol: 'X', replacement: 'F+[[X]-X]-F[-FX]+X' },
      { symbol: 'F', replacement: 'FF' },
    ],
    angle: 25,
    iterations: 5,
  },
  hilbertCurve: {
    name: 'Hilbert 曲线',
    axiom: 'A',
    rules: [
      { symbol: 'A', replacement: '-BF+AFA+FB-' },
      { symbol: 'B', replacement: '+AF-BFB-FA+' },
    ],
    angle: 90,
    iterations: 5,
  },
  dragonCurve: {
    name: 'Dragon 曲线',
    axiom: 'FX',
    rules: [
      { symbol: 'X', replacement: 'X+YF+' },
      { symbol: 'Y', replacement: '-FX-Y' },
    ],
    angle: 90,
    iterations: 9,
  },
};
```

- [x] **Step 5: 为 familyPresets.ts 写测试**

创建 `frontend/src/lib/familyPresets.test.ts`：

```ts
import { describe, it, expect } from 'vitest';
import { IFS_PRESETS, LSYSTEM_PRESETS } from './familyPresets';

describe('familyPresets', () => {
  it('IFS presets have probabilities summing to 1', () => {
    for (const [key, preset] of Object.entries(IFS_PRESETS)) {
      const sum = preset.transforms.reduce((acc, t) => acc + t.prob, 0);
      expect(Math.abs(sum - 1)).toBeLessThan(0.01);
    }
  });

  it('L-System presets have valid rules', () => {
    for (const [key, preset] of Object.entries(LSYSTEM_PRESETS)) {
      expect(preset.axiom.length).toBeGreaterThan(0);
      expect(preset.rules.length).toBeGreaterThan(0);
      for (const rule of preset.rules) {
        expect(rule.symbol.length).toBe(1);
        expect(rule.replacement.length).toBeGreaterThan(0);
      }
    }
  });
});
```

- [x] **Step 6: 运行测试**

```bash
cd frontend && pnpm test --run src/lib/familyPresets.test.ts
```

Expected: PASS

- [x] **Step 7: 类型检查**

```bash
cd frontend && pnpm exec tsc -b
```

Expected: no errors

- [x] **Step 8: Commit**

```bash
git add frontend/src/lib/types.ts frontend/src/lib/paramBridge.ts frontend/src/lib/paramConvert.ts frontend/src/lib/familyPresets.ts frontend/src/lib/familyPresets.test.ts
git commit -m "feat: add lSystemPreview.precision and family presets data"
```

---

### Task 2: 提取可复用的 OutputRecipeFields 组件

**Files:**
- Create: `frontend/src/components/ui/OutputRecipeFields.tsx`
- Modify: `frontend/src/components/panels/RightPanel.tsx:109-217`

**Interfaces:**
- Consumes: `OutputRecipe` 类型与 `onChange(path, value)` 回调。
- Produces: 渲染输出配方 6 个字段（width/height/iterations/dpi/format/colorSpace）的纯展示组件。

- [x] **Step 1: 创建 OutputRecipeFields.tsx**

```tsx
import type { OutputRecipe } from '../../lib/types';

interface OutputRecipeFieldsProps {
  outputRecipe: OutputRecipe;
  onChange: (path: string, value: unknown) => void;
  defaults?: OutputRecipe;
  disabled?: boolean;
}

export function OutputRecipeFields({
  outputRecipe,
  onChange,
  defaults,
  disabled,
}: OutputRecipeFieldsProps) {
  const update = (key: keyof OutputRecipe, value: unknown) => {
    onChange(`outputRecipe.${key}`, value);
  };

  const renderNumberField = (
    key: keyof OutputRecipe,
    label: string,
    min: number,
    max: number,
    step: number
  ) => (
    <div
      className="setting-row"
      onDoubleClick={() => defaults && update(key, defaults[key])}
      key={key}
    >
      <label htmlFor={`output-${key}`}>{label}</label>
      <input
        id={`output-${key}`}
        type="number"
        min={min}
        max={max}
        step={step}
        value={outputRecipe[key]}
        disabled={disabled}
        onChange={(e) => update(key, Number(e.target.value))}
        className="setting-input"
      />
    </div>
  );

  return (
    <div className="render-settings">
      {renderNumberField('width', '宽度', 64, 8192, 1)}
      {renderNumberField('height', '高度', 64, 8192, 1)}
      {renderNumberField('iterations', '迭代次数', 1000, 500000000, 1000)}
      {renderNumberField('dpi', 'DPI', 72, 600, 1)}
      <div className="setting-row">
        <label htmlFor="output-format">导出格式</label>
        <select
          id="output-format"
          value={outputRecipe.format}
          disabled={disabled}
          onChange={(e) => update('format', e.target.value)}
          className="setting-input"
        >
          <option value="tiff">TIFF</option>
          <option value="png">PNG</option>
        </select>
      </div>
      <div className="setting-row">
        <label htmlFor="output-color-space">色彩空间</label>
        <select
          id="output-color-space"
          value={outputRecipe.colorSpace}
          disabled={disabled}
          onChange={(e) => update('colorSpace', e.target.value)}
          className="setting-input"
        >
          <option value="sRGB">sRGB</option>
          <option value="AdobeRGB">Adobe RGB</option>
          <option value="DisplayP3">Display P3</option>
        </select>
      </div>
    </div>
  );
}
```

- [x] **Step 2: 在 RightPanel 中使用 OutputRecipeFields**

替换 `frontend/src/components/panels/RightPanel.tsx` 中 `render-settings` div 的内容：

```tsx
import { OutputRecipeFields } from '../ui/OutputRecipeFields';

// ... inside component render
<OutputRecipeFields
  outputRecipe={params.outputRecipe}
  onChange={updateParam}
  defaults={DEFAULT_PARAMS.outputRecipe}
/>
```

删除原 `render-settings` 中手写的 6 个 setting-row。

- [x] **Step 3: 写 OutputRecipeFields 测试**

创建 `frontend/src/components/ui/OutputRecipeFields.test.tsx`：

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OutputRecipeFields } from './OutputRecipeFields';
import type { OutputRecipe } from '../../lib/types';

const DEFAULT_RECIPE: OutputRecipe = {
  iterations: 10_000_000,
  width: 1920,
  height: 1080,
  dpi: 300,
  format: 'tiff',
  colorSpace: 'sRGB',
};

describe('OutputRecipeFields', () => {
  it('calls onChange when width changes', () => {
    const onChange = vi.fn();
    render(<OutputRecipeFields outputRecipe={DEFAULT_RECIPE} onChange={onChange} />);
    const input = screen.getByLabelText('宽度');
    fireEvent.change(input, { target: { value: '2048' } });
    expect(onChange).toHaveBeenCalledWith('outputRecipe.width', 2048);
  });

  it('calls onChange when format changes', () => {
    const onChange = vi.fn();
    render(<OutputRecipeFields outputRecipe={DEFAULT_RECIPE} onChange={onChange} />);
    const select = screen.getByLabelText('导出格式');
    fireEvent.change(select, { target: { value: 'png' } });
    expect(onChange).toHaveBeenCalledWith('outputRecipe.format', 'png');
  });
});
```

- [x] **Step 4: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/components/ui/OutputRecipeFields.test.tsx
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 5: Commit**

```bash
git add frontend/src/components/ui/OutputRecipeFields.tsx frontend/src/components/ui/OutputRecipeFields.test.tsx frontend/src/components/panels/RightPanel.tsx
git commit -m "refactor: extract reusable OutputRecipeFields component"
```

---

### Task 3: 可拖拽时间轴与关键帧标记

**Files:**
- Modify: `frontend/src/components/animation/TimelineScrubber.tsx`
- Create: `frontend/src/components/animation/KeyframeMarkers.tsx`
- Create: `frontend/src/components/animation/TimelineScrubber.test.tsx`

**Interfaces:**
- Consumes: `duration`, `currentTime`, `keyframes[]`, `onSeek(time)`, `onKeyframeMove?(index, time)`.
- Produces: 可拖拽播放头；可拖拽关键帧标记；点击轨道跳转。

- [x] **Step 1: 拆分 KeyframeMarkers 组件**

创建 `frontend/src/components/animation/KeyframeMarkers.tsx`：

```tsx
import { useState, useCallback } from 'react';
import type { Keyframe } from '../../lib/types';

interface KeyframeMarkersProps {
  keyframes: Keyframe[];
  duration: number;
  onMove?: (index: number, time: number) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

export function KeyframeMarkers({ keyframes, duration, onMove, onDragStart, onDragEnd }: KeyframeMarkersProps) {
  const [dragging, setDragging] = useState<number | null>(null);

  const handleMouseDown = useCallback((index: number) => {
    setDragging(index);
    onDragStart?.();
  }, [onDragStart]);

  const handleMouseUp = useCallback(() => {
    setDragging(null);
    onDragEnd?.();
  }, [onDragEnd]);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (dragging === null || !onMove) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      onMove(dragging, ratio * duration);
    },
    [dragging, duration, onMove]
  );

  return (
    <div className="timeline-keyframe-markers" onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
      {keyframes.map((kf, index) => (
        <div
          key={index}
          className="timeline-keyframe-marker"
          onMouseDown={(e) => {
            e.stopPropagation();
            handleMouseDown(index);
          }}
          style={{
            position: 'absolute',
            left: `${(kf.time / duration) * 100}%`,
            top: 0,
            bottom: 0,
            width: '6px',
            background: 'var(--accent)',
            transform: 'translateX(-50%)',
            cursor: 'ew-resize',
          }}
          title={`关键帧 ${index + 1}: ${kf.time.toFixed(2)}s`}
        />
      ))}
    </div>
  );
}
```

- [x] **Step 2: 重写 TimelineScrubber**

```tsx
import { useState, useCallback, useRef } from 'react';
import type { Keyframe } from '../../lib/types';
import { KeyframeMarkers } from './KeyframeMarkers';

interface TimelineScrubberProps {
  duration: number;
  currentTime: number;
  keyframes: Keyframe[];
  onSeek: (time: number) => void;
  onKeyframeMove?: (index: number, time: number) => void;
  isScrubbingRef?: React.RefObject<boolean>;
}

export function TimelineScrubber({
  duration,
  currentTime,
  keyframes,
  onSeek,
  onKeyframeMove,
  isScrubbingRef,
}: TimelineScrubberProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDraggingPlayhead, setIsDraggingPlayhead] = useState(false);

  const setScrubbing = useCallback(
    (value: boolean) => {
      if (isScrubbingRef) {
        isScrubbingRef.current = value;
      }
    },
    [isScrubbingRef]
  );

  const timeFromEvent = useCallback(
    (event: { clientX: number }) => {
      if (!trackRef.current) return currentTime;
      const rect = trackRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      return ratio * duration;
    },
    [duration, currentTime]
  );

  const handleTrackClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('.timeline-keyframe-marker')) return;
    onSeek(timeFromEvent(event));
  };

  const handlePlayheadMouseDown = (event: React.MouseEvent) => {
    event.stopPropagation();
    setIsDraggingPlayhead(true);
    setScrubbing(true);
  };

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isDraggingPlayhead) return;
      onSeek(timeFromEvent(event));
    },
    [isDraggingPlayhead, onSeek, timeFromEvent]
  );

  const handleMouseUp = useCallback(() => {
    setIsDraggingPlayhead(false);
    setScrubbing(false);
  }, [setScrubbing]);

  return (
    <div className="timeline-scrubber" style={{ padding: '0.5rem 0' }}>
      <div
        ref={trackRef}
        className="timeline-track"
        onClick={handleTrackClick}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 0.1));
          if (event.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + 0.1));
        }}
        role="slider"
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={currentTime}
        tabIndex={0}
        style={{
          position: 'relative',
          height: '1.5rem',
          background: 'var(--code-bg)',
          borderRadius: '0.25rem',
          cursor: 'pointer',
        }}
      >
        <KeyframeMarkers
          keyframes={keyframes}
          duration={duration}
          onMove={onKeyframeMove}
          onDragStart={() => setScrubbing(true)}
          onDragEnd={() => setScrubbing(false)}
        />
        <div
          className="timeline-playhead"
          onMouseDown={handlePlayheadMouseDown}
          style={{
            position: 'absolute',
            left: `${(currentTime / duration) * 100}%`,
            top: '-2px',
            bottom: '-2px',
            width: '4px',
            background: 'var(--playhead)',
            transform: 'translateX(-50%)',
            cursor: 'ew-resize',
          }}
        />
      </div>
      <div className="timeline-time" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
        {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
      </div>
    </div>
  );
}
```

- [x] **Step 3: 写 TimelineScrubber 测试**

创建 `frontend/src/components/animation/TimelineScrubber.test.tsx`：

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimelineScrubber } from './TimelineScrubber';

describe('TimelineScrubber', () => {
  it('seeks to clicked position', () => {
    const onSeek = vi.fn();
    render(
      <TimelineScrubber
        duration={10}
        currentTime={0}
        keyframes={[{ time: 5, params: {} as any, easing: 'linear' }]}
        onSeek={onSeek}
      />
    );
    const track = screen.getByRole('slider');
    const rect = { left: 0, width: 100 } as DOMRect;
    track.getBoundingClientRect = () => rect;
    fireEvent.click(track, { clientX: 30 });
    expect(onSeek).toHaveBeenCalledWith(3);
  });
});
```

- [x] **Step 4: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/components/animation/TimelineScrubber.test.tsx
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 5: Commit**

```bash
git add frontend/src/components/animation/TimelineScrubber.tsx frontend/src/components/animation/KeyframeMarkers.tsx frontend/src/components/animation/TimelineScrubber.test.tsx
git commit -m "feat: make timeline scrubber and keyframe markers draggable"
```

---

### Task 4: 扩展 useTimeline

**Files:**
- Modify: `frontend/src/hooks/useTimeline.ts`
- Create: `frontend/src/hooks/useTimeline.test.ts`

**Interfaces:**
- Consumes: 现有 `Timeline` 与 `Keyframe` 类型。
- Produces: `selectedKeyframeIndex`, `selectKeyframe`, `updateKeyframeTime`, `duplicateKeyframe`。

- [x] **Step 1: 扩展 useTimeline 接口**

修改 `frontend/src/hooks/useTimeline.ts`，在 return 前添加状态与函数：

```ts
const [selectedKeyframeIndex, setSelectedKeyframeIndex] = useState<number | null>(null);

const selectKeyframe = useCallback((index: number | null) => {
  setSelectedKeyframeIndex(index);
}, []);

const updateKeyframeTime = useCallback((index: number, time: number) => {
  setTimeline((prev) => {
    const updated = prev.keyframes.map((k, i) => (i === index ? { ...k, time: Math.max(0, Math.min(prev.duration, time)) } : k));
    return { ...prev, keyframes: sortByTime(updated) };
  });
}, []);

const duplicateKeyframe = useCallback((index: number, time: number) => {
  setTimeline((prev) => {
    const source = prev.keyframes[index];
    if (!source) return prev;
    const clone: Keyframe = {
      time: Math.max(0, Math.min(prev.duration, time)),
      params: structuredClone(source.params),
      easing: source.easing,
    };
    return { ...prev, keyframes: sortByTime([...prev.keyframes, clone]) };
  });
}, []);
```

并在 return 对象中增加：

```ts
selectedKeyframeIndex,
selectKeyframe,
updateKeyframeTime,
duplicateKeyframe,
```

- [x] **Step 2: 写 useTimeline 测试**

创建 `frontend/src/hooks/useTimeline.test.ts`：

```tsx
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTimeline } from './useTimeline';

describe('useTimeline', () => {
  it('selects and updates keyframe time', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(1, { equations: { a: 0, b: 0, c: 0, d: 0 }, render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 }, color: { background: [0,0,0], foreground: [1,1,1] } } as any, 'linear');
      result.current.addKeyframe(5, { equations: { a: 0, b: 0, c: 0, d: 0 }, render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 }, color: { background: [0,0,0], foreground: [1,1,1] } } as any, 'linear');
    });
    act(() => result.current.selectKeyframe(1));
    expect(result.current.selectedKeyframeIndex).toBe(1);
    act(() => result.current.updateKeyframeTime(1, 3));
    expect(result.current.timeline.keyframes[1].time).toBe(3);
  });

  it('duplicates keyframe at given time', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(2, { equations: { a: 1, b: 0, c: 0, d: 0 }, render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 }, color: { background: [0,0,0], foreground: [1,1,1] } } as any, 'linear');
    });
    act(() => result.current.duplicateKeyframe(0, 4));
    expect(result.current.timeline.keyframes).toHaveLength(2);
    expect(result.current.timeline.keyframes[1].time).toBe(4);
    expect(result.current.timeline.keyframes[1].params.equations.a).toBe(1);
  });
});
```

- [x] **Step 3: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/hooks/useTimeline.test.ts
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 4: Commit**

```bash
git add frontend/src/hooks/useTimeline.ts frontend/src/hooks/useTimeline.test.ts
git commit -m "feat: extend useTimeline with selection, move, and duplicate"
```

---

### Task 5: 关键帧检查器 KeyframeInspector

**Files:**
- Create: `frontend/src/components/animation/KeyframeInspector.tsx`
- Create: `frontend/src/components/animation/KeyframeInspector.test.tsx`

**Interfaces:**
- Consumes: `baseParams: CliffordParams`, `keyframeParams: KeyframeParams`, `onChange(params: KeyframeParams)`。
- Produces: 可编辑关键帧 render/color/equations 的表单；IFS/L-System 显示参数摘要或复用编辑器。

- [x] **Step 1: 创建 KeyframeInspector**

```tsx
import { NumberSlider } from '../ui/NumberSlider';
import type { CliffordParams, KeyframeParams } from '../../lib/types';
import { isAttractorParams, isIFSParams, isLSystemParams } from '../../lib/types';

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
}

interface KeyframeInspectorProps {
  baseParams: CliffordParams;
  keyframeParams: KeyframeParams;
  onChange: (params: KeyframeParams) => void;
}

export function KeyframeInspector({ baseParams, keyframeParams, onChange }: KeyframeInspectorProps) {
  const updateRender = (key: keyof KeyframeParams['render'], value: number) => {
    onChange({ ...keyframeParams, render: { ...keyframeParams.render, [key]: value } });
  };

  const updateColor = (key: 'background' | 'foreground', value: [number, number, number]) => {
    onChange({ ...keyframeParams, color: { ...keyframeParams.color, [key]: value } });
  };

  const updateEquations = (key: keyof KeyframeParams['equations'], value: number) => {
    onChange({ ...keyframeParams, equations: { ...keyframeParams.equations, [key]: value } });
  };

  return (
    <div className="keyframe-inspector">
      <h3>关键帧参数</h3>

      {isAttractorParams(baseParams) && (
        <div className="keyframe-section">
          <h4>方程系数</h4>
          {(['a', 'b', 'c', 'd'] as const).map((k) => (
            <NumberSlider
              key={k}
              label={k}
              value={keyframeParams.equations[k]}
              min={-3}
              max={3}
              step={0.01}
              onChange={(v) => updateEquations(k, v)}
            />
          ))}
        </div>
      )}

      <div className="keyframe-section">
        <h4>视图</h4>
        <NumberSlider label="缩放" value={keyframeParams.render.zoom} min={0.1} max={10} step={0.1} onChange={(v) => updateRender('zoom', v)} />
        <NumberSlider label="X 偏移" value={keyframeParams.render.offsetX} min={-5} max={5} step={0.01} onChange={(v) => updateRender('offsetX', v)} />
        <NumberSlider label="Y 偏移" value={keyframeParams.render.offsetY} min={-5} max={5} step={0.01} onChange={(v) => updateRender('offsetY', v)} />
        <NumberSlider label="伽马" value={keyframeParams.render.gamma} min={0.1} max={5} step={0.1} onChange={(v) => updateRender('gamma', v)} />
        <NumberSlider label="曝光" value={keyframeParams.render.exposure} min={0.1} max={10} step={0.1} onChange={(v) => updateRender('exposure', v)} />
      </div>

      <div className="keyframe-section">
        <h4>色彩</h4>
        <label>
          背景色
          <input
            type="color"
            value={rgbToHex(keyframeParams.color.background)}
            onChange={(e) => updateColor('background', hexToRgb(e.target.value))}
          />
        </label>
        <label>
          前景色
          <input
            type="color"
            value={rgbToHex(keyframeParams.color.foreground)}
            onChange={(e) => updateColor('foreground', hexToRgb(e.target.value))}
          />
        </label>
      </div>

      {isIFSParams(baseParams) && keyframeParams.ifsTransforms && (
        <div className="keyframe-section">
          <h4>IFS 变换</h4>
          <p>{keyframeParams.ifsTransforms.length} 个变换（在时间轴检查器中只读）</p>
        </div>
      )}

      {isLSystemParams(baseParams) && (
        <div className="keyframe-section">
          <h4>L-System</h4>
          <p>转角: {keyframeParams.lsystemAngle?.toFixed(1) ?? baseParams.angle}°</p>
          <p>步长: {keyframeParams.lsystemStepLength?.toFixed(1) ?? baseParams.stepLength}</p>
          <p>规则数: {keyframeParams.lsystemRules?.length ?? baseParams.rules.length}</p>
        </div>
      )}
    </div>
  );
}
```

颜色输入使用原生 `<input type="color">`，通过 `hexToRgb`/`rgbToHex` 与 `[0,1]` 浮点 RGB 互相转换。

- [x] **Step 3: 写 KeyframeInspector 测试**

创建 `frontend/src/components/animation/KeyframeInspector.test.tsx`：

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { KeyframeInspector } from './KeyframeInspector';
import type { CliffordParams, KeyframeParams } from '../../lib/types';

const BASE: CliffordParams = {
  family: 'clifford',
  version: '1.0.0',
  equations: { a: 0, b: 0, c: 0, d: 0 },
  render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3, splatMode: 'gaussian' },
  outputRecipe: { iterations: 10_000_000, width: 1920, height: 1080, dpi: 300, format: 'tiff', colorSpace: 'sRGB' },
  preview: { density: 5, chaos: 0.5, quality: 'balanced' },
  color: { palette: 'inferno', background: [0,0,0], foreground: [1,1,1], blendMode: 'normal' },
};

const KEYFRAME: KeyframeParams = {
  equations: { a: 1, b: 0, c: 0, d: 0 },
  render: { zoom: 2, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 },
  color: { background: [0,0,0], foreground: [1,1,1] },
};

describe('KeyframeInspector', () => {
  it('updates render zoom', () => {
    const onChange = vi.fn();
    render(<KeyframeInspector baseParams={BASE} keyframeParams={KEYFRAME} onChange={onChange} />);
    const zoomInput = screen.getByLabelText('缩放');
    fireEvent.change(zoomInput, { target: { value: '3' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ render: expect.objectContaining({ zoom: 3 }) }));
  });
});
```

- [x] **Step 4: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/components/animation/KeyframeInspector.test.tsx
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 5: Commit**

```bash
git add frontend/src/components/animation/KeyframeInspector.tsx frontend/src/components/animation/KeyframeInspector.test.tsx
git commit -m "feat: add KeyframeInspector component"
```

---

### Task 6: 动画工具条、输出设置条与 AnimationPanel 重组

**Files:**
- Create: `frontend/src/components/animation/AnimationToolbar.tsx`
- Create: `frontend/src/components/animation/AnimationOutputStrip.tsx`
- Modify: `frontend/src/components/panels/AnimationPanel.tsx`
- Create: `frontend/src/components/animation/AnimationToolbar.test.tsx`

**Interfaces:**
- Consumes: `Timeline`, `currentTime`, `isPlaying`, `canPlayback`, 各种回调。
- Produces: 新的 `AnimationPanel` 布局，使用 `AnimationToolbar`、`TimelineScrubber`、`KeyframeList`、`KeyframeInspector`、`AnimationOutputStrip`。

- [x] **Step 1: 创建 AnimationToolbar**

```tsx
interface AnimationToolbarProps {
  isPlaying: boolean;
  canPlayback: boolean;
  currentTime: number;
  duration: number;
  fps: number;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onAddKeyframe: () => void;
  onUpdateDuration: (duration: number) => void;
  onUpdateFps: (fps: number) => void;
}

export function AnimationToolbar({
  isPlaying,
  canPlayback,
  duration,
  fps,
  onPlay,
  onPause,
  onStop,
  onAddKeyframe,
  onUpdateDuration,
  onUpdateFps,
}: AnimationToolbarProps) {
  return (
    <div className="animation-toolbar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.75rem' }}>
      <button type="button" onClick={isPlaying ? onPause : onPlay} disabled={!canPlayback}>
        {isPlaying ? '暂停' : '播放'}
      </button>
      <button type="button" onClick={onStop}>停止</button>
      <button type="button" onClick={onAddKeyframe} disabled={!canPlayback}>添加关键帧</button>
      <label>
        时长
        <input type="number" min={0.1} max={300} step={0.1} value={duration} onChange={(e) => onUpdateDuration(parseFloat(e.target.value))} style={{ width: '4rem' }} />
      </label>
      <label>
        FPS
        <input type="number" min={1} max={60} step={1} value={fps} onChange={(e) => onUpdateFps(parseInt(e.target.value, 10))} style={{ width: '3rem' }} />
      </label>
    </div>
  );
}
```

- [x] **Step 2: 创建 AnimationOutputStrip**

```tsx
import { OutputRecipeFields } from '../ui/OutputRecipeFields';
import type { CliffordParams } from '../../lib/types';

interface AnimationOutputStripProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
}

export function AnimationOutputStrip({ params, onChange }: AnimationOutputStripProps) {
  return (
    <div className="animation-output-strip" style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px dashed var(--border)' }}>
      <h3>输出设置</h3>
      <OutputRecipeFields outputRecipe={params.outputRecipe} onChange={onChange} />
    </div>
  );
}
```

- [x] **Step 3: 重写 AnimationPanel**

```tsx
import { useState } from 'react';
import type { BackendAnimationRequest, CliffordParams, EasingType, KeyframeParams, Timeline } from '../../lib/types';
import { buildAnimationRequest } from '../../lib/api';
import { KeyframeList } from '../animation/KeyframeList';
import { TimelineScrubber } from '../animation/TimelineScrubber';
import { AgentDraftSection } from '../animation/AgentDraftSection';
import { AnimationToolbar } from '../animation/AnimationToolbar';
import { KeyframeInspector } from '../animation/KeyframeInspector';
import { AnimationOutputStrip } from '../animation/AnimationOutputStrip';
import { CollapsibleSection } from '../ui/CollapsibleSection';

interface AnimationJobStatus {
  jobId: string | null;
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  currentFrame: number;
  totalFrames: number;
  error: string | null;
}

interface AnimationPanelProps {
  params: CliffordParams;
  timeline: Timeline;
  currentTime: number;
  isPlaying: boolean;
  selectedKeyframeIndex: number | null;
  isScrubbingRef?: React.RefObject<boolean>;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onSeek: (time: number) => void;
  onAddKeyframe: (time: number) => void;
  onDeleteKeyframe: (index: number) => void;
  onSelectKeyframe: (index: number | null) => void;
  onUpdateKeyframeEasing: (index: number, easing: EasingType) => void;
  onUpdateKeyframeTime: (index: number, time: number) => void;
  onUpdateKeyframeParams: (index: number, params: KeyframeParams) => void;
  onDuplicateKeyframe: (index: number, time: number) => void;
  onUpdateDuration: (duration: number) => void;
  onUpdateFps: (fps: number) => void;
  onTimelineChange: (timeline: Timeline) => void;
  onParamChange: (path: string, value: unknown) => void;
  exportJob: AnimationJobStatus;
  onExport: (request: BackendAnimationRequest) => void;
  downloadUrl: string | null;
  framesUrl: string | null;
  onSaveAsPreset: (name: string) => void;
}

export function AnimationPanel({
  params,
  timeline,
  currentTime,
  isPlaying,
  selectedKeyframeIndex,
  isScrubbingRef,
  onPlay,
  onPause,
  onStop,
  onSeek,
  onAddKeyframe,
  onDeleteKeyframe,
  onSelectKeyframe,
  onUpdateKeyframeEasing,
  onUpdateKeyframeTime,
  onUpdateKeyframeParams,
  onDuplicateKeyframe,
  onUpdateDuration,
  onUpdateFps,
  onTimelineChange,
  onParamChange,
  exportJob,
  onExport,
  downloadUrl,
  framesUrl,
  onSaveAsPreset,
}: AnimationPanelProps) {
  const [presetName, setPresetName] = useState('');
  const canPlayback = timeline.keyframes.length >= 2;

  const statusText =
    exportJob.status === 'idle'
      ? '未开始'
      : exportJob.status === 'queued'
        ? '排队中'
        : exportJob.status === 'running'
          ? `渲染中 ${Math.round(exportJob.progress * 100)}%`
          : exportJob.status === 'done'
            ? '完成'
            : exportJob.error || '失败';

  return (
    <div className="animation-panel">
      <h2>动画时间轴</h2>

      <AnimationToolbar
        isPlaying={isPlaying}
        canPlayback={canPlayback}
        currentTime={currentTime}
        duration={timeline.duration}
        fps={timeline.fps}
        onPlay={onPlay}
        onPause={onPause}
        onStop={onStop}
        onAddKeyframe={() => onAddKeyframe(currentTime)}
        onUpdateDuration={onUpdateDuration}
        onUpdateFps={onUpdateFps}
      />

      <TimelineScrubber
        duration={timeline.duration}
        currentTime={currentTime}
        keyframes={timeline.keyframes}
        onSeek={onSeek}
        onKeyframeMove={onUpdateKeyframeTime}
        isScrubbingRef={isScrubbingRef}
      />

      <KeyframeList
        keyframes={timeline.keyframes}
        selectedIndex={selectedKeyframeIndex}
        currentTime={currentTime}
        onSelect={onSelectKeyframe}
        onDelete={onDeleteKeyframe}
        onUpdateEasing={onUpdateKeyframeEasing}
        onDuplicate={onDuplicateKeyframe}
      />

      {selectedKeyframeIndex !== null && timeline.keyframes[selectedKeyframeIndex] && (
        <KeyframeInspector
          baseParams={params}
          keyframeParams={timeline.keyframes[selectedKeyframeIndex].params}
          onChange={(kp) => onUpdateKeyframeParams(selectedKeyframeIndex, kp)}
        />
      )}

      <AnimationOutputStrip params={params} onChange={onParamChange} />

      <div className="animation-export" style={{ marginTop: '1rem' }}>
        <button
          type="button"
          onClick={() => canPlayback && onExport(buildAnimationRequest(params, timeline))}
          disabled={exportJob.status === 'running' || !canPlayback}
        >
          导出动画
        </button>
        <span style={{ marginLeft: '0.5rem', fontSize: '0.875rem' }}>{statusText}</span>
        {downloadUrl && <a href={downloadUrl} download style={{ display: 'block', marginTop: '0.5rem' }}>下载 MP4</a>}
        {framesUrl && <a href={framesUrl} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: '0.25rem' }}>查看帧序列</a>}
      </div>

      <div className="animation-preset-save" style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem' }}>
        <input
          type="text"
          placeholder="动画预设名称"
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
        />
        <button
          type="button"
          onClick={() => {
            if (presetName.trim()) {
              onSaveAsPreset(presetName.trim());
              setPresetName('');
            }
          }}
          disabled={!presetName.trim()}
        >
          保存为动画预设
        </button>
      </div>

      <CollapsibleSection title="AI 生成草稿" defaultExpanded={false}>
        <AgentDraftSection baseParams={params} duration={timeline.duration} onDraftLoaded={onTimelineChange} />
      </CollapsibleSection>
    </div>
  );
}

- [x] **Step 4: 更新 KeyframeList 支持选中/复制/摘要徽章**

修改 `frontend/src/components/animation/KeyframeList.tsx`：

```tsx
import type { EasingType, Keyframe, KeyframeParams } from '../../lib/types';

interface KeyframeListProps {
  keyframes: Keyframe[];
  selectedIndex: number | null;
  currentTime: number;
  onSelect: (index: number) => void;
  onDelete: (index: number) => void;
  onUpdateEasing: (index: number, easing: EasingType) => void;
  onDuplicate: (index: number, time: number) => void;
}

const EASING_OPTIONS: { value: EasingType; label: string }[] = [
  { value: 'linear', label: '线性' },
  { value: 'easeInQuad', label: '缓入二次' },
  { value: 'easeOutQuad', label: '缓出二次' },
  { value: 'easeInOutQuad', label: '缓入缓出二次' },
  { value: 'easeInCubic', label: '缓入三次' },
  { value: 'easeOutCubic', label: '缓出三次' },
  { value: 'easeInOutCubic', label: '缓入缓出三次' },
];

function summarizeParams(params: KeyframeParams): string {
  if (params.ifsTransforms) return `${params.ifsTransforms.length} transforms`;
  if (params.lsystemRules) return `angle=${params.lsystemAngle?.toFixed(0) ?? '?'}`;
  return `a=${params.equations.a.toFixed(2)}`;
}

export function KeyframeList({
  keyframes,
  selectedIndex,
  currentTime,
  onSelect,
  onDelete,
  onUpdateEasing,
  onDuplicate,
}: KeyframeListProps) {
  return (
    <div className="keyframe-list" style={{ maxHeight: '12rem', overflow: 'auto' }}>
      {keyframes.map((kf, index) => (
        <div
          key={index}
          className={`keyframe-item ${selectedIndex === index ? 'keyframe-item--selected' : ''}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.25rem 0',
            borderBottom: '1px solid var(--border)',
            borderLeft: selectedIndex === index ? '3px solid var(--accent)' : '3px solid transparent',
          }}
        >
          <button
            type="button"
            onClick={() => onSelect(index)}
            style={{ flex: 1, textAlign: 'left', background: 'transparent', border: 'none', color: 'inherit' }}
          >
            {kf.time.toFixed(2)}s — {summarizeParams(kf.params)}
          </button>
          <select
            value={kf.easing}
            onChange={(event) => onUpdateEasing(index, event.target.value as EasingType)}
            aria-label={`关键帧 ${index + 1} 缓动`}
          >
            {EASING_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => onDuplicate(index, currentTime)}>复制</button>
          <button type="button" onClick={() => onDelete(index)}>删除</button>
        </div>
      ))}
    </div>
  );
}
```

- [x] **Step 5: 更新 App.tsx 中 AnimationPanel 的调用**

在 `frontend/src/App.tsx` 顶部导入 `setParamValue`：

```tsx
import { DEFAULT_PARAMS, setParamValue } from './lib/paramBridge';
```

在 `App` 函数体中加入 `updateParam` 辅助函数：

```tsx
const updateParam = (path: string, value: unknown) => {
  setParams((prev) => setParamValue(prev, path, value));
};
```

将 `animationMode ? (` 分支的 `AnimationPanel` 调用替换为：

```tsx
<AnimationPanel
  params={params}
  timeline={timeline}
  currentTime={currentTime}
  isPlaying={isPlaying}
  selectedKeyframeIndex={selectedKeyframeIndex}
  isScrubbingRef={isScrubbingRef}
  onPlay={play}
  onPause={pause}
  onStop={stop}
  onSeek={seek}
  onAddKeyframe={(time) => addKeyframe(time, params)}
  onDeleteKeyframe={deleteKeyframe}
  onSelectKeyframe={selectKeyframe}
  onUpdateKeyframeEasing={(index, easing) => updateKeyframe(index, { easing })}
  onUpdateKeyframeTime={updateKeyframeTime}
  onUpdateKeyframeParams={(index, kp) => updateKeyframe(index, { params: kp })}
  onDuplicateKeyframe={duplicateKeyframe}
  onUpdateDuration={updateDuration}
  onUpdateFps={updateFps}
  onTimelineChange={setTimelineData}
  onParamChange={updateParam}
  exportJob={animationJob}
  onExport={handleExportAnimation}
  downloadUrl={downloadUrl}
  framesUrl={framesUrl}
  onSaveAsPreset={handleSaveAnimationPreset}
/>
```

- [x] **Step 6: 写 AnimationToolbar 测试**

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AnimationToolbar } from './AnimationToolbar';

describe('AnimationToolbar', () => {
  it('toggles play/pause', () => {
    const onPlay = vi.fn();
    const onPause = vi.fn();
    render(<AnimationToolbar isPlaying={false} canPlayback onPlay={onPlay} onPause={onPause} currentTime={0} duration={10} fps={30} onStop={vi.fn()} onAddKeyframe={vi.fn()} onUpdateDuration={vi.fn()} onUpdateFps={vi.fn()} />);
    fireEvent.click(screen.getByText('播放'));
    expect(onPlay).toHaveBeenCalled();
  });
});
```

- [x] **Step 7: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/components/animation/AnimationToolbar.test.tsx
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 8: Commit**

```bash
git add frontend/src/components/animation/AnimationToolbar.tsx frontend/src/components/animation/AnimationOutputStrip.tsx frontend/src/components/panels/AnimationPanel.tsx frontend/src/components/animation/KeyframeList.tsx frontend/src/components/animation/AnimationToolbar.test.tsx frontend/src/App.tsx
git commit -m "feat: reassemble AnimationPanel with toolbar, inspector, and output strip"
```

---

### Task 7: useAnimationPlayback 拖拽暂停

**Files:**
- Modify: `frontend/src/hooks/useAnimationPlayback.ts`

**Interfaces:**
- Consumes: 新增 `isScrubbingRef?: RefObject<boolean>`。
- Produces: 播放 tick 中若 `isScrubbingRef.current` 为 true 则跳过时间推进。

- [x] **Step 1: 修改 useAnimationPlayback 签名与逻辑**

```ts
interface UseAnimationPlaybackOptions {
  timeline: Timeline;
  baseParams: CliffordParams;
  onParamsChange: (params: CliffordParams) => void;
  isScrubbingRef?: RefObject<boolean>;
}

export function useAnimationPlayback({ timeline, baseParams, onParamsChange, isScrubbingRef }: UseAnimationPlaybackOptions) {
  // ... existing state/ref setup

  const tick = useCallback((timestamp: number) => {
    if (isScrubbingRef?.current) {
      lastTimestampRef.current = timestamp;
      rafRef.current = requestAnimationFrame(tickRef.current);
      return;
    }
    // ... rest unchanged
  }, [isScrubbingRef]);

  // ... rest unchanged
}
```

- [x] **Step 2: 更新 App.tsx 传入 isScrubbingRef**

修改 `frontend/src/App.tsx`：

```tsx
function App() {
  // ... existing state
  const isScrubbingRef = useRef(false);
  const [interactionTick, setInteractionTick] = useState(0);

  const markInteracting = useCallback(() => {
    isInteractingRef.current = true;
    setInteractionTick((t) => t + 1);
    if (interactionTimerRef.current) {
      window.clearTimeout(interactionTimerRef.current);
    }
    interactionTimerRef.current = window.setTimeout(() => {
      isInteractingRef.current = false;
      setInteractionTick((t) => t + 1);
    }, 300);
  }, []);

  const { timeline, addKeyframe, deleteKeyframe, updateKeyframe, updateDuration, updateFps, setTimelineData, selectedKeyframeIndex, selectKeyframe, updateKeyframeTime, duplicateKeyframe } = useTimeline();

  const { isPlaying, currentTime, play, pause, stop, seek } = useAnimationPlayback({
    timeline,
    baseParams: params,
    onParamsChange: setParams,
    isScrubbingRef,
  });

  const updateParam = (path: string, value: unknown) => {
    setParams((prev) => setParamValue(prev, path, value));
  };

  // ... rest of component, see Task 10 for L-System hook integration
}
```

- [x] **Step 3: 类型检查**

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 4: Commit**

```bash
git add frontend/src/hooks/useAnimationPlayback.ts frontend/src/App.tsx
git commit -m "feat: pause animation playback while scrubbing timeline"
```

---

### Task 8: IFS 编辑器增强

**Files:**
- Create: `frontend/src/components/panels/IFSPresetBar.tsx`
- Create: `frontend/src/components/panels/TransformProbabilityBar.tsx`
- Modify: `frontend/src/components/panels/IFSShapeEditor.tsx`
- Create: `frontend/src/components/panels/IFSShapeEditor.test.tsx`

**Interfaces:**
- Consumes: `IFSSpecific`, `onChange`。
- Produces: 带预设、概率条、归一化开关、复制变换的编辑器。

- [x] **Step 1: 创建 IFSPresetBar**

```tsx
import { IFS_PRESETS } from '../../lib/familyPresets';
import type { IFSTransform } from '../../lib/types';

interface IFSPresetBarProps {
  onApply: (transforms: IFSTransform[]) => void;
}

export function IFSPresetBar({ onApply }: IFSPresetBarProps) {
  return (
    <div className="preset-bar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {Object.entries(IFS_PRESETS).map(([key, preset]) => (
        <button key={key} type="button" onClick={() => onApply(preset.transforms.map((t) => ({ ...t })))}>
          {preset.name}
        </button>
      ))}
    </div>
  );
}
```

- [x] **Step 2: 创建 TransformProbabilityBar**

```tsx
import type { IFSTransform } from '../../lib/types';

interface TransformProbabilityBarProps {
  transforms: IFSTransform[];
}

export function TransformProbabilityBar({ transforms }: TransformProbabilityBarProps) {
  const sum = transforms.reduce((acc, t) => acc + t.prob, 0) || 1;
  return (
    <div className="ifs-probability-bar" style={{ display: 'flex', height: '6px', background: 'var(--border)', marginBottom: '0.75rem' }}>
      {transforms.map((t, i) => (
        <div
          key={i}
          style={{
            width: `${(t.prob / sum) * 100}%`,
            background: `hsl(${(i * 60) % 360}, 70%, 60%)`,
          }}
          title={`变换 ${i + 1}: ${((t.prob / sum) * 100).toFixed(1)}%`}
        />
      ))}
    </div>
  );
}
```

- [x] **Step 3: 重写 IFSShapeEditor**

用以下完整代码替换 `frontend/src/components/panels/IFSShapeEditor.tsx`：

```tsx
import { useState } from 'react';
import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
import { IFSPresetBar } from './IFSPresetBar';
import { TransformProbabilityBar } from './TransformProbabilityBar';
import {
  getDefaultParams,
  paramsToSliderValues,
  sliderToParam,
  SENSORY_MAPPINGS,
} from '../../lib/paramBridge';
import type { IFSSpecific, IFSTransform } from '../../lib/types';

interface IFSShapeEditorProps {
  params: IFSSpecific;
  onChange: (path: string, value: unknown) => void;
}

const FIELD_CONFIG: { key: keyof IFSTransform; label: string; min: number; max: number; step: number; group: 'matrix' | 'translate' | 'prob' }[] = [
  { key: 'a', label: 'a 水平缩放', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'b', label: 'b 垂直斜切', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'c', label: 'c 水平斜切', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'd', label: 'd 垂直缩放', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'e', label: 'e 水平平移', min: -2, max: 2, step: 0.01, group: 'translate' },
  { key: 'f', label: 'f 垂直平移', min: -2, max: 2, step: 0.01, group: 'translate' },
  { key: 'prob', label: 'prob 权重', min: 0, max: 1, step: 0.01, group: 'prob' },
];

const MAX_TRANSFORMS = 6;

export function IFSShapeEditor({ params, onChange }: IFSShapeEditorProps) {
  const { transforms } = params;
  const probSum = transforms.reduce((acc, t) => acc + t.prob, 0);
  const sliderValues = paramsToSliderValues(params);
  const defaultParams = getDefaultParams('ifs') as IFSSpecific;
  const [autoNormalize, setAutoNormalize] = useState(true);

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    const paramValue = sliderToParam(mapping, value);
    onChange(mapping.paramPath, paramValue);
  };

  const updateTransform = (index: number, key: keyof IFSTransform, value: number) => {
    let next = transforms.map((t, i) => (i === index ? { ...t, [key]: value } : t));
    if (autoNormalize && key === 'prob') {
      const newSum = next.reduce((acc, t) => acc + t.prob, 0);
      if (newSum > 0) {
        next = next.map((t) => ({ ...t, prob: t.prob / newSum }));
      }
    }
    onChange('transforms', next);
  };

  const duplicateTransform = (index: number) => {
    if (transforms.length >= MAX_TRANSFORMS) return;
    const sourceProb = transforms[index].prob;
    const copyProb = sourceProb / 2;
    let next = transforms.map((t, i) => (i === index ? { ...t, prob: copyProb } : { ...t }));
    next.splice(index + 1, 0, { ...transforms[index], prob: copyProb });
    if (autoNormalize) {
      const sum = next.reduce((acc, t) => acc + t.prob, 0);
      if (sum > 0) {
        next = next.map((t) => ({ ...t, prob: t.prob / sum }));
      }
    }
    onChange('transforms', next);
  };

  const addTransform = () => {
    if (transforms.length >= MAX_TRANSFORMS) return;
    onChange('transforms', [...transforms, { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 0.25 }]);
  };

  const removeTransform = (index: number) => {
    if (transforms.length <= 1) return;
    onChange('transforms', transforms.filter((_, i) => i !== index));
  };

  return (
    <div className="ifs-shape-editor">
      <IFSPresetBar onApply={(t) => onChange('transforms', t)} />

      <div className="shape-quick-controls">
        {SENSORY_MAPPINGS.filter((m) => m.name === 'density' || m.name === 'chaos').map((mapping) => (
          <Slider
            key={mapping.name}
            mapping={mapping}
            value={sliderValues[mapping.name] ?? mapping.min}
            defaultValue={paramsToSliderValues(defaultParams)[mapping.name] ?? mapping.min}
            onChange={(value) => handleSliderChange(mapping.name, value)}
          />
        ))}
      </div>

      <TransformProbabilityBar transforms={transforms} />

      {Math.abs(probSum - 1) > 0.01 && !autoNormalize && (
        <p className="ifs-prob-warning">
          权重之和为 {probSum.toFixed(2)}（≠ 1），渲染时将自动归一化。
        </p>
      )}

      <div className="ifs-normalize-row">
        <label>
          <input
            type="checkbox"
            checked={autoNormalize}
            onChange={(e) => setAutoNormalize(e.target.checked)}
          />
          自动归一化概率
        </label>
      </div>

      <p className="ifs-summary">{transforms.length} 个仿射变换</p>

      {transforms.map((t, index) => (
        <details key={index} className="ifs-transform-card" open={index === 0}>
          <summary>
            变换 {index + 1}
            <span className="ifs-prob-badge">
              {probSum > 0 ? ((t.prob / probSum) * 100).toFixed(0) : 0}%
            </span>
            <button
              type="button"
              className="ifs-duplicate-btn"
              onClick={(e) => {
                e.preventDefault();
                duplicateTransform(index);
              }}
              disabled={transforms.length >= MAX_TRANSFORMS}
              title="复制该变换"
            >
              复制
            </button>
            {transforms.length > 1 && (
              <button
                type="button"
                className="ifs-remove-btn"
                onClick={(e) => {
                  e.preventDefault();
                  removeTransform(index);
                }}
                title="删除该变换"
              >
                删除
              </button>
            )}
          </summary>

          <div className="ifs-transform-group">
            <span className="ifs-group-label">矩阵</span>
            {FIELD_CONFIG.filter((f) => f.group === 'matrix').map((field) => (
              <NumberSlider
                key={field.key}
                label={field.label}
                value={t[field.key]}
                min={field.min}
                max={field.max}
                step={field.step}
                onChange={(value) => updateTransform(index, field.key, value)}
              />
            ))}
          </div>

          <div className="ifs-transform-group">
            <span className="ifs-group-label">平移</span>
            {FIELD_CONFIG.filter((f) => f.group === 'translate').map((field) => (
              <NumberSlider
                key={field.key}
                label={field.label}
                value={t[field.key]}
                min={field.min}
                max={field.max}
                step={field.step}
                onChange={(value) => updateTransform(index, field.key, value)}
              />
            ))}
          </div>

          <div className="ifs-transform-group">
            <span className="ifs-group-label">概率</span>
            {FIELD_CONFIG.filter((f) => f.group === 'prob').map((field) => (
              <NumberSlider
                key={field.key}
                label={field.label}
                value={t[field.key]}
                min={field.min}
                max={field.max}
                step={field.step}
                onChange={(value) => updateTransform(index, field.key, value)}
              />
            ))}
          </div>
        </details>
      ))}

      {transforms.length < MAX_TRANSFORMS && (
        <button type="button" className="ifs-add-btn" onClick={addTransform}>
          + 添加变换
        </button>
      )}
    </div>
  );
}
```

- [x] **Step 4: 写 IFSShapeEditor 测试**

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { IFSShapeEditor } from './IFSShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { IFSSpecific } from '../../lib/types';

describe('IFSShapeEditor', () => {
  it('applies preset', () => {
    const params = getDefaultParams('ifs') as IFSSpecific;
    const onChange = vi.fn();
    render(<IFSShapeEditor params={params} onChange={onChange} />);
    fireEvent.click(screen.getByText('Barnsley 蕨'));
    expect(onChange).toHaveBeenCalledWith('transforms', expect.any(Array));
  });
});
```

- [x] **Step 5: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/components/panels/IFSShapeEditor.test.tsx
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 6: Commit**

```bash
git add frontend/src/components/panels/IFSPresetBar.tsx frontend/src/components/panels/TransformProbabilityBar.tsx frontend/src/components/panels/IFSShapeEditor.tsx frontend/src/components/panels/IFSShapeEditor.test.tsx
git commit -m "feat: enhance IFS editor with presets, probability bar, and normalize"
```

---

### Task 9: L-System 编辑器增强

**Files:**
- Create: `frontend/src/components/panels/LSystemPresetBar.tsx`
- Modify: `frontend/src/components/panels/LSystemShapeEditor.tsx`
- Create: `frontend/src/components/panels/LSystemShapeEditor.test.tsx`

**Interfaces:**
- Consumes: `LSystemSpecific`, `onChange`, `onRecalculate?: () => void`。
- Produces: 带预设、规则表格、触发模式与精度选择的编辑器。

- [x] **Step 1: 创建 LSystemPresetBar**

```tsx
import { LSYSTEM_PRESETS } from '../../lib/familyPresets';
import type { LSystemSpecific } from '../../lib/types';

interface LSystemPresetBarProps {
  onApply: (patch: Record<string, unknown>) => void;
}

export function LSystemPresetBar({ onApply }: LSystemPresetBarProps) {
  return (
    <div className="preset-bar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {Object.entries(LSYSTEM_PRESETS).map(([key, preset]) => (
        <button
          key={key}
          type="button"
          onClick={() =>
            onApply({
              axiom: preset.axiom,
              rules: preset.rules.map((r) => ({ ...r })),
              angle: preset.angle,
              iterations: preset.iterations,
            })
          }
        >
          {preset.name}
        </button>
      ))}
    </div>
  );
}
```

- [x] **Step 2: 重写 LSystemShapeEditor**

用以下完整代码替换 `frontend/src/components/panels/LSystemShapeEditor.tsx`：

```tsx
import { NumberSlider } from '../ui/NumberSlider';
import { LSystemPresetBar } from './LSystemPresetBar';
import type { LSystemRule, LSystemSpecific } from '../../lib/types';

interface LSystemShapeEditorProps {
  params: LSystemSpecific;
  onChange: (path: string, value: unknown) => void;
  onRecalculate?: () => void;
}

const TRIGGER_OPTIONS = [
  { value: 'drag', label: '拖动时' },
  { value: 'release', label: '松手时' },
  { value: 'manual', label: '手动' },
] as const;

const PRECISION_OPTIONS = [
  { value: 'low', label: '低（快）' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高（慢）' },
] as const;

const isInvalidSymbol = (s: string) => s.length !== 1;
const isInvalidReplacement = (r: string) => r.length === 0;

export function LSystemShapeEditor({ params, onChange, onRecalculate }: LSystemShapeEditorProps) {
  const updateRule = (index: number, key: keyof LSystemRule, value: string) => {
    const next = params.rules.map((r, i) => (i === index ? { ...r, [key]: value } : r));
    onChange('rules', next);
  };

  const addRule = () => {
    onChange('rules', [...params.rules, { symbol: 'X', replacement: 'X' }]);
  };

  const removeRule = (index: number) => {
    if (params.rules.length <= 1) return;
    onChange('rules', params.rules.filter((_, i) => i !== index));
  };

  const applyPatch = (patch: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(patch)) {
      onChange(key, value);
    }
  };

  return (
    <div className="lsystem-shape-editor">
      <LSystemPresetBar onApply={applyPatch} />

      <NumberSlider
        label="代数"
        value={params.iterations}
        min={1}
        max={9}
        step={1}
        defaultValue={4}
        format={(v) => String(Math.round(v))}
        onChange={(value) => onChange('iterations', Math.round(value))}
      />
      <NumberSlider
        label="转角"
        value={params.angle}
        min={0}
        max={180}
        step={1}
        defaultValue={60}
        onChange={(value) => onChange('angle', value)}
      />
      <NumberSlider
        label="步长"
        value={params.stepLength}
        min={1}
        max={50}
        step={1}
        defaultValue={10}
        onChange={(value) => onChange('stepLength', value)}
      />
      <NumberSlider
        label="初始角"
        value={params.startingAngle}
        min={0}
        max={360}
        step={1}
        defaultValue={0}
        onChange={(value) => onChange('startingAngle', value)}
      />

      <div className="lsystem-preview-row">
        <label htmlFor="lsys-trigger">重算时机</label>
        <select
          id="lsys-trigger"
          value={params.lSystemPreview.triggerMode}
          onChange={(e) =>
            onChange('lSystemPreview', { ...params.lSystemPreview, triggerMode: e.target.value })
          }
        >
          {TRIGGER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <div className="lsystem-preview-row">
        <label htmlFor="lsys-precision">预览精度</label>
        <select
          id="lsys-precision"
          value={params.lSystemPreview.precision}
          onChange={(e) =>
            onChange('lSystemPreview', { ...params.lSystemPreview, precision: e.target.value })
          }
        >
          {PRECISION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      {params.lSystemPreview.triggerMode === 'manual' && (
        <button type="button" className="lsystem-recalc-btn" onClick={onRecalculate}>
          重算预览
        </button>
      )}

      <div className="lsystem-field">
        <label htmlFor="lsystem-axiom">公理 (Axiom)</label>
        <input
          id="lsystem-axiom"
          type="text"
          value={params.axiom}
          onChange={(e) => onChange('axiom', e.target.value)}
        />
      </div>

      <div className="lsystem-rules-table">
        <div className="lsystem-rules-header">
          <span>重写规则</span>
          <button type="button" className="lsystem-add-rule" onClick={addRule}>
            + 规则
          </button>
        </div>
        {params.rules.map((rule, index) => (
          <div key={index} className="lsystem-rule-row">
            <input
              className={`lsystem-rule-symbol ${isInvalidSymbol(rule.symbol) ? 'invalid' : ''}`}
              type="text"
              maxLength={1}
              value={rule.symbol}
              onChange={(e) => updateRule(index, 'symbol', e.target.value)}
              aria-label={`规则 ${index + 1} 符号`}
            />
            <span className="lsystem-rule-arrow">→</span>
            <input
              className={`lsystem-rule-replacement ${isInvalidReplacement(rule.replacement) ? 'invalid' : ''}`}
              type="text"
              value={rule.replacement}
              onChange={(e) => updateRule(index, 'replacement', e.target.value)}
              aria-label={`规则 ${index + 1} 替换`}
            />
            {params.rules.length > 1 && (
              <button
                type="button"
                className="lsystem-remove-rule"
                onClick={() => removeRule(index)}
                title="删除该规则"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [x] **Step 3: 更新 ShapeParamsPanel 与 LeftPanel 传递 onRecalculate**

修改 `frontend/src/components/panels/ShapeParamsPanel.tsx`：

```tsx
interface ShapeParamsPanelProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
  onRecalculateLSystem?: () => void;
}

export function ShapeParamsPanel({ params, onChange, onRecalculateLSystem }: ShapeParamsPanelProps) {
  // ...
  if (isLSystemParams(params)) {
    return <LSystemShapeEditor params={params} onChange={onChange} onRecalculate={onRecalculateLSystem} />;
  }
  // ...
}
```

修改 `frontend/src/components/panels/LeftPanel.tsx`：

```tsx
interface LeftPanelProps {
  params: CliffordParams;
  onChange: (params: CliffordParams) => void;
  onInteractionStart?: () => void;
  onRecalculateLSystem?: () => void;
}

export function LeftPanel({ params, onChange, onInteractionStart, onRecalculateLSystem }: LeftPanelProps) {
  // ...
  <ShapeParamsPanel params={params} onChange={updateParam} onRecalculateLSystem={onRecalculateLSystem} />
  // ...
}
```

- [x] **Step 4: 写 LSystemShapeEditor 测试**

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LSystemShapeEditor } from './LSystemShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { LSystemSpecific } from '../../lib/types';

describe('LSystemShapeEditor', () => {
  it('applies Koch preset', () => {
    const params = getDefaultParams('lsystem') as LSystemSpecific;
    const onChange = vi.fn();
    render(<LSystemShapeEditor params={params} onChange={onChange} />);
    fireEvent.click(screen.getByText('Koch 曲线'));
    expect(onChange).toHaveBeenCalled();
  });
});
```

- [x] **Step 5: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/components/panels/LSystemShapeEditor.test.tsx
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 6: Commit**

```bash
git add frontend/src/components/panels/LSystemPresetBar.tsx frontend/src/components/panels/LSystemShapeEditor.tsx frontend/src/components/panels/ShapeParamsPanel.tsx frontend/src/components/panels/LSystemShapeEditor.test.tsx
git commit -m "feat: enhance L-System editor with presets, rules table, and preview controls"
```

---

### Task 10: useLSystemPreview Hook 与 WebGLCanvas 集成

**Files:**
- Create: `frontend/src/hooks/useLSystemPreview.ts`
- Create: `frontend/src/hooks/useLSystemPreview.test.ts`
- Modify: `frontend/src/components/preview/WebGLCanvas.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `params: LSystemSpecific`、触发模式、精度、交互状态。
- Produces: `{ segments, isPending, recalculate }`。

- [x] **Step 1: 创建 useLSystemPreview**

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LSystemSpecific, Segment } from '../lib/types';
import { runLSystemAsync } from '../lib/lsystemTurtle';

interface UseLSystemPreviewOptions {
  params: LSystemSpecific | null;
  isInteractingRef?: React.RefObject<boolean>;
  interactionTick?: number;
}

export function useLSystemPreview({ params, isInteractingRef, interactionTick }: UseLSystemPreviewOptions) {
  const [segments, setSegments] = useState<Segment[]>([]);
  const [isPending, setIsPending] = useState(false);
  const lastTriggerRef = useRef<{ sig: string }>({ sig: '' });

  const structuralSig = params
    ? JSON.stringify({
        axiom: params.axiom,
        rules: params.rules,
        iterations: params.iterations,
        angle: params.angle,
        stepLength: params.stepLength,
        startingAngle: params.startingAngle,
        drawSymbols: params.drawSymbols,
        pushPopSymbols: params.pushPopSymbols,
        turnSymbols: params.turnSymbols,
        precision: params.lSystemPreview.precision,
      })
    : '';

  const compute = useCallback(() => {
    if (!params) return;
    setIsPending(true);
    runLSystemAsync(
      {
        axiom: params.axiom,
        rules: params.rules,
        iterations: params.iterations,
        angle: params.angle,
        stepLength: params.stepLength,
        startingAngle: params.startingAngle,
        drawSymbols: params.drawSymbols,
        pushPopSymbols: params.pushPopSymbols,
        turnSymbols: params.turnSymbols,
      },
      params.lSystemPreview.precision,
    )
      .then((segs) => setSegments(segs))
      .catch((err) => console.warn('L-System preview failed:', err))
      .finally(() => setIsPending(false));
  }, [params, structuralSig]);

  useEffect(() => {
    if (!params) return;
    if (params.lSystemPreview.triggerMode === 'manual') return;
    const isInteracting = isInteractingRef?.current ?? false;
    if (params.lSystemPreview.triggerMode === 'release' && isInteracting) return;
    if (structuralSig === lastTriggerRef.current.sig) return;
    lastTriggerRef.current.sig = structuralSig;
    compute();
  }, [params, isInteractingRef, interactionTick, structuralSig, compute]);

  const recalculate = useCallback(() => {
    if (!params) return;
    lastTriggerRef.current.sig = structuralSig;
    compute();
  }, [params, structuralSig, compute]);

  return { segments, isPending, recalculate };
}
```

- [x] **Step 2: 写 useLSystemPreview 测试**

由于涉及 Web Worker 异步，测试中使用 mock：

```ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useLSystemPreview } from './useLSystemPreview';
import type { LSystemSpecific } from '../lib/types';

vi.mock('../lib/lsystemTurtle', () => ({
  runLSystemAsync: vi.fn(() => Promise.resolve([{ x1: 0, y1: 0, x2: 1, y2: 0 }])),
}));

describe('useLSystemPreview', () => {
  it('computes segments on mount with release trigger', async () => {
    const params = {
      family: 'lsystem',
      axiom: 'F',
      rules: [{ symbol: 'F', replacement: 'F' }],
      iterations: 1,
      angle: 0,
      stepLength: 1,
      startingAngle: 0,
      drawSymbols: 'F',
      pushPopSymbols: '[]',
      turnSymbols: { left: '+', right: '-' },
      lSystemPreview: { triggerMode: 'release', precision: 'medium' },
    } as LSystemSpecific;

    const { result } = renderHook(() => useLSystemPreview({ params, isInteractingRef: { current: false } }));
    await waitFor(() => expect(result.current.segments).toHaveLength(1));
  });
});
```

- [x] **Step 3: 修改 CenterPanel 与 WebGLCanvas 接收 segments**

修改 `frontend/src/components/panels/CenterPanel.tsx`：

```tsx
import type { Segment } from '../../lib/types';

interface CenterPanelProps {
  params: CliffordParams;
  isInteractingRef?: RefObject<boolean>;
  lSystemSegments?: Segment[];
}

export function CenterPanel({ params, isInteractingRef, lSystemSegments }: CenterPanelProps) {
  // ...
  <WebGLCanvas params={params} isInteractingRef={isInteractingRef} lSystemSegments={lSystemSegments} />
  // ...
}
```

修改 `frontend/src/components/preview/WebGLCanvas.tsx`：

```ts
interface WebGLCanvasProps {
  params: CliffordParams;
  className?: string;
  isInteractingRef?: RefObject<boolean>;
  lSystemSegments?: Segment[];
}
```

移除以下内部状态：
- `lsystemSigRef`
- `lsystemPendingRef`
- `runLSystemAsync` 导入（改为 `type Segment` 导入）

将 `drawLSystem` 中的线段获取逻辑替换为直接使用 `props.lSystemSegments`：

```ts
const drawLSystem = (glCtx: WebGL2RenderingContext, p: LSystemSpecific) => {
  if (!lsystemRendererRef.current) {
    lsystemRendererRef.current = createLSystemRenderer(glCtx);
  }
  const lr = lsystemRendererRef.current;
  lr.resize(sizeRef.current.width, sizeRef.current.height);

  const segments = props.lSystemSegments ?? [];
  lr.setSegments(segments);

  lr.setStyle(p.color.foreground, p.color.background, BLEND_MODE_INDEX[p.color.blendMode]);
  lr.setView(p.render.zoom, [p.render.offsetX, p.render.offsetY]);

  glCtx.bindFramebuffer(glCtx.FRAMEBUFFER, null);
  glCtx.viewport(0, 0, sizeRef.current.width, sizeRef.current.height);
  glCtx.disable(glCtx.BLEND);
  glCtx.clearColor(p.color.background[0], p.color.background[1], p.color.background[2], 1.0);
  glCtx.clear(glCtx.COLOR_BUFFER_BIT);
  glCtx.bindVertexArray(null);
  lr.draw(glCtx);
};
```

fallback single-pass 分支中的 L-System 段同样改为 `props.lSystemSegments`。

删除 `lsystemStructuralSignature` 函数（不再使用）。

- [x] **Step 4: 更新 App.tsx 接入 useLSystemPreview**

在 `frontend/src/App.tsx` 顶部导入：

```tsx
import { useLSystemPreview } from './hooks/useLSystemPreview';
import { isLSystemParams } from './lib/types';
```

在 `App` 函数体中（在 `useAnimationPlayback` 之后）加入：

```tsx
const lSystemParams = isLSystemParams(params) ? params : null;
const { segments: lSystemSegments, recalculate: recalculateLSystem } = useLSystemPreview({
  params: lSystemParams,
  isInteractingRef,
  interactionTick,
});
```

将 fullscreen 模式中的 `WebGLCanvas` 改为：

```tsx
<WebGLCanvas params={params} isInteractingRef={isInteractingRef} lSystemSegments={lSystemSegments} />
```

将主布局中的 `CenterPanel` 改为：

```tsx
<CenterPanel params={params} isInteractingRef={isInteractingRef} lSystemSegments={lSystemSegments} />
```

将主布局中的 `LeftPanel` 改为：

```tsx
<LeftPanel params={params} onChange={setParams} onInteractionStart={markInteracting} onRecalculateLSystem={recalculateLSystem} />
```

- [x] **Step 5: 运行测试与类型检查**

```bash
cd frontend && pnpm test --run src/hooks/useLSystemPreview.test.ts
```

```bash
cd frontend && pnpm exec tsc -b
```

- [x] **Step 6: Commit**

```bash
git add frontend/src/hooks/useLSystemPreview.ts frontend/src/hooks/useLSystemPreview.test.ts frontend/src/components/panels/CenterPanel.tsx frontend/src/components/preview/WebGLCanvas.tsx frontend/src/App.tsx
git commit -m "feat: extract L-System preview into useLSystemPreview hook"
```

---

### Task 11: 样式收尾与最终验证

**Files:**
- Modify: `frontend/src/App.css`

**Interfaces:**
- 新增/调整动画与编辑器相关 CSS 类。

- [x] **Step 1: 添加最小样式**

在 `frontend/src/App.css` 末尾追加：

```css
/* Animation toolbar */
.animation-toolbar {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 0.75rem;
}

/* Keyframe inspector */
.keyframe-inspector {
  margin-top: 1rem;
  padding: 0.75rem;
  background: var(--code-bg);
  border: 1px solid var(--border);
}

.keyframe-inspector h3 {
  margin: 0 0 0.75rem;
  font-size: 0.75rem;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.keyframe-section {
  margin-bottom: 0.75rem;
}

.keyframe-section h4 {
  margin: 0 0 0.5rem;
  font-size: 0.75rem;
  color: var(--text);
  opacity: 0.8;
}

/* Preset bars */
.preset-bar {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
}

.preset-bar button {
  padding: 0.25rem 0.5rem;
  background: transparent;
  color: var(--accent);
  border: 1px solid var(--accent-border);
  font-family: var(--accent-mono);
  font-size: 0.7rem;
  cursor: pointer;
}

.preset-bar button:hover {
  background: var(--accent-bg);
}

/* IFS probability bar */
.ifs-probability-bar {
  display: flex;
  height: 6px;
  background: var(--border);
  margin-bottom: 0.75rem;
}

.ifs-normalize-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
  font-size: 0.8rem;
}

.ifs-transform-group {
  margin-bottom: 0.5rem;
}

.ifs-group-label {
  display: block;
  font-size: 0.7rem;
  color: var(--muted);
  margin-bottom: 0.25rem;
}

.ifs-duplicate-btn {
  margin-left: auto;
  margin-right: 0.5rem;
}

/* L-System rules table */
.lsystem-rules-table {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
}

.lsystem-rule-row {
  display: flex;
  gap: 0.35rem;
  align-items: center;
}

.lsystem-rule-row input.invalid {
  border-color: var(--accent-rust);
}
```

- [x] **Step 2: 运行完整前端测试**

```bash
cd frontend && pnpm test --run
```

Expected: all tests pass

- [x] **Step 3: 运行类型检查与构建**

```bash
cd frontend && pnpm exec tsc -b && pnpm build
```

Expected: no errors

- [x] **Step 4: Commit**

```bash
git add frontend/src/App.css
git commit -m "style: add animation and family editor styles"
```

---

## Self-Review

### Spec Coverage

| Spec 章节 | 实现任务 |
|---|---|
| 2.1 动画信息架构 | Task 6 |
| 2.2 组件拆分 | Tasks 3, 5, 6 |
| 2.3 状态与数据流 | Tasks 4, 7, 10 |
| 2.4 交互细节 | Tasks 3, 4, 6, 7 |
| 3.2 IFS 改进 | Task 8 |
| 4.2 L-System 改进 | Tasks 9, 10 |
| 5.1 类型扩展 | Task 1 |
| 5.2 预设数据 | Task 1 |
| 5.3 样式 | Task 11 |
| 6 错误处理 | Tasks 8, 9, 10 |
| 7 测试策略 | 每个 task 均含测试步骤 |

### Placeholder Scan

- 无 TBD/TODO。
- 所有 task 均包含具体代码、命令、期望输出。
- 测试代码完整。

### Type Consistency

- `LSystemPreviewSettings.precision` 在 Task 1 定义，Task 9 UI、Task 10 hook 使用，类型一致。
- `OutputRecipeFields` 在 Task 2 定义，`AnimationOutputStrip` 与 `RightPanel` 使用一致接口。
- `useLSystemPreview` 返回 `Segment[]`，与 `WebGLCanvas`/`CenterPanel` 的 `lSystemSegments` prop 一致。
- `App.tsx` 中的 `interactionTick` 作为状态触发器，与 `useLSystemPreview` 的依赖项一致，确保 `release` 触发模式在交互结束后重新计算。
- `isScrubbingRef` 从 `App.tsx` 经 `AnimationPanel` 传给 `TimelineScrubber`，并在 `useAnimationPlayback` 中读取，实现拖拽时暂停播放。
