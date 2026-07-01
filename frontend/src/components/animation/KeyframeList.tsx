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
