import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { IFSShapeEditor } from './IFSShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { IFSSpecific } from '../../lib/types';

describe('IFSShapeEditor', () => {
  const params = getDefaultParams('ifs') as IFSSpecific;

  it('renders density, chaos and transform summary', () => {
    render(
      <IFSShapeEditor params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText('粒子密度')).toBeInTheDocument();
    expect(screen.getByText('混沌微扰')).toBeInTheDocument();
    expect(screen.getByText(/\d+\s*个仿射变换/)).toBeInTheDocument();
  });

  it('calls onChange when a transform field changes', () => {
    const onChange = vi.fn();
    render(
      <IFSShapeEditor params={params} onChange={onChange} />
    );
    const probInput = screen.getByLabelText(/prob 权重/);
    fireEvent.change(probInput, { target: { value: '0.5' } });
    expect(onChange).toHaveBeenCalledWith('transforms', expect.any(Array));
  });

  it('calls onChange with mapped density value', () => {
    const onChange = vi.fn();
    render(
      <IFSShapeEditor params={params} onChange={onChange} />
    );
    const densityInput = screen.getByRole('slider', { name: /粒子密度/ });
    fireEvent.change(densityInput, { target: { value: '50' } });
    expect(onChange).toHaveBeenCalledWith('preview.density', expect.closeTo(5.05, 2));
  });
});
