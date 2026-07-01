interface AnimationToolbarProps {
  isPlaying: boolean;
  canPlayback: boolean;
  currentTime: number;
  duration: number;
  fps: number;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onAddKeyframe: () => void;
  onUpdateDuration: (duration: number) => void;
  onUpdateFps: (fps: number) => void;
}

export function AnimationToolbar({
  isPlaying,
  canPlayback,
  duration,
  fps,
  onPlay,
  onPause,
  onStop,
  onAddKeyframe,
  onUpdateDuration,
  onUpdateFps,
}: AnimationToolbarProps) {
  return (
    <div className="animation-toolbar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.75rem' }}>
      <button type="button" onClick={isPlaying ? onPause : onPlay} disabled={!canPlayback}>
        {isPlaying ? '暂停' : '播放'}
      </button>
      <button type="button" onClick={onStop}>停止</button>
      <button type="button" onClick={onAddKeyframe} disabled={!canPlayback}>添加关键帧</button>
      <label>
        时长
        <input type="number" min={0.1} max={300} step={0.1} value={duration} onChange={(e) => onUpdateDuration(parseFloat(e.target.value))} style={{ width: '4rem' }} />
      </label>
      <label>
        FPS
        <input type="number" min={1} max={60} step={1} value={fps} onChange={(e) => onUpdateFps(parseInt(e.target.value, 10))} style={{ width: '3rem' }} />
      </label>
    </div>
  );
}
