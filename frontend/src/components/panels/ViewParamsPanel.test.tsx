import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ViewParamsPanel } from './ViewParamsPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

describe('ViewParamsPanel', () => {
  it('renders zoom and offset controls', () => {
    render(
      <ViewParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByText('缩放')).toBeInTheDocument();
    expect(screen.getByText('水平偏移')).toBeInTheDocument();
    expect(screen.getByText('垂直偏移')).toBeInTheDocument();
  });

  it('renders splat mode for attractors', () => {
    render(
      <ViewParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByLabelText('分布模式')).toBeInTheDocument();
  });

  it('renders preview quality selector', () => {
    render(<ViewParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByLabelText('预览质量')).toHaveValue('balanced');
  });

  it('calls onChange when zoom changes', () => {
    const onChange = vi.fn();
    render(
      <ViewParamsPanel params={DEFAULT_PARAMS} onChange={onChange} />
    );
    const zoomInput = screen.getAllByRole('slider').find((el) =>
      el.id.includes('缩放')
    ) as HTMLInputElement;
    fireEvent.change(zoomInput, { target: { value: '2' } });
    expect(onChange).toHaveBeenCalledWith('render.zoom', 2);
  });
});
