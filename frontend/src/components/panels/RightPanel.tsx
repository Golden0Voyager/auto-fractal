import { useEffect, useState } from 'react';
import type { CliffordParams } from '../../lib/types';
import { useExport } from '../../hooks/useExport';
import { DEFAULT_PARAMS, setParamValue } from '../../lib/paramBridge';

interface Candidate {
  id: string;
  params: CliffordParams;
  createdAt: string;
}

const CANDIDATES_STORAGE_KEY = 'auto_fractal_candidates';

interface RightPanelProps {
  params: CliffordParams;
  onChange: (params: CliffordParams) => void;
}

export function RightPanel({ params, onChange }: RightPanelProps) {
  const { job, submitRender, downloadUrl } = useExport();

  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    try {
      const raw = localStorage.getItem(CANDIDATES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Candidate[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CANDIDATES_STORAGE_KEY, JSON.stringify(candidates));
    } catch {
      // Ignore storage errors (e.g. private mode).
    }
  }, [candidates]);

  const updateParam = <T, >(path: string, value: T) => {
    onChange(setParamValue(params, path, value));
  };

  const saveCandidate = () => {
    const candidate: Candidate = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      params: structuredClone(params),
      createdAt: new Date().toISOString(),
    };
    setCandidates((prev) => [...prev, candidate]);
  };

  const applyCandidate = (candidate: Candidate) => {
    onChange(structuredClone(candidate.params));
  };

  const deleteCandidate = (id: string) => {
    setCandidates((prev) => prev.filter((candidate) => candidate.id !== id));
  };

  const formatTime = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="right-panel">
      <h2>输出控制</h2>

      <div className="render-settings">
        <div
          className="setting-row"
          onDoubleClick={() => updateParam('render.width', DEFAULT_PARAMS.render.width)}
        >
          <label htmlFor="output-width">宽度</label>
          <input
            id="output-width"
            type="number"
            min={64}
            max={8192}
            step={1}
            value={params.render.width}
            onChange={(event) =>
              updateParam('render.width', Number(event.target.value))
            }
            className="setting-input"
          />
        </div>
        <div
          className="setting-row"
          onDoubleClick={() => updateParam('render.height', DEFAULT_PARAMS.render.height)}
        >
          <label htmlFor="output-height">高度</label>
          <input
            id="output-height"
            type="number"
            min={64}
            max={8192}
            step={1}
            value={params.render.height}
            onChange={(event) =>
              updateParam('render.height', Number(event.target.value))
            }
            className="setting-input"
          />
        </div>
        <div
          className="setting-row"
          onDoubleClick={() => updateParam('render.iterations', DEFAULT_PARAMS.render.iterations)}
        >
          <label htmlFor="output-iterations">迭代次数</label>
          <input
            id="output-iterations"
            type="number"
            min={1000}
            max={500000000}
            step={1000}
            value={params.render.iterations}
            onChange={(event) =>
              updateParam('render.iterations', Number(event.target.value))
            }
            className="setting-input"
          />
        </div>
      </div>

      <button
        type="button"
        className="export-button"
        onClick={() => submitRender(params)}
        disabled={job.status === 'queued' || job.status === 'running'}
      >
        {job.status === 'queued' || job.status === 'running'
          ? '渲染中...'
          : '导出 TIFF'}
      </button>

      {job.status !== 'idle' && (
        <div className="job-status">
          <div>状态: {job.status}</div>
          {job.error && <div className="job-error">{job.error}</div>}
          {downloadUrl && (
            <a href={downloadUrl} download className="download-link">
              下载 TIFF
            </a>
          )}
        </div>
      )}

      <div className="candidate-section">
        <h2>候选方案</h2>
        <button
          type="button"
          className="candidate-save-button"
          onClick={saveCandidate}
        >
          收藏当前
        </button>
        {candidates.length === 0 ? (
          <div className="candidate-empty">暂无候选方案</div>
        ) : (
          <ul className="candidate-list">
            {candidates.map((candidate) => (
              <li key={candidate.id} className="candidate-item">
                <span className="candidate-time">
                  {formatTime(candidate.createdAt)}
                </span>
                <div className="candidate-actions">
                  <button
                    type="button"
                    className="candidate-apply-button"
                    onClick={() => applyCandidate(candidate)}
                  >
                    应用
                  </button>
                  <button
                    type="button"
                    className="candidate-delete-button"
                    onClick={() => deleteCandidate(candidate.id)}
                  >
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
