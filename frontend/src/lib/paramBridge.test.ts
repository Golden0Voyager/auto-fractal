import { describe, it, expect } from 'vitest';
import {
  applySliderChange,
  DEFAULT_PARAMS,
  getParamValue,
  paramsToSliderValues,
  randomizeParams,
  setParamValue,
  SENSORY_MAPPINGS,
  sliderToParam,
} from './paramBridge';

describe('paramBridge', () => {
  it('returns default parameter values', () => {
    expect(DEFAULT_PARAMS.family).toBe('clifford');
    expect(DEFAULT_PARAMS.equations.a).toBe(-1.4);
    expect(DEFAULT_PARAMS.color.blendMode).toBe('normal');
  });

  it('reads nested parameter values', () => {
    expect(getParamValue(DEFAULT_PARAMS, 'render.gamma')).toBe(1.0);
    expect(getParamValue(DEFAULT_PARAMS, 'equations.a')).toBe(-1.4);
  });

  it('sets nested parameter values immutably', () => {
    const updated = setParamValue(DEFAULT_PARAMS, 'render.gamma', 2.0);
    expect(updated.render.gamma).toBe(2.0);
    expect(DEFAULT_PARAMS.render.gamma).toBe(1.0);
  });

  it('maps slider value to parameter value', () => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === 'lifeTension')!;
    expect(sliderToParam(mapping, 0)).toBeCloseTo(0.1, 2);
    expect(sliderToParam(mapping, 100)).toBeCloseTo(10.0, 2);
  });

  it('applies slider change to parameters', () => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === 'chaosErosion')!;
    const updated = applySliderChange(DEFAULT_PARAMS, mapping, 50);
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
    const randomized = randomizeParams(DEFAULT_PARAMS);

    expect(randomized.equations.a).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.a).toBeLessThanOrEqual(3);
    expect(randomized.equations.b).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.b).toBeLessThanOrEqual(3);
    expect(randomized.equations.c).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.c).toBeLessThanOrEqual(3);
    expect(randomized.equations.d).toBeGreaterThanOrEqual(-3);
    expect(randomized.equations.d).toBeLessThanOrEqual(3);

    expect(randomized.render).toEqual(DEFAULT_PARAMS.render);
    expect(randomized.color).toEqual(DEFAULT_PARAMS.color);

    const allSame =
      randomized.equations.a === DEFAULT_PARAMS.equations.a &&
      randomized.equations.b === DEFAULT_PARAMS.equations.b &&
      randomized.equations.c === DEFAULT_PARAMS.equations.c &&
      randomized.equations.d === DEFAULT_PARAMS.equations.d;
    expect(allSame).toBe(false);
  });
});
