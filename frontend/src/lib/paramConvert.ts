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
  type RenderSettings,
  type Timeline,
  type KeyframeParams,
  type Keyframe,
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
 * - outputRecipe → output_recipe (trimmed render no longer carries width/height/iterations/format)
 * - Preserves preview, foreground, blend_mode for full schema sync
 * - IFS / L-System 走各自的载荷结构（transforms / axiom+rules）。
 */
export function toBackendParams(params: CliffordParams): Record<string, unknown> {
  const r = params.render;
  const backendRender: Record<string, unknown> = {
    zoom: r.zoom,
    gamma: r.gamma,
    exposure: r.exposure,
    offset_x: r.offsetX,
    offset_y: r.offsetY,
  };
  // L-System render does not include splat_mode.
  if (!isLSystemParams(params)) {
    backendRender.splat_mode = (r as RenderSettings).splatMode;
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
      render: backendRender,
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
      render: backendRender,
      output_recipe: outputRecipe,
      color,
      preview,
    };
  }

  return {
    family: params.family,
    version: params.version,
    equations: params.equations,
    render: backendRender,
    output_recipe: outputRecipe,
    color,
    preview,
  };
}

/**
 * Convert backend response params to frontend CliffordParams.
 * - offset_x → offsetX, offset_y → offsetY
 * - output_recipe → outputRecipe, falling back to legacy render.* fields
 * - Fills in default values for frontend-only fields
 * - Dispatches to IFS / L-System branches based on `family`
 */
export function fromBackendParams(data: Record<string, unknown>): CliffordParams {
  const raw = data as Record<string, Record<string, unknown>>;
  const family = (data['family'] as CliffordParams['family']) ?? 'clifford';

  const backendRecipe = (raw['output_recipe'] ?? {}) as Record<string, unknown>;
  const backendRender = raw['render'] ?? {};
  const {
    offset_x,
    offset_y,
    splat_mode,
    ...renderRest
  } = backendRender as Record<string, unknown>;

  const sharedRender = {
    zoom: (renderRest['zoom'] as number) ?? 1.0,
    offsetX: (offset_x as number) ?? 0,
    offsetY: (offset_y as number) ?? 0,
    gamma: (renderRest['gamma'] as number) ?? 2.0,
    exposure: (renderRest['exposure'] as number) ?? 3.0,
    splatMode: (splat_mode as RenderSettings['splatMode']) ?? 'gaussian',
  } as RenderSettings;

  const sharedOutputRecipe = {
    iterations: (backendRecipe['iterations'] as number) ?? (renderRest['iterations'] as number) ?? DEFAULT_OUTPUT_RECIPE.iterations,
    width: (backendRecipe['width'] as number) ?? (renderRest['width'] as number) ?? DEFAULT_OUTPUT_RECIPE.width,
    height: (backendRecipe['height'] as number) ?? (renderRest['height'] as number) ?? DEFAULT_OUTPUT_RECIPE.height,
    dpi: (backendRecipe['dpi'] as number) ?? DEFAULT_OUTPUT_RECIPE.dpi,
    format: (backendRecipe['format'] as OutputRecipe['format']) ?? (renderRest['format'] as OutputRecipe['format']) ?? DEFAULT_OUTPUT_RECIPE.format,
    colorSpace: (backendRecipe['color_space'] as OutputRecipe['colorSpace']) ?? DEFAULT_OUTPUT_RECIPE.colorSpace,
  } as OutputRecipe;

  const backendColor = (raw['color'] ?? {}) as Record<string, unknown>;

  const sharedColor = {
    palette: (backendColor['palette'] as ColorSettings['palette']) ?? 'inferno',
    background: (backendColor['background'] as [number, number, number]) ?? [0.0, 0.0, 0.0],
    foreground: (backendColor['foreground'] as [number, number, number]) ?? [...DEFAULT_FOREGROUND],
    blendMode: (backendColor['blend_mode'] as ColorSettings['blendMode'])
      ?? (backendColor['blendMode'] as ColorSettings['blendMode'])
      ?? DEFAULT_BLEND_MODE,
  } as ColorSettings;

  if (family === 'ifs') {
    return {
      family: 'ifs',
      version: (data['version'] as IFSSpecific['version']) ?? '1.0.0',
      transforms: ((data['transforms'] as IFSTransform[]) ?? []).map((t) => ({ ...t })),
      affineMode: (data['affine_mode'] as IFSSpecific['affineMode']) ?? 'random',
      iterations: (data['iterations'] as number) ?? 1_000_000,
      initialX: (data['initial_x'] as number) ?? 0,
      initialY: (data['initial_y'] as number) ?? 0,
      colorByTransform: (data['color_by_transform'] as boolean) ?? true,
      render: sharedRender,
      outputRecipe: sharedOutputRecipe,
      preview: (data['preview'] as PreviewSettings) ?? { ...DEFAULT_PREVIEW },
      color: sharedColor,
    } as IFSSpecific;
  }

  if (family === 'lsystem') {
    const { splatMode: _splat, ...lsRender } = sharedRender;
    void _splat;
    return {
      family: 'lsystem',
      version: (data['version'] as LSystemSpecific['version']) ?? '1.0.0',
      axiom: (data['axiom'] as string) ?? 'F',
      rules: ((data['rules'] as LSystemRule[]) ?? []).map((r) => ({ ...r })),
      iterations: (data['iterations'] as number) ?? 4,
      angle: (data['angle'] as number) ?? 25.0,
      stepLength: (data['step_length'] as number) ?? 10.0,
      startingAngle: (data['starting_angle'] as number) ?? 90.0,
      drawSymbols: (data['draw_symbols'] as string) ?? 'F',
      pushPopSymbols: (data['push_pop_symbols'] as string) ?? '[]',
      turnSymbols: {
        left: ((data['turn_symbols'] as Record<string, string>)?.['left']) ?? '+',
        right: ((data['turn_symbols'] as Record<string, string>)?.['right']) ?? '-',
      },
      render: lsRender,
      outputRecipe: sharedOutputRecipe,
      color: sharedColor,
      preview: (data['preview'] as PreviewSettings) ?? { ...DEFAULT_PREVIEW },
      lSystemPreview: {
        triggerMode: validateTriggerMode((data['lSystemPreview'] as Record<string, string> | undefined)?.['triggerMode']),
        precision: validatePrecision((data['lSystemPreview'] as Record<string, string> | undefined)?.['precision']),
      },
    } as LSystemSpecific;
  }

  return {
    family,
    version: (data['version'] as CliffordParams['version']) ?? '1.0.0',
    equations: data['equations'] as AttractorEquations,
    render: sharedRender,
    outputRecipe: sharedOutputRecipe,
    preview: (data['preview'] as PreviewSettings) ?? { ...DEFAULT_PREVIEW },
    color: sharedColor,
  } as CliffordParams;
}

/**
 * Convert frontend Timeline to backend-compatible format.
 */
export function toBackendTimeline(timeline: Timeline): BackendTimeline {
  return {
    duration: timeline.duration,
    fps: timeline.fps,
    keyframes: timeline.keyframes.map((kf) => {
      const { render, color, equations, ifsTransforms, lsystemAngle, lsystemStepLength, lsystemRules } = kf.params;
      const backendRender = {
        zoom: render.zoom,
        offset_x: render.offsetX,
        offset_y: render.offsetY,
        gamma: render.gamma,
        exposure: render.exposure,
      };

      const backendParams: Record<string, unknown> = {
        equations,
        render: backendRender,
        color,
      };

      if (ifsTransforms !== undefined) {
        backendParams['ifs_transforms'] = ifsTransforms;
      }
      if (lsystemAngle !== undefined) {
        backendParams['lsystem_angle'] = lsystemAngle;
      }
      if (lsystemStepLength !== undefined) {
        backendParams['lsystem_step_length'] = lsystemStepLength;
      }
      if (lsystemRules !== undefined) {
        backendParams['lsystem_rules'] = lsystemRules;
      }

      return {
        time: kf.time,
        params: backendParams as unknown as BackendKeyframeParams,
        easing: kf.easing,
      };
    }),
  };
}

/**
 * Convert backend Timeline to frontend Timeline format.
 */
export function fromBackendTimeline(data: Record<string, unknown>): Timeline {
  const duration = (data['duration'] as number) ?? 10;
  const fps = (data['fps'] as number) ?? 30;
  const keyframes = ((data['keyframes'] as Record<string, unknown>[]) ?? []).map((kf) => {
    const rawParams = (kf['params'] ?? {}) as Record<string, unknown>;
    const rawRender = (rawParams['render'] ?? {}) as Record<string, unknown>;
    const rawColor = (rawParams['color'] ?? {}) as Record<string, unknown>;

    const render = {
      zoom: (rawRender['zoom'] as number) ?? 1.0,
      offsetX: (rawRender['offset_x'] as number) ?? (rawRender['offsetX'] as number) ?? 0,
      offsetY: (rawRender['offset_y'] as number) ?? (rawRender['offsetY'] as number) ?? 0,
      gamma: (rawRender['gamma'] as number) ?? 2.0,
      exposure: (rawRender['exposure'] as number) ?? 1.0,
    };

    const color = {
      background: (rawColor['background'] as [number, number, number]) ?? [0, 0, 0],
      foreground: (rawColor['foreground'] as [number, number, number]) ?? [1, 1, 1],
    };

    const params: KeyframeParams = {
      equations: rawParams['equations'] as AttractorEquations,
      render,
      color,
    };

    if (rawParams['ifs_transforms'] !== undefined) {
      params.ifsTransforms = rawParams['ifs_transforms'] as IFSTransform[];
    } else if (rawParams['ifsTransforms'] !== undefined) {
      params.ifsTransforms = rawParams['ifsTransforms'] as IFSTransform[];
    }

    if (rawParams['lsystem_angle'] !== undefined) {
      params.lsystemAngle = rawParams['lsystem_angle'] as number;
    } else if (rawParams['lsystemAngle'] !== undefined) {
      params.lsystemAngle = rawParams['lsystemAngle'] as number;
    }

    if (rawParams['lsystem_step_length'] !== undefined) {
      params.lsystemStepLength = rawParams['lsystem_step_length'] as number;
    } else if (rawParams['lsystemStepLength'] !== undefined) {
      params.lsystemStepLength = rawParams['lsystemStepLength'] as number;
    }

    if (rawParams['lsystem_rules'] !== undefined) {
      params.lsystemRules = rawParams['lsystem_rules'] as LSystemRule[];
    } else if (rawParams['lsystemRules'] !== undefined) {
      params.lsystemRules = rawParams['lsystemRules'] as LSystemRule[];
    }

    return {
      time: (kf['time'] as number) ?? 0,
      params,
      easing: (kf['easing'] as EasingType) ?? 'linear',
    };
  });

  return {
    duration,
    fps,
    keyframes,
  };
}
