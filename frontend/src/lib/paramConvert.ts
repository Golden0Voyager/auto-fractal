import {
  isIFSParams,
  isLSystemParams,
  type AttractorEquations,
  type CliffordParams,
  type ColorSettings,
  type IFSSpecific,
  type IFSTransform,
  type LSystemRule,
  type LSystemSpecific,
  type OutputRecipe,
  type PreviewSettings,
  type View,
  type Timeline,
  type KeyframeParams,
  type BackendTimeline,
  type BackendKeyframeParams,
  type EasingType,
} from './types';

/** Default values for fields that may be absent in older backend responses. */
const DEFAULT_PREVIEW: PreviewSettings = {
  density: 5.0,
  chaos: 0.5,
  quality: 'balanced',
};

const DEFAULT_FOREGROUND: [number, number, number] = [1.0, 1.0, 1.0];
const DEFAULT_BLEND_MODE: ColorSettings['blendMode'] = 'normal';

const DEFAULT_OUTPUT_RECIPE: OutputRecipe = {
  device: 'auto',
  iterations: 10_000_000,
  width: 1920,
  height: 1080,
  dpi: 300,
  format: 'tiff',
  colorSpace: 'sRGB',
};

/** Validate triggerMode against allowed values, falling back to 'release'. */
function validateTriggerMode(raw: string | undefined): 'drag' | 'release' | 'manual' {
  if (raw === 'drag' || raw === 'release' || raw === 'manual') return raw;
  return 'release';
}

/** Validate precision against allowed values, falling back to 'medium'. */
function validatePrecision(raw: string | undefined): 'low' | 'medium' | 'high' {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  return 'medium';
}

/** Lightweight runtime type guards for backend boundary data. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isRgbTuple(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value)
    && value.length === 3
    && value.every((v) => isNumber(v) && v >= 0 && v <= 1)
  );
}

function isBlendMode(value: unknown): value is ColorSettings['blendMode'] {
  return (
    isString(value)
    && ['normal', 'multiply', 'screen', 'lighten', 'darken', 'invert'].includes(value)
  );
}

function isSplatMode(value: unknown): value is View['splatMode'] {
  return isString(value) && (value === 'gaussian' || value === 'binning');
}

function isOutputFormat(value: unknown): value is OutputRecipe['format'] {
  return isString(value) && (value === 'tiff' || value === 'png');
}

function isColorSpace(value: unknown): value is OutputRecipe['colorSpace'] {
  return isString(value) && (value === 'sRGB' || value === 'AdobeRGB' || value === 'DisplayP3');
}

function isDevice(value: unknown): value is OutputRecipe['device'] {
  return isString(value) && ['auto', 'cpu', 'cuda', 'mlx'].includes(value);
}

function isPreviewQuality(value: unknown): value is PreviewSettings['quality'] {
  return isString(value) && (value === 'draft' || value === 'balanced' || value === 'refined');
}

function isPreviewSettings(value: unknown): value is PreviewSettings {
  if (!isRecord(value)) return false;
  const density = value['density'];
  const chaos = value['chaos'];
  const quality = value['quality'];
  return (
    (density === undefined || isNumber(density))
    && (chaos === undefined || isNumber(chaos))
    && (quality === undefined || isPreviewQuality(quality))
  );
}

function isIFSTransform(value: unknown): value is IFSTransform {
  if (!isRecord(value)) return false;
  return (
    isNumber(value['a'])
    && isNumber(value['b'])
    && isNumber(value['c'])
    && isNumber(value['d'])
    && isNumber(value['e'])
    && isNumber(value['f'])
    && isNumber(value['prob'])
  );
}

function isLSystemRule(value: unknown): value is LSystemRule {
  if (!isRecord(value)) return false;
  return isString(value['symbol']) && isString(value['replacement']);
}

function isAttractorEquations(value: unknown): value is AttractorEquations {
  if (!isRecord(value)) return false;
  return (
    isNumber(value['a'])
    && isNumber(value['b'])
    && isNumber(value['c'])
    && isNumber(value['d'])
  );
}

/**
 * Convert frontend ColorSettings to backend-compatible format.
 * - blendMode → blend_mode
 */
function toBackendColor(color: ColorSettings): Record<string, unknown> {
  return {
    palette: color.palette,
    background: color.background,
    foreground: color.foreground,
    blend_mode: color.blendMode,
  };
}

/**
 * Convert frontend PreviewSettings to backend format (passthrough).
 */
function toBackendPreview(preview: PreviewSettings): Record<string, unknown> {
  return { ...preview };
}

/**
 * Convert frontend OutputRecipe to backend format.
 * - colorSpace → color_space
 */
function toBackendOutputRecipe(outputRecipe: OutputRecipe): Record<string, unknown> {
  return {
    device: outputRecipe.device,
    iterations: outputRecipe.iterations,
    width: outputRecipe.width,
    height: outputRecipe.height,
    dpi: outputRecipe.dpi,
    format: outputRecipe.format,
    color_space: outputRecipe.colorSpace,
  };
}

/**
 * Convert frontend CliffordParams to backend-compatible format.
 * - offsetX → offset_x, offsetY → offset_y
 * - blendMode → blend_mode
 * - outputRecipe → output_recipe (trimmed view no longer carries width/height/iterations/format)
 * - Preserves preview, foreground, blend_mode for full schema sync
 * - IFS / L-System 走各自的载荷结构（transforms / axiom+rules）。
 */
export function toBackendParams(params: CliffordParams): Record<string, unknown> {
  const v = params.view;
  const backendView: Record<string, unknown> = {
    zoom: v.zoom,
    gamma: v.gamma,
    exposure: v.exposure,
    offset_x: v.offsetX,
    offset_y: v.offsetY,
  };
  // L-System view does not include splat_mode.
  if (!isLSystemParams(params)) {
    backendView.splat_mode = (v as View).splatMode;
  }
  const outputRecipe = toBackendOutputRecipe(params.outputRecipe);
  const color = toBackendColor(params.color);
  // L-System now has preview field; always include it.
  const preview = toBackendPreview(params.preview);

  if (isIFSParams(params)) {
    return {
      family: 'ifs',
      version: params.version,
      transforms: params.transforms.map((t) => ({ ...t })),
      affine_mode: params.affineMode ?? 'random',
      iterations: params.iterations ?? 1_000_000,
      initial_x: params.initialX ?? 0,
      initial_y: params.initialY ?? 0,
      color_by_transform: params.colorByTransform ?? true,
      view: backendView,
      output_recipe: outputRecipe,
      color,
      preview,
    };
  }

  if (isLSystemParams(params)) {
    return {
      family: 'lsystem',
      version: params.version,
      axiom: params.axiom,
      rules: params.rules.map((rule) => ({ ...rule })),
      iterations: params.iterations,
      angle: params.angle,
      step_length: params.stepLength,
      starting_angle: params.startingAngle,
      draw_symbols: params.drawSymbols,
      push_pop_symbols: params.pushPopSymbols,
      turn_symbols: { ...params.turnSymbols },
      view: backendView,
      output_recipe: outputRecipe,
      color,
      preview,
    };
  }

  return {
    family: params.family,
    version: params.version,
    equations: params.equations,
    view: backendView,
    output_recipe: outputRecipe,
    color,
    preview,
  };
}

/**
 * Convert backend response params to frontend CliffordParams.
 * - offset_x → offsetX, offset_y → offsetY
 * - output_recipe → outputRecipe, falling back to legacy render.* / view.* fields
 * - Fills in default values for frontend-only fields
 * - Dispatches to IFS / L-System branches based on `family`
 */
export function fromBackendParams(data: Record<string, unknown>): CliffordParams {
  const family = (isString(data['family']) ? data['family'] : 'clifford') as CliffordParams['family'];

  const rawView = isRecord(data['view'])
    ? data['view']
    : isRecord(data['render'])
      ? data['render']
      : {};
  const rawOutputRecipe = isRecord(data['output_recipe']) ? data['output_recipe'] : {};

  const sharedView: View = {
    zoom: isNumber(rawView['zoom']) ? rawView['zoom'] : 1.0,
    offsetX: isNumber(rawView['offset_x']) ? rawView['offset_x'] : 0,
    offsetY: isNumber(rawView['offset_y']) ? rawView['offset_y'] : 0,
    gamma: isNumber(rawView['gamma']) ? rawView['gamma'] : 2.0,
    exposure: isNumber(rawView['exposure']) ? rawView['exposure'] : 3.0,
    splatMode: isSplatMode(rawView['splat_mode']) ? rawView['splat_mode'] : 'gaussian',
  };

  const sharedOutputRecipe: OutputRecipe = {
    iterations: isNumber(rawOutputRecipe['iterations'])
      ? rawOutputRecipe['iterations']
      : isNumber(rawView['iterations'])
        ? rawView['iterations']
        : DEFAULT_OUTPUT_RECIPE.iterations,
    width: isNumber(rawOutputRecipe['width'])
      ? rawOutputRecipe['width']
      : isNumber(rawView['width'])
        ? rawView['width']
        : DEFAULT_OUTPUT_RECIPE.width,
    height: isNumber(rawOutputRecipe['height'])
      ? rawOutputRecipe['height']
      : isNumber(rawView['height'])
        ? rawView['height']
        : DEFAULT_OUTPUT_RECIPE.height,
    dpi: isNumber(rawOutputRecipe['dpi']) ? rawOutputRecipe['dpi'] : DEFAULT_OUTPUT_RECIPE.dpi,
    format: isOutputFormat(rawOutputRecipe['format'])
      ? rawOutputRecipe['format']
      : isOutputFormat(rawView['format'])
        ? rawView['format']
        : DEFAULT_OUTPUT_RECIPE.format,
    colorSpace: isColorSpace(rawOutputRecipe['color_space'])
      ? rawOutputRecipe['color_space']
      : DEFAULT_OUTPUT_RECIPE.colorSpace,
    device: isDevice(rawOutputRecipe['device'])
      ? rawOutputRecipe['device']
      : DEFAULT_OUTPUT_RECIPE.device,
  };

  const rawColor = isRecord(data['color']) ? data['color'] : {};
  const sharedColor: ColorSettings = {
    palette: isString(rawColor['palette']) ? (rawColor['palette'] as ColorSettings['palette']) : 'inferno',
    background: isRgbTuple(rawColor['background']) ? rawColor['background'] : [0.0, 0.0, 0.0],
    foreground: isRgbTuple(rawColor['foreground']) ? rawColor['foreground'] : [...DEFAULT_FOREGROUND],
    blendMode: isBlendMode(rawColor['blend_mode'])
      ? rawColor['blend_mode']
      : isBlendMode(rawColor['blendMode'])
        ? rawColor['blendMode']
        : DEFAULT_BLEND_MODE,
  };

  if (family === 'ifs') {
    const rawTransforms = Array.isArray(data['transforms']) ? data['transforms'] : [];
    const rawPreview = isPreviewSettings(data['preview']) ? data['preview'] : { ...DEFAULT_PREVIEW };
    return {
      family: 'ifs',
      version: isString(data['version']) ? (data['version'] as IFSSpecific['version']) : '1.0.0',
      transforms: rawTransforms.filter(isIFSTransform).map((t) => ({ ...t })),
      affineMode: isString(data['affine_mode']) ? (data['affine_mode'] as IFSSpecific['affineMode']) : 'random',
      iterations: isNumber(data['iterations']) ? data['iterations'] : 1_000_000,
      initialX: isNumber(data['initial_x']) ? data['initial_x'] : 0,
      initialY: isNumber(data['initial_y']) ? data['initial_y'] : 0,
      colorByTransform: isBoolean(data['color_by_transform']) ? data['color_by_transform'] : true,
      view: sharedView,
      outputRecipe: sharedOutputRecipe,
      preview: rawPreview,
      color: sharedColor,
    };
  }

  if (family === 'lsystem') {
    const { splatMode: _splat, ...lsView } = sharedView;
    void _splat;
    const rawRules = Array.isArray(data['rules']) ? data['rules'] : [];
    const rawTurnSymbols = isRecord(data['turn_symbols']) ? data['turn_symbols'] : {};
    const rawPreview = isPreviewSettings(data['preview']) ? data['preview'] : { ...DEFAULT_PREVIEW };
    const rawLSystemPreview = isRecord(data['lSystemPreview']) ? data['lSystemPreview'] : {};
    return {
      family: 'lsystem',
      version: isString(data['version']) ? (data['version'] as LSystemSpecific['version']) : '1.0.0',
      axiom: isString(data['axiom']) ? data['axiom'] : 'F',
      rules: rawRules.filter(isLSystemRule).map((r) => ({ ...r })),
      iterations: isNumber(data['iterations']) ? data['iterations'] : 4,
      angle: isNumber(data['angle']) ? data['angle'] : 25.0,
      stepLength: isNumber(data['step_length']) ? data['step_length'] : 10.0,
      startingAngle: isNumber(data['starting_angle']) ? data['starting_angle'] : 90.0,
      drawSymbols: isString(data['draw_symbols']) ? data['draw_symbols'] : 'F',
      pushPopSymbols: isString(data['push_pop_symbols']) ? data['push_pop_symbols'] : '[]',
      turnSymbols: {
        left: isString(rawTurnSymbols['left']) ? rawTurnSymbols['left'] : '+',
        right: isString(rawTurnSymbols['right']) ? rawTurnSymbols['right'] : '-',
      },
      view: lsView,
      outputRecipe: sharedOutputRecipe,
      color: sharedColor,
      preview: rawPreview,
      lSystemPreview: {
        triggerMode: validateTriggerMode(isString(rawLSystemPreview['triggerMode']) ? rawLSystemPreview['triggerMode'] : undefined),
        precision: validatePrecision(isString(rawLSystemPreview['precision']) ? rawLSystemPreview['precision'] : undefined),
      },
    };
  }

  const rawPreview = isPreviewSettings(data['preview']) ? data['preview'] : { ...DEFAULT_PREVIEW };
  return {
    family,
    version: isString(data['version']) ? (data['version'] as CliffordParams['version']) : '1.0.0',
    equations: isAttractorEquations(data['equations']) ? data['equations'] : { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
    view: sharedView,
    outputRecipe: sharedOutputRecipe,
    preview: rawPreview,
    color: sharedColor,
  };
}

/**
 * Convert frontend Timeline to backend-compatible format.
 */
export function toBackendTimeline(timeline: Timeline): BackendTimeline {
  return {
    duration: timeline.duration,
    fps: timeline.fps,
    keyframes: timeline.keyframes.map((kf) => {
      const { view, color, equations, ifsTransforms, lsystemAngle, lsystemStepLength, lsystemRules } = kf.params;
      const backendView = {
        zoom: view.zoom,
        offset_x: view.offsetX,
        offset_y: view.offsetY,
        gamma: view.gamma,
        exposure: view.exposure,
      };

      const backendParams: BackendKeyframeParams = {
        equations,
        view: backendView,
        color,
      };

      if (ifsTransforms !== undefined) {
        backendParams.ifs_transforms = ifsTransforms;
      }
      if (lsystemAngle !== undefined) {
        backendParams.lsystem_angle = lsystemAngle;
      }
      if (lsystemStepLength !== undefined) {
        backendParams.lsystem_step_length = lsystemStepLength;
      }
      if (lsystemRules !== undefined) {
        backendParams.lsystem_rules = lsystemRules;
      }

      return {
        time: kf.time,
        params: backendParams,
        easing: kf.easing,
      };
    }),
  };
}

/**
 * Convert backend Timeline to frontend Timeline format.
 */
export function fromBackendTimeline(data: Record<string, unknown>): Timeline {
  const duration = isNumber(data['duration']) ? data['duration'] : 10;
  const fps = isNumber(data['fps']) ? data['fps'] : 30;
  const rawKeyframes = Array.isArray(data['keyframes']) ? data['keyframes'] : [];
  const keyframes = rawKeyframes.filter(isRecord).map((kf) => {
    const rawParams = isRecord(kf['params']) ? kf['params'] : {};
    const rawView = isRecord(rawParams['view'])
      ? rawParams['view']
      : isRecord(rawParams['render'])
        ? rawParams['render']
        : {};
    const rawColor = isRecord(rawParams['color']) ? rawParams['color'] : {};

    const view = {
      zoom: isNumber(rawView['zoom']) ? rawView['zoom'] : 1.0,
      offsetX: isNumber(rawView['offset_x'])
        ? rawView['offset_x']
        : isNumber(rawView['offsetX'])
          ? rawView['offsetX']
          : 0,
      offsetY: isNumber(rawView['offset_y'])
        ? rawView['offset_y']
        : isNumber(rawView['offsetY'])
          ? rawView['offsetY']
          : 0,
      gamma: isNumber(rawView['gamma']) ? rawView['gamma'] : 2.0,
      exposure: isNumber(rawView['exposure']) ? rawView['exposure'] : 3.0,
    };

    const color: Pick<ColorSettings, 'background' | 'foreground'> = {
      background: isRgbTuple(rawColor['background']) ? rawColor['background'] : [0, 0, 0],
      foreground: isRgbTuple(rawColor['foreground']) ? rawColor['foreground'] : [1, 1, 1],
    };

    const params: KeyframeParams = {
      equations: isAttractorEquations(rawParams['equations']) ? rawParams['equations'] : { a: 0, b: 0, c: 0, d: 0 },
      view,
      color,
    };

    const rawIfsTransforms = rawParams['ifs_transforms'] ?? rawParams['ifsTransforms'];
    if (Array.isArray(rawIfsTransforms)) {
      params.ifsTransforms = rawIfsTransforms.filter(isIFSTransform).map((t) => ({ ...t }));
    }

    const rawLSystemAngle = rawParams['lsystem_angle'] ?? rawParams['lsystemAngle'];
    if (isNumber(rawLSystemAngle)) {
      params.lsystemAngle = rawLSystemAngle;
    }

    const rawLSystemStepLength = rawParams['lsystem_step_length'] ?? rawParams['lsystemStepLength'];
    if (isNumber(rawLSystemStepLength)) {
      params.lsystemStepLength = rawLSystemStepLength;
    }

    const rawLSystemRules = rawParams['lsystem_rules'] ?? rawParams['lsystemRules'];
    if (Array.isArray(rawLSystemRules)) {
      params.lsystemRules = rawLSystemRules.filter(isLSystemRule).map((r) => ({ ...r }));
    }

    const rawEasing = kf['easing'];
    const easing: EasingType = isString(rawEasing) && ['linear', 'easeInQuad', 'easeOutQuad', 'easeInOutQuad', 'easeInCubic', 'easeOutCubic', 'easeInOutCubic'].includes(rawEasing)
      ? (rawEasing as EasingType)
      : 'linear';

    return {
      time: isNumber(kf['time']) ? kf['time'] : 0,
      params,
      easing,
    };
  });

  return {
    duration,
    fps,
    keyframes,
  };
}
