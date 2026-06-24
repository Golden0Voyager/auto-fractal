import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useParamHistory } from './useParamHistory';

interface Params {
  value: number;
}

describe('useParamHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const flush = () => {
    act(() => {
      vi.advanceTimersByTime(200);
    });
  };

  it('pushes, undoes, and redoes changes', () => {
    let current: Params = { value: 1 };
    const onChange = vi.fn((next: Params) => {
      current = next;
    });

    const { result, rerender } = renderHook(() => useParamHistory(current, onChange));

    act(() => {
      result.current.push({ value: 2 });
    });
    rerender();
    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);

    flush();

    act(() => {
      result.current.undo();
    });
    rerender();
    expect(current).toEqual({ value: 1 });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);

    act(() => {
      result.current.redo();
    });
    rerender();
    expect(current).toEqual({ value: 2 });
    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);
  });

  it('clears future when pushing after an undo', () => {
    let current: Params = { value: 1 };
    const onChange = vi.fn((next: Params) => {
      current = next;
    });

    const { result, rerender } = renderHook(() => useParamHistory(current, onChange));

    act(() => result.current.push({ value: 2 }));
    flush();
    act(() => result.current.push({ value: 3 }));
    flush();

    act(() => result.current.undo());
    rerender();
    expect(result.current.canRedo).toBe(true);

    act(() => result.current.push({ value: 4 }));
    flush();
    rerender();
    expect(result.current.canRedo).toBe(false);
    expect(current).toEqual({ value: 4 });
  });

  it('coalesces rapid pushes into a single history entry', () => {
    let current: Params = { value: 1 };
    const onChange = vi.fn((next: Params) => {
      current = next;
    });

    const { result, rerender } = renderHook(() => useParamHistory(current, onChange));

    act(() => result.current.push({ value: 2 }));
    act(() => result.current.push({ value: 3 }));
    act(() => result.current.push({ value: 4 }));
    rerender();

    flush();

    act(() => result.current.undo());
    rerender();
    expect(current).toEqual({ value: 1 });
    expect(result.current.canUndo).toBe(false);
  });

  it('creates separate history entries when pushes are spaced apart', () => {
    let current: Params = { value: 1 };
    const onChange = vi.fn((next: Params) => {
      current = next;
    });

    const { result, rerender } = renderHook(() => useParamHistory(current, onChange));

    act(() => result.current.push({ value: 2 }));
    flush();
    act(() => result.current.push({ value: 3 }));
    flush();

    act(() => result.current.undo());
    rerender();
    expect(current).toEqual({ value: 2 });

    act(() => result.current.undo());
    rerender();
    expect(current).toEqual({ value: 1 });
  });

  it('truncates history to maxHistory', () => {
    let current: Params = { value: 0 };
    const onChange = vi.fn((next: Params) => {
      current = next;
    });

    const { result, rerender } = renderHook(() =>
      useParamHistory(current, onChange, { maxHistory: 3 })
    );

    for (let i = 1; i <= 4; i += 1) {
      act(() => result.current.push({ value: i }));
      flush();
      rerender();
    }

    act(() => result.current.undo());
    rerender();
    expect(current).toEqual({ value: 3 });

    act(() => result.current.undo());
    rerender();
    expect(current).toEqual({ value: 2 });

    act(() => result.current.undo());
    rerender();
    expect(current).toEqual({ value: 1 });
    expect(result.current.canUndo).toBe(false);
  });

  it('does nothing when undoing or redoing an empty stack', () => {
    let current: Params = { value: 1 };
    const onChange = vi.fn((next: Params) => {
      current = next;
    });

    const { result, rerender } = renderHook(() => useParamHistory(current, onChange));

    act(() => result.current.undo());
    rerender();
    act(() => result.current.redo());
    rerender();

    expect(current).toEqual({ value: 1 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('flushes pending snapshot on undo so the action is reversible', () => {
    let current: Params = { value: 1 };
    const onChange = vi.fn((next: Params) => {
      current = next;
    });

    const { result, rerender } = renderHook(() => useParamHistory(current, onChange));

    act(() => result.current.push({ value: 2 }));
    rerender();
    // No flush: history is not yet committed, but undo should still work.
    act(() => result.current.undo());
    rerender();

    expect(current).toEqual({ value: 1 });
    expect(result.current.canRedo).toBe(true);
  });
});
