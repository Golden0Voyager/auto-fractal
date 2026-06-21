import type { CliffordParams, SensoryMapping } from './types';

export const DEFAULT_PARAMS: CliffordParams = {
  family: 'clifford',
  version: '1.0.0',
  equations: {
    a: -1.4,
    b: 1.6,
    c: 1.0,
    d: 0.7,
  },
  render: {
    iterations: 10_000_000,
    width: 1920,
    height: 1080,
    zoom: 2.5,
    offsetX: 0.0,
    offsetY: 0.0,
    gamma: 1.0,
    exposure: 1.0,
    format: 'tiff',
  },
  preview: {
    density: 1.0,
    chaos: 0.27,
  },
  color: {
    palette: 'inferno',
    background: [0.0, 0.0, 0.0],
    foreground: [1.0, 1.0, 1.0],
    blendMode: 'normal',
  },
};

export const SENSORY_MAPPINGS: SensoryMapping[] = [
  {
    name: 'lifeTension',
    label: '生命张力',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'preview.density',
  },
  {
    name: 'chaosErosion',
    label: '混沌侵蚀',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'preview.chaos',
  },
  {
    name: 'gammaCorrection',
    label: '伽马校正',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'render.gamma',
  },
  {
    name: 'luminancePulse',
    label: '亮度脉动',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'render.exposure',
  },
  {
    name: 'zoom',
    label: '缩放',
    min: 10,
    max: 200,
    step: 1,
    paramPath: 'render.zoom',
  },
];

const TRANSFORMS: Record<
  string,
  {
    toParam: (sliderValue: number) => number;
    toSlider: (paramValue: number) => number;
  }
> = {
  'preview.density': {
    toParam: (v) => 0.1 + (v / 100) * 9.9,
    toSlider: (v) => (v - 0.1) / 9.9 * 100,
  },
  'preview.chaos': {
    toParam: (v) => v / 100,
    toSlider: (v) => v * 100,
  },
  'render.gamma': {
    toParam: (v) => 0.1 + (v / 100) * 2.9,
    toSlider: (v) => (v - 0.1) / 2.9 * 100,
  },
  'render.exposure': {
    toParam: (v) => 0.1 + (v / 100) * 9.9,
    toSlider: (v) => (v - 0.1) / 9.9 * 100,
  },
  'render.zoom': {
    toParam: (v) => v / 100,
    toSlider: (v) => v * 100,
  },
};

export function getParamValue<T = unknown>(params: CliffordParams, path: string): T {
  const keys = path.split('.');
  let current: unknown = params;
  for (const key of keys) {
    if (current === null || current === undefined) {
      throw new Error(`Invalid param path: ${path}`);
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current as T;
}

export function setParamValue<T>(params: CliffordParams, path: string, value: T): CliffordParams {
  const keys = path.split('.');
  const result = structuredClone(params) as unknown as Record<string, unknown>;
  let current = result;

  for (let i = 0; i < keys.length - 1; i++) {
    current = current[keys[i]] as Record<string, unknown>;
  }

  current[keys[keys.length - 1]] = value;
  return result as unknown as CliffordParams;
}

export function sliderToParam(mapping: SensoryMapping, sliderValue: number): number {
  const transform = TRANSFORMS[mapping.paramPath];
  if (!transform) {
    throw new Error(`No transform for path: ${mapping.paramPath}`);
  }
  const clamped = Math.max(mapping.min, Math.min(mapping.max, sliderValue));
  return transform.toParam(clamped);
}

export function paramToSlider(mapping: SensoryMapping, paramValue: number): number {
  const transform = TRANSFORMS[mapping.paramPath];
  if (!transform) {
    throw new Error(`No transform for path: ${mapping.paramPath}`);
  }
  const sliderValue = transform.toSlider(paramValue);
  return Math.max(mapping.min, Math.min(mapping.max, sliderValue));
}

export function applySliderChange(
  params: CliffordParams,
  mapping: SensoryMapping,
  sliderValue: number
): CliffordParams {
  const paramValue = sliderToParam(mapping, sliderValue);
  return setParamValue(params, mapping.paramPath, paramValue);
}

export function paramsToSliderValues(params: CliffordParams): Record<string, number> {
  const result: Record<string, number> = {};
  for (const mapping of SENSORY_MAPPINGS) {
    const paramValue = getParamValue<number>(params, mapping.paramPath);
    result[mapping.name] = paramToSlider(mapping, paramValue);
  }
  return result;
}

export function randomizeParams(params: CliffordParams): CliffordParams {
  const result = structuredClone(params) as CliffordParams;
  const randomInRange = () => Math.round((Math.random() * 6 - 3) * 100) / 100;

  result.equations = {
    a: randomInRange(),
    b: randomInRange(),
    c: randomInRange(),
    d: randomInRange(),
  };

  return result;
}
