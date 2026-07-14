import { describe, it, expect } from 'vitest';
import type {
  View,
  BaseParams,
  IFSSpecific,
  LSystemSpecific,
  KeyframeParams,
  BackendView,
  BackendKeyframeView,
  BackendAnimationRequest,
  BackendKeyframeParams,
} from './types';

describe('View types', () => {
  it('View accepts a complete view object', () => {
    const view: View = {
      zoom: 2.5,
      offsetX: 0.5,
      offsetY: -0.3,
      gamma: 1.0,
      exposure: 1.0,
      splatMode: 'gaussian',
    };
    expect(view.splatMode).toBe('gaussian');
  });

  it('BaseParams uses view instead of render', () => {
    const params: BaseParams = {
      version: '1.0.0',
      equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
      view: {
        zoom: 2.5,
        offsetX: 0.5,
        offsetY: -0.3,
        gamma: 1.0,
        exposure: 1.0,
        splatMode: 'gaussian',
      },
      outputRecipe: {
        device: 'auto',
        iterations: 10_000_000,
        width: 1920,
        height: 1080,
        dpi: 300,
        format: 'png',
        colorSpace: 'sRGB',
      },
      preview: { density: 1.0, chaos: 0.27, quality: 'balanced' },
      color: {
        palette: 'inferno',
        background: [0.0, 0.0, 0.0],
        foreground: [1.0, 1.0, 1.0],
        blendMode: 'normal',
      },
    };
    expect(params.view.zoom).toBe(2.5);
    expect(params).not.toHaveProperty('render');
  });

  it('IFSSpecific uses view with splatMode', () => {
    const params: IFSSpecific = {
      family: 'ifs',
      version: '1.0.0',
      transforms: [{ a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 1.0 }],
      view: {
        zoom: 1.0,
        offsetX: 0.0,
        offsetY: 0.0,
        gamma: 1.0,
        exposure: 1.0,
        splatMode: 'binning',
      },
      outputRecipe: {
        device: 'auto',
        iterations: 10_000_000,
        width: 1920,
        height: 1080,
        dpi: 300,
        format: 'png',
        colorSpace: 'sRGB',
      },
      preview: { density: 1.0, chaos: 0.27, quality: 'balanced' },
      color: {
        palette: 'inferno',
        background: [0.0, 0.0, 0.0],
        foreground: [1.0, 1.0, 1.0],
        blendMode: 'normal',
      },
    };
    expect(params.view.splatMode).toBe('binning');
  });

  it('LSystemSpecific uses view without splatMode', () => {
    const params: LSystemSpecific = {
      family: 'lsystem',
      version: '1.0.0',
      axiom: 'F',
      rules: [{ symbol: 'F', replacement: 'FF' }],
      iterations: 3,
      angle: 25.0,
      stepLength: 10.0,
      startingAngle: 90.0,
      drawSymbols: 'F',
      pushPopSymbols: '[]',
      turnSymbols: { left: '+', right: '-' },
      view: {
        zoom: 1.0,
        offsetX: 0.0,
        offsetY: 0.0,
        gamma: 1.0,
        exposure: 1.0,
      },
      outputRecipe: {
        device: 'auto',
        iterations: 10_000_000,
        width: 1920,
        height: 1080,
        dpi: 300,
        format: 'png',
        colorSpace: 'sRGB',
      },
      color: {
        palette: 'inferno',
        background: [0.0, 0.0, 0.0],
        foreground: [1.0, 1.0, 1.0],
        blendMode: 'normal',
      },
      preview: { density: 1.0, chaos: 0.27, quality: 'balanced' },
      lSystemPreview: { triggerMode: 'manual', precision: 'medium' },
    };
    expect(params.view).not.toHaveProperty('splatMode');
  });

  it('KeyframeParams uses a pick of View', () => {
    const params: KeyframeParams = {
      equations: { a: 1, b: 2, c: 3, d: 4 },
      view: {
        zoom: 1.0,
        offsetX: 0.1,
        offsetY: -0.2,
        gamma: 2.0,
        exposure: 1.0,
      },
      color: { background: [0, 0, 0], foreground: [1, 1, 1] },
    };
    expect(params.view).not.toHaveProperty('splatMode');
    expect(params.view.zoom).toBe(1.0);
  });

  it('BackendView uses snake_case fields and optional splat_mode', () => {
    const view: BackendView = {
      zoom: 1.0,
      offset_x: 0.0,
      offset_y: 0.0,
      gamma: 1.0,
      exposure: 1.0,
      splat_mode: 'gaussian',
    };
    expect(view.splat_mode).toBe('gaussian');
  });

  it('BackendKeyframeView omits splat_mode', () => {
    const view: BackendKeyframeView = {
      zoom: 1.0,
      offset_x: 0.0,
      offset_y: 0.0,
      gamma: 1.0,
      exposure: 1.0,
    };
    expect(view).not.toHaveProperty('splat_mode');
  });

  it('BackendAnimationRequest uses view instead of render', () => {
    const request: BackendAnimationRequest = {
      family: 'clifford',
      version: '1.0.0',
      timeline: {
        duration: 1,
        fps: 30,
        keyframes: [],
      },
      view: {
        zoom: 1.0,
        offset_x: 0.0,
        offset_y: 0.0,
        gamma: 1.0,
        exposure: 1.0,
      },
      output_recipe: {
        device: 'auto',
        iterations: 10_000_000,
        width: 1920,
        height: 1080,
        dpi: 300,
        format: 'png',
        color_space: 'sRGB',
      },
      color: { palette: 'inferno', blend_mode: 'normal' },
    };
    expect(request.view.offset_x).toBe(0.0);
    expect(request).not.toHaveProperty('render');
  });

  it('BackendKeyframeParams uses view instead of render', () => {
    const params: BackendKeyframeParams = {
      equations: { a: 1, b: 2, c: 3, d: 4 },
      view: {
        zoom: 1.0,
        offset_x: 0.0,
        offset_y: 0.0,
        gamma: 1.0,
        exposure: 1.0,
      },
      color: { background: [0, 0, 0], foreground: [1, 1, 1] },
    };
    expect(params.view.offset_x).toBe(0.0);
    expect(params).not.toHaveProperty('render');
  });
});
