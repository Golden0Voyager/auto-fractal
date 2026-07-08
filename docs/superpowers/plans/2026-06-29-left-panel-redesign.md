# LeftPanel UI 重设计实现计划

<!--
Historical note: This document predates the render → view rename (ADR-0004).
References to `render`/`RenderSettings` as a canonical field or model name
should be read as `view`/`View`. Legacy payloads are still migrated at runtime.
-->


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `LeftPanel.tsx` 从单一家族混编面板重构为“稳定骨架 + 可折叠区块 + 家族专属编辑器”的组件化结构，解决家族切换导致的界面剧变问题。

**Architecture:** 保持 `App.tsx` 的 `params/onChange` 数据流不变；新增 `CollapsibleSection` 通用折叠容器；将 `LeftPanel` 拆分为 `FamilySelector`、`ShapeParamsPanel`、`ViewParamsPanel`、`ColorParamsPanel`、`GeneEditor` 等独立组件；`ShapeParamsPanel` 按家族分发到 `AttractorShapeEditor` / `IFSShapeEditor` / `LSystemShapeEditor`；折叠状态通过自定义 hook 持久化到 `localStorage`。

**Tech Stack:** React 18 + TypeScript + Vite + Vitest + @testing-library/react

## Global Constraints

- 所有用户可见文本使用中文
- 组件文件使用 PascalCase，其他文件使用 camelCase
- TypeScript 类型必须显式，禁止 `any`
- 每个新增组件必须配套测试文件
- 一文件一 commit，commit message 中英双语，使用 conventional commits
- 修改后必须能通过 `pnpm test --run` 和 `pnpm build`
- 不要顺手重构无关代码

---

## File Structure Overview

| 文件 | 类型 | 职责 |
|------|------|------|
| `src/components/ui/CollapsibleSection.tsx` | 新建 | 通用折叠区块容器 |
| `src/components/ui/CollapsibleSection.test.tsx` | 新建 | 折叠容器测试 |
| `src/components/panels/FamilySelector.tsx` | 新建 | 家族选择 + 撤销/重做/随机生成工具栏 |
| `src/components/panels/FamilySelector.test.tsx` | 新建 | 家族选择器测试 |
| `src/components/panels/ViewParamsPanel.tsx` | 新建 | 缩放/偏移/伽马/曝光/分布模式 |
| `src/components/panels/ViewParamsPanel.test.tsx` | 新建 | 视图参数测试 |
| `src/components/panels/ColorParamsPanel.tsx` | 新建 | 调色板/混合模式/背景色/粒子色 |
| `src/components/panels/ColorParamsPanel.test.tsx` | 新建 | 色彩参数测试 |
| `src/components/panels/AttractorShapeEditor.tsx` | 新建 | 吸引子密度/混沌/方程滑块 |
| `src/components/panels/AttractorShapeEditor.test.tsx` | 新建 | 吸引子编辑器测试 |
| `src/components/panels/IFSShapeEditor.tsx` | 新建 | IFS 变换列表（从旧 `IFSEditor.tsx` 迁移） |
| `src/components/panels/IFSShapeEditor.test.tsx` | 新建 | IFS 编辑器测试 |
| `src/components/panels/LSystemShapeEditor.tsx` | 新建 | L-System 规则与几何参数（从旧 `LSystemEditor.tsx` + `LSysPreviewSettings.tsx` 迁移） |
| `src/components/panels/LSystemShapeEditor.test.tsx` | 新建 | L-System 编辑器测试 |
| `src/components/panels/ShapeParamsPanel.tsx` | 新建 | 形态参数容器，按家族分发 |
| `src/components/panels/ShapeParamsPanel.test.tsx` | 新建 | 形态参数容器测试 |
| `src/hooks/usePanelSections.ts` | 新建 | 折叠状态管理与 localStorage 持久化 |
| `src/hooks/usePanelSections.test.ts` | 新建 | 折叠状态 hook 测试 |
| `src/lib/switchFamily.ts` | 新建 | 家族切换时保留通用参数的工具函数 |
| `src/lib/switchFamily.test.ts` | 新建 | 家族切换工具测试 |
| `src/components/panels/LeftPanel.tsx` | 大幅修改 | 组合所有区块组件 |
| `src/components/panels/LeftPanel.test.tsx` | 修改或新建 | 左侧面板集成测试 |
| `src/components/ui/GeneEditor.tsx` | 修改 | 移除操作按钮，保留 JSON 编辑 |
| `src/components/ui/GeneEditor.test.tsx` | 新建 | 基因编辑器测试 |
| `src/lib/paramBridge.ts` | 修改 | 从 `SENSORY_MAPPINGS` 移除重复的 `zoom` |
| `src/lib/paramBridge.test.ts` | 修改 | 更新 sensory mappings 测试 |
| `src/components/panels/IFSEditor.tsx` | 删除 | 被 `IFSShapeEditor.tsx` 替代 |
| `src/components/panels/LSystemEditor.tsx` | 删除 | 被 `LSystemShapeEditor.tsx` 替代 |
| `src/components/panels/LSysPreviewSettings.tsx` | 删除 | 合并进 `LSystemShapeEditor.tsx` |

---

### Task 1: CollapsibleSection 通用折叠容器

**Files:**
- Create: `src/components/ui/CollapsibleSection.tsx`
- Create: `src/components/ui/CollapsibleSection.test.tsx`

**Interfaces:**
- Consumes: React children, `title: string`, `defaultExpanded?: boolean`, `expanded?: boolean`, `onToggle?: () => void`
- Produces: A collapsible `<section>` with consistent header styling

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/CollapsibleSection.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CollapsibleSection } from './CollapsibleSection';

describe('CollapsibleSection', () => {
  it('renders title and children when expanded', () => {
    render(
      <CollapsibleSection title="测试区块" defaultExpanded>
        <div data-testid="child">内容</div>
      </CollapsibleSection>
    );
    expect(screen.getByText('测试区块')).toBeInTheDocument();
    expect(screen.getByTestId('child')).toBeVisible();
  });

  it('hides children when collapsed', () => {
    render(
      <CollapsibleSection title="测试区块" defaultExpanded={false}>
        <div data-testid="child">内容</div>
      </CollapsibleSection>
    );
    expect(screen.getByTestId('child')).not.toBeVisible();
  });

  it('calls onToggle when header is clicked', () => {
    const onToggle = vi.fn();
    render(
      <CollapsibleSection title="测试区块" expanded onToggle={onToggle}>
        <div>内容</div>
      </CollapsibleSection>
    );
    fireEvent.click(screen.getByRole('button', { name: /测试区块/ }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/ui/CollapsibleSection.test.tsx`
Expected: FAIL with "Cannot find module './CollapsibleSection'"

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/ui/CollapsibleSection.tsx
import { useState } from 'react';

interface CollapsibleSectionProps {
  title: string;
  children: React.ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
}

export function CollapsibleSection({
  title,
  children,
  defaultExpanded = true,
  expanded,
  onToggle,
}: CollapsibleSectionProps) {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = expanded !== undefined ? expanded : internalExpanded;

  const handleToggle = () => {
    if (onToggle) {
      onToggle();
    } else {
      setInternalExpanded((prev) => !prev);
    }
  };

  return (
    <section className={`panel-section ${isExpanded ? 'expanded' : 'collapsed'}`}>
      <button
        type="button"
        className="section-header"
        onClick={handleToggle}
        aria-expanded={isExpanded}
      >
        <h2>{title}</h2>
        <span className="section-chevron" aria-hidden="true">
          {isExpanded ? '▼' : '▶'}
        </span>
      </button>
      {isExpanded && <div className="section-content">{children}</div>}
    </section>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/ui/CollapsibleSection.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/ui/CollapsibleSection.tsx frontend/src/components/ui/CollapsibleSection.test.tsx
rtk git commit -m "feat: add CollapsibleSection component
新增可折叠区块容器组件"
```

---

### Task 2: usePanelSections 折叠状态 Hook

**Files:**
- Create: `src/hooks/usePanelSections.ts`
- Create: `src/hooks/usePanelSections.test.ts`

**Interfaces:**
- Consumes: `storageKey: string`, default section state
- Produces: `{ sections: SectionState; toggleSection: (key: string) => void; expandSection: (key: string) => void; collapseSection: (key: string) => void; }`

- [ ] **Step 1: Write the failing test**

```ts
// src/hooks/usePanelSections.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePanelSections } from './usePanelSections';

describe('usePanelSections', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns default sections when localStorage is empty', () => {
    const defaults = { family: true, shape: true, view: true, color: true, gene: false };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    expect(result.current.sections).toEqual(defaults);
  });

  it('toggles a section', () => {
    const defaults = { family: true, shape: true };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    act(() => result.current.toggleSection('family'));
    expect(result.current.sections.family).toBe(false);
  });

  it('persists state to localStorage', () => {
    const defaults = { family: true, shape: true };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    act(() => result.current.toggleSection('family'));
    const stored = JSON.parse(localStorage.getItem('test') ?? '{}');
    expect(stored.family).toBe(false);
  });

  it('recovers invalid localStorage as defaults', () => {
    localStorage.setItem('test', 'not-json');
    const defaults = { family: true, shape: true };
    const { result } = renderHook(() => usePanelSections('test', defaults));
    expect(result.current.sections).toEqual(defaults);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/hooks/usePanelSections.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```ts
// src/hooks/usePanelSections.ts
import { useCallback, useState } from 'react';

export interface SectionState {
  [key: string]: boolean;
}

function loadState(key: string, defaults: SectionState): SectionState {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return defaults;
    const merged: SectionState = {};
    for (const k of Object.keys(defaults)) {
      merged[k] = typeof (parsed as SectionState)[k] === 'boolean'
        ? (parsed as SectionState)[k]
        : defaults[k];
    }
    return merged;
  } catch {
    return defaults;
  }
}

function saveState(key: string, state: SectionState) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage errors (e.g. private mode).
  }
}

export function usePanelSections(storageKey: string, defaults: SectionState) {
  const [sections, setSections] = useState(() => loadState(storageKey, defaults));

  const update = useCallback((next: SectionState) => {
    setSections(next);
    saveState(storageKey, next);
  }, [storageKey]);

  const toggleSection = useCallback((key: string) => {
    setSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveState(storageKey, next);
      return next;
    });
  }, [storageKey]);

  const expandSection = useCallback((key: string) => {
    setSections((prev) => {
      const next = { ...prev, [key]: true };
      saveState(storageKey, next);
      return next;
    });
  }, [storageKey]);

  const collapseSection = useCallback((key: string) => {
    setSections((prev) => {
      const next = { ...prev, [key]: false };
      saveState(storageKey, next);
      return next;
    });
  }, [storageKey]);

  return { sections, toggleSection, expandSection, collapseSection };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/hooks/usePanelSections.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/hooks/usePanelSections.ts frontend/src/hooks/usePanelSections.test.ts
rtk git commit -m "feat: add usePanelSections hook for collapsible panel state
新增 usePanelSections hook 管理可折叠面板状态"
```

---

### Task 3: switchFamily 工具函数

**Files:**
- Create: `src/lib/switchFamily.ts`
- Create: `src/lib/switchFamily.test.ts`

**Interfaces:**
- Consumes: `prev: CliffordParams`, `family: CliffordParams['family']`
- Produces: `CliffordParams` with preserved common render/color fields

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/switchFamily.test.ts
import { describe, it, expect } from 'vitest';
import { switchFamily } from './switchFamily';
import { DEFAULT_PARAMS } from './paramBridge';
import type { CliffordParams } from './types';

describe('switchFamily', () => {
  it('preserves common render and color fields', () => {
    const custom: CliffordParams = {
      ...DEFAULT_PARAMS,
      render: { ...DEFAULT_PARAMS.render, zoom: 1.5, offsetX: 0.2, gamma: 1.2 },
      color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
    };
    const next = switchFamily(custom, 'lsystem');
    expect(next.render.zoom).toBe(1.5);
    expect(next.render.offsetX).toBe(0.2);
    expect(next.render.gamma).toBe(1.2);
    expect(next.render.exposure).toBe(custom.render.exposure);
    expect(next.color.palette).toBe('viridis');
  });

  it('resets family-specific fields', () => {
    const next = switchFamily(DEFAULT_PARAMS, 'lsystem');
    expect(next.family).toBe('lsystem');
    expect('axiom' in next).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/lib/switchFamily.test.ts`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/switchFamily.ts
import { getDefaultParams } from './paramBridge';
import type { CliffordParams } from './types';

export function switchFamily(
  prev: CliffordParams,
  family: CliffordParams['family']
): CliffordParams {
  const defaults = getDefaultParams(family);
  return {
    ...defaults,
    render: {
      ...defaults.render,
      zoom: prev.render.zoom,
      offsetX: prev.render.offsetX,
      offsetY: prev.render.offsetY,
      gamma: prev.render.gamma,
      exposure: prev.render.exposure,
    },
    color: prev.color,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/lib/switchFamily.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/lib/switchFamily.ts frontend/src/lib/switchFamily.test.ts
rtk git commit -m "feat: add switchFamily helper preserving common params
新增 switchFamily 工具函数，切换家族时保留通用参数"
```

---

### Task 4: ViewParamsPanel 组件

**Files:**
- Create: `src/components/panels/ViewParamsPanel.tsx`
- Create: `src/components/panels/ViewParamsPanel.test.tsx`

**Interfaces:**
- Consumes: `params: CliffordParams`, `onChange: (path: string, value: unknown) => void`
- Produces: Rendered view parameter controls

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/panels/ViewParamsPanel.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ViewParamsPanel } from './ViewParamsPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

describe('ViewParamsPanel', () => {
  it('renders zoom and offset controls', () => {
    render(
      <ViewParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByText('缩放')).toBeInTheDocument();
    expect(screen.getByText('水平偏移')).toBeInTheDocument();
    expect(screen.getByText('垂直偏移')).toBeInTheDocument();
  });

  it('renders splat mode for attractors', () => {
    render(
      <ViewParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByLabelText('分布模式')).toBeInTheDocument();
  });

  it('calls onChange when zoom changes', () => {
    const onChange = vi.fn();
    render(
      <ViewParamsPanel params={DEFAULT_PARAMS} onChange={onChange} />
    );
    const zoomInput = screen.getAllByRole('slider').find((el) =>
      el.id.includes('缩放')
    ) as HTMLInputElement;
    fireEvent.change(zoomInput, { target: { value: '2' } });
    expect(onChange).toHaveBeenCalledWith('render.zoom', 2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/ViewParamsPanel.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/panels/ViewParamsPanel.tsx
import { NumberSlider } from '../ui/NumberSlider';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import { isLSystemParams, type CliffordParams, type RenderSettings } from '../../lib/types';

interface ViewParamsPanelProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
}

const SPLAT_MODES: { value: RenderSettings['splatMode']; label: string }[] = [
  { value: 'gaussian', label: '高斯柔化' },
  { value: 'binning', label: '硬分箱' },
];

export function ViewParamsPanel({ params, onChange }: ViewParamsPanelProps) {
  const render = params.render;
  const defaultRender = DEFAULT_PARAMS.render;
  const isLSystem = isLSystemParams(params);

  return (
    <div className="view-params-panel">
      <NumberSlider
        label="缩放"
        value={render.zoom}
        defaultValue={defaultRender.zoom}
        min={0.1}
        max={5}
        step={0.01}
        onChange={(value) => onChange('render.zoom', value)}
      />
      <NumberSlider
        label="水平偏移"
        value={render.offsetX}
        defaultValue={defaultRender.offsetX}
        min={-2}
        max={2}
        step={0.01}
        onChange={(value) => onChange('render.offsetX', value)}
      />
      <NumberSlider
        label="垂直偏移"
        value={render.offsetY}
        defaultValue={defaultRender.offsetY}
        min={-2}
        max={2}
        step={0.01}
        onChange={(value) => onChange('render.offsetY', value)}
      />
      <NumberSlider
        label="伽马值"
        value={render.gamma}
        defaultValue={defaultRender.gamma}
        min={0.1}
        max={3}
        step={0.01}
        onChange={(value) => onChange('render.gamma', value)}
      />
      <NumberSlider
        label="曝光度"
        value={render.exposure}
        defaultValue={defaultRender.exposure}
        min={0.1}
        max={10}
        step={0.01}
        onChange={(value) => onChange('render.exposure', value)}
      />
      {!isLSystem && (
        <div
          className="select-control"
          onDoubleClick={() =>
            onChange('render.splatMode', defaultRender.splatMode)
          }
        >
          <label htmlFor="splat-mode">分布模式</label>
          <select
            id="splat-mode"
            value={render.splatMode}
            onChange={(event) =>
              onChange('render.splatMode', event.target.value as RenderSettings['splatMode'])
            }
          >
            {SPLAT_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/ViewParamsPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/ViewParamsPanel.tsx frontend/src/components/panels/ViewParamsPanel.test.tsx
rtk git commit -m "feat: add ViewParamsPanel component
新增视图参数面板组件"
```

---

### Task 5: ColorParamsPanel 组件

**Files:**
- Create: `src/components/panels/ColorParamsPanel.tsx`
- Create: `src/components/panels/ColorParamsPanel.test.tsx`

**Interfaces:**
- Consumes: `params: CliffordParams`, `onChange: (path: string, value: unknown) => void`
- Produces: Rendered color parameter controls

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/panels/ColorParamsPanel.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ColorParamsPanel } from './ColorParamsPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

describe('ColorParamsPanel', () => {
  it('renders color controls', () => {
    render(
      <ColorParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByLabelText('调色板')).toBeInTheDocument();
    expect(screen.getByLabelText('混合模式')).toBeInTheDocument();
    expect(screen.getByLabelText('背景色')).toBeInTheDocument();
    expect(screen.getByLabelText('粒子色')).toBeInTheDocument();
  });

  it('calls onChange when palette changes', () => {
    const onChange = vi.fn();
    render(
      <ColorParamsPanel params={DEFAULT_PARAMS} onChange={onChange} />
    );
    fireEvent.change(screen.getByLabelText('调色板'), { target: { value: 'viridis' } });
    expect(onChange).toHaveBeenCalledWith('color.palette', 'viridis');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/ColorParamsPanel.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/panels/ColorParamsPanel.tsx
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import type { CliffordParams } from '../../lib/types';

interface ColorParamsPanelProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
}

const PALETTES: CliffordParams['color']['palette'][] = [
  'inferno',
  'plasma',
  'viridis',
  'magma',
  'custom',
];

const BLEND_MODES: { value: CliffordParams['color']['blendMode']; label: string }[] = [
  { value: 'normal', label: '正常' },
  { value: 'multiply', label: '正片叠底' },
  { value: 'screen', label: '滤色' },
  { value: 'lighten', label: '加亮' },
  { value: 'darken', label: '加暗' },
  { value: 'invert', label: '反相' },
];

function rgbToHex(rgb: [number, number, number]): string {
  const toHex = (n: number) =>
    Math.round(Math.max(0, Math.min(1, n)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    isNaN(r) ? 0 : r / 255,
    isNaN(g) ? 0 : g / 255,
    isNaN(b) ? 0 : b / 255,
  ];
}

export function ColorParamsPanel({ params, onChange }: ColorParamsPanelProps) {
  const { color } = params;
  const defaultColor = DEFAULT_PARAMS.color;

  return (
    <div className="color-params-panel">
      <div
        className="select-control"
        onDoubleClick={() => onChange('color.palette', defaultColor.palette)}
      >
        <label htmlFor="palette">调色板</label>
        <select
          id="palette"
          value={color.palette}
          onChange={(event) => onChange('color.palette', event.target.value)}
        >
          {PALETTES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>
      <div
        className="select-control"
        onDoubleClick={() => onChange('color.blendMode', defaultColor.blendMode)}
      >
        <label htmlFor="blend-mode">混合模式</label>
        <select
          id="blend-mode"
          value={color.blendMode}
          onChange={(event) =>
            onChange('color.blendMode', event.target.value as CliffordParams['color']['blendMode'])
          }
        >
          {BLEND_MODES.map((mode) => (
            <option key={mode.value} value={mode.value}>
              {mode.label}
            </option>
          ))}
        </select>
      </div>
      <div
        className="color-control"
        onDoubleClick={() => onChange('color.background', defaultColor.background)}
      >
        <label htmlFor="background">背景色</label>
        <input
          id="background"
          type="color"
          value={rgbToHex(color.background)}
          onChange={(event) => onChange('color.background', hexToRgb(event.target.value))}
        />
      </div>
      <div
        className="color-control"
        onDoubleClick={() => onChange('color.foreground', defaultColor.foreground)}
      >
        <label htmlFor="foreground">粒子色</label>
        <input
          id="foreground"
          type="color"
          value={rgbToHex(color.foreground)}
          onChange={(event) => onChange('color.foreground', hexToRgb(event.target.value))}
        />
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/ColorParamsPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/ColorParamsPanel.tsx frontend/src/components/panels/ColorParamsPanel.test.tsx
rtk git commit -m "feat: add ColorParamsPanel component
新增色彩参数面板组件"
```

---

### Task 6: AttractorShapeEditor 组件

**Files:**
- Create: `src/components/panels/AttractorShapeEditor.tsx`
- Create: `src/components/panels/AttractorShapeEditor.test.tsx`

**Interfaces:**
- Consumes: `params: AttractorParams`, `onChange: (path: string, value: unknown) => void`
- Produces: Density/chaos sliders + equation parameter sliders

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/panels/AttractorShapeEditor.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AttractorShapeEditor } from './AttractorShapeEditor';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import type { CliffordSpecific } from '../../lib/types';

describe('AttractorShapeEditor', () => {
  it('renders density, chaos and equation sliders', () => {
    render(
      <AttractorShapeEditor params={DEFAULT_PARAMS as CliffordSpecific} onChange={vi.fn()} />
    );
    expect(screen.getByText('粒子密度')).toBeInTheDocument();
    expect(screen.getByText('混沌微扰')).toBeInTheDocument();
    expect(screen.getByText('a')).toBeInTheDocument();
  });

  it('calls onChange when equation a changes', () => {
    const onChange = vi.fn();
    render(
      <AttractorShapeEditor params={DEFAULT_PARAMS as CliffordSpecific} onChange={onChange} />
    );
    const aInput = screen.getByLabelText('a');
    fireEvent.change(aInput, { target: { value: '1.5' } });
    expect(onChange).toHaveBeenCalledWith('equations.a', 1.5);
  });

  it('calls onChange with mapped density value', () => {
    const onChange = vi.fn();
    render(
      <AttractorShapeEditor params={DEFAULT_PARAMS as CliffordSpecific} onChange={onChange} />
    );
    const densityInput = screen.getByLabelText('粒子密度');
    fireEvent.change(densityInput, { target: { value: '50' } });
    expect(onChange).toHaveBeenCalledWith('preview.density', expect.closeTo(5.05, 2));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/AttractorShapeEditor.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/panels/AttractorShapeEditor.tsx
import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
import { PARAM_HINTS } from '../../lib/paramHints';
import {
  getDefaultParams,
  paramsToSliderValues,
  sliderToParam,
  SENSORY_MAPPINGS,
} from '../../lib/paramBridge';
import type { AttractorFamily, AttractorParams } from '../../lib/types';

interface AttractorShapeEditorProps {
  params: AttractorParams;
  onChange: (path: string, value: unknown) => void;
}

const EQUATION_CONFIGS: Record<
  AttractorFamily,
  Record<
    'a' | 'b' | 'c' | 'd',
    { label: string; min: number; max: number; step: number; disabled?: boolean }
  >
> = {
  clifford: {
    a: { label: 'a', min: -3, max: 3, step: 0.01 },
    b: { label: 'b', min: -3, max: 3, step: 0.01 },
    c: { label: 'c', min: -3, max: 3, step: 0.01 },
    d: { label: 'd', min: -3, max: 3, step: 0.01 },
  },
  dejong: {
    a: { label: 'a', min: -3, max: 3, step: 0.01 },
    b: { label: 'b', min: -3, max: 3, step: 0.01 },
    c: { label: 'c', min: -3, max: 3, step: 0.01 },
    d: { label: 'd', min: -3, max: 3, step: 0.01 },
  },
  svensson: {
    a: { label: 'a', min: -3, max: 3, step: 0.01 },
    b: { label: 'b', min: -3, max: 3, step: 0.01 },
    c: { label: 'c', min: -3, max: 3, step: 0.01 },
    d: { label: 'd', min: -3, max: 3, step: 0.01 },
  },
  gumowskimira: {
    a: { label: 'a (分歧)', min: -1, max: 1, step: 0.01 },
    b: { label: 'b (耗散)', min: 0.1, max: 1.5, step: 0.01 },
    c: { label: 'c (形变)', min: -1.5, max: 1.5, step: 0.01 },
    d: { label: 'd (收敛度)', min: 0.1, max: 2, step: 0.01 },
  },
  hopalong: {
    a: { label: 'a (星系扰动)', min: 0.1, max: 5.0, step: 0.01 },
    b: { label: 'b (收敛阻尼)', min: 0.1, max: 3.0, step: 0.01 },
    c: { label: 'c (对称相移)', min: -5, max: 5, step: 0.01 },
    d: { label: 'd (未使用)', min: -3, max: 3, step: 0.01, disabled: true },
  },
  ikeda: {
    a: { label: 'a (初始相位)', min: 0.0, max: 2.0, step: 0.01 },
    b: { label: 'b (弯曲变形)', min: 1.0, max: 15.0, step: 0.1 },
    c: { label: 'c (相移保护)', min: 0.1, max: 3.0, step: 0.01 },
    d: { label: 'd (衰减因子)', min: 0.5, max: 0.99, step: 0.01 },
  },
};

export function AttractorShapeEditor({ params, onChange }: AttractorShapeEditorProps) {
  const sliderValues = paramsToSliderValues(params);
  const defaultParams = getDefaultParams(params.family) as AttractorParams;
  const equationConfigs = EQUATION_CONFIGS[params.family];
  const familyHints = PARAM_HINTS[params.family];

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    onChange(mapping.paramPath, sliderToParam(mapping, value));
  };

  return (
    <div className="attractor-shape-editor">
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
      <NumberSlider
        label={equationConfigs.a.label}
        value={params.equations.a}
        defaultValue={defaultParams.equations.a}
        min={equationConfigs.a.min}
        max={equationConfigs.a.max}
        step={equationConfigs.a.step}
        disabled={equationConfigs.a.disabled}
        hint={familyHints.a}
        onChange={(value) => onChange('equations.a', value)}
      />
      <NumberSlider
        label={equationConfigs.b.label}
        value={params.equations.b}
        defaultValue={defaultParams.equations.b}
        min={equationConfigs.b.min}
        max={equationConfigs.b.max}
        step={equationConfigs.b.step}
        disabled={equationConfigs.b.disabled}
        hint={familyHints.b}
        onChange={(value) => onChange('equations.b', value)}
      />
      <NumberSlider
        label={equationConfigs.c.label}
        value={params.equations.c}
        defaultValue={defaultParams.equations.c}
        min={equationConfigs.c.min}
        max={equationConfigs.c.max}
        step={equationConfigs.c.step}
        disabled={equationConfigs.c.disabled}
        hint={familyHints.c}
        onChange={(value) => onChange('equations.c', value)}
      />
      <NumberSlider
        label={equationConfigs.d.label}
        value={params.equations.d}
        defaultValue={defaultParams.equations.d}
        min={equationConfigs.d.min}
        max={equationConfigs.d.max}
        step={equationConfigs.d.step}
        disabled={equationConfigs.d.disabled}
        hint={familyHints.d}
        onChange={(value) => onChange('equations.d', value)}
      />
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/AttractorShapeEditor.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/AttractorShapeEditor.tsx frontend/src/components/panels/AttractorShapeEditor.test.tsx
rtk git commit -m "feat: add AttractorShapeEditor component
新增吸引子形态参数编辑器组件"
```

---

### Task 7: IFSShapeEditor 组件

**Files:**
- Create: `src/components/panels/IFSShapeEditor.tsx`
- Create: `src/components/panels/IFSShapeEditor.test.tsx`

**Interfaces:**
- Consumes: `params: IFSSpecific`, `onChange: (path: string, value: unknown) => void`
- Produces: Density/chaos sliders + collapsible transform cards

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/panels/IFSShapeEditor.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { IFSShapeEditor } from './IFSShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { IFSSpecific } from '../../lib/types';

describe('IFSShapeEditor', () => {
  const params = getDefaultParams('ifs') as IFSSpecific;

  it('renders density, chaos and transform summary', () => {
    render(
      <IFSShapeEditor params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText('粒子密度')).toBeInTheDocument();
    expect(screen.getByText('混沌微扰')).toBeInTheDocument();
    expect(screen.getByText(/个变换/)).toBeInTheDocument();
  });

  it('calls onChange when a transform field changes', () => {
    const onChange = vi.fn();
    render(
      <IFSShapeEditor params={params} onChange={onChange} />
    );
    const probInput = screen.getByLabelText(/prob 权重/);
    fireEvent.change(probInput, { target: { value: '0.5' } });
    expect(onChange).toHaveBeenCalledWith('transforms', expect.any(Array));
  });

  it('calls onChange with mapped density value', () => {
    const onChange = vi.fn();
    render(
      <IFSShapeEditor params={params} onChange={onChange} />
    );
    const densityInput = screen.getByLabelText('粒子密度');
    fireEvent.change(densityInput, { target: { value: '50' } });
    expect(onChange).toHaveBeenCalledWith('preview.density', expect.closeTo(5.05, 2));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/IFSShapeEditor.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Copy the existing `IFSEditor.tsx` logic, add density/chaos sliders at the top, and make only the first transform card expanded by default.

```tsx
// src/components/panels/IFSShapeEditor.tsx
import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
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

const FIELD_CONFIG: { key: keyof IFSTransform; label: string; min: number; max: number; step: number }[] = [
  { key: 'a', label: 'a 水平缩放', min: -2, max: 2, step: 0.01 },
  { key: 'b', label: 'b 垂直斜切', min: -2, max: 2, step: 0.01 },
  { key: 'c', label: 'c 水平斜切', min: -2, max: 2, step: 0.01 },
  { key: 'd', label: 'd 垂直缩放', min: -2, max: 2, step: 0.01 },
  { key: 'e', label: 'e 水平平移', min: -2, max: 2, step: 0.01 },
  { key: 'f', label: 'f 垂直平移', min: -2, max: 2, step: 0.01 },
  { key: 'prob', label: 'prob 权重', min: 0, max: 1, step: 0.01 },
];

const MAX_TRANSFORMS = 6;

export function IFSShapeEditor({ params, onChange }: IFSShapeEditorProps) {
  const { transforms } = params;
  const probSum = transforms.reduce((acc, t) => acc + t.prob, 0);
  const sliderValues = paramsToSliderValues(params);
  const defaultParams = getDefaultParams('ifs') as IFSSpecific;

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    const next = applySliderChange(params, mapping, value);
    onChange('', next);
  };

  const updateTransform = (index: number, key: keyof IFSTransform, value: number) => {
    const next = transforms.map((t, i) => (i === index ? { ...t, [key]: value } : t));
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

      {Math.abs(probSum - 1) > 0.01 && (
        <p className="ifs-prob-warning">
          权重之和为 {probSum.toFixed(2)}（≠ 1），渲染时将自动归一化。
        </p>
      )}

      <p className="ifs-summary">{transforms.length} 个仿射变换</p>

      {transforms.map((t, index) => (
        <details key={index} className="ifs-transform-card" open={index === 0}>
          <summary>
            变换 {index + 1}
            <span className="ifs-prob-badge">
              {probSum > 0 ? ((t.prob / probSum) * 100).toFixed(0) : 0}%
            </span>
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
          {FIELD_CONFIG.map((field) => (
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

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/IFSShapeEditor.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/IFSShapeEditor.tsx frontend/src/components/panels/IFSShapeEditor.test.tsx
rtk git commit -m "feat: add IFSShapeEditor component with collapsible transforms
新增 IFS 形态参数编辑器组件，变换卡片默认可折叠"
```

---

### Task 8: LSystemShapeEditor 组件

**Files:**
- Create: `src/components/panels/LSystemShapeEditor.tsx`
- Create: `src/components/panels/LSystemShapeEditor.test.tsx`

**Interfaces:**
- Consumes: `params: LSystemSpecific`, `onChange: (path: string, value: unknown) => void`
- Produces: Geometry sliders + preview settings + collapsible rules

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/panels/LSystemShapeEditor.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LSystemShapeEditor } from './LSystemShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { LSystemSpecific } from '../../lib/types';

describe('LSystemShapeEditor', () => {
  const params = getDefaultParams('lsystem') as LSystemSpecific;

  it('renders geometry and preview controls', () => {
    render(
      <LSystemShapeEditor params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText('代数')).toBeInTheDocument();
    expect(screen.getByText('转角')).toBeInTheDocument();
    expect(screen.getByLabelText('重算时机')).toBeInTheDocument();
    expect(screen.getByLabelText('预览精度')).toBeInTheDocument();
  });

  it('calls onChange when iterations changes', () => {
    const onChange = vi.fn();
    render(
      <LSystemShapeEditor params={params} onChange={onChange} />
    );
    const input = screen.getByLabelText('代数');
    fireEvent.change(input, { target: { value: '4' } });
    expect(onChange).toHaveBeenCalledWith('iterations', 4);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/LSystemShapeEditor.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Merge existing `LSystemEditor.tsx` and `LSysPreviewSettings.tsx` logic, add collapsible rules drawer.

```tsx
// src/components/panels/LSystemShapeEditor.tsx
import { NumberSlider } from '../ui/NumberSlider';
import type { LSystemRule, LSystemSpecific } from '../../lib/types';

interface LSystemShapeEditorProps {
  params: LSystemSpecific;
  onChange: (path: string, value: unknown) => void;
}

const TRIGGER_OPTIONS = [
  { value: 'drag', label: '拖动时' },
  { value: 'release', label: '松手时' },
  { value: 'manual', label: '手动' },
] as const;

const QUALITY_OPTIONS = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
] as const;

export function LSystemShapeEditor({ params, onChange }: LSystemShapeEditorProps) {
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

  return (
    <div className="lsystem-shape-editor">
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
        <label htmlFor="lsys-quality">预览精度</label>
        <select
          id="lsys-quality"
          value={params.lSystemPreview.quality}
          onChange={(e) =>
            onChange('lSystemPreview', { ...params.lSystemPreview, quality: e.target.value })
          }
        >
          {QUALITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <details className="lsystem-rules-drawer">
        <summary>展开公理与重写规则</summary>
        <div className="lsystem-field">
          <label htmlFor="lsystem-axiom">公理 (Axiom)</label>
          <input
            id="lsystem-axiom"
            type="text"
            value={params.axiom}
            onChange={(e) => onChange('axiom', e.target.value)}
          />
        </div>

        <div className="lsystem-rules">
          <div className="lsystem-rules-header">
            <span>重写规则</span>
            <button type="button" className="lsystem-add-rule" onClick={addRule}>
              + 规则
            </button>
          </div>
          {params.rules.map((rule, index) => (
            <div key={index} className="lsystem-rule-row">
              <input
                className="lsystem-rule-symbol"
                type="text"
                maxLength={1}
                value={rule.symbol}
                onChange={(e) => updateRule(index, 'symbol', e.target.value)}
                aria-label={`规则 ${index + 1} 符号`}
              />
              <span className="lsystem-rule-arrow">→</span>
              <input
                className="lsystem-rule-replacement"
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
      </details>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/LSystemShapeEditor.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/LSystemShapeEditor.tsx frontend/src/components/panels/LSystemShapeEditor.test.tsx
rtk git commit -m "feat: add LSystemShapeEditor component with collapsible rules
新增 L-System 形态参数编辑器组件，规则表默认折叠"
```

---

### Task 9: ShapeParamsPanel 分发容器

**Files:**
- Create: `src/components/panels/ShapeParamsPanel.tsx`
- Create: `src/components/panels/ShapeParamsPanel.test.tsx`

**Interfaces:**
- Consumes: `params: CliffordParams`, `onChange: (path: string, value: unknown) => void`
- Produces: Dispatches to Attractor/IFS/L-System shape editor

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/panels/ShapeParamsPanel.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ShapeParamsPanel } from './ShapeParamsPanel';
import { DEFAULT_PARAMS, getDefaultParams } from '../../lib/paramBridge';
import type { CliffordParams } from '../../lib/types';

describe('ShapeParamsPanel', () => {
  it('renders attractor editor for clifford', () => {
    render(
      <ShapeParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByText('a')).toBeInTheDocument();
  });

  it('renders ifs editor for ifs', () => {
    const params = getDefaultParams('ifs') as CliffordParams;
    render(
      <ShapeParamsPanel params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText(/个变换/)).toBeInTheDocument();
  });

  it('renders lsystem editor for lsystem', () => {
    const params = getDefaultParams('lsystem') as CliffordParams;
    render(
      <ShapeParamsPanel params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText('代数')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/ShapeParamsPanel.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/panels/ShapeParamsPanel.tsx
import { AttractorShapeEditor } from './AttractorShapeEditor';
import { IFSShapeEditor } from './IFSShapeEditor';
import { LSystemShapeEditor } from './LSystemShapeEditor';
import {
  isAttractorParams,
  isIFSParams,
  isLSystemParams,
  type CliffordParams,
} from '../../lib/types';

interface ShapeParamsPanelProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
}

export function ShapeParamsPanel({ params, onChange }: ShapeParamsPanelProps) {
  if (isAttractorParams(params)) {
    return <AttractorShapeEditor params={params} onChange={onChange} />;
  }
  if (isIFSParams(params)) {
    return <IFSShapeEditor params={params} onChange={onChange} />;
  }
  if (isLSystemParams(params)) {
    return <LSystemShapeEditor params={params} onChange={onChange} />;
  }
  return null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/ShapeParamsPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/ShapeParamsPanel.tsx frontend/src/components/panels/ShapeParamsPanel.test.tsx
rtk git commit -m "feat: add ShapeParamsPanel dispatcher
新增形态参数分发容器组件"
```

---

### Task 10: FamilySelector 组件

**Files:**
- Create: `src/components/panels/FamilySelector.tsx`
- Create: `src/components/panels/FamilySelector.test.tsx`

**Interfaces:**
- Consumes: `family: CliffordParams['family']`, `onFamilyChange: (family: CliffordParams['family']) => void`, `onUndo`, `onRedo`, `onRandomize`, `canUndo`, `canRedo`
- Produces: Family selector + action toolbar

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/panels/FamilySelector.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FamilySelector } from './FamilySelector';
import type { CliffordParams } from '../../lib/types';

describe('FamilySelector', () => {
  const defaultProps = {
    family: 'clifford' as CliffordParams['family'],
    onFamilyChange: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onRandomize: vi.fn(),
    canUndo: true,
    canRedo: false,
  };

  it('renders family select and action buttons', () => {
    render(<FamilySelector {...defaultProps} />);
    expect(screen.getByLabelText('算法家族')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '撤销' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重做' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '随机生成' })).toBeInTheDocument();
  });

  it('calls onFamilyChange when selection changes', () => {
    render(<FamilySelector {...defaultProps} />);
    fireEvent.change(screen.getByLabelText('算法家族'), { target: { value: 'lsystem' } });
    expect(defaultProps.onFamilyChange).toHaveBeenCalledWith('lsystem');
  });

  it('calls onUndo when undo clicked', () => {
    render(<FamilySelector {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: '撤销' }));
    expect(defaultProps.onUndo).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/FamilySelector.test.tsx`
Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```tsx
// src/components/panels/FamilySelector.tsx
import type { CliffordParams } from '../../lib/types';

interface FamilySelectorProps {
  family: CliffordParams['family'];
  onFamilyChange: (family: CliffordParams['family']) => void;
  onUndo: () => void;
  onRedo: () => void;
  onRandomize: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

const FAMILIES: { value: CliffordParams['family']; label: string }[] = [
  { value: 'clifford', label: 'Clifford 吸引子' },
  { value: 'dejong', label: 'Peter de Jong 吸引子' },
  { value: 'svensson', label: 'Svensson 吸引子' },
  { value: 'gumowskimira', label: 'Gumowski-Mira 吸引子' },
  { value: 'hopalong', label: 'Hopalong 吸引子' },
  { value: 'ikeda', label: 'Ikeda 吸引子' },
  { value: 'ifs', label: 'IFS 迭代函数系统' },
  { value: 'lsystem', label: 'L-System 林氏系统' },
];

export function FamilySelector({
  family,
  onFamilyChange,
  onUndo,
  onRedo,
  onRandomize,
  canUndo,
  canRedo,
}: FamilySelectorProps) {
  return (
    <div className="family-selector">
      <label htmlFor="attractor-family">算法家族</label>
      <select
        id="attractor-family"
        value={family}
        onChange={(event) =>
          onFamilyChange(event.target.value as CliffordParams['family'])
        }
      >
        {FAMILIES.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </select>
      <div className="family-actions">
        <button type="button" onClick={onUndo} disabled={!canUndo} title="撤销">
          撤销
        </button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title="重做">
          重做
        </button>
        <button type="button" onClick={onRandomize}>
          随机生成
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/FamilySelector.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/FamilySelector.tsx frontend/src/components/panels/FamilySelector.test.tsx
rtk git commit -m "feat: add FamilySelector with undo/redo/randomize toolbar
新增家族选择器组件，集成撤销重做随机生成工具栏"
```

---

### Task 11: GeneEditor 简化

**Files:**
- Modify: `src/components/ui/GeneEditor.tsx`
- Create: `src/components/ui/GeneEditor.test.tsx`

**Interfaces:**
- Unchanged: `params: CliffordParams`, `onChange: (params: CliffordParams) => void`
- Produces: JSON editor only

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/GeneEditor.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GeneEditor } from './GeneEditor';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

describe('GeneEditor', () => {
  it('renders JSON textarea', () => {
    render(<GeneEditor params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByLabelText('基因编辑器')).toBeInTheDocument();
  });

  it('calls onChange with parsed JSON on blur', () => {
    const onChange = vi.fn();
    render(<GeneEditor params={DEFAULT_PARAMS} onChange={onChange} />);
    const textarea = screen.getByLabelText('基因编辑器');
    fireEvent.change(textarea, { target: { value: '{"family":"lsystem"}' } });
    fireEvent.blur(textarea);
    expect(onChange).toHaveBeenCalledWith({ family: 'lsystem' });
  });

  it('shows error for invalid JSON', () => {
    render(<GeneEditor params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    const textarea = screen.getByLabelText('基因编辑器');
    fireEvent.change(textarea, { target: { value: 'not-json' } });
    fireEvent.blur(textarea);
    expect(screen.getByText(/Unexpected token/)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/ui/GeneEditor.test.tsx`
Expected: FAIL (file not found)

- [ ] **Step 3: Verify existing implementation already satisfies**

The existing `GeneEditor.tsx` already only renders a JSON textarea. No code changes needed unless styling adjustments are required. If tests pass, skip to commit.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/ui/GeneEditor.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/ui/GeneEditor.test.tsx
rtk git commit -m "test: add GeneEditor tests
新增 GeneEditor 组件测试"
```

---

### Task 12: Refactor LeftPanel

**Files:**
- Modify: `src/components/panels/LeftPanel.tsx`
- Modify or create: `src/components/panels/LeftPanel.test.tsx`

**Interfaces:**
- Consumes: All components created in Tasks 1-11, `useParamHistory`, `switchFamily`
- Produces: Composed left panel with collapsible sections

- [ ] **Step 1: Write the integration test**

```tsx
// src/components/panels/LeftPanel.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LeftPanel } from './LeftPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

describe('LeftPanel', () => {
  it('renders all section titles', () => {
    render(<LeftPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByText('算法家族与快捷操作')).toBeInTheDocument();
    expect(screen.getByText('形态参数')).toBeInTheDocument();
    expect(screen.getByText('视图参数')).toBeInTheDocument();
    expect(screen.getByText('色彩参数')).toBeInTheDocument();
    expect(screen.getByText('基因编辑器')).toBeInTheDocument();
  });

  it('toggles section visibility', () => {
    render(<LeftPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    const shapeHeader = screen.getByRole('button', { name: /形态参数/ });
    fireEvent.click(shapeHeader);
    // Verify content hidden via data attribute or CSS class assertion
    expect(shapeHeader).toHaveAttribute('aria-expanded', 'false');
  });

  it('switches family while preserving common params', () => {
    const onChange = vi.fn();
    const params = { ...DEFAULT_PARAMS, render: { ...DEFAULT_PARAMS.render, zoom: 1.5 } };
    render(<LeftPanel params={params} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('算法家族'), { target: { value: 'lsystem' } });
    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls[0][0];
    expect(next.family).toBe('lsystem');
    expect(next.render.zoom).toBe(1.5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && pnpm test --run src/components/panels/LeftPanel.test.tsx`
Expected: FAIL

- [ ] **Step 3: Implement LeftPanel composition**

```tsx
// src/components/panels/LeftPanel.tsx
import { useEffect, useRef } from 'react';
import { useParamHistory } from '../../hooks/useParamHistory';
import { usePanelSections } from '../../hooks/usePanelSections';
import { CollapsibleSection } from '../ui/CollapsibleSection';
import { GeneEditor } from '../ui/GeneEditor';
import { FamilySelector } from './FamilySelector';
import { ShapeParamsPanel } from './ShapeParamsPanel';
import { ViewParamsPanel } from './ViewParamsPanel';
import { ColorParamsPanel } from './ColorParamsPanel';
import { setParamValue } from '../../lib/paramBridge';
import { switchFamily } from '../../lib/switchFamily';
import type { CliffordParams } from '../../lib/types';

interface LeftPanelProps {
  params: CliffordParams;
  onChange: (params: CliffordParams) => void;
}

const SECTIONS_KEY = 'auto_fractal:left_panel_sections';
const DEFAULT_SECTIONS = {
  family: true,
  shape: true,
  view: true,
  color: true,
  gene: false,
};

export function LeftPanel({ params, onChange }: LeftPanelProps) {
  const paramsRef = useRef(params);
  const { sections, toggleSection } = usePanelSections(SECTIONS_KEY, DEFAULT_SECTIONS);
  const {
    push: commitChange,
    undo: handleUndo,
    redo: handleRedo,
    canUndo,
    canRedo,
  } = useParamHistory(params, onChange);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('#gene-editor'))
      ) {
        return;
      }
      if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        event.shiftKey ? handleRedo() : handleUndo();
      } else if (event.key === 'y' || event.key === 'Y') {
        event.preventDefault();
        handleRedo();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  const updateParam = <T, >(path: string, value: T) => {
    commitChange(setParamValue(paramsRef.current, path, value));
  };

  const handleFamilyChange = (family: CliffordParams['family']) => {
    commitChange(switchFamily(paramsRef.current, family));
  };

  const handleRandomize = () => {
    // randomizeParams currently only handles attractors; for other families it returns identity.
    // Future: extend randomizeParams or guard by family.
    commitChange(randomizeParams(paramsRef.current));
  };

  return (
    <div className="left-panel">
      <CollapsibleSection
        title="算法家族与快捷操作"
        expanded={sections.family}
        onToggle={() => toggleSection('family')}
      >
        <FamilySelector
          family={params.family}
          onFamilyChange={handleFamilyChange}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onRandomize={handleRandomize}
          canUndo={canUndo}
          canRedo={canRedo}
        />
      </CollapsibleSection>

      <CollapsibleSection
        title="形态参数"
        expanded={sections.shape}
        onToggle={() => toggleSection('shape')}
      >
        <ShapeParamsPanel params={params} onChange={updateParam} />
      </CollapsibleSection>

      <CollapsibleSection
        title="视图参数"
        expanded={sections.view}
        onToggle={() => toggleSection('view')}
      >
        <ViewParamsPanel params={params} onChange={updateParam} />
      </CollapsibleSection>

      <CollapsibleSection
        title="色彩参数"
        expanded={sections.color}
        onToggle={() => toggleSection('color')}
      >
        <ColorParamsPanel params={params} onChange={updateParam} />
      </CollapsibleSection>

      <CollapsibleSection
        title="基因编辑器"
        expanded={sections.gene}
        onToggle={() => toggleSection('gene')}
      >
        <GeneEditor params={params} onChange={commitChange} />
      </CollapsibleSection>
    </div>
  );
}
```

> **Note:** Import `randomizeParams` in `LeftPanel.tsx`. If `randomizeParams` does not yet support non-attractor families, guard `handleRandomize` to only call it for attractor families, or implement no-op for others.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && pnpm test --run src/components/panels/LeftPanel.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
rtk git add frontend/src/components/panels/LeftPanel.tsx frontend/src/components/panels/LeftPanel.test.tsx
rtk git commit -m "refactor: compose LeftPanel from collapsible section components
重构左侧面板为可折叠区块组合结构"
```

---

### Task 13: Update paramBridge Sensory Mappings

**Files:**
- Modify: `src/lib/paramBridge.ts`
- Modify: `src/lib/paramBridge.test.ts`

**Interfaces:**
- Remove `zoom` from `SENSORY_MAPPINGS`; keep `density`, `chaos`, `gamma`, `exposure` for quick controls

- [ ] **Step 1: Modify paramBridge.ts**

Remove this entry from `SENSORY_MAPPINGS`:

```ts
{
  name: 'zoom',
  label: '缩放',
  min: 10,
  max: 200,
  step: 1,
  paramPath: 'render.zoom',
},
```

Remove the corresponding `TRANSFORMS` entry for `render.zoom`:

```ts
'render.zoom': {
  toParam: (v) => v / 100,
  toSlider: (v) => v * 100,
},
```

- [ ] **Step 2: Update paramBridge.test.ts**

Remove or update any tests that assume `zoom` is in `SENSORY_MAPPINGS`. The round-trip test iterates over `SENSORY_MAPPINGS`, so it will automatically exclude zoom.

- [ ] **Step 3: Run tests**

Run: `cd frontend && pnpm test --run src/lib/paramBridge.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
rtk git add frontend/src/lib/paramBridge.ts frontend/src/lib/paramBridge.test.ts
rtk git commit -m "refactor: remove duplicate zoom from sensory mappings
从感官映射中移除重复的 zoom 滑块"
```

---

### Task 14: Delete Deprecated Components

**Files:**
- Delete: `src/components/panels/IFSEditor.tsx`
- Delete: `src/components/panels/LSystemEditor.tsx`
- Delete: `src/components/panels/LSysPreviewSettings.tsx`

- [ ] **Step 1: Verify no remaining imports**

Run:
```bash
cd frontend && grep -r "IFSEditor\|LSystemEditor\|LSysPreviewSettings" src/ --include="*.ts" --include="*.tsx"
```
Expected: No results (after Task 12 refactor)

- [ ] **Step 2: Delete files**

```bash
rm frontend/src/components/panels/IFSEditor.tsx
rm frontend/src/components/panels/LSystemEditor.tsx
rm frontend/src/components/panels/LSysPreviewSettings.tsx
```

- [ ] **Step 3: Run full test suite**

Run: `cd frontend && pnpm test --run`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
rtk git add -A frontend/src/components/panels/
rtk git commit -m "refactor: remove deprecated editor components
删除已弃用的 IFSEditor、LSystemEditor、LSysPreviewSettings 组件"
```

---

### Task 15: Final Verification

- [ ] **Step 1: Run full frontend test suite**

Run: `cd frontend && rtk pnpm test --run`
Expected: All tests pass

- [ ] **Step 2: Run type check and build**

Run: `cd frontend && rtk pnpm build`
Expected: Build succeeds

- [ ] **Step 3: Manual smoke test**

Run: `cd frontend && rtk pnpm dev` and `cd backend && rtk uv run uvicorn main:app --reload --port 8000`
Verify:
- All 5 sections render in order
- Clicking section headers toggles visibility
- `localStorage` key `auto_fractal:left_panel_sections` persists state
- Switching family preserves zoom/color
- IFS transform cards default to first expanded
- L-System rules drawer defaults to collapsed

- [ ] **Step 4: Commit any final fixes**

If any fixes were needed, commit them individually with conventional commit messages.

---

## Self-Review

### Spec Coverage

| Spec Section | Implementing Task |
|--------------|-------------------|
| 5 个固定区块 | Task 12 |
| 形态参数按家族分发 | Tasks 6, 7, 8, 9 |
| 所有区块可折叠 | Tasks 1, 2, 12 |
| 撤销/重做/随机生成常驻 | Tasks 10, 12 |
| 基因编辑器默认折叠 | Tasks 2, 11, 12 |
| 家族切换保留通用参数 | Tasks 3, 12 |
| 原技术参数区块取消 | Tasks 4, 6, 7, 13 |
| 组件解耦 | Tasks 6-12 |
| 折叠状态持久化 | Task 2 |

### Placeholder Scan

No TBD/TODO/fill-in-details placeholders. Each task contains concrete code, commands, and expected outputs.

### Type Consistency

- `onChange: (path: string, value: unknown) => void` is used consistently across panel sub-components.
- Sensory sliders use `sliderToParam` to map slider values to parameter values and call `onChange(mapping.paramPath, value)`, keeping the API uniform.

### Known Edge Cases

- `randomizeParams` may not support IFS/L-System yet. Task 12's `handleRandomize` should guard by family or extend `randomizeParams`.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-06-29-left-panel-redesign.md`.

**Two execution options:**

1. **Subagent-Driven (recommended)** - Dispatch a fresh subagent per task, review between tasks, fast iteration
2. **Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach?
