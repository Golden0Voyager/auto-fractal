import { describe, it, expect } from 'vitest';
import { toBackendParams, fromBackendParams } from './paramConvert';
import { DEFAULT_PARAMS } from './paramBridge';
import type { AttractorParams, CliffordParams, IFSSpecific, LSystemSpecific } from './types';

describe('paramConvert', () => {
  const sampleParams: CliffordParams = {
    family: 'clifford',
    version: '1.0.0',
    equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
    render: {
      zoom: 2.5,
      offsetX: 0.5,
      offsetY: -0.3,
      gamma: 1.0,
      exposure: 1.0,
      splatMode: 'gaussian',
    },
    outputRecipe: {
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

  describe('toBackendParams', () => {
    it('converts offsetX/offsetY to offset_x/offset_y', () => {
      const backend = toBackendParams(sampleParams);
      const render = backend['render'] as Record<string, unknown>;
      expect(render['offset_x']).toBe(0.5);
      expect(render['offset_y']).toBe(-0.3);
      expect(render['offsetX']).toBeUndefined();
      expect(render['offsetY']).toBeUndefined();
    });

    it('serializes outputRecipe separately from render', () => {
      const backend = toBackendParams(sampleParams);
      expect(backend['output_recipe']).toEqual({
        iterations: sampleParams.outputRecipe.iterations,
        width: sampleParams.outputRecipe.width,
        height: sampleParams.outputRecipe.height,
        dpi: sampleParams.outputRecipe.dpi,
        format: sampleParams.outputRecipe.format,
        color_space: sampleParams.outputRecipe.colorSpace,
      });
      const render = backend['render'] as Record<string, unknown>;
      expect(render).not.toHaveProperty('width');
      expect(render).not.toHaveProperty('iterations');
      expect(render).not.toHaveProperty('format');
    });

    it('trims render to only output-related fields', () => {
      const backend = toBackendParams(sampleParams);
      const render = backend['render'] as Record<string, unknown>;
      expect(render['zoom']).toBe(2.5);
      expect(render['gamma']).toBe(1.0);
      expect(render['exposure']).toBe(1.0);
      expect(render['splat_mode']).toBe('gaussian');
    });

    it('preserves preview field in backend format', () => {
      const backend = toBackendParams(sampleParams);
      expect(backend['preview']).toEqual({ density: 1.0, chaos: 0.27, quality: 'balanced' });
    });

    it('preserves color.foreground and converts blendMode to blend_mode', () => {
      const backend = toBackendParams(sampleParams);
      const color = backend['color'] as Record<string, unknown>;
      expect(color['foreground']).toEqual([1.0, 1.0, 1.0]);
      expect(color['blend_mode']).toBe('normal');
      expect(color['blendMode']).toBeUndefined();
      expect(color['palette']).toBe('inferno');
      expect(color['background']).toEqual([0.0, 0.0, 0.0]);
    });

    it('preserves top-level fields', () => {
      const backend = toBackendParams(sampleParams);
      expect(backend['family']).toBe('clifford');
      expect(backend['version']).toBe('1.0.0');
      expect(backend['equations']).toEqual({ a: -1.4, b: 1.6, c: 1.0, d: 0.7 });
    });
  });

  describe('fromBackendParams', () => {
    it('converts offset_x/offset_y to offsetX/offsetY', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
        render: {
          zoom: 2.5,
          offset_x: 0.5,
          offset_y: -0.3,
          gamma: 1.0,
          exposure: 1.0,
        },
        output_recipe: {
          iterations: 10_000_000,
          width: 1920,
          height: 1080,
          dpi: 300,
          format: 'png',
          color_space: 'sRGB',
        },
        color: {
          palette: 'inferno',
          background: [0.0, 0.0, 0.0],
        },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.render.offsetX).toBe(0.5);
      expect(result.render.offsetY).toBe(-0.3);
      expect(result.outputRecipe.width).toBe(1920);
      expect(result.outputRecipe.format).toBe('png');
    });

    it('migrates legacy render fields into outputRecipe', () => {
      const backend = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
        render: {
          zoom: 2.5,
          offset_x: 0,
          offset_y: 0,
          gamma: 2,
          exposure: 3,
          splat_mode: 'gaussian',
          iterations: 7_000_000,
          width: 4096,
          height: 2160,
          format: 'png',
        },
        color: { palette: 'inferno', background: [0, 0, 0], foreground: [1, 1, 1], blend_mode: 'normal' },
        preview: { density: 5, chaos: 0.5, quality: 'balanced' },
      };
      const params = fromBackendParams(backend) as AttractorParams;
      expect(params.outputRecipe.iterations).toBe(7_000_000);
      expect(params.outputRecipe.width).toBe(4096);
      expect(params.outputRecipe.format).toBe('png');
      expect(params.render).not.toHaveProperty('width');
      expect(params.render).not.toHaveProperty('iterations');
    });

    it('fills in default outputRecipe when missing from backend', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.outputRecipe.format).toBe('tiff');
      expect(result.outputRecipe.iterations).toBe(10_000_000);
      expect(result.outputRecipe.width).toBe(1920);
      expect(result.render.splatMode).toBe('gaussian');
    });

    it('fills in default preview when missing from backend', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.preview).toEqual({ density: 5.0, chaos: 0.5, quality: 'balanced' });
    });

    it('fills in default foreground and blendMode when missing from older backend', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'viridis', background: [0.1, 0.1, 0.1] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.color.foreground).toEqual([1.0, 1.0, 1.0]);
      expect(result.color.blendMode).toBe('normal');
      expect(result.color.palette).toBe('viridis');
      expect(result.color.background).toEqual([0.1, 0.1, 0.1]);
    });

    it('reads blend_mode from backend (snake_case)', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'inferno', background: [0, 0, 0], foreground: [0.5, 0.5, 0.5], blend_mode: 'screen' },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.color.blendMode).toBe('screen');
      expect(result.color.foreground).toEqual([0.5, 0.5, 0.5]);
    });

    it('preserves existing preview if present in backend data', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        preview: { density: 5.0, chaos: 0.5, quality: 'refined' },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.preview).toEqual({ density: 5.0, chaos: 0.5, quality: 'refined' });
    });
  });

  describe('round-trip', () => {
    it('preserves values through toBackend → fromBackend', () => {
      const backend = toBackendParams(sampleParams);
      const roundTripped = fromBackendParams(backend) as AttractorParams;

      expect(roundTripped.render.offsetX).toBe(sampleParams.render.offsetX);
      expect(roundTripped.render.offsetY).toBe(sampleParams.render.offsetY);
      expect(roundTripped.render.zoom).toBe(sampleParams.render.zoom);
      expect(roundTripped.outputRecipe.iterations).toBe(sampleParams.outputRecipe.iterations);
      expect(roundTripped.outputRecipe.width).toBe(sampleParams.outputRecipe.width);
      expect(roundTripped.outputRecipe.format).toBe(sampleParams.outputRecipe.format);
      expect(roundTripped.equations).toEqual(sampleParams.equations);
      expect(roundTripped.family).toBe(sampleParams.family);
      expect(roundTripped.version).toBe(sampleParams.version);
    });

    it('preserves frontend-only fields through round-trip', () => {
      const backend = toBackendParams(sampleParams);
      const roundTripped = fromBackendParams(backend) as AttractorParams;

      // preview is now preserved by toBackend and restored by fromBackend
      expect(roundTripped.preview).toEqual({ density: 1.0, chaos: 0.27, quality: 'balanced' });
      // foreground and blend_mode are preserved (blend_mode → blendMode)
      expect(roundTripped.color.foreground).toEqual([1.0, 1.0, 1.0]);
      expect(roundTripped.color.blendMode).toBe('normal');
      // palette and background are preserved
      expect(roundTripped.color.palette).toBe(sampleParams.color.palette);
      expect(roundTripped.color.background).toEqual(sampleParams.color.background);
    });

    it('works with DEFAULT_PARAMS', () => {
      const backend = toBackendParams(DEFAULT_PARAMS);
      const roundTripped = fromBackendParams(backend) as AttractorParams;

      expect(roundTripped.render.offsetX).toBe(DEFAULT_PARAMS.render.offsetX);
      expect(roundTripped.render.offsetY).toBe(DEFAULT_PARAMS.render.offsetY);
      expect(roundTripped.outputRecipe).toEqual(DEFAULT_PARAMS.outputRecipe);
      expect(roundTripped.equations).toEqual(DEFAULT_PARAMS.equations);
    });

    it('preserves non-default colorSpace through round-trip', () => {
      const params: CliffordParams = {
        ...sampleParams,
        outputRecipe: {
          ...sampleParams.outputRecipe,
          colorSpace: 'AdobeRGB',
        },
      };

      const backend = toBackendParams(params);
      const outputRecipe = backend['output_recipe'] as Record<string, unknown>;
      expect(outputRecipe['color_space']).toBe('AdobeRGB');
      expect(outputRecipe['colorSpace']).toBeUndefined();

      const roundTripped = fromBackendParams(backend) as AttractorParams;
      expect(roundTripped.outputRecipe.colorSpace).toBe('AdobeRGB');
    });
  });

  describe('fromBackendParams — IFS', () => {
    it('reconstructs IFS transforms from backend payload', () => {
      const backendData = {
        family: 'ifs',
        version: '1.0.0',
        transforms: [
          { a: 0.0, b: 0.0, c: 0.0, d: 0.16, e: 0.0, f: 0.0, prob: 0.01 },
          { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0.0, f: 1.6, prob: 0.85 },
        ],
        affine_mode: 'random',
        iterations: 500_000,
        initial_x: 0,
        initial_y: 0,
        color_by_transform: true,
        render: {
          zoom: 0.4,
          offset_x: -0.1,
          offset_y: -2.0,
          gamma: 2.0,
          exposure: 3.0,
          splat_mode: 'gaussian',
        },
        output_recipe: {
          iterations: 10_000_000,
          width: 1920,
          height: 1080,
          dpi: 300,
          format: 'tiff',
          color_space: 'sRGB',
        },
        color: { palette: 'viridis', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as IFSSpecific;
      expect(result.family).toBe('ifs');
      expect(result.transforms).toHaveLength(2);
      expect(result.transforms[0]).toEqual({
        a: 0.0, b: 0.0, c: 0.0, d: 0.16, e: 0.0, f: 0.0, prob: 0.01,
      });
      expect(result.affineMode).toBe('random');
      expect(result.iterations).toBe(500_000);
      expect(result.render.offsetX).toBe(-0.1);
      expect(result.render.offsetY).toBe(-2.0);
      expect(result.outputRecipe.format).toBe('tiff');
    });

    it('fills defaults for missing optional IFS fields', () => {
      const backendData = {
        family: 'ifs',
        version: '1.0.0',
        transforms: [{ a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 1.0 }],
        render: { zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as IFSSpecific;
      expect(result.affineMode).toBe('random');
      expect(result.iterations).toBe(1_000_000);
      expect(result.colorByTransform).toBe(true);
      expect(result.preview).toEqual({ density: 5.0, chaos: 0.5, quality: 'balanced' });
      expect(result.outputRecipe.format).toBe('tiff');
    });
  });

  describe('fromBackendParams — L-System', () => {
    it('reconstructs L-System fields from backend payload', () => {
      const backendData = {
        family: 'lsystem',
        version: '1.0.0',
        axiom: 'F',
        rules: [{ symbol: 'F', replacement: 'F+F--F+F' }],
        iterations: 4,
        angle: 60,
        step_length: 10,
        starting_angle: 0,
        draw_symbols: 'F',
        push_pop_symbols: '[]',
        turn_symbols: { left: '+', right: '-' },
        render: {
          zoom: 1.0,
          offset_x: 0,
          offset_y: 0,
          gamma: 2.0,
          exposure: 3.0,
        },
        output_recipe: {
          iterations: 10_000_000,
          width: 1920,
          height: 1080,
          dpi: 300,
          format: 'tiff',
          color_space: 'sRGB',
        },
        color: { palette: 'viridis', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as LSystemSpecific;
      expect(result.family).toBe('lsystem');
      expect(result.axiom).toBe('F');
      expect(result.rules).toEqual([{ symbol: 'F', replacement: 'F+F--F+F' }]);
      expect(result.iterations).toBe(4);
      expect(result.angle).toBe(60);
      expect(result.stepLength).toBe(10);
      expect(result.startingAngle).toBe(0);
      expect(result.drawSymbols).toBe('F');
      expect(result.turnSymbols).toEqual({ left: '+', right: '-' });
      expect(result.render).not.toHaveProperty('splatMode');
    });

    it('fills defaults for missing L-System fields', () => {
      const backendData = {
        family: 'lsystem',
        version: '1.0.0',
        axiom: 'F',
        rules: [{ symbol: 'F', replacement: 'FF' }],
        iterations: 3,
        render: { zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as LSystemSpecific;
      expect(result.angle).toBe(25.0);
      expect(result.stepLength).toBe(10.0);
      expect(result.startingAngle).toBe(90.0);
      expect(result.drawSymbols).toBe('F');
      expect(result.pushPopSymbols).toBe('[]');
      expect(result.turnSymbols).toEqual({ left: '+', right: '-' });
      expect(result.outputRecipe.format).toBe('tiff');
    });
  });
});
