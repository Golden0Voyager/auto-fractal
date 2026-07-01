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
    <div className="timeline-keyframe-markers" style={{ position: 'absolute', inset: 0 }} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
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
