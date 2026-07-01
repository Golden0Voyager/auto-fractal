import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTimeline } from './useTimeline';

describe('useTimeline', () => {
  it('selects and updates keyframe time', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(1, { equations: { a: 0, b: 0, c: 0, d: 0 }, render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 }, color: { background: [0,0,0], foreground: [1,1,1] } } as any, 'linear');
      result.current.addKeyframe(5, { equations: { a: 0, b: 0, c: 0, d: 0 }, render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 }, color: { background: [0,0,0], foreground: [1,1,1] } } as any, 'linear');
    });
    act(() => result.current.selectKeyframe(1));
    expect(result.current.selectedKeyframeIndex).toBe(1);
    act(() => result.current.updateKeyframeTime(1, 3));
    expect(result.current.timeline.keyframes[1].time).toBe(3);
  });

  it('duplicates keyframe at given time', () => {
    const { result } = renderHook(() => useTimeline());
    act(() => {
      result.current.addKeyframe(2, { equations: { a: 1, b: 0, c: 0, d: 0 }, render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 2, exposure: 3 }, color: { background: [0,0,0], foreground: [1,1,1] } } as any, 'linear');
    });
    act(() => result.current.duplicateKeyframe(0, 4));
    expect(result.current.timeline.keyframes).toHaveLength(2);
    expect(result.current.timeline.keyframes[1].time).toBe(4);
    expect(result.current.timeline.keyframes[1].params.equations.a).toBe(1);
  });
});
