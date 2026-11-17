import { describe, it, expect } from 'vitest';
import {
  applySliderChange,
  DEFAULT_PARAMS,
  getDefaultParams,
  getParamValue,
  paramsToSliderValues,
  randomizeParams,
  setParamValue,
  SENSORY_MAPPINGS,
  sliderToParam,
} from './paramBridge';
import type { AttractorParams } from './types';

describe('paramBridge', () => {
  it('returns default parameter values', () => {
    expect(DEFAULT_PARAMS.family).toBe('clifford');
    expect(DEFAULT_PARAMS.equations.a).toBe(-1.4);
    expect(DEFAULT_PARAMS.color.blendMode).toBe('normal');
    expect(DEFAULT_PARAMS.view.splatMode).toBe('gaussian');
    expect(DEFAULT_PARAMS.preview.chaos).toBe(0.0);
  });

  it('reads nested parameter values', () => {
    expect(getParamValue(DEFAULT_PARAMS, 'view.gamma')).toBe(2.0);
    expect(getParamValue(DEFAULT_PARAMS, 'equations.a')).toBe(-1.4);
  });

  it('sets nested parameter values immutably', () => {
    const updated = setParamValue(DEFAULT_PARAMS, 'view.gamma', 2.0);
    expect(updated.view.gamma).toBe(2.0);
    expect(DEFAULT_PARAMS.view.gamma).toBe(2.0);
  });

  it('maps slider value to parameter value', () => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === 'density')!;
    expect(sliderToParam(mapping, 0)).toBeCloseTo(0.1, 2);
    expect(sliderToParam(mapping, 100)).toBeCloseTo(10.0, 2);
  });

  it('applies slider change to parameters', () => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === 'chaos')!;
    const updated = applySliderChange(DEFAULT_PARAMS, mapping, 50) as AttractorParams;
    expect(updated.preview.chaos).toBeCloseTo(0.5, 2);
  });

  it('round-trips slider values through parameters', () => {
    const sliders = paramsToSliderValues(DEFAULT_PARAMS);
    for (const mapping of SENSORY_MAPPINGS) {
      const value = sliders[mapping.name];
      const paramValue = sliderToParam(mapping, value);
      const roundTripped = paramsToSliderValues(
        setParamValue(DEFAULT_PARAMS, mapping.paramPath, paramValue)
      );
      expect(roundTripped[mapping.name]).toBeCloseTo(value, 5);
    }
  });

  it('randomizes equations within bounds while preserving other params', () => {
    const randomized = randomizeParams(DEFAULT_PARAMS) as AttractorParams;

    expect(randomized.equations.a).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.a).toBeLessThanOrEqual(3);
    expect(randomized.equations.b).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.b).toBeLessThanOrEqual(3);
    expect(randomized.equations.c).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.c).toBeLessThanOrEqual(3);
    expect(randomized.equations.d).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.d).toBeLessThanOrEqual(3);

    expect(randomized.view).toEqual(DEFAULT_PARAMS.view);
    expect(randomized.color).toEqual(DEFAULT_PARAMS.color);

    const allSame =
      randomized.equations.a === DEFAULT_PARAMS.equations.a &&
      randomized.equations.b === DEFAULT_PARAMS.equations.b &&
      randomized.equations.c === DEFAULT_PARAMS.equations.c &&
      randomized.equations.d === DEFAULT_PARAMS.equations.d;
    expect(allSame).toBe(false);
  });

  it('defaults splatMode to gaussian for all families', () => {
    const splat = (f: Parameters<typeof getDefaultParams>[0]) =>
      (getDefaultParams(f) as AttractorParams).view.splatMode;
    expect(splat('clifford')).toBe('gaussian');
    expect(splat('dejong')).toBe('gaussian');
    expect(splat('svensson')).toBe('gaussian');
    expect(splat('gumowskimira')).toBe('gaussian');
    expect(splat('hopalong')).toBe('gaussian');
    expect(splat('ikeda')).toBe('gaussian');
  });

  it('randomizes equations for new families within specific bounds', () => {
    const gum = randomizeParams(getDefaultParams('gumowskimira')) as AttractorParams;
    expect(gum.equations.a).toBeGreaterThanOrEqual(-1.0);
    expect(gum.equations.a).toBeLessThanOrEqual(1.0);
    expect(gum.equations.b).toBeGreaterThanOrEqual(0.5);
    expect(gum.equations.b).toBeLessThanOrEqual(1.0);

    const hop = randomizeParams(getDefaultParams('hopalong')) as AttractorParams;
    expect(hop.equations.a).toBeGreaterThanOrEqual(0.5);
    expect(hop.equations.a).toBeLessThanOrEqual(3.0);
    expect(hop.equations.c).toBeGreaterThanOrEqual(-2.0);
    expect(hop.equations.c).toBeLessThanOrEqual(2.0);

    const ike = randomizeParams(getDefaultParams('ikeda')) as AttractorParams;
    expect(ike.equations.a).toBeGreaterThanOrEqual(0.1);
    expect(ike.equations.a).toBeLessThanOrEqual(1.0);
    expect(ike.equations.d).toBeGreaterThanOrEqual(0.7);
    expect(ike.equations.d).toBeLessThanOrEqual(0.95);
  });
});
