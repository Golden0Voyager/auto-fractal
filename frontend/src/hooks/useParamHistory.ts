import { useEffect, useRef, useState } from 'react';

export interface UseParamHistoryOptions {
  maxHistory?: number;
  debounceMs?: number;
}

export interface UseParamHistoryResult<T> {
  push: (next: T) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

export function useParamHistory<T>(
  current: T,
  onChange: (next: T) => void,
  options: UseParamHistoryOptions = {}
): UseParamHistoryResult<T> {
  const { maxHistory = 50, debounceMs = 200 } = options;

  const currentRef = useRef(current);

  const [history, setHistory] = useState<T[]>([]);
  const [future, setFuture] = useState<T[]>([]);
  const [hasPending, setHasPending] = useState(false);

  const historyRef = useRef(history);
  const futureRef = useRef(future);
  const pendingSnapshotRef = useRef<T | null>(null);
  const timerRef = useRef<ReturnType<typeof window.setTimeout> | null>(null);

  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    futureRef.current = future;
  }, [future]);

  const flushPending = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const snapshot = pendingSnapshotRef.current;
    if (snapshot !== null) {
      pendingSnapshotRef.current = null;
      const nextHistory = [...historyRef.current, snapshot];
      if (nextHistory.length > maxHistory) {
        nextHistory.shift();
      }
      historyRef.current = nextHistory;
      setHistory(nextHistory);
      setHasPending(false);
    }
  };

  const scheduleFlush = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      flushPending();
    }, debounceMs);
  };

  const push = (next: T) => {
    if (pendingSnapshotRef.current === null) {
      pendingSnapshotRef.current = clone(currentRef.current);
      setHasPending(true);
    }
    scheduleFlush();
    futureRef.current = [];
    setFuture([]);
    onChange(next);
  };

  const undo = () => {
    flushPending();
    if (historyRef.current.length === 0) return;

    const previous = historyRef.current[historyRef.current.length - 1];
    const nextFuture = [...futureRef.current, clone(currentRef.current)];
    const nextHistory = historyRef.current.slice(0, -1);

    futureRef.current = nextFuture;
    historyRef.current = nextHistory;
    setFuture(nextFuture);
    setHistory(nextHistory);
    onChange(clone(previous));
  };

  const redo = () => {
    flushPending();
    if (futureRef.current.length === 0) return;

    const nextValue = futureRef.current[futureRef.current.length - 1];
    const nextHistory = [...historyRef.current, clone(currentRef.current)];
    if (nextHistory.length > maxHistory) {
      nextHistory.shift();
    }
    const nextFuture = futureRef.current.slice(0, -1);

    historyRef.current = nextHistory;
    futureRef.current = nextFuture;
    setHistory(nextHistory);
    setFuture(nextFuture);
    onChange(clone(nextValue));
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return {
    push,
    undo,
    redo,
    canUndo: history.length > 0 || hasPending,
    canRedo: future.length > 0,
  };
}
