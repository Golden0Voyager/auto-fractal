import { useCallback, useState } from 'react';
import type { CreationSnapshot, FractalParams, Timeline } from '../lib/types';
import { createSnapshot, deleteSnapshot, listSnapshots } from '../lib/api';

interface UseCreationSnapshotsReturn {
  snapshots: CreationSnapshot[];
  loading: boolean;
  saving: boolean;
  deletingId: string | null;
  error: string | null;
  saveSnapshot: (params: FractalParams, name: string, timeline?: Timeline | null) => Promise<CreationSnapshot | null>;
  loadSnapshots: () => Promise<void>;
  deleteSnapshotById: (id: string) => Promise<boolean>;
  clearError: () => void;
}

export function useCreationSnapshots(): UseCreationSnapshotsReturn {
  const [snapshots, setSnapshots] = useState<CreationSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const saveSnapshot = useCallback(async (
    params: FractalParams,
    name: string,
    timeline: Timeline | null = null,
  ): Promise<CreationSnapshot | null> => {
    setSaving(true);
    setError(null);
    try {
      const snapshot = await createSnapshot(params, name, timeline);
      setSnapshots((prev) => [snapshot, ...prev]);
      return snapshot;
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存快照失败');
      return null;
    } finally {
      setSaving(false);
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
    setDeletingId(id);
    setError(null);
    try {
      await deleteSnapshot(id);
      setSnapshots((prev) => prev.filter((s) => s.id !== id));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除快照失败');
      return false;
    } finally {
      setDeletingId(null);
    }
  }, []);

  return {
    snapshots,
    loading,
    saving,
    deletingId,
    error,
    saveSnapshot,
    loadSnapshots,
    deleteSnapshotById,
    clearError,
  };
}
