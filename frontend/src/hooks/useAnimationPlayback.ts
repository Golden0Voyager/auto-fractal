import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { CliffordParams, Timeline } from '../lib/types';
import { paramsAtTime } from '../lib/interpolation';

interface UseAnimationPlaybackOptions {
  timeline: Timeline;
  baseParams: CliffordParams;
  onParamsChange: (params: CliffordParams) => void;
  isScrubbingRef?: MutableRefObject<boolean>;
}

export function useAnimationPlayback({ timeline, baseParams, onParamsChange, isScrubbingRef }: UseAnimationPlaybackOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);
  const timelineRef = useRef(timeline);
  const baseParamsRef = useRef(baseParams);
  const onParamsChangeRef = useRef(onParamsChange);
  const currentTimeRef = useRef(0);
  const tickRef = useRef<(timestamp: number) => void>(() => {});

  useEffect(() => {
    timelineRef.current = timeline;
  }, [timeline]);

  useEffect(() => {
    baseParamsRef.current = baseParams;
  }, [baseParams]);

  useEffect(() => {
    onParamsChangeRef.current = onParamsChange;
  }, [onParamsChange]);

  // Keep currentTimeRef in sync with the state value.
  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  const tick = useCallback((timestamp: number) => {
    if (isScrubbingRef?.current) {
      lastTimestampRef.current = timestamp;
      rafRef.current = requestAnimationFrame(tickRef.current);
      return;
    }

    if (lastTimestampRef.current === null) {
      lastTimestampRef.current = timestamp;
    }
    const delta = (timestamp - lastTimestampRef.current) / 1000;
    lastTimestampRef.current = timestamp;

    // Compute next time from the ref (not the state updater) so that
    // setCurrentTime remains a pure function and onParamsChange is called
    // exactly once per tick.
    const currentTimeline = timelineRef.current;
    let nextTime = currentTimeRef.current + delta;
    if (nextTime >= currentTimeline.duration) {
      nextTime = 0;
    }
    currentTimeRef.current = nextTime;
    setCurrentTime(nextTime);
    onParamsChangeRef.current(
      paramsAtTime(currentTimeline, nextTime, baseParamsRef.current)
    );

    rafRef.current = requestAnimationFrame(tickRef.current);
  }, [isScrubbingRef]);

  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  const play = useCallback(() => {
    if (isPlaying) return;
    lastTimestampRef.current = null;
    setIsPlaying(true);
    rafRef.current = requestAnimationFrame(tickRef.current);
  }, [isPlaying]);

  const pause = useCallback(() => {
    setIsPlaying(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTimestampRef.current = null;
  }, []);

  const seek = useCallback(
    (time: number) => {
      const clamped = Math.max(0, Math.min(timeline.duration, time));
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      onParamsChange(paramsAtTime(timeline, clamped, baseParams));
    },
    [timeline, baseParams, onParamsChange]
  );

  const stop = useCallback(() => {
    pause();
    currentTimeRef.current = 0;
    setCurrentTime(0);
    onParamsChange(paramsAtTime(timeline, 0, baseParams));
  }, [pause, timeline, baseParams, onParamsChange]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return {
    isPlaying,
    currentTime,
    play,
    pause,
    stop,
    seek,
  };
}
