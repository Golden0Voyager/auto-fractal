import { useState } from 'react';
import type { BackendAnimationRequest, CliffordParams, EasingType, KeyframeParams, Timeline } from '../../lib/types';
import { buildAnimationRequest } from '../../lib/api';
import { useCreationSnapshots } from '../../hooks/useCreationSnapshots';
import { KeyframeList } from '../animation/KeyframeList';
import { TimelineScrubber } from '../animation/TimelineScrubber';
import { AgentDraftSection } from '../animation/AgentDraftSection';
import { AnimationToolbar } from '../animation/AnimationToolbar';
import { KeyframeInspector } from '../animation/KeyframeInspector';
import { AnimationOutputStrip } from '../animation/AnimationOutputStrip';
import { CollapsibleSection } from '../ui/CollapsibleSection';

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
  selectedKeyframeIndex: number | null;
  isScrubbingRef?: React.MutableRefObject<boolean>;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onSeek: (time: number) => void;
  onAddKeyframe: (time: number) => void;
  onDeleteKeyframe: (index: number) => void;
  onSelectKeyframe: (index: number | null) => void;
  onUpdateKeyframeEasing: (index: number, easing: EasingType) => void;
  onUpdateKeyframeTime: (index: number, time: number) => void;
  onUpdateKeyframeParams: (index: number, params: KeyframeParams) => void;
  onDuplicateKeyframe: (index: number, time: number) => void;
  onUpdateDuration: (duration: number) => void;
  onUpdateFps: (fps: number) => void;
  onTimelineChange: (timeline: Timeline) => void;
  onParamChange: (path: string, value: unknown) => void;
  exportJob: AnimationJobStatus;
  onExport: (request: BackendAnimationRequest) => void;
  downloadUrl: string | null;
  framesUrl: string | null;
}

export function AnimationPanel({
  params,
  timeline,
  currentTime,
  isPlaying,
  selectedKeyframeIndex,
  isScrubbingRef,
  onPlay,
  onPause,
  onStop,
  onSeek,
  onAddKeyframe,
  onDeleteKeyframe,
  onSelectKeyframe,
  onUpdateKeyframeEasing,
  onUpdateKeyframeTime,
  onUpdateKeyframeParams,
  onDuplicateKeyframe,
  onUpdateDuration,
  onUpdateFps,
  onTimelineChange,
  onParamChange,
  exportJob,
  onExport,
  downloadUrl,
  framesUrl,
}: AnimationPanelProps) {
  const { saveSnapshot, error, loading, clearError } = useCreationSnapshots();
  const [snapshotName, setSnapshotName] = useState('');
  const [saving, setSaving] = useState(false);
  const canPlayback = timeline.keyframes.length >= 2;

  const handleSaveAnimationSnapshot = async (name: string) => {
    setSaving(true);
    try {
      await saveSnapshot(params, name, timeline);
    } finally {
      setSaving(false);
    }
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

      <AnimationToolbar
        isPlaying={isPlaying}
        canPlayback={canPlayback}
        duration={timeline.duration}
        fps={timeline.fps}
        onPlay={onPlay}
        onPause={onPause}
        onStop={onStop}
        onAddKeyframe={() => onAddKeyframe(currentTime)}
        onUpdateDuration={onUpdateDuration}
        onUpdateFps={onUpdateFps}
      />

      <TimelineScrubber
        duration={timeline.duration}
        currentTime={currentTime}
        keyframes={timeline.keyframes}
        onSeek={onSeek}
        onKeyframeMove={onUpdateKeyframeTime}
        isScrubbingRef={isScrubbingRef}
      />

      <KeyframeList
        keyframes={timeline.keyframes}
        selectedIndex={selectedKeyframeIndex}
        currentTime={currentTime}
        onSelect={onSelectKeyframe}
        onDelete={onDeleteKeyframe}
        onUpdateEasing={onUpdateKeyframeEasing}
        onDuplicate={onDuplicateKeyframe}
      />

      {selectedKeyframeIndex !== null && timeline.keyframes[selectedKeyframeIndex] && (
        <KeyframeInspector
          baseParams={params}
          keyframeParams={timeline.keyframes[selectedKeyframeIndex].params}
          onChange={(kp) => onUpdateKeyframeParams(selectedKeyframeIndex, kp)}
        />
      )}

      <AnimationOutputStrip params={params} onChange={onParamChange} />

      <div className="animation-export" style={{ marginTop: '1rem' }}>
        <button
          type="button"
          onClick={() => canPlayback && onExport(buildAnimationRequest(params, timeline))}
          disabled={exportJob.status === 'running' || !canPlayback}
        >
          导出动画
        </button>
        <span style={{ marginLeft: '0.5rem', fontSize: '0.875rem' }}>{statusText}</span>
        {downloadUrl && <a href={downloadUrl} download style={{ display: 'block', marginTop: '0.5rem' }}>下载 MP4</a>}
        {framesUrl && <a href={framesUrl} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: '0.25rem' }}>查看帧序列</a>}
      </div>

      <div className="animation-snapshot-save" style={{ marginTop: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            type="text"
            placeholder="动画快照名称"
            value={snapshotName}
            onChange={(e) => setSnapshotName(e.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              if (snapshotName.trim()) {
                handleSaveAnimationSnapshot(snapshotName.trim());
                setSnapshotName('');
              }
            }}
            disabled={!snapshotName.trim() || saving || loading}
          >
            保存为动画快照
          </button>
        </div>
        {error && (
          <div className="snapshot-error" style={{ marginTop: '0.5rem', color: 'red', fontSize: '0.875rem' }}>
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              style={{ marginLeft: '0.5rem', fontSize: '0.875rem' }}
            >
              清除
            </button>
          </div>
        )}
      </div>

      <CollapsibleSection title="AI 生成草稿" defaultExpanded={false}>
        <AgentDraftSection baseParams={params} duration={timeline.duration} onDraftLoaded={onTimelineChange} />
      </CollapsibleSection>
    </div>
  );
}
