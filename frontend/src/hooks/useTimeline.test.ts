import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTimeline } from './useTimeline';
import type { CliffordParams } from '../lib/types';

const makeParams = (a: number): CliffordParams =>
  ({
    family: 'clifford',
    version: '1.0.0',
    equations: { a, b: 0, c: 0, d: 0 },
    view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3, splatMode: 'binning' },
    outputRecipe: { device: 'auto', iterations: 1000, width: 1920, height: 1080, dpi: 72, format: 'png', colorSpace: 'sRGB' },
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

  it('preserves selected keyframe index when dragging re-orders keyframes', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(1, makeParams(10), 'linear'); // index 0
      result.current.addKeyframe(3, makeParams(30), 'linear'); // index 1
      result.current.addKeyframe(5, makeParams(50), 'linear'); // index 2
    });
    // Select the keyframe at 1s (index 0)
    act(() => result.current.selectKeyframe(0));
    expect(result.current.selectedKeyframeIndex).toBe(0);

    // Drag it to 4s, which makes the order: 3s (index 0), 4s (index 1), 5s (index 2)
    // The selected keyframe (10) should now be at index 1
    act(() => result.current.updateKeyframeTime(0, 4));
    expect(result.current.selectedKeyframeIndex).toBe(1);
    expect(result.current.timeline.keyframes[1].params.equations.a).toBe(10);
  });

  it('adjusts selected keyframe index when keyframes are deleted', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(1, makeParams(10), 'linear'); // index 0
      result.current.addKeyframe(3, makeParams(30), 'linear'); // index 1
      result.current.addKeyframe(5, makeParams(50), 'linear'); // index 2
    });
    // Select index 2 (5s)
    act(() => result.current.selectKeyframe(2));
    
    // Delete index 0 (1s). The selected keyframe at 5s shifts from index 2 to index 1.
    act(() => result.current.deleteKeyframe(0));
    expect(result.current.selectedKeyframeIndex).toBe(1);

    // Delete index 1 (the currently selected one). Selected index should reset to null.
    act(() => result.current.deleteKeyframe(1));
    expect(result.current.selectedKeyframeIndex).toBeNull();
  });
});
