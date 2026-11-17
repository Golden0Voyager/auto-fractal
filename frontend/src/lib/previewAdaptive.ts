import type { PreviewQuality } from './types';

/** Performance budget determined by observed frame times. */
export type PerformanceBudget = 'normal' | 'degraded';

/**
 * Fixed per-frame iteration count for the accumulation preview path.
 *
 * This value must not exceed the `MAX_ITERATIONS` compile-time constant in the
 * accumulation fragment shaders.
 */
export const ACCUMULATION_BASE_ITERATIONS = 200;

/**
 * Target accumulated frame count for each preview quality tier.
 *
 * Higher quality means more frames are accumulated before the renderer stops
 * the accumulation pass, reducing noise while keeping per-frame cost constant.
 */
export const QUALITY_TARGET_SAMPLES: Record<PreviewQuality, number> = {
  draft: 30,
  balanced: 240,
  refined: 720,
};

/**
 * Per-frame iteration counts for the fallback single-pass preview path.
 *
 * These values must not exceed the `MAX_ITERATIONS` constant (500) in the
 * single-pass fragment shaders.
 */
export const FALLBACK_QUALITY_ITERATIONS: Record<PreviewQuality, number> = {
  draft: 200,
  balanced: 500,
  refined: 500,
};

/** @deprecated Use FALLBACK_QUALITY_ITERATIONS or resolveAccumulationBudget. */
export const QUALITY_ITERATIONS: Record<PreviewQuality, number> = {
  draft: 200,
  balanced: 2000,
  refined: 10000,
};

/** Accumulation path rendering budget. */
export interface AccumulationBudget {
  /** Iterations executed per accumulation pass. */
  iterationsPerFrame: number;
  /** Target number of accumulated frames before stopping the accumulation pass. */
  targetSamples: number;
}

/** Minimum iteration budget allowed under degraded performance. */
export const MIN_DEGRADED_ITERATIONS = 50;

/** Frame time threshold above which the renderer enters degraded mode (~30fps). */
export const FRAME_TIME_THRESHOLD_MS = 33; // ~30fps

/** Number of recent frames used to compute average frame time. */
export const FRAME_WINDOW_SIZE = 30;

/** Multiplier applied to budgets when the renderer is degraded. */
export const DEGRADED_QUALITY_MULTIPLIER = 0.5;

/**
 * Resolve the per-frame iteration count.
 *
 * In the accumulation path this returns the fixed base iterations regardless of
 * quality. In the fallback single-pass path it returns quality-specific
 * iterations bounded by the single-pass shader limit.
 */
export function getPreviewIterations(
  quality: PreviewQuality,
  isFallback: boolean
): number {
  if (isFallback) {
    return FALLBACK_QUALITY_ITERATIONS[quality] ?? FALLBACK_QUALITY_ITERATIONS.balanced;
  }
  return ACCUMULATION_BASE_ITERATIONS;
}

export function resolvePreviewQuality(
  userQuality: PreviewQuality,
  isInteracting: boolean
): PreviewQuality {
  return isInteracting ? 'draft' : userQuality;
}

/**
 * Resolve the complete accumulation budget for the current quality and
 * performance state.
 *
 * In the accumulation path the per-frame iteration count is fixed to keep
 * brightness stable across quality tiers; quality is expressed as the target
 * number of accumulated frames. In the fallback single-pass path there is no
 * accumulation, so quality is still expressed as per-frame iterations.
 */
export function resolveAccumulationBudget(
  quality: PreviewQuality,
  isFallback: boolean,
  budget: PerformanceBudget,
  minDegradedIterations: number = MIN_DEGRADED_ITERATIONS,
  multiplier: number = DEGRADED_QUALITY_MULTIPLIER
): AccumulationBudget {
  if (isFallback) {
    const iterationsPerFrame = getPreviewIterations(quality, true);
    const degradedIterations = Math.max(
      minDegradedIterations,
      Math.floor(iterationsPerFrame * multiplier)
    );
    return {
      iterationsPerFrame: budget === 'degraded' ? degradedIterations : iterationsPerFrame,
      targetSamples: 1,
    };
  }

  const targetSamples = QUALITY_TARGET_SAMPLES[quality] ?? QUALITY_TARGET_SAMPLES.balanced;
  const degradedTarget = Math.max(1, Math.floor(targetSamples * multiplier));
  return {
    iterationsPerFrame: ACCUMULATION_BASE_ITERATIONS,
    targetSamples: budget === 'degraded' ? degradedTarget : targetSamples,
  };
}

/**
 * Update the rolling frame-time window and return the resulting performance
 * budget.
 */
export function updateFrameMetrics(
  samples: readonly number[],
  frameTimeMs: number,
  thresholdMs: number = FRAME_TIME_THRESHOLD_MS,
  windowSize: number = FRAME_WINDOW_SIZE
): { nextSamples: number[]; budget: PerformanceBudget } {
  const nextSamples = [...samples, frameTimeMs];
  if (nextSamples.length > windowSize) {
    nextSamples.shift();
  }
  const avg = nextSamples.reduce((a, b) => a + b, 0) / nextSamples.length;
  const budget: PerformanceBudget = avg > thresholdMs ? 'degraded' : 'normal';
  return { nextSamples, budget };
}

/**
 * Legacy helper that returns only the per-frame iteration count.
 *
 * Prefer `resolveAccumulationBudget` for new code; this function is kept for
 * callers that only need iterations and do not manage accumulation frames.
 */
export function resolveEffectiveIterations(
  quality: PreviewQuality,
  isFallback: boolean,
  budget: PerformanceBudget,
  minDegradedIterations: number = MIN_DEGRADED_ITERATIONS,
  multiplier: number = DEGRADED_QUALITY_MULTIPLIER
): number {
  return resolveAccumulationBudget(
    quality,
    isFallback,
    budget,
    minDegradedIterations,
    multiplier
  ).iterationsPerFrame;
}
