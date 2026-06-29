import { useState, useCallback } from 'react';
import { isAttractorParams, isIFSParams, isLSystemParams } from '../lib/types';
import type { CliffordParams, EasingType, Keyframe, Timeline } from '../lib/types';

const DEFAULT_DURATION = 10;
const DEFAULT_FPS = 30;

function extractKeyframeParams(params: CliffordParams): Keyframe['params'] {
  const base: Keyframe['params'] = {
    equations: isAttractorParams(params)
      ? { ...params.equations }
      : { a: 0, b: 0, c: 0, d: 0 },
    render: {
      zoom: params.render.zoom,
      offsetX: params.render.offsetX,
      offsetY: params.render.offsetY,
      gamma: params.render.gamma,
      exposure: params.render.exposure,
    },
    color: {
      background: [...params.color.background] as [number, number, number],
      foreground: [...params.color.foreground] as [number, number, number],
    },
  };

  if (isIFSParams(params)) {
    base.ifsTransforms = params.transforms.map((t) => ({ ...t }));
  }

  if (isLSystemParams(params)) {
    base.lsystemAngle = params.angle;
    base.lsystemStepLength = params.stepLength;
    base.lsystemRules = params.rules.map((r) => ({ ...r }));
  }

  return base;
}

function sortByTime(keyframes: Keyframe[]): Keyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

export function useTimeline(initialTimeline?: Timeline) {
  const [timeline, setTimeline] = useState<Timeline>(() => {
    if (initialTimeline) return initialTimeline;
    return {
      duration: DEFAULT_DURATION,
      fps: DEFAULT_FPS,
      keyframes: [],
    };
  });

  const addKeyframe = useCallback(
    (time: number, params: CliffordParams, easing: EasingType = 'linear') => {
      setTimeline((prev) => {
        const newKeyframe: Keyframe = {
          time: Math.max(0, Math.min(prev.duration, time)),
          params: extractKeyframeParams(params),
          easing,
        };
        return {
          ...prev,
          keyframes: sortByTime([...prev.keyframes, newKeyframe]),
        };
      });
    },
    []
  );

  const deleteKeyframe = useCallback((index: number) => {
    setTimeline((prev) => ({
      ...prev,
      keyframes: prev.keyframes.filter((_, i) => i !== index),
    }));
  }, []);

  const updateKeyframe = useCallback((index: number, updates: Partial<Keyframe>) => {
    setTimeline((prev) => ({
      ...prev,
      keyframes: sortByTime(
        prev.keyframes.map((k, i) => (i === index ? { ...k, ...updates } : k))
      ),
    }));
  }, []);

  const updateDuration = useCallback((duration: number) => {
    setTimeline((prev) => ({
      ...prev,
      duration: Math.max(0.1, Math.min(300, duration)),
    }));
  }, []);

  const updateFps = useCallback((fps: number) => {
    setTimeline((prev) => ({
      ...prev,
      fps: Math.max(1, Math.min(60, Math.round(fps))),
    }));
  }, []);

  const setTimelineData = useCallback((newTimeline: Timeline) => {
    setTimeline(newTimeline);
  }, []);

  return {
    timeline,
    addKeyframe,
    deleteKeyframe,
    updateKeyframe,
    updateDuration,
    updateFps,
    setTimelineData,
  };
}
