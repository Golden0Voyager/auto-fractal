import type {
  AttractorParams,
  BackendAnimationRequest,
  BackendView,
  CliffordParams,
  CreationSnapshot,
  FractalFamily,
  FractalParams,
  IFSSpecific,
  Timeline,
  VisualAnchor,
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

export async function listVisualAnchors(): Promise<VisualAnchor[]> {
  const raw = await request<Record<string, unknown>[]>('/api/v1/visual-anchors');
  return raw.map((anchor) => ({
    id: anchor.id as string,
    family: anchor.family as FractalFamily,
    name: anchor.name as string,
    params: fromBackendParams(anchor.params as Record<string, unknown>),
  }));
}

export async function getVisualAnchor(id: string): Promise<VisualAnchor> {
  const raw = await request<Record<string, unknown>>(`/api/v1/visual-anchors/${id}`);
  return {
    id: raw.id as string,
    family: raw.family as FractalFamily,
    name: raw.name as string,
    params: fromBackendParams(raw.params as Record<string, unknown>),
  };
}

export async function listSnapshots(): Promise<CreationSnapshot[]> {
  const raw = await request<Record<string, unknown>[]>('/api/v1/snapshots');
  return raw.map((snapshot) => {
    const mapped: CreationSnapshot = {
      id: snapshot.id as string,
      family: snapshot.family as FractalFamily,
      name: snapshot.name as string,
      params: fromBackendParams(snapshot.params as Record<string, unknown>),
      timeline: snapshot.timeline
        ? fromBackendTimeline(snapshot.timeline as Record<string, unknown>)
        : null,
      createdAt: (snapshot.created_at as string | undefined) || '',
    };
    return mapped;
  });
}

export async function createSnapshot(
  params: FractalParams,
  name: string,
  timeline: Timeline | null = null,
): Promise<CreationSnapshot> {
  const backendParams = toBackendParams(params);
  const body: Record<string, unknown> = { params: backendParams, name };
  if (timeline !== null) {
    body.timeline = toBackendTimeline(timeline);
  }
  const raw = await request<Record<string, unknown>>('/api/v1/snapshots', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return {
    id: raw.id as string,
    family: raw.family as FractalFamily,
    name: raw.name as string,
    params: fromBackendParams(raw.params as Record<string, unknown>),
    timeline: raw.timeline
      ? fromBackendTimeline(raw.timeline as Record<string, unknown>)
      : null,
    createdAt: (raw.created_at as string | undefined) || '',
  };
}

export async function deleteSnapshot(id: string): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/api/v1/snapshots/${id}`, {
    method: 'DELETE',
  });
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
  const view: BackendView = {
    zoom: params.view.zoom,
    gamma: params.view.gamma,
    exposure: params.view.exposure,
    offset_x: params.view.offsetX,
    offset_y: params.view.offsetY,
  };
  if (!isLSystemParams(params)) {
    view.splat_mode = (params as AttractorParams | IFSSpecific).view.splatMode;
  }

  const baseRequest: BackendAnimationRequest = {
    family: params.family,
    version: '1.0.0',
    timeline: toBackendTimeline(timeline),
    view,
    output_recipe: {
      iterations: params.outputRecipe.iterations,
      width: params.outputRecipe.width,
      height: params.outputRecipe.height,
      dpi: params.outputRecipe.dpi,
      format: params.outputRecipe.format,
      color_space: params.outputRecipe.colorSpace,
      device: params.outputRecipe.device,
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
