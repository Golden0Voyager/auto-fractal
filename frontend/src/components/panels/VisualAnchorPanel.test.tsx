import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VisualAnchorPanel } from './VisualAnchorPanel';
import { DEFAULT_PARAMS, getDefaultParams } from '../../lib/paramBridge';
import type { VisualAnchor } from '../../lib/types';

const mockUseVisualAnchors = vi.hoisted(() =>
  vi.fn(() => ({
    visualAnchors: [] as VisualAnchor[],
    loading: false,
    error: null as string | null,
  }))
);

vi.mock('../../hooks/useVisualAnchors', () => ({
  useVisualAnchors: mockUseVisualAnchors,
}));

describe('VisualAnchorPanel', () => {
  beforeEach(() => {
    mockUseVisualAnchors.mockReturnValue({
      visualAnchors: [],
      loading: false,
      error: null,
    });
  });

  it('renders loading state', () => {
    mockUseVisualAnchors.mockReturnValue({
      visualAnchors: [],
      loading: true,
      error: null,
    });
    render(<VisualAnchorPanel currentFamily="clifford" onApplyAnchor={vi.fn()} />);
    expect(screen.getByText('加载中...')).toBeInTheDocument();
  });

  it('renders error state', () => {
    mockUseVisualAnchors.mockReturnValue({
      visualAnchors: [],
      loading: false,
      error: '加载失败',
    });
    render(<VisualAnchorPanel currentFamily="clifford" onApplyAnchor={vi.fn()} />);
    expect(screen.getByText('加载失败')).toBeInTheDocument();
  });

  it('shows empty message when no anchors match the current family', () => {
    render(<VisualAnchorPanel currentFamily="clifford" onApplyAnchor={vi.fn()} />);
    expect(screen.getByText('暂无该家族的视觉锚点')).toBeInTheDocument();
  });

  it('filters anchors by current family', () => {
    const dejongParams = getDefaultParams('dejong');
    const anchors: VisualAnchor[] = [
      { id: '1', family: 'clifford', name: 'Clifford A', params: DEFAULT_PARAMS },
      { id: '2', family: 'dejong', name: 'DeJong A', params: dejongParams },
    ];
    mockUseVisualAnchors.mockReturnValue({
      visualAnchors: anchors,
      loading: false,
      error: null,
    });
    render(<VisualAnchorPanel currentFamily="dejong" onApplyAnchor={vi.fn()} />);
    expect(screen.queryByText('Clifford A')).not.toBeInTheDocument();
    expect(screen.getByText('DeJong A')).toBeInTheDocument();
  });

  it('calls onApplyAnchor with anchor params when clicked', () => {
    const onApplyAnchor = vi.fn();
    const anchors: VisualAnchor[] = [
      { id: '1', family: 'clifford', name: 'Anchor A', params: DEFAULT_PARAMS },
    ];
    mockUseVisualAnchors.mockReturnValue({
      visualAnchors: anchors,
      loading: false,
      error: null,
    });
    render(<VisualAnchorPanel currentFamily="clifford" onApplyAnchor={onApplyAnchor} />);
    fireEvent.click(screen.getByRole('button', { name: 'Anchor A' }));
    expect(onApplyAnchor).toHaveBeenCalledTimes(1);
    expect(onApplyAnchor).toHaveBeenCalledWith(DEFAULT_PARAMS);
  });
});
