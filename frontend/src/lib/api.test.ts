import { describe, it, expect } from 'vitest';
import { buildAnimationRequest } from './api';
import type { BackendAnimationRequest, CliffordParams, Timeline } from './types';

describe('buildAnimationRequest', () => {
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
      iterations: 20_000_000,
      width: 2048,
      height: 1080,
      dpi: 300,
      format: 'png',
      colorSpace: 'DisplayP3',
    },
    preview: { density: 1.0, chaos: 0.27, quality: 'balanced' },
    color: {
      palette: 'inferno',
      background: [0.0, 0.0, 0.0],
      foreground: [1.0, 1.0, 1.0],
      blendMode: 'screen',
    },
  };

  const timeline: Timeline = {
    duration: 5,
    fps: 30,
    keyframes: [
      {
        time: 0,
        params: {
          equations: sampleParams.equations,
          render: {
            zoom: sampleParams.render.zoom,
            offsetX: sampleParams.render.offsetX,
            offsetY: sampleParams.render.offsetY,
            gamma: sampleParams.render.gamma,
            exposure: sampleParams.render.exposure,
          },
          color: {
            background: sampleParams.color.background,
            foreground: sampleParams.color.foreground,
          },
        },
        easing: 'linear',
      },
      {
        time: 1,
        params: {
          equations: { a: -1.0, b: 1.5, c: 0.5, d: 0.5 },
          render: { zoom: 3, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
          color: {
            background: [0.1, 0.1, 0.1],
            foreground: [0.9, 0.9, 0.9],
          },
        },
        easing: 'linear',
      },
    ],
  };

  it('carries outputRecipe fields into output_recipe on the backend payload', () => {
    const request: BackendAnimationRequest = buildAnimationRequest(sampleParams, timeline);

    expect(request.output_recipe).toBeDefined();
    expect(request.output_recipe.iterations).toBe(20_000_000);
    expect(request.output_recipe.width).toBe(2048);
    expect(request.output_recipe.height).toBe(1080);
    expect(request.output_recipe.dpi).toBe(300);
    expect(request.output_recipe.format).toBe('png');
    expect(request.output_recipe.color_space).toBe('DisplayP3');
  });

  it('maps render to view-only snake_case fields', () => {
    const request: BackendAnimationRequest = buildAnimationRequest(sampleParams, timeline);
    const { render } = request;

    expect(render.zoom).toBe(2.5);
    expect(render.offset_x).toBe(0.5);
    expect(render.offset_y).toBe(-0.3);
    expect(render.gamma).toBe(1.0);
    expect(render.exposure).toBe(1.0);
    expect(render.splat_mode).toBe('gaussian');

    expect(render).not.toHaveProperty('width');
    expect(render).not.toHaveProperty('height');
    expect(render).not.toHaveProperty('format');
    expect(render).not.toHaveProperty('iterations');
    expect(render).not.toHaveProperty('offsetX');
  });

  it('maps blendMode to blend_mode in color settings', () => {
    const request: BackendAnimationRequest = buildAnimationRequest(sampleParams, timeline);

    expect(request.color.palette).toBe('inferno');
    expect(request.color.blend_mode).toBe('screen');
    expect(request.color).not.toHaveProperty('blendMode');
  });

  it('preserves family, version and timeline', () => {
    const request: BackendAnimationRequest = buildAnimationRequest(sampleParams, timeline);

    expect(request.family).toBe('clifford');
    expect(request.version).toBe('1.0.0');
    expect(request.timeline.duration).toBe(timeline.duration);
    expect(request.timeline.fps).toBe(timeline.fps);
    expect(request.timeline.keyframes).toHaveLength(timeline.keyframes.length);
  });

  it('serializes keyframe render fields as snake_case', () => {
    const request: BackendAnimationRequest = buildAnimationRequest(sampleParams, timeline);
    const firstKeyframe = request.timeline.keyframes[0];

    expect(firstKeyframe.params.render.offset_x).toBe(0.5);
    expect(firstKeyframe.params.render.offset_y).toBe(-0.3);
    expect(firstKeyframe.params.render.zoom).toBe(2.5);
    expect(firstKeyframe.params.render.gamma).toBe(1.0);
    expect(firstKeyframe.params.render.exposure).toBe(1.0);
    expect(firstKeyframe.params.render).not.toHaveProperty('offsetX');
    expect(firstKeyframe.params.render).not.toHaveProperty('offsetY');
  });

  it('omits preview and equations from the animation payload', () => {
    const request: BackendAnimationRequest = buildAnimationRequest(sampleParams, timeline);

    expect(request).not.toHaveProperty('preview');
    expect(request).not.toHaveProperty('equations');
  });

  describe('family-specific keyframe serialization', () => {
    const ifsParams: CliffordParams = {
      family: 'ifs',
      version: '1.0.0',
      transforms: [
        { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 0.5 },
        { a: 0.5, b: 0, c: 0, d: 0.5, e: 0.5, f: 0.5, prob: 0.5 },
      ],
      affineMode: 'random',
      iterations: 10000,
      initialX: 0,
      initialY: 0,
      colorByTransform: true,
      render: {
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        gamma: 1,
        exposure: 1,
        splatMode: 'gaussian',
      },
      outputRecipe: sampleParams.outputRecipe,
      preview: sampleParams.preview,
      color: sampleParams.color,
    };

    const ifsTimeline: Timeline = {
      duration: 2,
      fps: 30,
      keyframes: [
        {
          time: 0,
          params: {
            equations: { a: 0, b: 0, c: 0, d: 0 },
            render: {
              zoom: 1,
              offsetX: 0,
              offsetY: 0,
              gamma: 1,
              exposure: 1,
            },
            color: { background: [0, 0, 0], foreground: [1, 1, 1] },
            ifsTransforms: [
              { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 0.5 },
              { a: 0.5, b: 0, c: 0, d: 0.5, e: 0.5, f: 0.5, prob: 0.5 },
            ],
          },
          easing: 'linear',
        },
        {
          time: 1,
          params: {
            equations: { a: 0, b: 0, c: 0, d: 0 },
            render: { zoom: 1.5, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
            color: { background: [0, 0, 0], foreground: [1, 1, 1] },
            ifsTransforms: [
              { a: 0.6, b: 0, c: 0, d: 0.6, e: 0, f: 0, prob: 0.5 },
              { a: 0.4, b: 0, c: 0, d: 0.4, e: 0.5, f: 0.5, prob: 0.5 },
            ],
          },
          easing: 'linear',
        },
      ],
    };

    const lsystemParams: CliffordParams = {
      family: 'lsystem',
      version: '1.0.0',
      axiom: 'F',
      rules: [{ symbol: 'F', replacement: 'F+F-' }],
      iterations: 3,
      angle: 90,
      stepLength: 1,
      startingAngle: 0,
      drawSymbols: 'F',
      pushPopSymbols: '[]',
      turnSymbols: { left: '+', right: '-' },
      render: {
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        gamma: 1,
        exposure: 1,
      },
      outputRecipe: sampleParams.outputRecipe,
      preview: sampleParams.preview,
      color: sampleParams.color,
      lSystemPreview: { triggerMode: 'manual', precision: 'medium' },
    };

    const lsystemTimeline: Timeline = {
      duration: 2,
      fps: 30,
      keyframes: [
        {
          time: 0,
          params: {
            equations: { a: 0, b: 0, c: 0, d: 0 },
            render: { zoom: 1, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
            color: { background: [0, 0, 0], foreground: [1, 1, 1] },
            lsystemAngle: 90,
            lsystemStepLength: 1,
            lsystemRules: [{ symbol: 'F', replacement: 'F+' }],
          },
          easing: 'linear',
        },
        {
          time: 1,
          params: {
            equations: { a: 0, b: 0, c: 0, d: 0 },
            render: { zoom: 1.2, offsetX: 0, offsetY: 0, gamma: 1, exposure: 1 },
            color: { background: [0, 0, 0], foreground: [1, 1, 1] },
            lsystemAngle: 45,
            lsystemStepLength: 2,
            lsystemRules: [{ symbol: 'F', replacement: 'F-' }],
          },
          easing: 'linear',
        },
      ],
    };

    it('serializes IFS transforms as ifs_transforms', () => {
      const request: BackendAnimationRequest = buildAnimationRequest(ifsParams, ifsTimeline);
      const [first, second] = request.timeline.keyframes;

      expect(first.params.ifs_transforms).toHaveLength(2);
      expect(first.params.ifs_transforms?.[0].prob).toBe(0.5);
      expect(second.params.ifs_transforms?.[1].d).toBe(0.4);
      expect(first.params).not.toHaveProperty('ifsTransforms');
    });

    it('serializes L-System keyframe fields as snake_case', () => {
      const request: BackendAnimationRequest = buildAnimationRequest(lsystemParams, lsystemTimeline);
      const [first, second] = request.timeline.keyframes;

      expect(first.params.lsystem_angle).toBe(90);
      expect(first.params.lsystem_step_length).toBe(1);
      expect(first.params.lsystem_rules).toEqual([{ symbol: 'F', replacement: 'F+' }]);
      expect(second.params.lsystem_angle).toBe(45);
      expect(second.params.lsystem_step_length).toBe(2);

      expect(first.params).not.toHaveProperty('lsystemAngle');
      expect(first.params).not.toHaveProperty('lsystemStepLength');
      expect(first.params).not.toHaveProperty('lsystemRules');
    });
  });
});
