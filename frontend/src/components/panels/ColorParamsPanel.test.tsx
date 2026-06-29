import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ColorParamsPanel } from './ColorParamsPanel';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

describe('ColorParamsPanel', () => {
  it('renders color controls', () => {
    render(
      <ColorParamsPanel params={DEFAULT_PARAMS} onChange={vi.fn()} />
    );
    expect(screen.getByLabelText('调色板')).toBeInTheDocument();
    expect(screen.getByLabelText('混合模式')).toBeInTheDocument();
    expect(screen.getByLabelText('背景色')).toBeInTheDocument();
    expect(screen.getByLabelText('粒子色')).toBeInTheDocument();
  });

  it('calls onChange when palette changes', () => {
    const onChange = vi.fn();
    render(
      <ColorParamsPanel params={DEFAULT_PARAMS} onChange={onChange} />
    );
    fireEvent.change(screen.getByLabelText('调色板'), { target: { value: 'viridis' } });
    expect(onChange).toHaveBeenCalledWith('color.palette', 'viridis');
  });
});
