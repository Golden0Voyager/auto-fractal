import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LSystemShapeEditor } from './LSystemShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { LSystemSpecific } from '../../lib/types';

describe('LSystemShapeEditor', () => {
  it('applies Koch template', () => {
    const params = getDefaultParams('lsystem') as LSystemSpecific;
    const onChange = vi.fn();
    render(<LSystemShapeEditor params={params} onChange={onChange} />);
    fireEvent.click(screen.getByText('Koch 曲线'));
    expect(onChange).toHaveBeenCalled();
  });
});
