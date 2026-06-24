import type { Keyframe } from '../../lib/types';

interface TimelineScrubberProps {
  duration: number;
  currentTime: number;
  keyframes: Keyframe[];
  onSeek: (time: number) => void;
}

export function TimelineScrubber({
  duration,
  currentTime,
  keyframes,
  onSeek,
}: TimelineScrubberProps) {
  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    onSeek(ratio * duration);
  };

  return (
    <div className="timeline-scrubber" style={{ padding: '0.5rem 0' }}>
      <div
        className="timeline-track"
        onClick={handleClick}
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
        {keyframes.map((kf, index) => (
          <div
            key={index}
            className="timeline-keyframe-marker"
            style={{
              position: 'absolute',
              left: `${(kf.time / duration) * 100}%`,
              top: 0,
              bottom: 0,
              width: '4px',
              background: 'var(--accent)',
              transform: 'translateX(-50%)',
            }}
          />
        ))}
        <div
          className="timeline-playhead"
          style={{
            position: 'absolute',
            left: `${(currentTime / duration) * 100}%`,
            top: 0,
            bottom: 0,
            width: '2px',
            background: 'var(--playhead)',
            transform: 'translateX(-50%)',
          }}
        />
      </div>
      <div className="timeline-time" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
        {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
      </div>
    </div>
  );
}
