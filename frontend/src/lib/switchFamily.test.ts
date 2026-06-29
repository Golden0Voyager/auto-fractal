import { describe, it, expect } from 'vitest';
import { switchFamily } from './switchFamily';
import { DEFAULT_PARAMS } from './paramBridge';
import type { CliffordParams } from './types';

describe('switchFamily', () => {
  it('preserves common render and color fields', () => {
    const custom: CliffordParams = {
      ...DEFAULT_PARAMS,
      render: { ...DEFAULT_PARAMS.render, zoom: 1.5, offsetX: 0.2, gamma: 1.2 },
      color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
      preview: { ...DEFAULT_PARAMS.preview, quality: 'balanced' },
    };
    const next = switchFamily(custom, 'lsystem');
    expect(next.render.zoom).toBe(1.5);
    expect(next.render.offsetX).toBe(0.2);
    expect(next.render.gamma).toBe(1.2);
    expect(next.render.exposure).toBe(custom.render.exposure);
    expect(next.color.palette).toBe('viridis');
    expect(next.preview.quality).toBe('balanced');
  });

  it('preserves preview quality when switching families', () => {
    const custom: CliffordParams = {
      ...DEFAULT_PARAMS,
      preview: { ...DEFAULT_PARAMS.preview, quality: 'refined' },
    };
    const next = switchFamily(custom, 'dejong');
    expect(next.preview.quality).toBe('refined');
  });

  it('resets family-specific fields', () => {
    const next = switchFamily(DEFAULT_PARAMS, 'lsystem');
    expect(next.family).toBe('lsystem');
    expect('axiom' in next).toBe(true);
  });
});
