import { useState, useCallback } from 'react';
import type { CliffordParams, Preset } from '../lib/types';
import { savePreset, listPresets, deletePreset } from '../lib/api';

interface UsePresetsReturn {
  serverPresets: Preset[];
  loading: boolean;
  error: string | null;
  saveToServer: (params: CliffordParams, name: string) => Promise<Preset | null>;
  loadFromServer: () => Promise<void>;
  deleteFromServer: (id: string) => Promise<boolean>;
  syncToServer: (candidates: Array<{ params: CliffordParams; name: string }>) => Promise<number>;
  clearError: () => void;
}

export function usePresets(): UsePresetsReturn {
  const [serverPresets, setServerPresets] = useState<Preset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const saveToServer = useCallback(async (params: CliffordParams, name: string): Promise<Preset | null> => {
    try {
      setError(null);
      const preset = await savePreset(params, name);
      setServerPresets((prev) => [...prev, preset]);
      return preset;
    } catch (err) {
      const message = err instanceof Error ? err.message : '保存到服务器失败';
      setError(message);
      return null;
    }
  }, []);

  const loadFromServer = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const presets = await listPresets();
      setServerPresets(presets);
    } catch (err) {
      const message = err instanceof Error ? err.message : '从服务器加载失败';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteFromServer = useCallback(async (id: string): Promise<boolean> => {
    try {
      setError(null);
      await deletePreset(id);
      setServerPresets((prev) => prev.filter((p) => p.id !== id));
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : '从服务器删除失败';
      setError(message);
      return false;
    }
  }, []);

  const syncToServer = useCallback(async (
    candidates: Array<{ params: CliffordParams; name: string }>
  ): Promise<number> => {
    setLoading(true);
    setError(null);
    let synced = 0;
    try {
      for (const candidate of candidates) {
        const result = await savePreset(candidate.params, candidate.name);
        if (result) {
          synced++;
          setServerPresets((prev) => [...prev, result]);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '同步到服务器失败';
      setError(message);
    } finally {
      setLoading(false);
    }
    return synced;
  }, []);

  return {
    serverPresets,
    loading,
    error,
    saveToServer,
    loadFromServer,
    deleteFromServer,
    syncToServer,
    clearError,
  };
}
