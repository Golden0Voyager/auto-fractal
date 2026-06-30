import { describe, expect, it } from 'vitest';
import type { PerformanceBudget } from './previewAdaptive';
import {
  ACCUMULATION_BASE_ITERATIONS,
  DEGRADED_QUALITY_MULTIPLIER,
  FALLBACK_QUALITY_ITERATIONS,
  FRAME_TIME_THRESHOLD_MS,
  FRAME_WINDOW_SIZE,
  MIN_DEGRADED_ITERATIONS,
  QUALITY_TARGET_SAMPLES,
  getPreviewIterations,
  resolveAccumulationBudget,
  resolveEffectiveIterations,
  resolvePreviewQuality,
  updateFrameMetrics,
} from './previewAdaptive';

describe('getPreviewIterations', () => {
  it('returns fixed base iterations for all qualities in accumulation path', () => {
    expect(getPreviewIterations('draft', false)).toBe(ACCUMULATION_BASE_ITERATIONS);
    expect(getPreviewIterations('balanced', false)).toBe(ACCUMULATION_BASE_ITERATIONS);
    expect(getPreviewIterations('refined', false)).toBe(ACCUMULATION_BASE_ITERATIONS);
  });

  it('returns fallback-specific iterations for each quality', () => {
    expect(getPreviewIterations('draft', true)).toBe(FALLBACK_QUALITY_ITERATIONS.draft);
    expect(getPreviewIterations('balanced', true)).toBe(FALLBACK_QUALITY_ITERATIONS.balanced);
    expect(getPreviewIterations('refined', true)).toBe(FALLBACK_QUALITY_ITERATIONS.refined);
  });

  it('falls back to balanced for unknown quality values', () => {
    expect(getPreviewIterations('unknown' as unknown as 'draft', false)).toBe(
      ACCUMULATION_BASE_ITERATIONS
    );
    expect(getPreviewIterations('unknown' as unknown as 'draft', true)).toBe(
      FALLBACK_QUALITY_ITERATIONS.balanced
    );
  });
});

describe('resolveAccumulationBudget', () => {
  it('accumulation path: fixed iterations and quality-specific target samples', () => {
    expect(resolveAccumulationBudget('draft', false, 'normal')).toEqual({
      iterationsPerFrame: ACCUMULATION_BASE_ITERATIONS,
      targetSamples: QUALITY_TARGET_SAMPLES.draft,
    });
    expect(resolveAccumulationBudget('balanced', false, 'normal')).toEqual({
      iterationsPerFrame: ACCUMULATION_BASE_ITERATIONS,
      targetSamples: QUALITY_TARGET_SAMPLES.balanced,
    });
    expect(resolveAccumulationBudget('refined', false, 'normal')).toEqual({
      iterationsPerFrame: ACCUMULATION_BASE_ITERATIONS,
      targetSamples: QUALITY_TARGET_SAMPLES.refined,
    });
  });

  it('accumulation path degraded: keeps iterations but halves target samples', () => {
    expect(resolveAccumulationBudget('refined', false, 'degraded')).toEqual({
      iterationsPerFrame: ACCUMULATION_BASE_ITERATIONS,
      targetSamples: Math.floor(QUALITY_TARGET_SAMPLES.refined * DEGRADED_QUALITY_MULTIPLIER),
    });
  });

  it('accumulation path degraded: target samples floor at 1', () => {
    expect(resolveAccumulationBudget('draft', false, 'degraded')).toEqual({
      iterationsPerFrame: ACCUMULATION_BASE_ITERATIONS,
      targetSamples: Math.max(1, Math.floor(QUALITY_TARGET_SAMPLES.draft * DEGRADED_QUALITY_MULTIPLIER)),
    });
  });

  it('fallback path: target samples is always 1', () => {
    expect(resolveAccumulationBudget('draft', true, 'normal').targetSamples).toBe(1);
    expect(resolveAccumulationBudget('balanced', true, 'normal').targetSamples).toBe(1);
    expect(resolveAccumulationBudget('refined', true, 'normal').targetSamples).toBe(1);
  });

  it('fallback path degraded: halves per-frame iterations with minimum', () => {
    const refinedNormal = resolveAccumulationBudget('refined', true, 'normal');
    const refinedDegraded = resolveAccumulationBudget('refined', true, 'degraded');
    expect(refinedNormal.iterationsPerFrame).toBe(FALLBACK_QUALITY_ITERATIONS.refined);
    expect(refinedDegraded.iterationsPerFrame).toBe(
      Math.max(MIN_DEGRADED_ITERATIONS, Math.floor(FALLBACK_QUALITY_ITERATIONS.refined * DEGRADED_QUALITY_MULTIPLIER))
    );
  });

  it('fallback path degraded: halves draft iterations', () => {
    const draftDegraded = resolveAccumulationBudget('draft', true, 'degraded');
    expect(draftDegraded.iterationsPerFrame).toBe(
      Math.floor(FALLBACK_QUALITY_ITERATIONS.draft * DEGRADED_QUALITY_MULTIPLIER)
    );
  });

  it('fallback path degraded: enforces minimum iteration floor', () => {
    const draftDegraded = resolveAccumulationBudget(
      'draft',
      true,
      'degraded',
      120, // custom minimum higher than halved draft
    );
    expect(draftDegraded.iterationsPerFrame).toBe(120);
  });
});

describe('resolveEffectiveIterations', () => {
  it('returns accumulation base iterations in normal budget', () => {
    expect(resolveEffectiveIterations('balanced', false, 'normal')).toBe(ACCUMULATION_BASE_ITERATIONS);
  });

  it('returns accumulation base iterations even when degraded', () => {
    expect(resolveEffectiveIterations('balanced', false, 'degraded')).toBe(ACCUMULATION_BASE_ITERATIONS);
  });

  it('returns fallback iterations in normal budget', () => {
    expect(resolveEffectiveIterations('refined', true, 'normal')).toBe(FALLBACK_QUALITY_ITERATIONS.refined);
  });

  it('applies degraded multiplier in fallback path', () => {
    const expected = Math.max(
      MIN_DEGRADED_ITERATIONS,
      Math.floor(FALLBACK_QUALITY_ITERATIONS.refined * DEGRADED_QUALITY_MULTIPLIER)
    );
    expect(resolveEffectiveIterations('refined', true, 'degraded')).toBe(expected);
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
