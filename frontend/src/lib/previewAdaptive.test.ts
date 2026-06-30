import { describe, expect, it } from 'vitest';
import type { PerformanceBudget } from './previewAdaptive';
import {
  DEGRADED_QUALITY_MULTIPLIER,
  FRAME_TIME_THRESHOLD_MS,
  FRAME_WINDOW_SIZE,
  MIN_DEGRADED_ITERATIONS,
  QUALITY_ITERATIONS,
  getPreviewIterations,
  resolveEffectiveIterations,
  resolvePreviewQuality,
  updateFrameMetrics,
} from './previewAdaptive';

describe('getPreviewIterations', () => {
  it.each([
    { quality: 'draft' as const, fallback: false, expected: QUALITY_ITERATIONS.draft },
    { quality: 'balanced' as const, fallback: false, expected: QUALITY_ITERATIONS.balanced },
    { quality: 'refined' as const, fallback: false, expected: QUALITY_ITERATIONS.refined },
  ])('returns full budget for $quality when not fallback', ({ quality, fallback, expected }) => {
    expect(getPreviewIterations(quality, fallback)).toBe(expected);
  });

  it('quarters the budget in fallback mode with a floor of 200', () => {
    expect(getPreviewIterations('draft', true)).toBe(200);
    expect(getPreviewIterations('balanced', true)).toBe(500);
    expect(getPreviewIterations('refined', true)).toBe(2500);
  });

  it('falls back to balanced for unknown quality values', () => {
    expect(getPreviewIterations('unknown' as unknown as 'draft', false)).toBe(
      QUALITY_ITERATIONS.balanced
    );
  });
});

describe('updateFrameMetrics', () => {
  it('keeps normal budget while frame times stay below threshold', () => {
    let result: { nextSamples: number[]; budget: PerformanceBudget } = {
      nextSamples: [],
      budget: 'normal',
    };
    for (let i = 0; i < FRAME_WINDOW_SIZE; i++) {
      result = updateFrameMetrics(result.nextSamples, FRAME_TIME_THRESHOLD_MS - 1);
    }
    expect(result.budget).toBe('normal');
    expect(result.nextSamples).toHaveLength(FRAME_WINDOW_SIZE);
  });

  it('switches to degraded budget when average exceeds threshold', () => {
    let result: { nextSamples: number[]; budget: PerformanceBudget } = {
      nextSamples: [],
      budget: 'normal',
    };
    for (let i = 0; i < FRAME_WINDOW_SIZE; i++) {
      result = updateFrameMetrics(result.nextSamples, FRAME_TIME_THRESHOLD_MS + 10);
    }
    expect(result.budget).toBe('degraded');
  });

  it('recovers to normal budget when frame times improve', () => {
    let result: { nextSamples: number[]; budget: PerformanceBudget } = {
      nextSamples: [],
      budget: 'normal',
    };
    for (let i = 0; i < FRAME_WINDOW_SIZE; i++) {
      result = updateFrameMetrics(result.nextSamples, FRAME_TIME_THRESHOLD_MS + 10);
    }
    expect(result.budget).toBe('degraded');

    for (let i = 0; i < FRAME_WINDOW_SIZE; i++) {
      result = updateFrameMetrics(result.nextSamples, FRAME_TIME_THRESHOLD_MS - 1);
    }
    expect(result.budget).toBe('normal');
  });

  it('trims the sample window to the configured size', () => {
    let result: { nextSamples: number[]; budget: PerformanceBudget } = {
      nextSamples: [],
      budget: 'normal',
    };
    for (let i = 0; i < FRAME_WINDOW_SIZE + 5; i++) {
      result = updateFrameMetrics(result.nextSamples, 16);
    }
    expect(result.nextSamples).toHaveLength(FRAME_WINDOW_SIZE);
  });
});

describe('resolvePreviewQuality', () => {
  it('forces draft during interaction', () => {
    expect(resolvePreviewQuality('refined', true)).toBe('draft');
    expect(resolvePreviewQuality('balanced', true)).toBe('draft');
  });

  it('preserves user quality when not interacting', () => {
    expect(resolvePreviewQuality('refined', false)).toBe('refined');
    expect(resolvePreviewQuality('balanced', false)).toBe('balanced');
    expect(resolvePreviewQuality('draft', false)).toBe('draft');
  });
});

describe('resolveEffectiveIterations', () => {
  it('returns base iterations in normal budget', () => {
    expect(resolveEffectiveIterations('balanced', false, 'normal')).toBe(
      QUALITY_ITERATIONS.balanced
    );
  });

  it('applies degraded multiplier and enforces minimum', () => {
    const expected = Math.max(
      MIN_DEGRADED_ITERATIONS,
      Math.floor(QUALITY_ITERATIONS.draft * DEGRADED_QUALITY_MULTIPLIER)
    );
    expect(resolveEffectiveIterations('draft', false, 'degraded')).toBe(expected);
  });

  it('combines fallback and degraded multiplier', () => {
    const base = getPreviewIterations('refined', true);
    const expected = Math.max(
      MIN_DEGRADED_ITERATIONS,
      Math.floor(base * DEGRADED_QUALITY_MULTIPLIER)
    );
    expect(resolveEffectiveIterations('refined', true, 'degraded')).toBe(expected);
  });
});
