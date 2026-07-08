import { NumberSlider } from '../ui/NumberSlider';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import { isLSystemParams, type CliffordParams, type View, type PreviewQuality } from '../../lib/types';

interface ViewParamsPanelProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
}

const SPLAT_MODES: { value: View['splatMode']; label: string }[] = [
  { value: 'gaussian', label: '高斯柔化' },
  { value: 'binning', label: '硬分箱' },
];

const QUALITY_OPTIONS: { value: PreviewQuality; label: string }[] = [
  { value: 'draft', label: '草稿' },
  { value: 'balanced', label: '平衡' },
  { value: 'refined', label: '精细' },
];

export function ViewParamsPanel({ params, onChange }: ViewParamsPanelProps) {
  const view = params.view;
  const defaultView = DEFAULT_PARAMS.view;
  const defaultPreview = DEFAULT_PARAMS.preview;

  return (
    <div className="view-params-panel">
      <NumberSlider
        label="缩放"
        value={view.zoom}
        defaultValue={defaultView.zoom}
        min={0.1}
        max={10}
        step={0.01}
        onChange={(value) => onChange('view.zoom', value)}
      />
      <NumberSlider
        label="水平偏移"
        value={view.offsetX}
        defaultValue={defaultView.offsetX}
        min={-2}
        max={2}
        step={0.01}
        onChange={(value) => onChange('view.offsetX', value)}
      />
      <NumberSlider
        label="垂直偏移"
        value={view.offsetY}
        defaultValue={defaultView.offsetY}
        min={-2}
        max={2}
        step={0.01}
        onChange={(value) => onChange('view.offsetY', value)}
      />
      <NumberSlider
        label="伽马值"
        value={view.gamma}
        defaultValue={defaultView.gamma}
        min={0.1}
        max={3}
        step={0.01}
        onChange={(value) => onChange('view.gamma', value)}
      />
      <NumberSlider
        label="曝光度"
        value={view.exposure}
        defaultValue={defaultView.exposure}
        min={0.1}
        max={10}
        step={0.01}
        onChange={(value) => onChange('view.exposure', value)}
      />
      {!isLSystemParams(params) && (
        <div
          className="select-control"
          onDoubleClick={() =>
            onChange('view.splatMode', defaultView.splatMode)
          }
        >
          <label htmlFor="splat-mode">分布模式</label>
          <select
            id="splat-mode"
            value={params.view.splatMode}
            onChange={(event) =>
              onChange('view.splatMode', event.target.value as View['splatMode'])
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
      <div
        className="select-control"
        onDoubleClick={() => onChange('preview.quality', defaultPreview.quality)}
      >
        <label htmlFor="preview-quality">预览质量</label>
        <select
          id="preview-quality"
          value={params.preview.quality}
          onChange={(event) => onChange('preview.quality', event.target.value as PreviewQuality)}
        >
          {QUALITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
