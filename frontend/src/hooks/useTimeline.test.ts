import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTimeline } from './useTimeline';
import type { CliffordParams } from '../lib/types';

const makeParams = (a: number): CliffordParams =>
  ({
    family: 'clifford',
    version: '1.0.0',
    equations: { a, b: 0, c: 0, d: 0 },
    render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3, splatMode: 'binning' },
    outputRecipe: { iterations: 1000, width: 1920, height: 1080, dpi: 72, format: 'png', colorSpace: 'sRGB' },
    preview: { quality: 'balanced' as const, chaos: 0.5, density: 1 },
    color: { background: [0, 0, 0] as [number, number, number], foreground: [1, 1, 1] as [number, number, number], palette: 'inferno' as const, blendMode: 'normal' as const },
  }) as CliffordParams;

describe('useTimeline', () => {
  it('selects and updates keyframe time', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(1, makeParams(0), 'linear');
      result.current.addKeyframe(5, makeParams(0), 'linear');
    });
    act(() => result.current.selectKeyframe(1));
    expect(result.current.selectedKeyframeIndex).toBe(1);
    act(() => result.current.updateKeyframeTime(1, 3));
    expect(result.current.timeline.keyframes[1].time).toBe(3);
  });

  it('duplicates keyframe at given time', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(2, makeParams(1), 'linear');
    });
    act(() => result.current.duplicateKeyframe(0, 4));
    expect(result.current.timeline.keyframes).toHaveLength(2);
    expect(result.current.timeline.keyframes[1].time).toBe(4);
    expect(result.current.timeline.keyframes[1].params.equations.a).toBe(1);
  });
});
