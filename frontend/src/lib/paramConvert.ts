import type { CliffordParams, ColorSettings, PreviewSettings, RenderSettings } from './types';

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
 */
export function toBackendParams(params: CliffordParams): Record<string, unknown> {
  return {
    family: params.family,
    version: params.version,
    equations: params.equations,
    render: {
      iterations: params.render.iterations,
      width: params.render.width,
      height: params.render.height,
      zoom: params.render.zoom,
      gamma: params.render.gamma,
      exposure: params.render.exposure,
      format: params.render.format,
      splat_mode: params.render.splatMode,
      offset_x: params.render.offsetX,
      offset_y: params.render.offsetY,
    },
    color: omit(params.color as unknown as Record<string, unknown>, 'foreground', 'blendMode'),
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
    equations: data['equations'] as CliffordParams['equations'],
    render: {
      ...renderRest,
      offsetX: (offset_x as number) ?? 0,
      offsetY: (offset_y as number) ?? 0,
      format: (renderRest['format'] as RenderSettings['format']) ?? DEFAULT_FORMAT,
      splatMode: (splat_mode as RenderSettings['splatMode']) ?? 'gaussian',
    } as CliffordParams['render'],
    preview: (data['preview'] as PreviewSettings) ?? { ...DEFAULT_PREVIEW },
    color: {
      ...backendColor,
      foreground: (backendColor['foreground'] as [number, number, number]) ?? [...DEFAULT_FOREGROUND],
      blendMode: (backendColor['blendMode'] as ColorSettings['blendMode']) ?? DEFAULT_BLEND_MODE,
    } as CliffordParams['color'],
  };
}
