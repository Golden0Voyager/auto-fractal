import { getDefaultParams } from './paramBridge';
import type { CliffordParams } from './types';

export function switchFamily(
  prev: CliffordParams,
  family: CliffordParams['family']
): CliffordParams {
  const defaults = getDefaultParams(family);
  return {
    ...defaults,
    render: {
      ...defaults.render,
      zoom: prev.render.zoom,
      offsetX: prev.render.offsetX,
      offsetY: prev.render.offsetY,
      gamma: prev.render.gamma,
      exposure: prev.render.exposure,
    },
    color: prev.color,
  };
}
