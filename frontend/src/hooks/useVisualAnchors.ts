import { useCallback, useEffect, useState } from 'react';
import type { FractalParams, VisualAnchor } from '../lib/types';
import { getVisualAnchor, listVisualAnchors } from '../lib/api';

interface UseVisualAnchorsReturn {
  visualAnchors: VisualAnchor[];
  loading: boolean;
  error: string | null;
  loadVisualAnchors: () => Promise<void>;
  loadAnchorParams: (id: string) => Promise<FractalParams | null>;
  clearError: () => void;
}

export function useVisualAnchors(): UseVisualAnchorsReturn {
  const [visualAnchors, setVisualAnchors] = useState<VisualAnchor[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const loadVisualAnchors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const anchors = await listVisualAnchors();
      setVisualAnchors(anchors);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载视觉锚点失败');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAnchorParams = useCallback(async (id: string): Promise<FractalParams | null> => {
    try {
      const anchor = await getVisualAnchor(id);
      return anchor.params;
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载视觉锚点失败');
      return null;
    }
  }, []);

  useEffect(() => {
    // Intentional initial data fetch on mount; the state update is triggered
    // asynchronously by the API response, not synchronously during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadVisualAnchors();
  }, [loadVisualAnchors]);

  return {
    visualAnchors,
    loading,
    error,
    loadVisualAnchors,
    loadAnchorParams,
    clearError,
  };
}
