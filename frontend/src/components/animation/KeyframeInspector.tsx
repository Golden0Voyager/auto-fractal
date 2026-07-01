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
