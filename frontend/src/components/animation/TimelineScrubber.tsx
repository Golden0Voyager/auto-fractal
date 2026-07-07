import { useState, useCallback, useRef } from 'react';
import type { Keyframe } from '../../lib/types';
import { KeyframeMarkers } from './KeyframeMarkers';

interface TimelineScrubberProps {
  duration: number;
  currentTime: number;
  keyframes: Keyframe[];
  onSeek: (time: number) => void;
  onKeyframeMove?: (index: number, time: number) => void;
  isScrubbingRef?: React.MutableRefObject<boolean>;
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
