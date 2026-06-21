import { useState, useCallback, useEffect, useRef } from 'react';
import type { CliffordParams } from '../lib/types';
import { toBackendParams } from '../lib/paramConvert';

interface RenderJobStatus {
  jobId: string | null;
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  error: string | null;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export function useExport() {
  const [job, setJob] = useState<RenderJobStatus>({
    jobId: null,
    status: 'idle',
    progress: 0,
    error: null,
  });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPolling();
    };
  }, [clearPolling]);

  const pollStatus = useCallback(async (jobId: string) => {
    clearPolling();

    intervalRef.current = setInterval(async () => {
      try {
        const response = await fetch(`${API_BASE}/api/v1/render/${jobId}`);
        if (!response.ok) {
          clearPolling();
          setJob((prev) => ({ ...prev, status: 'failed', error: '查询状态失败' }));
          return;
        }

        const data = (await response.json()) as {
          status: string;
          progress: number;
          error_message: string | null;
        };

        setJob((prev) => ({
          ...prev,
          status: data.status as RenderJobStatus['status'],
          progress: data.progress,
          error: data.error_message,
        }));

        if (data.status === 'done' || data.status === 'failed') {
          clearPolling();
        }
      } catch (err) {
        clearPolling();
        setJob((prev) => ({
          ...prev,
          status: 'failed',
          error: err instanceof Error ? err.message : '查询状态失败',
        }));
      }
    }, 1000);
  }, [clearPolling]);

  const submitRender = useCallback(async (params: CliffordParams) => {
    setJob({ jobId: null, status: 'queued', progress: 0, error: null });
    clearPolling();

    try {
      const backendParams = toBackendParams(params);
      const response = await fetch(`${API_BASE}/api/v1/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backendParams),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`提交渲染失败: ${text}`);
      }

      const data = (await response.json()) as { job_id: string; status: string };
      setJob((prev) => ({ ...prev, jobId: data.job_id, status: 'queued' }));

      pollStatus(data.job_id);
    } catch (err) {
      setJob((prev) => ({
        ...prev,
        status: 'failed',
        error: err instanceof Error ? err.message : '未知错误',
      }));
    }
  }, [clearPolling, pollStatus]);

  const downloadUrl = job.jobId && job.status === 'done'
    ? `${API_BASE}/api/v1/render/${job.jobId}/download`
    : null;

  return { job, submitRender, downloadUrl };
}
