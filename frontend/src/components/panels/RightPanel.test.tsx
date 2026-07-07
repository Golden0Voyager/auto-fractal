import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RightPanel } from './RightPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import type { CliffordParams } from '../../lib/types';

const mockSubmitRender = vi.fn();
const mockDownloadUrl: string | null = null;

vi.mock('../../hooks/useExport', () => ({
  useExport: () => ({
    job: { status: 'idle', progress: 0, error: null, jobId: null },
    submitRender: mockSubmitRender,
    downloadUrl: mockDownloadUrl,
  }),
}));

const mockHookState = vi.hoisted(() => ({
  saving: false,
  deletingId: null as string | null,
  snapshots: [] as { id: string; name: string; params: CliffordParams; createdAt: string }[],
}));

const mockSaveSnapshot = vi.hoisted(() => vi.fn());

vi.mock('../../hooks/useCreationSnapshots', () => ({
  useCreationSnapshots: () => ({
    get snapshots() { return mockHookState.snapshots; },
    loading: false,
    get saving() { return mockHookState.saving; },
    get deletingId() { return mockHookState.deletingId; },
    error: null,
    saveSnapshot: mockSaveSnapshot,
    loadSnapshots: vi.fn(),
    deleteSnapshotById: vi.fn(),
    clearError: vi.fn(),
  }),
}));

Object.defineProperty(window, 'localStorage', {
  value: {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  },
  writable: true,
});

describe('RightPanel', () => {
  beforeEach(() => {
    mockSubmitRender.mockClear();
    mockSaveSnapshot.mockClear();
    mockHookState.saving = false;
    mockHookState.deletingId = null;
    mockHookState.snapshots = [];
  });

  it('renders output controls', () => {
    render(<RightPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByLabelText('宽度')).toHaveValue(1920);
    expect(screen.getByLabelText('高度')).toHaveValue(1080);
    expect(screen.getByLabelText('迭代次数')).toHaveValue(10000000);
    expect(screen.getByLabelText('DPI')).toHaveValue(300);
    expect(screen.getByLabelText('导出格式')).toHaveValue('tiff');
    expect(screen.getByLabelText('色彩空间')).toHaveValue('sRGB');
  });

  it('calls onChange with outputRecipe.width when width changes', () => {
    const onChange = vi.fn();
    render(<RightPanel params={DEFAULT_PARAMS} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('宽度'), { target: { value: '2048' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as CliffordParams;
    expect(next.outputRecipe.width).toBe(2048);
    expect(next.render).toEqual(DEFAULT_PARAMS.render);
  });

  it('calls onChange with outputRecipe.format when format changes', () => {
    const onChange = vi.fn();
    render(<RightPanel params={DEFAULT_PARAMS} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('导出格式'), { target: { value: 'png' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as CliffordParams;
    expect(next.outputRecipe.format).toBe('png');
  });

  it('calls onChange with outputRecipe.colorSpace when color space changes', () => {
    const onChange = vi.fn();
    render(<RightPanel params={DEFAULT_PARAMS} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('色彩空间'), { target: { value: 'DisplayP3' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as CliffordParams;
    expect(next.outputRecipe.colorSpace).toBe('DisplayP3');
  });

  it('resets outputRecipe.width to default on double click', () => {
    const onChange = vi.fn();
    const params = {
      ...DEFAULT_PARAMS,
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe, width: 4000 },
    };
    render(<RightPanel params={params} onChange={onChange} />);
    fireEvent.doubleClick(screen.getByLabelText('宽度').closest('.setting-row')!);
    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0][0] as CliffordParams;
    expect(next.outputRecipe.width).toBe(DEFAULT_PARAMS.outputRecipe.width);
  });

  it('renders export button with format label from outputRecipe', () => {
    render(<RightPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: '导出 TIFF' })).toBeInTheDocument();
  });

  it('renders candidate section', () => {
    render(<RightPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByText('候选方案')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '收藏当前' })).toBeInTheDocument();
  });

  it('disables the save snapshot button while saving', () => {
    mockHookState.saving = true;
    render(<RightPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: '保存快照' })).toBeDisabled();
  });

  it('disables the delete button for the snapshot currently being deleted', () => {
    mockHookState.snapshots = [
      { id: 'snapshot-1', name: '测试快照', params: DEFAULT_PARAMS, createdAt: '2024-01-01T00:00:00Z' },
    ];
    mockHookState.deletingId = 'snapshot-1';
    render(<RightPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: '删除' })).toBeDisabled();
  });

  it('clears the snapshot name input after a successful save', async () => {
    mockSaveSnapshot.mockResolvedValue({
      id: 'snapshot-1',
      name: 'my snapshot',
      params: DEFAULT_PARAMS,
      createdAt: '2024-01-01T00:00:00Z',
    });
    render(<RightPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    const input = screen.getByPlaceholderText('快照名称');
    fireEvent.change(input, { target: { value: 'my snapshot' } });
    fireEvent.click(screen.getByRole('button', { name: '保存快照' }));
    await waitFor(() => expect(input).toHaveValue(''));
    expect(mockSaveSnapshot).toHaveBeenCalledWith(DEFAULT_PARAMS, 'my snapshot');
  });

  it('keeps the snapshot name input when saving fails', async () => {
    mockSaveSnapshot.mockResolvedValue(null);
    render(<RightPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    const input = screen.getByPlaceholderText('快照名称');
    fireEvent.change(input, { target: { value: 'my snapshot' } });
    fireEvent.click(screen.getByRole('button', { name: '保存快照' }));
    await waitFor(() => expect(mockSaveSnapshot).toHaveBeenCalled());
    expect(input).toHaveValue('my snapshot');
  });
});
