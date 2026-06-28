import type { AnimationPreset, CliffordParams, Preset, Timeline, AnimationRequest } from './types';
import { isLSystemParams } from './types';
import { toBackendParams, fromBackendParams } from './paramConvert';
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
): AnimationRequest {
  // Convert frontend camelCase render fields to backend snake_case so that
  // Pydantic can deserialize them correctly (offset_x / offset_y).
  const r = params.render as Record<string, unknown>;
  // L-System render omits splatMode and iterations; the backend fills defaults.
  const renderPayload: Record<string, unknown> = {
    width: r.width,
    height: r.height,
    zoom: r.zoom,
    offset_x: r.offsetX,
    offset_y: r.offsetY,
    gamma: r.gamma,
    exposure: r.exposure,
    format: r.format,
  };
  if (!isLSystemParams(params)) {
    renderPayload['iterations'] = r.iterations;
    renderPayload['splat_mode'] = r.splatMode;
  }
  return {
    family: params.family,
    version: '1.0.0',
    timeline,
    render: renderPayload as unknown as AnimationRequest['render'],
    color: {
      palette: params.color.palette,
      blendMode: params.color.blendMode,
    },
  };
}
