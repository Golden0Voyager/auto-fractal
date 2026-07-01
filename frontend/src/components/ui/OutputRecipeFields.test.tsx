import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OutputRecipeFields } from './OutputRecipeFields';
import type { OutputRecipe } from '../../lib/types';

const DEFAULT_RECIPE: OutputRecipe = {
  iterations: 10_000_000,
  width: 1920,
  height: 1080,
  dpi: 300,
  format: 'tiff',
  colorSpace: 'sRGB',
};

describe('OutputRecipeFields', () => {
  it('calls onChange when width changes', () => {
    const onChange = vi.fn();
    render(<OutputRecipeFields outputRecipe={DEFAULT_RECIPE} onChange={onChange} />);
    const input = screen.getByLabelText('宽度');
    fireEvent.change(input, { target: { value: '2048' } });
    expect(onChange).toHaveBeenCalledWith('outputRecipe.width', 2048);
  });

  it('calls onChange when format changes', () => {
    const onChange = vi.fn();
    render(<OutputRecipeFields outputRecipe={DEFAULT_RECIPE} onChange={onChange} />);
    const select = screen.getByLabelText('导出格式');
    fireEvent.change(select, { target: { value: 'png' } });
    expect(onChange).toHaveBeenCalledWith('outputRecipe.format', 'png');
  });
});
