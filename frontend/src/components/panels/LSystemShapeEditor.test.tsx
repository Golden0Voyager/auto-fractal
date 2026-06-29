import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LSystemShapeEditor } from './LSystemShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { LSystemSpecific } from '../../lib/types';

describe('LSystemShapeEditor', () => {
  const params = getDefaultParams('lsystem') as LSystemSpecific;

  it('renders geometry and preview controls', () => {
    render(
      <LSystemShapeEditor params={params} onChange={vi.fn()} />
    );
    expect(screen.getByText('代数')).toBeInTheDocument();
    expect(screen.getByText('转角')).toBeInTheDocument();
    expect(screen.getByLabelText('重算时机')).toBeInTheDocument();
    expect(screen.getByLabelText('预览精度')).toBeInTheDocument();
  });

  it('calls onChange when iterations changes', () => {
    const onChange = vi.fn();
    render(
      <LSystemShapeEditor params={params} onChange={onChange} />
    );
    const input = screen.getByLabelText(/代数/);
    fireEvent.change(input, { target: { value: '5' } });
    expect(onChange).toHaveBeenCalledWith('iterations', 5);
  });
});
