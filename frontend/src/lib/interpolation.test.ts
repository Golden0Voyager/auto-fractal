import { describe, it, expect } from 'vitest';
import { ease, interpolateKeyframes, paramsAtTime } from './interpolation';
import type { CliffordParams, Timeline } from './types';

const BASE_PARAMS: CliffordParams = {
  family: 'clifford',
  version: '1.0.0',
  equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
  render: {
    iterations: 1_000_000,
    width: 1920,
    height: 1080,
    zoom: 1.0,
    offsetX: 0.0,
    offsetY: 0.0,
    gamma: 1.0,
    exposure: 1.0,
    format: 'tiff',
    splatMode: 'gaussian',
  },
  preview: { density: 1.0, chaos: 0.27 },
  color: {
    palette: 'inferno',
    background: [0.0, 0.0, 0.0],
    foreground: [1.0, 1.0, 1.0],
    blendMode: 'normal',
  },
};

const TIMELINE: Timeline = {
  duration: 10,
  fps: 30,
  keyframes: [
    {
      time: 0,
      params: {
        equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
        render: { zoom: 1.0, offsetX: 0.0, offsetY: 0.0, gamma: 1.0, exposure: 1.0 },
        color: { background: [0.0, 0.0, 0.0], foreground: [1.0, 1.0, 1.0] },
      },
      easing: 'linear',
    },
    {
      time: 10,
      params: {
        equations: { a: 1.4, b: -1.6, c: -1.0, d: -0.7 },
        render: { zoom: 2.0, offsetX: 1.0, offsetY: -1.0, gamma: 2.0, exposure: 3.0 },
        color: { background: [1.0, 1.0, 1.0], foreground: [0.0, 0.0, 0.0] },
      },
      easing: 'linear',
    },
  ],
};

describe('ease', () => {
  it('returns linear values', () => {
    expect(ease(0, 'linear')).toBe(0);
    expect(ease(0.5, 'linear')).toBe(0.5);
    expect(ease(1, 'linear')).toBe(1);
  });

  it('clamps out-of-range input', () => {
    expect(ease(-0.5, 'linear')).toBe(0);
    expect(ease(1.5, 'linear')).toBe(1);
  });

  it('computes easeInQuad', () => {
    expect(ease(0.5, 'easeInQuad')).toBe(0.25);
  });

  it('computes easeOutQuad', () => {
    expect(ease(0.5, 'easeOutQuad')).toBe(0.75);
  });
});

describe('interpolateKeyframes', () => {
  it('returns the first keyframe before start', () => {
    const result = interpolateKeyframes(TIMELINE, -1);
    expect(result.equations.a).toBe(-1.4);
  });

  it('returns the last keyframe after end', () => {
    const result = interpolateKeyframes(TIMELINE, 15);
    expect(result.equations.a).toBe(1.4);
  });

  it('interpolates half-way values', () => {
    const result = interpolateKeyframes(TIMELINE, 5);
    expect(result.equations.a).toBeCloseTo(0, 5);
    expect(result.render.zoom).toBeCloseTo(1.5, 5);
    expect(result.color.background[0]).toBeCloseTo(0.5, 5);
  });
});

describe('paramsAtTime', () => {
  it('merges interpolated values into full params', () => {
    const params = paramsAtTime(TIMELINE, 5, BASE_PARAMS);
    expect(params.family).toBe('clifford');
    expect(params.render.iterations).toBe(1_000_000);
    expect(params.render.zoom).toBeCloseTo(1.5, 5);
    expect(params.family === 'clifford' && params.equations.a).toBeCloseTo(0, 5);
    expect(params.color.background[0]).toBeCloseTo(0.5, 5);
  });

  it('returns base params when timeline has no keyframes', () => {
    const emptyTimeline: Timeline = { duration: 10, fps: 30, keyframes: [] };
    const params = paramsAtTime(emptyTimeline, 0, BASE_PARAMS);
    expect(params).toEqual(BASE_PARAMS);
  });
});
