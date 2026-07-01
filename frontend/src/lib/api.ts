import type {
  AnimationPreset,
  BackendAnimationRequest,
  BackendKeyframe,
  BackendRenderSettings,
  BackendTimeline,
  CliffordParams,
  Keyframe,
  Preset,
  Timeline,
} from './types';
import { isLSystemParams } from './types';
import { fromBackendParams, toBackendParams } from './paramConvert';
import { API_BASE } from './apiBase';

function toBackendKeyframe(keyframe: Keyframe): BackendKeyframe {
  const { render } = keyframe.params;
  return {
    time: keyframe.time,
    params: {
      equations: keyframe.params.equations,
      render: {
        zoom: render.zoom,
        offset_x: render.offsetX,
        offset_y: render.offsetY,
        gamma: render.gamma,
        exposure: render.exposure,
      },
      color: keyframe.params.color,
      ifs_transforms: keyframe.params.ifsTransforms,
      lsystem_angle: keyframe.params.lsystemAngle,
      lsystem_step_length: keyframe.params.lsystemStepLength,
      lsystem_rules: keyframe.params.lsystemRules,
    },
    easing: keyframe.easing,
  };
}

function toBackendTimeline(timeline: Timeline): BackendTimeline {
  return {
    duration: timeline.duration,
    fps: timeline.fps,
    keyframes: timeline.keyframes.map(toBackendKeyframe),
  };
}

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
      timeline: timeline as unknown as Record<string, unknown>,
      is_animation: true,
    }),
  });
}

export async function listPresets(): Promise<Preset[]> {
  const raw = await request<Preset[]>('/api/v1/params/presets');
  return raw.map((preset) => ({
    ...preset,
    params: fromBackendParams(preset.params as unknown as Record<string, unknown>),
  }));
}

export async function getPreset(id: string): Promise<Preset> {
  const raw = await request<Preset>(`/api/v1/params/presets/${id}`);
  return {
    ...raw,
    params: fromBackendParams(raw.params as unknown as Record<string, unknown>),
  };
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

  return {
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
}
