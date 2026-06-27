import type { LSystemPreviewSettings } from '../../lib/types';

interface LSysPreviewSettingsProps {
  triggerMode: LSystemPreviewSettings['triggerMode'];
  quality: LSystemPreviewSettings['quality'];
  onChange: (key: 'triggerMode' | 'quality', value: string) => void;
}

const TRIGGER_OPTIONS: { value: LSystemPreviewSettings['triggerMode']; label: string }[] = [
  { value: 'drag', label: '拖动时' },
  { value: 'release', label: '松手时' },
  { value: 'manual', label: '手动' },
];

const QUALITY_OPTIONS: { value: LSystemPreviewSettings['quality']; label: string }[] = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
];

/** L-System 预览设置：重算时机 + 预览精度，用于防卡顿。 */
export function LSysPreviewSettings({ triggerMode, quality, onChange }: LSysPreviewSettingsProps) {
  return (
    <div className="lsys-preview-settings">
      <div className="lsys-preview-row">
        <label htmlFor="lsys-trigger">重算时机</label>
        <select
          id="lsys-trigger"
          value={triggerMode}
          onChange={(e) => onChange('triggerMode', e.target.value)}
        >
          {TRIGGER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <div className="lsys-preview-row">
        <label htmlFor="lsys-quality">预览精度</label>
        <select
          id="lsys-quality"
          value={quality}
          onChange={(e) => onChange('quality', e.target.value)}
        >
          {QUALITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
