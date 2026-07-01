import { useState } from 'react';
import type {
  BackendAnimationRequest,
  CliffordParams,
  EasingType,
  Timeline,
} from '../../lib/types';
import { buildAnimationRequest } from '../../lib/api';
import { KeyframeList } from '../animation/KeyframeList';
import { TimelineScrubber } from '../animation/TimelineScrubber';
import { AgentDraftSection } from '../animation/AgentDraftSection';

interface AnimationJobStatus {
  jobId: string | null;
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  currentFrame: number;
  totalFrames: number;
  error: string | null;
}

interface AnimationPanelProps {
  params: CliffordParams;
  timeline: Timeline;
  currentTime: number;
  isPlaying: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onSeek: (time: number) => void;
  onAddKeyframe: (time: number) => void;
  onDeleteKeyframe: (index: number) => void;
  onUpdateKeyframeEasing: (index: number, easing: EasingType) => void;
  onUpdateDuration: (duration: number) => void;
  onUpdateFps: (fps: number) => void;
  onTimelineChange: (timeline: Timeline) => void;
  exportJob: AnimationJobStatus;
  onExport: (request: BackendAnimationRequest) => void;
  downloadUrl: string | null;
  framesUrl: string | null;
  onSaveAsPreset: (name: string) => void;
}

export function AnimationPanel({
  params,
  timeline,
  currentTime,
  isPlaying,
  onPlay,
  onPause,
  onStop,
  onSeek,
  onAddKeyframe,
  onDeleteKeyframe,
  onUpdateKeyframeEasing,
  onUpdateDuration,
  onUpdateFps,
  onTimelineChange,
  exportJob,
  onExport,
  downloadUrl,
  framesUrl,
  onSaveAsPreset,
}: AnimationPanelProps) {
  const [presetName, setPresetName] = useState('');
  const canPlayback = timeline.keyframes.length >= 2;

  const handleExport = () => {
    if (!canPlayback) return;
    onExport(buildAnimationRequest(params, timeline));
  };

  const statusText =
    exportJob.status === 'idle'
      ? '未开始'
      : exportJob.status === 'queued'
        ? '排队中'
        : exportJob.status === 'running'
          ? `渲染中 ${Math.round(exportJob.progress * 100)}%`
          : exportJob.status === 'done'
            ? '完成'
            : exportJob.error || '失败';

  return (
    <div className="animation-panel">
      <h2>动画时间轴</h2>

      <AgentDraftSection
        baseParams={params}
        duration={timeline.duration}
        onDraftLoaded={onTimelineChange}
      />

      <div className="animation-controls" style={{ display: 'flex', gap: '0.5rem', margin: '0.5rem 0' }}>
        <button
          type="button"
          onClick={isPlaying ? onPause : onPlay}
          disabled={!canPlayback}
          title={canPlayback ? undefined : '至少需要两个关键帧才能播放'}
        >
          {isPlaying ? '暂停' : '播放'}
        </button>
        <button type="button" onClick={onStop}>停止</button>
        <button type="button" onClick={() => onAddKeyframe(currentTime)}>
          在当前时间添加关键帧
        </button>
      </div>

      {!canPlayback && (
        <div style={{ color: 'var(--error)', fontSize: '0.75rem', marginBottom: '0.5rem' }}>
          请先添加至少两个关键帧。
        </div>
      )}

      <TimelineScrubber
        duration={timeline.duration}
        currentTime={currentTime}
        keyframes={timeline.keyframes}
        onSeek={onSeek}
      />

      <div className="animation-settings" style={{ display: 'flex', gap: '1rem', margin: '0.5rem 0' }}>
        <label>
          时长（秒）
          <input
            type="number"
            min={0.1}
            max={300}
            step={0.1}
            value={timeline.duration}
            onChange={(event) => onUpdateDuration(parseFloat(event.target.value))}
          />
        </label>
        <label>
          FPS
          <input
            type="number"
            min={1}
            max={60}
            step={1}
            value={timeline.fps}
            onChange={(event) => onUpdateFps(parseInt(event.target.value, 10))}
          />
        </label>
      </div>

      <KeyframeList
        keyframes={timeline.keyframes}
        onSelect={(index) => onSeek(timeline.keyframes[index]?.time ?? 0)}
        onDelete={onDeleteKeyframe}
        onUpdateEasing={onUpdateKeyframeEasing}
      />

      <div className="animation-export" style={{ marginTop: '1rem' }}>
        <button
          type="button"
          onClick={handleExport}
          disabled={exportJob.status === 'running' || !canPlayback}
          title={canPlayback ? undefined : '至少需要两个关键帧才能导出'}
        >
          导出动画
        </button>
        <span style={{ marginLeft: '0.5rem', fontSize: '0.875rem' }}>{statusText}</span>
        {downloadUrl && (
          <a href={downloadUrl} download style={{ display: 'block', marginTop: '0.5rem' }}>
            下载 MP4
          </a>
        )}
        {framesUrl && (
          <a href={framesUrl} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: '0.25rem' }}>
            查看帧序列
          </a>
        )}
      </div>

      <div className="animation-preset-save" style={{ marginTop: '1rem', display: 'flex', gap: '0.5rem' }}>
        <input
          type="text"
          placeholder="动画预设名称"
          value={presetName}
          onChange={(event) => setPresetName(event.target.value)}
        />
        <button
          type="button"
          onClick={() => {
            if (presetName.trim()) {
              onSaveAsPreset(presetName.trim());
              setPresetName('');
            }
          }}
          disabled={!presetName.trim()}
        >
          保存为动画预设
        </button>
      </div>
    </div>
  );
}
