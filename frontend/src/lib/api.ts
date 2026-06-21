import type { CliffordParams, Preset } from './types';
import { toBackendParams, fromBackendParams } from './paramConvert';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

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
  return request<Preset>(`/api/v1/params/presets?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    body: JSON.stringify(backendParams),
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
