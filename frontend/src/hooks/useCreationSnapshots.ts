import { useCallback, useState } from 'react';
import type { CreationSnapshot, FractalParams, Timeline } from '../lib/types';
import { createSnapshot, deleteSnapshot, listSnapshots } from '../lib/api';

interface UseCreationSnapshotsReturn {
  snapshots: CreationSnapshot[];
  loading: boolean;
  error: string | null;
  saveSnapshot: (params: FractalParams, name: string, timeline?: Timeline | null) => Promise<CreationSnapshot | null>;
  loadSnapshots: () => Promise<void>;
  deleteSnapshotById: (id: string) => Promise<boolean>;
  clearError: () => void;
}

export function useCreationSnapshots(): UseCreationSnapshotsReturn {
  const [snapshots, setSnapshots] = useState<CreationSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const saveSnapshot = useCallback(async (
    params: FractalParams,
    name: string,
    timeline: Timeline | null = null,
  ): Promise<CreationSnapshot | null> => {
    try {
      setError(null);
      const snapshot = await createSnapshot(params, name, timeline);
      setSnapshots((prev) => [snapshot, ...prev]);
      return snapshot;
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存快照失败');
      return null;
    }
  }, []);

  const loadSnapshots = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listSnapshots();
      setSnapshots(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载快照失败');
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteSnapshotById = useCallback(async (id: string): Promise<boolean> => {
    try {
      setError(null);
      await deleteSnapshot(id);
      setSnapshots((prev) => prev.filter((s) => s.id !== id));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除快照失败');
      return false;
    }
  }, []);

  return {
    snapshots,
    loading,
    error,
    saveSnapshot,
    loadSnapshots,
    deleteSnapshotById,
    clearError,
  };
}
