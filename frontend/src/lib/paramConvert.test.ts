import { describe, it, expect } from 'vitest';
import { toBackendParams, fromBackendParams } from './paramConvert';
import { DEFAULT_PARAMS } from './paramBridge';
import type { AttractorParams, CliffordParams } from './types';

describe('paramConvert', () => {
  const sampleParams: CliffordParams = {
    family: 'clifford',
    version: '1.0.0',
    equations: { a: -1.4, b: 1.6, c: 1.0, d: 0.7 },
    render: {
      iterations: 10_000_000,
      width: 1920,
      height: 1080,
      zoom: 2.5,
      offsetX: 0.5,
      offsetY: -0.3,
      gamma: 1.0,
      exposure: 1.0,
      format: 'png',
      splatMode: 'gaussian',
    },
    preview: { density: 1.0, chaos: 0.27 },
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

    it('preserves other render fields', () => {
      const backend = toBackendParams(sampleParams);
      const render = backend['render'] as Record<string, unknown>;
      expect(render['iterations']).toBe(10_000_000);
      expect(render['width']).toBe(1920);
      expect(render['height']).toBe(1080);
      expect(render['zoom']).toBe(2.5);
      expect(render['gamma']).toBe(1.0);
      expect(render['exposure']).toBe(1.0);
      expect(render['format']).toBe('png');
      expect(render['splat_mode']).toBe('gaussian');
    });

    it('strips frontend-only preview field', () => {
      const backend = toBackendParams(sampleParams);
      expect(backend['preview']).toBeUndefined();
    });

    it('strips frontend-only color.foreground and color.blendMode', () => {
      const backend = toBackendParams(sampleParams);
      const color = backend['color'] as Record<string, unknown>;
      expect(color['foreground']).toBeUndefined();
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
          iterations: 10_000_000,
          width: 1920,
          height: 1080,
          zoom: 2.5,
          offset_x: 0.5,
          offset_y: -0.3,
          gamma: 1.0,
          exposure: 1.0,
        },
        color: {
          palette: 'inferno',
          background: [0.0, 0.0, 0.0],
        },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.render.offsetX).toBe(0.5);
      expect(result.render.offsetY).toBe(-0.3);
    });

    it('fills in default format when missing from backend', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { iterations: 100, width: 100, height: 100, zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.render.format).toBe('tiff');
      expect(result.render.splatMode).toBe('gaussian');
    });

    it('fills in default preview when missing from backend', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { iterations: 100, width: 100, height: 100, zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.preview).toEqual({ density: 1.0, chaos: 0.27 });
    });

    it('fills in default foreground and blendMode when missing', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { iterations: 100, width: 100, height: 100, zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        color: { palette: 'viridis', background: [0.1, 0.1, 0.1] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.color.foreground).toEqual([1.0, 1.0, 1.0]);
      expect(result.color.blendMode).toBe('normal');
      expect(result.color.palette).toBe('viridis');
      expect(result.color.background).toEqual([0.1, 0.1, 0.1]);
    });

    it('preserves existing preview if present in backend data', () => {
      const backendData = {
        family: 'clifford',
        version: '1.0.0',
        equations: { a: 1, b: 1, c: 1, d: 1 },
        render: { iterations: 100, width: 100, height: 100, zoom: 1, offset_x: 0, offset_y: 0, gamma: 1, exposure: 1 },
        preview: { density: 5.0, chaos: 0.5 },
        color: { palette: 'inferno', background: [0, 0, 0] },
      };

      const result = fromBackendParams(backendData) as AttractorParams;
      expect(result.preview).toEqual({ density: 5.0, chaos: 0.5 });
    });
  });

  describe('round-trip', () => {
    it('preserves values through toBackend → fromBackend', () => {
      const backend = toBackendParams(sampleParams);
      const roundTripped = fromBackendParams(backend) as AttractorParams;

      expect(roundTripped.render.offsetX).toBe(sampleParams.render.offsetX);
      expect(roundTripped.render.offsetY).toBe(sampleParams.render.offsetY);
      expect(roundTripped.render.iterations).toBe(sampleParams.render.iterations);
      expect(roundTripped.render.width).toBe(sampleParams.render.width);
      expect(roundTripped.render.zoom).toBe(sampleParams.render.zoom);
      expect(roundTripped.render.format).toBe(sampleParams.render.format);
      expect(roundTripped.equations).toEqual(sampleParams.equations);
      expect(roundTripped.family).toBe(sampleParams.family);
      expect(roundTripped.version).toBe(sampleParams.version);
    });

    it('restores frontend-only fields with defaults after round-trip', () => {
      const backend = toBackendParams(sampleParams);
      const roundTripped = fromBackendParams(backend) as AttractorParams;

      // preview is stripped by toBackend, so fromBackend fills defaults
      expect(roundTripped.preview).toEqual({ density: 1.0, chaos: 0.27 });
      // foreground and blendMode are stripped, so fromBackend fills defaults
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
      expect(roundTripped.equations).toEqual(DEFAULT_PARAMS.equations);
    });
  });
});
