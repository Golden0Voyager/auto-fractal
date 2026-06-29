// L-System Web Worker — runs string expansion + turtle walk off the main thread.
// Avoids UI freezes for high-iteration L-Systems.
//
// Quality-based limits applied BEFORE expansion to reduce computational cost:
//   low     → iterations - 2 (min 1), cap 50K segments
//   medium  → iterations - 1, cap 200K segments
//   high    → use user's iteration count, cap 500K segments
//
// Timeout: 3000ms enforced by the caller via Promise.race. If the worker exceeds
// this, the caller uses the previous frame's segments.

import {
  expandLSystem,
  turtleWalk,
  QUALITY_LIMITS,
  type LSystemParams,
  type LSystemPreviewQuality,
  type Segment,
} from './lsystemTurtle';

interface WorkerRequest {
  params: LSystemParams;
  quality: string;
}

interface WorkerResponse {
  segments?: Segment[];
  error?: string;
}

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { params, quality } = e.data;
  const limits = QUALITY_LIMITS[quality as LSystemPreviewQuality] ?? QUALITY_LIMITS.high;

  const effectiveIterations = Math.max(1, params.iterations - limits.iterReduction);
  const workerParams: LSystemParams = { ...params, iterations: effectiveIterations };

  try {
    const expanded = expandLSystem(workerParams);
    const segments = turtleWalk(expanded, workerParams, limits.maxSegments);
    const response: WorkerResponse = { segments };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerResponse = {
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
