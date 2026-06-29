import { getDefaultParams } from './paramBridge';
import type { CliffordParams, RenderSettings } from './types';

export function switchFamily(
  prev: CliffordParams,
  family: CliffordParams['family']
): CliffordParams {
  const defaults = getDefaultParams(family);
  const commonRender = {
    zoom: prev.render.zoom,
    offsetX: prev.render.offsetX,
    offsetY: prev.render.offsetY,
    gamma: prev.render.gamma,
    exposure: prev.render.exposure,
  };
  const commonPreview = {
    density: prev.preview.density,
    chaos: prev.preview.chaos,
    quality: prev.preview.quality,
  };
  if (defaults.family === 'lsystem') {
    return {
      ...defaults,
      render: { ...defaults.render, ...commonRender },
      color: prev.color,
      preview: commonPreview,
    };
  }
  return {
    ...defaults,
    render: { ...defaults.render, ...commonRender } as RenderSettings,
    color: prev.color,
    preview: commonPreview,
  };
}
