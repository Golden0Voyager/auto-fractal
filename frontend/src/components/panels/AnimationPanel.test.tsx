import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AnimationPanel } from './AnimationPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import type { Timeline } from '../../lib/types';

const mockSaveSnapshot = vi.fn();

vi.mock('../../hooks/useCreationSnapshots', () => ({
  useCreationSnapshots: () => ({
    snapshots: [],
    loading: false,
    error: null,
    saveSnapshot: mockSaveSnapshot,
    loadSnapshots: vi.fn(),
    deleteSnapshotById: vi.fn(),
    clearError: vi.fn(),
  }),
}));

const defaultTimeline: Timeline = {
  duration: 10,
  fps: 30,
  keyframes: [],
};

function renderPanel(overrides: Partial<Parameters<typeof AnimationPanel>[0]> = {}) {
  return render(
    <AnimationPanel
      params={DEFAULT_PARAMS}
      timeline={defaultTimeline}
      currentTime={0}
      isPlaying={false}
      selectedKeyframeIndex={null}
      onPlay={vi.fn()}
      onPause={vi.fn()}
      onStop={vi.fn()}
      onSeek={vi.fn()}
      onAddKeyframe={vi.fn()}
      onDeleteKeyframe={vi.fn()}
      onSelectKeyframe={vi.fn()}
      onUpdateKeyframeEasing={vi.fn()}
      onUpdateKeyframeTime={vi.fn()}
      onUpdateKeyframeParams={vi.fn()}
      onDuplicateKeyframe={vi.fn()}
      onUpdateDuration={vi.fn()}
      onUpdateFps={vi.fn()}
      onTimelineChange={vi.fn()}
      onParamChange={vi.fn()}
      exportJob={{
        jobId: null,
        status: 'idle',
        progress: 0,
        currentFrame: 0,
        totalFrames: 0,
        error: null,
      }}
      onExport={vi.fn()}
      downloadUrl={null}
      framesUrl={null}
      {...overrides}
    />
  );
}

describe('AnimationPanel', () => {
  beforeEach(() => {
    mockSaveSnapshot.mockClear();
  });

  it('renders animation controls', () => {
    renderPanel();
    expect(screen.getByText('动画时间轴')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '导出动画' })).toBeDisabled();
    expect(screen.getByPlaceholderText('动画快照名称')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存为动画快照' })).toBeDisabled();
  });

  it('saves an animation snapshot when the save button is clicked', async () => {
    renderPanel();
    const input = screen.getByPlaceholderText('动画快照名称');
    fireEvent.change(input, { target: { value: '动画一' } });
    fireEvent.click(screen.getByRole('button', { name: '保存为动画快照' }));
    await waitFor(() => {
      expect(mockSaveSnapshot).toHaveBeenCalledWith(DEFAULT_PARAMS, '动画一', defaultTimeline);
    });
  });

  it('does not save when the snapshot name is empty', () => {
    renderPanel();
    const saveButton = screen.getByRole('button', { name: '保存为动画快照' });
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);
    expect(mockSaveSnapshot).not.toHaveBeenCalled();
  });
});
