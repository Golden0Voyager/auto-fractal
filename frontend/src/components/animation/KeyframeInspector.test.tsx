import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { KeyframeInspector } from './KeyframeInspector';
import type { CliffordParams, KeyframeParams } from '../../lib/types';

const BASE: CliffordParams = {
  family: 'clifford',
  version: '1.0.0',
  equations: { a: 0, b: 0, c: 0, d: 0 },
  view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3, splatMode: 'gaussian' },
  outputRecipe: { device: 'auto', iterations: 10_000_000, width: 1920, height: 1080, dpi: 300, format: 'tiff', colorSpace: 'sRGB' },
  preview: { density: 5, chaos: 0.5, quality: 'balanced' },
  color: { palette: 'inferno', background: [0,0,0], foreground: [1,1,1], blendMode: 'normal' },
};

const KEYFRAME: KeyframeParams = {
  equations: { a: 1, b: 0, c: 0, d: 0 },
  view: { zoom: 2, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 },
  color: { background: [0,0,0], foreground: [1,1,1] },
};

describe('KeyframeInspector', () => {
  it('updates view zoom', () => {
    const onChange = vi.fn();
    render(<KeyframeInspector baseParams={BASE} keyframeParams={KEYFRAME} onChange={onChange} />);
    const zoomInput = screen.getByLabelText('缩放', { exact: false });
    fireEvent.change(zoomInput, { target: { value: '3' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ view: expect.objectContaining({ zoom: 3 }) }));
  });
});
