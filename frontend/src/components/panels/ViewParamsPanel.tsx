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
      {!isLSystemParams(params) && (
        <div
          className="select-control"
          onDoubleClick={() =>
            onChange('render.splatMode', defaultRender.splatMode)
          }
        >
          <label htmlFor="splat-mode">分布模式</label>
          <select
            id="splat-mode"
            value={params.render.splatMode}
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
