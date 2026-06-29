import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GeneEditor } from './GeneEditor';
import { DEFAULT_PARAMS } from '../../lib/paramBridge';

describe('GeneEditor', () => {
  it('renders JSON textarea', () => {
    render(<GeneEditor params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    expect(screen.getByLabelText('基因编辑器')).toBeInTheDocument();
  });

  it('calls onChange with parsed JSON on blur', () => {
    const onChange = vi.fn();
    render(<GeneEditor params={DEFAULT_PARAMS} onChange={onChange} />);
    const textarea = screen.getByLabelText('基因编辑器');
    fireEvent.change(textarea, { target: { value: '{"family":"lsystem"}' } });
    fireEvent.blur(textarea);
    expect(onChange).toHaveBeenCalledWith({ family: 'lsystem' });
  });

  it('shows error for invalid JSON', () => {
    render(<GeneEditor params={DEFAULT_PARAMS} onChange={vi.fn()} />);
    const textarea = screen.getByLabelText('基因编辑器');
    fireEvent.change(textarea, { target: { value: 'not-json' } });
    fireEvent.blur(textarea);
    expect(screen.getByText(/Unexpected token/)).toBeInTheDocument();
  });
});
