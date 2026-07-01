import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useLSystemPreview } from './useLSystemPreview';
import type { LSystemSpecific } from '../lib/types';

vi.mock('../lib/lsystemTurtle', () => ({
  runLSystemAsync: vi.fn(() => Promise.resolve([{ x1: 0, y1: 0, x2: 1, y2: 0 }])),
}));

describe('useLSystemPreview', () => {
  it('computes segments on mount with release trigger', async () => {
    const params = {
      family: 'lsystem',
      axiom: 'F',
      rules: [{ symbol: 'F', replacement: 'F' }],
      iterations: 1,
      angle: 0,
      stepLength: 1,
      startingAngle: 0,
      drawSymbols: 'F',
      pushPopSymbols: '[]',
      turnSymbols: { left: '+', right: '-' },
      lSystemPreview: { triggerMode: 'release', precision: 'medium' },
    } as LSystemSpecific;

    const { result } = renderHook(() => useLSystemPreview({ params, isInteractingRef: { current: false } }));
    await waitFor(() => expect(result.current.segments).toHaveLength(1));
  });
});
