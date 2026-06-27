import {
  isIFSParams,
  isLSystemParams,
  type AttractorEquations,
  type CliffordParams,
  type ColorSettings,
  type PreviewSettings,
  type RenderSettings,
} from './types';

/** Default values for frontend-only fields not present in backend schema. */
const DEFAULT_PREVIEW: PreviewSettings = {
  density: 1.0,
  chaos: 0.27,
};

const DEFAULT_FOREGROUND: [number, number, number] = [1.0, 1.0, 1.0];
const DEFAULT_BLEND_MODE: ColorSettings['blendMode'] = 'normal';

const DEFAULT_FORMAT: RenderSettings['format'] = 'tiff';

/** Return a shallow copy of `obj` without the listed keys. */
function omit<T extends Record<string, unknown>, K extends keyof T>(
  obj: T,
  ...keys: K[]
): Omit<T, K> {
  const copy = { ...obj };
  for (const key of keys) {
    delete copy[key];
  }
  return copy;
}

/**
 * Convert frontend CliffordParams to backend-compatible format.
 * - offsetX → offset_x, offsetY → offset_y
 * - Strips frontend-only fields (preview, color.foreground, color.blendMode)
 * - IFS / L-System 走各自的载荷结构（transforms / axiom+rules）。
 */
export function toBackendParams(params: CliffordParams): Record<string, unknown> {
  const r = params.render;
  const baseRender: Record<string, unknown> = {
    width: r.width,
    height: r.height,
    zoom: r.zoom,
    gamma: r.gamma,
    exposure: r.exposure,
    format: r.format,
    offset_x: r.offsetX,
    offset_y: r.offsetY,
  };
  const color = omit(
    params.color as unknown as Record<string, unknown>,
    'foreground',
    'blendMode'
  );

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
      render: { ...baseRender, iterations: params.render.iterations, splat_mode: params.render.splatMode },
      color,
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
      render: baseRender,
      color,
    };
  }

  return {
    family: params.family,
    version: params.version,
    equations: params.equations,
    render: { ...baseRender, iterations: params.render.iterations, splat_mode: params.render.splatMode },
    color,
  };
}

/**
 * Convert backend response params to frontend CliffordParams.
 * - offset_x → offsetX, offset_y → offsetY
 * - Fills in default values for frontend-only fields
 */
export function fromBackendParams(data: Record<string, unknown>): CliffordParams {
  const raw = data as Record<string, Record<string, unknown>>;

  const backendRender = raw['render'] ?? {};
  const {
    offset_x,
    offset_y,
    splat_mode,
    ...renderRest
  } = backendRender as Record<string, unknown>;

  const backendColor = (raw['color'] ?? {}) as Record<string, unknown>;

  return {
    family: (data['family'] as CliffordParams['family']) ?? 'clifford',
    version: (data['version'] as CliffordParams['version']) ?? '1.0.0',
    equations: data['equations'] as AttractorEquations,
    render: {
      ...renderRest,
      offsetX: (offset_x as number) ?? 0,
      offsetY: (offset_y as number) ?? 0,
      format: (renderRest['format'] as RenderSettings['format']) ?? DEFAULT_FORMAT,
      splatMode: (splat_mode as RenderSettings['splatMode']) ?? 'gaussian',
    } as RenderSettings,
    preview: (data['preview'] as PreviewSettings) ?? { ...DEFAULT_PREVIEW },
    color: {
      ...backendColor,
      foreground: (backendColor['foreground'] as [number, number, number]) ?? [...DEFAULT_FOREGROUND],
      blendMode: (backendColor['blendMode'] as ColorSettings['blendMode']) ?? DEFAULT_BLEND_MODE,
    } as ColorSettings,
  } as CliffordParams;
}
