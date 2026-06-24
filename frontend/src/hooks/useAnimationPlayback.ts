import { useCallback, useEffect, useRef, useState } from 'react';
import type { CliffordParams, Timeline } from '../lib/types';
import { paramsAtTime } from '../lib/interpolation';

export function useAnimationPlayback(
  timeline: Timeline,
  baseParams: CliffordParams,
  onParamsChange: (params: CliffordParams) => void
) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);
  const timelineRef = useRef(timeline);
  const baseParamsRef = useRef(baseParams);
  const onParamsChangeRef = useRef(onParamsChange);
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

  const tick = useCallback((timestamp: number) => {
    if (lastTimestampRef.current === null) {
      lastTimestampRef.current = timestamp;
    }
    const delta = (timestamp - lastTimestampRef.current) / 1000;
    lastTimestampRef.current = timestamp;

    setCurrentTime((prevTime) => {
      const currentTimeline = timelineRef.current;
      let nextTime = prevTime + delta;
      if (nextTime >= currentTimeline.duration) {
        nextTime = 0;
      }
      onParamsChangeRef.current(
        paramsAtTime(currentTimeline, nextTime, baseParamsRef.current)
      );
      return nextTime;
    });

    rafRef.current = requestAnimationFrame(tickRef.current);
  }, []);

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
      setCurrentTime(clamped);
      onParamsChange(paramsAtTime(timeline, clamped, baseParams));
    },
    [timeline, baseParams, onParamsChange]
  );

  const stop = useCallback(() => {
    pause();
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
