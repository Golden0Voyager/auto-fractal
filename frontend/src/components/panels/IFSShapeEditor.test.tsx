import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { IFSShapeEditor } from './IFSShapeEditor';
import { getDefaultParams } from '../../lib/paramBridge';
import type { IFSSpecific } from '../../lib/types';

describe('IFSShapeEditor', () => {
  it('applies shape template', () => {
    const params = getDefaultParams('ifs') as IFSSpecific;
    const onChange = vi.fn();
    render(<IFSShapeEditor params={params} onChange={onChange} />);
    fireEvent.click(screen.getByText('Barnsley 蕨'));
    expect(onChange).toHaveBeenCalledWith('transforms', expect.any(Array));
  });
});
