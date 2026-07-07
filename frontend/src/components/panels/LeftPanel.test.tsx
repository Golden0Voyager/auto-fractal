import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LeftPanel } from './LeftPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

vi.mock('../../hooks/useVisualAnchors', () => ({
  useVisualAnchors: () => ({
    visualAnchors: [],
    loading: false,
    error: null,
  }),
}));

describe('LeftPanel', () => {
  it('renders all section titles', () => {
    render(<LeftPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByText('算法家族与快捷操作')).toBeInTheDocument();
    expect(screen.getByText('视觉锚点')).toBeInTheDocument();
    expect(screen.getByText('形态参数')).toBeInTheDocument();
    expect(screen.getByText('视图参数')).toBeInTheDocument();
    expect(screen.getByText('色彩参数')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '基因编辑器' })).toBeInTheDocument();
  });

  it('toggles section visibility', () => {
    render(<LeftPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    const shapeHeader = screen.getByRole('button', { name: /形态参数/ });
    fireEvent.click(shapeHeader);
    // Verify content hidden via data attribute or CSS class assertion
    expect(shapeHeader).toHaveAttribute('aria-expanded', 'false');
  });

  it('switches family while preserving common params', () => {
    const onChange = vi.fn();
    const params = { ...DEFAULT_PARAMS, render: { ...DEFAULT_PARAMS.render, zoom: 1.5 } };
    render(<LeftPanel params={params} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('算法家族'), { target: { value: 'lsystem' } });
    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls[0][0];
    expect(next.family).toBe('lsystem');
    expect(next.render.zoom).toBe(1.5);
  });
});
