import { getDefaultParams } from './paramBridge';
import type { CliffordParams, View } from './types';

export function switchFamily(
  prev: CliffordParams,
  family: CliffordParams['family']
): CliffordParams {
  const defaults = getDefaultParams(family);
  const commonView = {
    zoom: prev.view.zoom,
    offsetX: prev.view.offsetX,
    offsetY: prev.view.offsetY,
    gamma: prev.view.gamma,
    exposure: prev.view.exposure,
  };
  const commonPreview = {
    density: prev.preview.density,
    chaos: prev.preview.chaos,
    quality: prev.preview.quality,
  };
  if (defaults.family === 'lsystem') {
    return {
      ...defaults,
      view: { ...defaults.view, ...commonView },
      color: prev.color,
      preview: commonPreview,
    };
  }
  return {
    ...defaults,
    view: { ...defaults.view, ...commonView } as View,
    color: prev.color,
    preview: commonPreview,
  };
}
