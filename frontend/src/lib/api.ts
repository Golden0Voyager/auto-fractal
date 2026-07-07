import type {
  AnimationPreset,
  BackendAnimationRequest,
  BackendRenderSettings,
  CliffordParams,
  Preset,
  Timeline,
} from './types';
import { isLSystemParams, isIFSParams } from './types';
import {
  fromBackendParams,
  toBackendParams,
  fromBackendTimeline,
  toBackendTimeline,
} from './paramConvert';
import { API_BASE } from './apiBase';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`API error ${response.status}: ${error}`);
  }

  return response.json() as Promise<T>;
}

export async function savePreset(params: CliffordParams, name = '未命名预设'): Promise<Preset> {
  const backendParams = toBackendParams(params);
  return request<Preset>('/api/v1/params/presets', {
    method: 'POST',
    body: JSON.stringify({ params: backendParams, name, is_animation: false }),
  });
}

export async function saveAnimationPreset(
  params: CliffordParams,
  timeline: Timeline,
  name = '未命名动画'
): Promise<AnimationPreset> {
  const backendParams = toBackendParams(params);
  return request<AnimationPreset>('/api/v1/params/presets', {
    method: 'POST',
    body: JSON.stringify({
      params: backendParams,
      name,
      timeline: toBackendTimeline(timeline),
      is_animation: true,
    }),
  });
}

export async function listPresets(): Promise<Preset[]> {
  const raw = await request<Record<string, unknown>[]>('/api/v1/params/presets');
  return raw.map((preset) => {
    const mapped: Preset = {
      id: preset.id as string,
      name: preset.name as string,
      family: preset.family as string,
      params: fromBackendParams(preset.params as Record<string, unknown>),
      createdAt: (preset.created_at as string | undefined) || (preset.createdAt as string | undefined) || '',
    };
    if (preset.is_animation !== undefined && preset.is_animation !== null) {
      mapped.isAnimation = preset.is_animation as boolean;
    }
    if (preset.timeline !== undefined && preset.timeline !== null) {
      mapped.timeline = fromBackendTimeline(preset.timeline as Record<string, unknown>);
    }
    return mapped;
  });
}

export async function getPreset(id: string): Promise<Preset> {
  const raw = await request<Record<string, unknown>>(`/api/v1/params/presets/${id}`);
  const mapped: Preset = {
    id: raw.id as string,
    name: raw.name as string,
    family: raw.family as string,
    params: fromBackendParams(raw.params as Record<string, unknown>),
    createdAt: (raw.created_at as string | undefined) || (raw.createdAt as string | undefined) || '',
  };
  if (raw.is_animation !== undefined && raw.is_animation !== null) {
    mapped.isAnimation = raw.is_animation as boolean;
  }
  if (raw.timeline !== undefined && raw.timeline !== null) {
    mapped.timeline = fromBackendTimeline(raw.timeline as Record<string, unknown>);
  }
  return mapped;
}

export async function deletePreset(id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/api/v1/params/presets/${id}`, {
    method: 'DELETE',
  });
}

export async function listBuiltinPresets(): Promise<{ presets: string[] }> {
  return request<{ presets: string[] }>('/api/v1/params/clifford/builtins');
}

export function buildAnimationRequest(
  params: CliffordParams,
  timeline: Timeline
): BackendAnimationRequest {
  // Build the backend payload directly from the typed frontend params so that
  // the animation request stays in sync with the full params schema without
  // an unsafe cast.  This ensures output_recipe (not legacy render fields)
  // carries the user-set width/height/iterations/format/color_space, and
  // color uses blend_mode.
  const render: BackendRenderSettings = {
    zoom: params.render.zoom,
    gamma: params.render.gamma,
    exposure: params.render.exposure,
    offset_x: params.render.offsetX,
    offset_y: params.render.offsetY,
  };
  if (!isLSystemParams(params)) {
    render.splat_mode = params.render.splatMode;
  }

  const baseRequest: BackendAnimationRequest = {
    family: params.family,
    version: '1.0.0',
    timeline: toBackendTimeline(timeline),
    render,
    output_recipe: {
      iterations: params.outputRecipe.iterations,
      width: params.outputRecipe.width,
      height: params.outputRecipe.height,
      dpi: params.outputRecipe.dpi,
      format: params.outputRecipe.format,
      color_space: params.outputRecipe.colorSpace,
    },
    color: {
      palette: params.color.palette,
      blend_mode: params.color.blendMode,
    },
  };

  // Add L-System fields
  if (isLSystemParams(params)) {
    baseRequest.axiom = params.axiom;
    baseRequest.iterations = params.iterations;
    baseRequest.starting_angle = params.startingAngle;
    baseRequest.draw_symbols = params.drawSymbols;
    baseRequest.push_pop_symbols = params.pushPopSymbols;
    baseRequest.turn_symbols = {
      left: params.turnSymbols.left,
      right: params.turnSymbols.right,
    };
  }

  // Add IFS fields
  if (isIFSParams(params)) {
    baseRequest.affine_mode = params.affineMode;
    baseRequest.initial_x = params.initialX;
    baseRequest.initial_y = params.initialY;
    baseRequest.color_by_transform = params.colorByTransform;
    baseRequest.iterations = params.iterations;
  }

  return baseRequest;
}
