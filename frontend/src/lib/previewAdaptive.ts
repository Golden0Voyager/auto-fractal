import type { PreviewQuality } from './types';

/** Performance budget determined by observed frame times. */
export type PerformanceBudget = 'normal' | 'degraded';

/** Three-tier preview quality mapped to shader iteration budgets. */
export const QUALITY_ITERATIONS: Record<PreviewQuality, number> = {
  draft: 200,
  balanced: 2000,
  refined: 10000,
};

/** Minimum iteration budget allowed under degraded performance. */
export const MIN_DEGRADED_ITERATIONS = 50;

/** Frame time threshold above which the renderer enters degraded mode (~30fps). */
export const FRAME_TIME_THRESHOLD_MS = 33;

/** Number of recent frames used to compute average frame time. */
export const FRAME_WINDOW_SIZE = 30;

/** Multiplier applied to iteration budgets when the renderer is degraded. */
export const DEGRADED_QUALITY_MULTIPLIER = 0.5;

/**
 * Map preview quality to a shader iteration budget.
 *
 * The fallback single-pass path uses a quarter of the budget (minimum 200) to
 * keep the shader responsive on devices without float FBO support.
 */
export function getPreviewIterations(
  quality: PreviewQuality,
  isFallback: boolean
): number {
  const base = QUALITY_ITERATIONS[quality] ?? QUALITY_ITERATIONS.balanced;
  return isFallback ? Math.max(200, Math.floor(base / 4)) : base;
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
 * Resolve the effective preview quality. During active user interaction the
 * renderer is forced to `draft` for responsiveness; otherwise the user's
 * selected quality is respected.
 */
export function resolvePreviewQuality(
  userQuality: PreviewQuality,
  isInteracting: boolean
): PreviewQuality {
  return isInteracting ? 'draft' : userQuality;
}

/**
 * Resolve the final iteration count sent to the shader, taking into account
 * both the quality/fallback path and the current performance budget.
 */
export function resolveEffectiveIterations(
  quality: PreviewQuality,
  isFallback: boolean,
  budget: PerformanceBudget,
  minDegradedIterations: number = MIN_DEGRADED_ITERATIONS,
  multiplier: number = DEGRADED_QUALITY_MULTIPLIER
): number {
  const base = getPreviewIterations(quality, isFallback);
  if (budget === 'degraded') {
    return Math.max(minDegradedIterations, Math.floor(base * multiplier));
  }
  return base;
}
