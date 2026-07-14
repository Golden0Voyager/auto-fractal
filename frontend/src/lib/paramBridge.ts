import type {
  AttractorParams,
  CliffordParams,
  CliffordSpecific,
  IFSSpecific,
  LSystemSpecific,
  SensoryMapping,
} from './types';

export const DEFAULT_PARAMS: CliffordSpecific = {
  family: 'clifford',
  version: '1.0.0',
  equations: {
    a: -1.4,
    b: 1.6,
    c: 1.0,
    d: 0.7,
  },
  view: {
    zoom: 2.5,
    offsetX: 0.0,
    offsetY: 0.0,
    gamma: 2.0,
    exposure: 3.0,
    splatMode: 'gaussian',
  },
  outputRecipe: {
    device: 'auto',
    iterations: 10_000_000,
    width: 1920,
    height: 1080,
    dpi: 300,
    format: 'tiff',
    colorSpace: 'sRGB',
  },
  preview: {
    density: 5.0,
    chaos: 0.5,
    quality: 'balanced',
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
    name: 'density',
    label: '粒子密度',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'preview.density',
  },
  {
    name: 'chaos',
    label: '混沌微扰',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'preview.chaos',
  },
  {
    name: 'gamma',
    label: '伽马值',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'view.gamma',
  },
  {
    name: 'exposure',
    label: '曝光度',
    min: 0,
    max: 100,
    step: 1,
    paramPath: 'view.exposure',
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
  'view.gamma': {
    toParam: (v) => 0.1 + (v / 100) * 2.9,
    toSlider: (v) => (v - 0.1) / 2.9 * 100,
  },
  'view.exposure': {
    toParam: (v) => 0.1 + (v / 100) * 9.9,
    toSlider: (v) => (v - 0.1) / 9.9 * 100,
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
    // 某些家族（如 L-System）缺少 preview 字段，跳过无法解析的路径。
    let paramValue: number;
    try {
      paramValue = getParamValue<number>(params, mapping.paramPath);
    } catch {
      continue;
    }
    if (typeof paramValue !== 'number' || Number.isNaN(paramValue)) continue;
    result[mapping.name] = paramToSlider(mapping, paramValue);
  }
  return result;
}

export function randomizeParams(params: CliffordParams): CliffordParams {
  const result = structuredClone(params) as CliffordParams;
  const randomInRange = (min: number, max: number) => Math.round((Math.random() * (max - min) + min) * 100) / 100;

  if (params.family === 'ifs') {
    const n = 2 + Math.floor(Math.random() * 4);
    (result as IFSSpecific).transforms = Array.from({ length: n }, () => ({
      a: randomInRange(-2, 2), b: randomInRange(-2, 2),
      c: randomInRange(-2, 2), d: randomInRange(-2, 2),
      e: randomInRange(-1, 1), f: randomInRange(-1, 1),
      prob: 1 / n,
    }));
    return result;
  }
  if (params.family === 'lsystem') {
    const ls = result as Extract<CliffordParams, { family: 'lsystem' }>;
    ls.angle = 30 + Math.floor(Math.random() * 120);
    ls.stepLength = 5 + Math.floor(Math.random() * 20);
    ls.iterations = 3 + Math.floor(Math.random() * 4);
    return result;
  }

  // 其余均为基于方程的吸引子家族，统一窄化后改写 equations。
  const attractor = result as AttractorParams;
  if (params.family === 'gumowskimira') {
    attractor.equations = {
      a: randomInRange(-1.0, 1.0),
      b: randomInRange(0.5, 1.0),
      c: randomInRange(-1.0, 1.0),
      d: randomInRange(0.1, 1.5),
    };
  } else if (params.family === 'hopalong') {
    attractor.equations = {
      a: randomInRange(0.5, 3.0),
      b: randomInRange(0.5, 3.0),
      c: randomInRange(-2.0, 2.0),
      d: randomInRange(-2.0, 2.0),
    };
  } else if (params.family === 'ikeda') {
    attractor.equations = {
      a: randomInRange(0.1, 1.0),
      b: randomInRange(3.0, 8.0),
      c: randomInRange(0.5, 2.0),
      d: randomInRange(0.7, 0.95),
    };
  } else {
    attractor.equations = {
      a: randomInRange(-3.0, 3.0),
      b: randomInRange(-3.0, 3.0),
      c: randomInRange(-3.0, 3.0),
      d: randomInRange(-3.0, 3.0),
    };
  }

  return result;
}

export function getDefaultParams(
  family: 'clifford' | 'dejong' | 'svensson' | 'gumowskimira' | 'hopalong' | 'ikeda' | 'ifs' | 'lsystem'
): CliffordParams {
  if (family === 'ifs') {
    return {
      family: 'ifs', version: '1.0.0',
      transforms: [
        { a: 0.0, b: 0.0, c: 0.0, d: 0.16, e: 0.0, f: 0.0, prob: 0.01 },
        { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0.0, f: 1.6, prob: 0.85 },
        { a: 0.2, b: -0.26, c: 0.23, d: 0.22, e: 0.0, f: 1.6, prob: 0.07 },
        { a: -0.15, b: 0.28, c: 0.26, d: 0.24, e: 0.0, f: 0.44, prob: 0.07 },
      ],
      affineMode: 'random', iterations: 1_000_000,
      initialX: 0, initialY: 0, colorByTransform: true,
      // 默认 Barnsley 蕨 y∈[0,10]，按 orbitToScreen 可视窗口 [-2,2] 居中取景。
      view: { ...DEFAULT_PARAMS.view, zoom: 0.4, offsetX: -0.1, offsetY: -2.0 },
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe },
      preview: { ...DEFAULT_PARAMS.preview },
      color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
    } as CliffordParams;
  }
  if (family === 'lsystem') {
    return {
      family: 'lsystem', version: '1.0.0',
      axiom: 'F',
      rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
      iterations: 4, angle: 60, stepLength: 10, startingAngle: 0,
      drawSymbols: 'F', pushPopSymbols: '[]',
      turnSymbols: { left: '+', right: '-' },
      view: {
        zoom: 1.0,
        offsetX: DEFAULT_PARAMS.view.offsetX,
        offsetY: DEFAULT_PARAMS.view.offsetY,
        gamma: DEFAULT_PARAMS.view.gamma,
        exposure: DEFAULT_PARAMS.view.exposure,
      },
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe, width: 1920, height: 1080 },
      color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
      preview: { ...DEFAULT_PARAMS.preview },
      lSystemPreview: { triggerMode: 'release', precision: 'medium' },
    } as LSystemSpecific;
  }
  if (family === 'dejong') {
    return {
      family: 'dejong',
      version: '1.0.0',
      equations: { a: 1.4, b: -1.6, c: 1.0, d: 0.7 },
      view: { ...DEFAULT_PARAMS.view, zoom: 1.5 },
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe },
      preview: { ...DEFAULT_PARAMS.preview },
      color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
    };
  }
  if (family === 'svensson') {
    return {
      family: 'svensson',
      version: '1.0.0',
      equations: { a: 1.4, b: -1.6, c: 1.0, d: 0.7 },
      view: { ...DEFAULT_PARAMS.view, zoom: 1.5 },
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe },
      preview: { ...DEFAULT_PARAMS.preview },
      color: { ...DEFAULT_PARAMS.color, palette: 'magma' },
    };
  }
  if (family === 'gumowskimira') {
    return {
      family: 'gumowskimira',
      version: '1.0.0',
      equations: { a: 0.01, b: 0.99, c: -0.1, d: 1.0 },
      view: { ...DEFAULT_PARAMS.view, zoom: 1.0 },
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe },
      preview: { ...DEFAULT_PARAMS.preview },
      color: { ...DEFAULT_PARAMS.color, palette: 'plasma' },
    };
  }
  if (family === 'hopalong') {
    return {
      family: 'hopalong',
      version: '1.0.0',
      equations: { a: 2.0, b: 1.0, c: 0.0, d: 0.0 },
      view: { ...DEFAULT_PARAMS.view, zoom: 1.5 },
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe },
      preview: { ...DEFAULT_PARAMS.preview },
      color: { ...DEFAULT_PARAMS.color, palette: 'inferno' },
    };
  }
  if (family === 'ikeda') {
    return {
      family: 'ikeda',
      version: '1.0.0',
      equations: { a: 0.4, b: 6.0, c: 1.0, d: 0.9 },
      view: { ...DEFAULT_PARAMS.view, zoom: 1.2 },
      outputRecipe: { ...DEFAULT_PARAMS.outputRecipe },
      preview: { ...DEFAULT_PARAMS.preview },
      color: { ...DEFAULT_PARAMS.color, palette: 'viridis' },
    };
  }
  return { ...DEFAULT_PARAMS, family: 'clifford' };
}
