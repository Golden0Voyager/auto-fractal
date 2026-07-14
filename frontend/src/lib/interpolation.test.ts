import { describe, it, expect } from 'vitest';
import { ease, interpolateKeyframes, paramsAtTime } from './interpolation';
import type { CliffordParams, IFSSpecific, LSystemSpecific, Timeline } from './types';

const BASE_PARAMS: CliffordParams = {
  family: 'clifford',
  version: '1.0.0',
  equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
  view: {
    zoom: 1.0,
    offsetX: 0.0,
    offsetY: 0.0,
    gamma: 1.0,
    exposure: 1.0,
    splatMode: 'gaussian',
  },
  outputRecipe: {
    device: 'auto',
    iterations: 1_000_000,
    width: 1920,
    height: 1080,
    dpi: 300,
    format: 'tiff',
    colorSpace: 'sRGB',
  },
  preview: { density: 1.0, chaos: 0.27, quality: 'balanced' },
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
        view: { zoom: 1.0, offsetX: 0.0, offsetY: 0.0, gamma: 1.0, exposure: 1.0 },
        color: { background: [0.0, 0.0, 0.0], foreground: [1.0, 1.0, 1.0] },
      },
      easing: 'linear',
    },
    {
      time: 10,
      params: {
        equations: { a: 1.4, b: -1.6, c: -1.0, d: -0.7 },
        view: { zoom: 2.0, offsetX: 1.0, offsetY: -1.0, gamma: 2.0, exposure: 3.0 },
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
    expect(result.view.zoom).toBeCloseTo(1.5, 5);
    expect(result.color.background[0]).toBeCloseTo(0.5, 5);
  });
});

describe('paramsAtTime', () => {
  it('merges interpolated values into full params', () => {
    const params = paramsAtTime(TIMELINE, 5, BASE_PARAMS);
    expect(params.family).toBe('clifford');
    expect(params.outputRecipe.iterations).toBe(1_000_000);
    expect(params.view.zoom).toBeCloseTo(1.5, 5);
    expect(params.family === 'clifford' && params.equations.a).toBeCloseTo(0, 5);
    expect(params.color.background[0]).toBeCloseTo(0.5, 5);
    expect(params.preview.quality).toBe('balanced');
  });

  it('returns base params when timeline has no keyframes', () => {
    const emptyTimeline: Timeline = { duration: 10, fps: 30, keyframes: [] };
    const params = paramsAtTime(emptyTimeline, 0, BASE_PARAMS);
    expect(params).toEqual(BASE_PARAMS);
  });
});

describe('IFS interpolation', () => {
  const IFS_BASE: IFSSpecific = {
    family: 'ifs',
    version: '1.0.0',
    transforms: [
      { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 1 },
    ],
    view: {
      zoom: 1.0, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1,
      splatMode: 'gaussian',
    },
    outputRecipe: {
      device: 'auto',
      iterations: 1_000_000, width: 1920, height: 1080,
      dpi: 300, format: 'tiff', colorSpace: 'sRGB',
    },
    preview: { density: 1, chaos: 0.27, quality: 'balanced' },
    color: { palette: 'inferno', background: [0, 0, 0], foreground: [1, 1, 1], blendMode: 'normal' },
  };

  const IFS_TIMELINE: Timeline = {
    duration: 10, fps: 30,
    keyframes: [
      {
        time: 0,
        params: {
          equations: { a: 0, b: 0, c: 0, d: 0 },
          view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
          color: { background: [0, 0, 0], foreground: [1, 1, 1] },
          ifsTransforms: [{ a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 1 }],
        },
        easing: 'linear',
      },
      {
        time: 10,
        params: {
          equations: { a: 0, b: 0, c: 0, d: 0 },
          view: { zoom: 2, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
          color: { background: [1, 1, 1], foreground: [0, 0, 0] },
          ifsTransforms: [{ a: 1.0, b: 0, c: 0, d: 1.0, e: 0.5, f: 0, prob: 1 }],
        },
        easing: 'linear',
      },
    ],
  };

  it('linearly interpolates IFS transform coefficients', () => {
    const result = interpolateKeyframes(IFS_TIMELINE, 5);
    expect(result.ifsTransforms).toBeDefined();
    expect(result.ifsTransforms![0].a).toBeCloseTo(0.75, 5);
    expect(result.ifsTransforms![0].e).toBeCloseTo(0.25, 5);
  });

  it('paramsAtTime splices IFS transforms into result', () => {
    const params = paramsAtTime(IFS_TIMELINE, 5, IFS_BASE);
    const ifsParams = params as IFSSpecific;
    expect(ifsParams.family).toBe('ifs');
    expect(ifsParams.transforms[0].a).toBeCloseTo(0.75, 5);
    expect(ifsParams.view.zoom).toBeCloseTo(1.5, 5);
  });

  it('transforms are empty by default', () => {
    // Keyframes without ifsTransforms should not populate the field
    const tl: Timeline = {
      duration: 10, fps: 30,
      keyframes: [
        { time: 0, params: { equations: { a: 0, b: 0, c: 0, d: 0 }, view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 }, color: { background: [0, 0, 0], foreground: [1, 1, 1] } }, easing: 'linear' },
        { time: 10, params: { equations: { a: 0, b: 0, c: 0, d: 0 }, view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 }, color: { background: [0, 0, 0], foreground: [1, 1, 1] } }, easing: 'linear' },
      ],
    };
    const params = paramsAtTime(tl, 5, IFS_BASE);
    const ifsParams = params as IFSSpecific;
    // Uses baseParams.transforms (fallback)
    expect(ifsParams.transforms).toEqual(IFS_BASE.transforms);
  });
});

describe('L-System interpolation', () => {
  const LSYS_BASE: LSystemSpecific = {
    family: 'lsystem',
    version: '1.0.0',
    axiom: 'F',
    rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
    iterations: 4,
    angle: 60,
    stepLength: 10,
    startingAngle: 0,
    drawSymbols: 'F',
    pushPopSymbols: '[]',
    turnSymbols: { left: '+', right: '-' },
    view: {
      zoom: 1.0, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1,
    },
    outputRecipe: {
      device: 'auto',
      width: 1920, height: 1080,
      dpi: 300, format: 'tiff', colorSpace: 'sRGB',
      iterations: 0,
    },
    color: { palette: 'viridis', background: [0, 0, 0], foreground: [1, 1, 1], blendMode: 'normal' },
    preview: { density: 5.0, chaos: 0.5, quality: 'balanced' },
    lSystemPreview: { triggerMode: 'release', precision: 'medium' },
  };

  const LSYS_TIMELINE: Timeline = {
    duration: 10, fps: 30,
    keyframes: [
      {
        time: 0,
        params: {
          equations: { a: 0, b: 0, c: 0, d: 0 },
          view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
          color: { background: [0, 0, 0], foreground: [1, 1, 1] },
          lsystemAngle: 60,
          lsystemStepLength: 10,
          lsystemRules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
        },
        easing: 'linear',
      },
      {
        time: 10,
        params: {
          equations: { a: 0, b: 0, c: 0, d: 0 },
          view: { zoom: 2, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
          color: { background: [1, 1, 1], foreground: [0, 0, 0] },
          lsystemAngle: 90,
          lsystemStepLength: 20,
          lsystemRules: [{ symbol: 'F', replacement: 'FF' }],
        },
        easing: 'linear',
      },
    ],
  };

  it('linearly interpolates angle and step length', () => {
    const result = interpolateKeyframes(LSYS_TIMELINE, 5);
    expect(result.lsystemAngle).toBeCloseTo(75, 5);
    expect(result.lsystemStepLength).toBeCloseTo(15, 5);
  });

  it('hard-switches rules at midpoint', () => {
    const before = interpolateKeyframes(LSYS_TIMELINE, 2);
    const after = interpolateKeyframes(LSYS_TIMELINE, 8);
    expect(before.lsystemRules![0].replacement).toBe('F+F--F+F');
    expect(after.lsystemRules![0].replacement).toBe('FF');
  });

  it('paramsAtTime splices L-System fields into result', () => {
    const params = paramsAtTime(LSYS_TIMELINE, 5, LSYS_BASE);
    const lsParams = params as LSystemSpecific;
    expect(lsParams.family).toBe('lsystem');
    expect(lsParams.angle).toBeCloseTo(75, 5);
    expect(lsParams.stepLength).toBeCloseTo(15, 5);
  });

  it('L-System fields fall back to baseParams when not interpolated', () => {
    const tl: Timeline = {
      duration: 10, fps: 30,
      keyframes: [
        { time: 0, params: { equations: { a: 0, b: 0, c: 0, d: 0 }, view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 }, color: { background: [0, 0, 0], foreground: [1, 1, 1] } }, easing: 'linear' },
        { time: 10, params: { equations: { a: 0, b: 0, c: 0, d: 0 }, view: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 }, color: { background: [0, 0, 0], foreground: [1, 1, 1] } }, easing: 'linear' },
      ],
    };
    const params = paramsAtTime(tl, 5, LSYS_BASE);
    const lsParams = params as LSystemSpecific;
    expect(lsParams.angle).toBe(60);   // fallback to baseParams
    expect(lsParams.stepLength).toBe(10);
  });
});
