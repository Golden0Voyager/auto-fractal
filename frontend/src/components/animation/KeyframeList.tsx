import type { EasingType, Keyframe } from '../../lib/types';

interface KeyframeListProps {
  keyframes: Keyframe[];
  onSelect: (index: number) => void;
  onDelete: (index: number) => void;
  onUpdateEasing: (index: number, easing: EasingType) => void;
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

export function KeyframeList({
  keyframes,
  onSelect,
  onDelete,
  onUpdateEasing,
}: KeyframeListProps) {
  return (
    <div className="keyframe-list" style={{ maxHeight: '12rem', overflow: 'auto' }}>
      {keyframes.map((kf, index) => (
        <div
          key={index}
          className="keyframe-item"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.25rem 0',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            onClick={() => onSelect(index)}
            style={{ flex: 1, textAlign: 'left', background: 'transparent', border: 'none', color: 'inherit' }}
          >
            {kf.time.toFixed(2)}s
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
          <button type="button" onClick={() => onDelete(index)}>删除</button>
        </div>
      ))}
    </div>
  );
}
