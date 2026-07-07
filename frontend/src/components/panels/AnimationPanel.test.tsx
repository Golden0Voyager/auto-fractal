import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AnimationPanel } from './AnimationPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import type { Timeline } from '../../lib/types';

const mockHookState = vi.hoisted(() => ({
  error: null as string | null,
  loading: false,
  saving: false,
}));
const mockSaveSnapshot = vi.hoisted(() => vi.fn());
const mockClearError = vi.hoisted(() => vi.fn(() => { mockHookState.error = null; }));

vi.mock('../../hooks/useCreationSnapshots', () => ({
  useCreationSnapshots: () => ({
    snapshots: [],
    get loading() { return mockHookState.loading; },
    get saving() { return mockHookState.saving; },
    get error() { return mockHookState.error; },
    saveSnapshot: mockSaveSnapshot,
    loadSnapshots: vi.fn(),
    deleteSnapshotById: vi.fn(),
    clearError: mockClearError,
  }),
}));

const defaultTimeline: Timeline = {
  duration: 10,
  fps: 30,
  keyframes: [],
};

const baseProps = {
  params: DEFAULT_PARAMS,
  timeline: defaultTimeline,
  currentTime: 0,
  isPlaying: false,
  selectedKeyframeIndex: null,
  onPlay: vi.fn(),
  onPause: vi.fn(),
  onStop: vi.fn(),
  onSeek: vi.fn(),
  onAddKeyframe: vi.fn(),
  onDeleteKeyframe: vi.fn(),
  onSelectKeyframe: vi.fn(),
  onUpdateKeyframeEasing: vi.fn(),
  onUpdateKeyframeTime: vi.fn(),
  onUpdateKeyframeParams: vi.fn(),
  onDuplicateKeyframe: vi.fn(),
  onUpdateDuration: vi.fn(),
  onUpdateFps: vi.fn(),
  onTimelineChange: vi.fn(),
  onParamChange: vi.fn(),
  exportJob: {
    jobId: null,
    status: 'idle' as const,
    progress: 0,
    currentFrame: 0,
    totalFrames: 0,
    error: null,
  },
  onExport: vi.fn(),
  downloadUrl: null,
  framesUrl: null,
};

function renderPanel(overrides: Partial<Parameters<typeof AnimationPanel>[0]> = {}) {
  return render(<AnimationPanel {...baseProps} {...overrides} />);
}

describe('AnimationPanel', () => {
  beforeEach(() => {
    mockSaveSnapshot.mockClear();
    mockClearError.mockClear();
    mockHookState.error = null;
    mockHookState.loading = false;
    mockHookState.saving = false;
  });

  it('renders animation controls', () => {
    renderPanel();
    expect(screen.getByText('动画时间轴')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '导出动画' })).toBeDisabled();
    expect(screen.getByPlaceholderText('动画快照名称')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存为动画快照' })).toBeDisabled();
  });

  it('saves an animation snapshot when the save button is clicked', async () => {
    mockSaveSnapshot.mockResolvedValueOnce(null);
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

  it('clears the snapshot name input only when save succeeds', async () => {
    mockSaveSnapshot.mockResolvedValueOnce({ id: 'snap-1' });
    renderPanel();
    const input = screen.getByPlaceholderText('动画快照名称');
    fireEvent.change(input, { target: { value: '动画一' } });
    fireEvent.click(screen.getByRole('button', { name: '保存为动画快照' }));
    await waitFor(() => expect(mockSaveSnapshot).toHaveBeenCalledWith(DEFAULT_PARAMS, '动画一', defaultTimeline));
    expect(input).toHaveValue('');
  });

  it('keeps the snapshot name input when save fails', async () => {
    mockSaveSnapshot.mockResolvedValueOnce(null);
    renderPanel();
    const input = screen.getByPlaceholderText('动画快照名称');
    fireEvent.change(input, { target: { value: '动画一' } });
    fireEvent.click(screen.getByRole('button', { name: '保存为动画快照' }));
    await waitFor(() => expect(mockSaveSnapshot).toHaveBeenCalledWith(DEFAULT_PARAMS, '动画一', defaultTimeline));
    expect(input).toHaveValue('动画一');
  });

  it('disables the save button while saving', () => {
    mockHookState.saving = true;
    renderPanel();
    const input = screen.getByPlaceholderText('动画快照名称');
    fireEvent.change(input, { target: { value: '动画一' } });
    expect(screen.getByRole('button', { name: '保存为动画快照' })).toBeDisabled();
  });

  it('displays an error message when saving fails and clears it', async () => {
    mockSaveSnapshot.mockImplementation(async () => {
      mockHookState.error = '保存快照失败';
      return null;
    });

    const { rerender } = renderPanel();
    const input = screen.getByPlaceholderText('动画快照名称');
    fireEvent.change(input, { target: { value: '动画一' } });
    fireEvent.click(screen.getByRole('button', { name: '保存为动画快照' }));

    await waitFor(() => expect(mockSaveSnapshot).toHaveBeenCalled());
    rerender(<AnimationPanel {...baseProps} />);

    expect(screen.getByText('保存快照失败')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '清除' }));
    expect(mockClearError).toHaveBeenCalled();

    rerender(<AnimationPanel {...baseProps} />);
    expect(screen.queryByText('保存快照失败')).not.toBeInTheDocument();
  });
});
