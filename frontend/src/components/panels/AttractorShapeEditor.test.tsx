import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AttractorShapeEditor } from './AttractorShapeEditor';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import type { CliffordSpecific } from '../../lib/types';

describe('AttractorShapeEditor', () => {
  it('renders density, chaos and equation sliders', () => {
    render(
      <AttractorShapeEditor params={DEFAULT_PARAMS as CliffordSpecific} onChange={vi.fn()} />
    );
    expect(screen.getByText('粒子密度')).toBeInTheDocument();
    expect(screen.getByText('混沌微扰')).toBeInTheDocument();
    expect(screen.getByText('a')).toBeInTheDocument();
  });

  it('calls onChange when equation a changes', () => {
    const onChange = vi.fn();
    render(
      <AttractorShapeEditor params={DEFAULT_PARAMS as CliffordSpecific} onChange={onChange} />
    );
    const aInput = screen.getByLabelText(/a/i);
    fireEvent.change(aInput, { target: { value: '1.5' } });
    expect(onChange).toHaveBeenCalledWith('equations.a', 1.5);
  });

  it('calls onChange with mapped density value', () => {
    const onChange = vi.fn();
    render(
      <AttractorShapeEditor params={DEFAULT_PARAMS as CliffordSpecific} onChange={onChange} />
    );
    const densityInput = screen.getByLabelText(/粒子密度/);
    fireEvent.change(densityInput, { target: { value: '50' } });
    expect(onChange).toHaveBeenCalledWith('preview.density', expect.closeTo(5.05, 2));
  });
});
