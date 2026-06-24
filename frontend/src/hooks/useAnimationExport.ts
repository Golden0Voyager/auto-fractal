import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnimationRequest } from '../lib/types';

interface AnimationJobStatus {
  jobId: string | null;
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  currentFrame: number;
  totalFrames: number;
  error: string | null;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export function useAnimationExport() {
  const [job, setJob] = useState<AnimationJobStatus>({
    jobId: null,
    status: 'idle',
    progress: 0,
    currentFrame: 0,
    totalFrames: 0,
    error: null,
  });
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPolling = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPolling();
    };
  }, [clearPolling]);

  const pollStatus = useCallback(
    (jobId: string) => {
      clearPolling();

      intervalRef.current = setInterval(async () => {
        try {
          const response = await fetch(`${API_BASE}/api/v1/animation/${jobId}`);
          if (!response.ok) {
            clearPolling();
            setJob((prev) => ({ ...prev, status: 'failed', error: '查询状态失败' }));
            return;
          }

          const data = (await response.json()) as {
            status: AnimationJobStatus['status'];
            progress: number;
            current_frame: number;
            total_frames: number;
            error_message: string | null;
          };

          setJob((prev) => ({
            ...prev,
            status: data.status,
            progress: data.progress,
            currentFrame: data.current_frame,
            totalFrames: data.total_frames,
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
      }, 2000);
    },
    [clearPolling]
  );

  const submitAnimation = useCallback(
    async (animation: AnimationRequest) => {
      setJob({
        jobId: null,
        status: 'queued',
        progress: 0,
        currentFrame: 0,
        totalFrames: 0,
        error: null,
      });
      clearPolling();

      try {
        const response = await fetch(`${API_BASE}/api/v1/animation/render`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(animation),
        });

        if (!response.ok) {
          const text = await response.text();
          throw new Error(`提交动画失败: ${text}`);
        }

        const data = (await response.json()) as {
          job_id: string;
          status: AnimationJobStatus['status'];
          total_frames: number;
        };
        setJob((prev) => ({
          ...prev,
          jobId: data.job_id,
          status: data.status,
          totalFrames: data.total_frames,
        }));

        pollStatus(data.job_id);
      } catch (err) {
        setJob((prev) => ({
          ...prev,
          status: 'failed',
          error: err instanceof Error ? err.message : '未知错误',
        }));
      }
    },
    [clearPolling, pollStatus]
  );

  const downloadUrl =
    job.jobId && job.status === 'done'
      ? `${API_BASE}/api/v1/animation/${job.jobId}/download`
      : null;

  const framesUrl =
    job.jobId && job.status === 'done'
      ? `${API_BASE}/api/v1/animation/${job.jobId}/frames`
      : null;

  return { job, submitAnimation, downloadUrl, framesUrl };
}
