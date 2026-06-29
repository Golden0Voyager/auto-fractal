import type { CliffordParams, EasingType, IFSSpecific, IFSTransform, KeyframeParams, LSystemSpecific, Timeline } from './types';
import { isAttractorParams, isIFSParams, isLSystemParams } from './types';

export function ease(t: number, easing: EasingType): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'linear':
      return clamped;
    case 'easeInQuad':
      return clamped * clamped;
    case 'easeOutQuad':
      return 1 - (1 - clamped) * (1 - clamped);
    case 'easeInOutQuad':
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
    case 'easeInCubic':
      return clamped * clamped * clamped;
    case 'easeOutCubic':
      return 1 - Math.pow(1 - clamped, 3);
    case 'easeInOutCubic':
      return clamped < 0.5
        ? 4 * clamped * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
    default:
      return clamped;
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function lerpIFSTransforms(a: IFSTransform[], b: IFSTransform[], t: number): IFSTransform[] {
  if (a.length !== b.length) return t > 0.5 ? b.map((x) => ({ ...x })) : a.map((x) => ({ ...x }));
  return a.map((ta, i) => ({
    a: lerp(ta.a, b[i].a, t),
    b: lerp(ta.b, b[i].b, t),
    c: lerp(ta.c, b[i].c, t),
    d: lerp(ta.d, b[i].d, t),
    e: lerp(ta.e, b[i].e, t),
    f: lerp(ta.f, b[i].f, t),
    prob: lerp(ta.prob, b[i].prob, t),
  }));
}

function interpolateBetween(
  a: KeyframeParams,
  b: KeyframeParams,
  t: number,
  easing: EasingType
): KeyframeParams {
  const eased = ease(t, easing);
  const result: KeyframeParams = {
    equations: {
      a: lerp(a.equations.a, b.equations.a, eased),
      b: lerp(a.equations.b, b.equations.b, eased),
      c: lerp(a.equations.c, b.equations.c, eased),
      d: lerp(a.equations.d, b.equations.d, eased),
    },
    render: {
      zoom: lerp(a.render.zoom, b.render.zoom, eased),
      offsetX: lerp(a.render.offsetX, b.render.offsetX, eased),
      offsetY: lerp(a.render.offsetY, b.render.offsetY, eased),
      gamma: lerp(a.render.gamma, b.render.gamma, eased),
      exposure: lerp(a.render.exposure, b.render.exposure, eased),
    },
    color: {
      background: lerpRgb(a.color.background, b.color.background, eased),
      foreground: lerpRgb(a.color.foreground, b.color.foreground, eased),
    },
  };

  // IFS: linearly interpolate each coefficient of each transform
  if (a.ifsTransforms && b.ifsTransforms && a.ifsTransforms.length === b.ifsTransforms.length) {
    result.ifsTransforms = lerpIFSTransforms(a.ifsTransforms, b.ifsTransforms, eased);
  }

  // L-System: linearly interpolate angle and step length; hard-switch rules (matching backend)
  if (a.lsystemAngle !== undefined && b.lsystemAngle !== undefined) {
    result.lsystemAngle = lerp(a.lsystemAngle, b.lsystemAngle, eased);
  }
  if (a.lsystemStepLength !== undefined && b.lsystemStepLength !== undefined) {
    result.lsystemStepLength = lerp(a.lsystemStepLength, b.lsystemStepLength, eased);
  }
  if (a.lsystemRules && b.lsystemRules) {
    result.lsystemRules = eased > 0.5 ? b.lsystemRules : a.lsystemRules;
  }

  return result;
}

export function interpolateKeyframes(timeline: Timeline, time: number): KeyframeParams {
  const { keyframes } = timeline;
  if (keyframes.length === 0) {
    throw new Error('Timeline has no keyframes');
  }
  if (time <= keyframes[0].time) {
    return keyframes[0].params;
  }
  const last = keyframes[keyframes.length - 1];
  if (time >= last.time) {
    return last.params;
  }
  for (let i = 0; i < keyframes.length - 1; i++) {
    const k1 = keyframes[i];
    const k2 = keyframes[i + 1];
    if (k1.time <= time && time <= k2.time) {
      const duration = k2.time - k1.time;
      if (duration === 0) {
        return k1.params;
      }
      const t = (time - k1.time) / duration;
      return interpolateBetween(k1.params, k2.params, t, k1.easing);
    }
  }
  return last.params;
}

export function paramsAtTime(
  timeline: Timeline,
  time: number,
  baseParams: CliffordParams
): CliffordParams {
  if (timeline.keyframes.length === 0) {
    return baseParams;
  }
  const interpolated = interpolateKeyframes(timeline, time);

  const shared = {
    render: {
      ...baseParams.render,
      zoom: interpolated.render.zoom,
      offsetX: interpolated.render.offsetX,
      offsetY: interpolated.render.offsetY,
      gamma: interpolated.render.gamma,
      exposure: interpolated.render.exposure,
    },
    color: {
      ...baseParams.color,
      background: interpolated.color.background,
      foreground: interpolated.color.foreground,
    },
  };

  if (isIFSParams(baseParams)) {
    const ifsBase = baseParams as IFSSpecific;
    return {
      ...ifsBase,
      transforms: interpolated.ifsTransforms ?? ifsBase.transforms,
      render: shared.render,
      color: shared.color,
    } as CliffordParams;
  }

  if (isLSystemParams(baseParams)) {
    return {
      ...baseParams,
      angle: interpolated.lsystemAngle ?? baseParams.angle,
      stepLength: interpolated.lsystemStepLength ?? baseParams.stepLength,
      rules: interpolated.lsystemRules ?? baseParams.rules,
      ...shared,
    } as CliffordParams;
  }

  // Standard attractor families
  return {
    ...baseParams,
    equations: interpolated.equations,
    ...shared,
  } as CliffordParams;
}
