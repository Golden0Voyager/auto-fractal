import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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

vi.mock('../../hooks/usePresets', () => ({
  usePresets: () => ({
    serverPresets: [],
    loading: false,
    error: null,
    saveToServer: vi.fn(),
    loadFromServer: vi.fn(),
    deleteFromServer: vi.fn(),
    syncToServer: vi.fn(),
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
});
