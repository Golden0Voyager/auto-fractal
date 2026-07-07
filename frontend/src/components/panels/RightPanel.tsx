import { useEffect, useState } from 'react';
import type { CliffordParams } from '../../lib/types';
import { useExport } from '../../hooks/useExport';
import { useCreationSnapshots } from '../../hooks/useCreationSnapshots';
import { DEFAULT_PARAMS, setParamValue } from '../../lib/paramBridge';
import { OutputRecipeFields } from '../ui/OutputRecipeFields';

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
  const {
    snapshots,
    loading: snapshotsLoading,
    saving: snapshotsSaving,
    deletingId,
    error: snapshotsError,
    saveSnapshot,
    loadSnapshots,
    deleteSnapshotById,
    clearError,
  } = useCreationSnapshots();

  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    try {
      const raw = localStorage.getItem(CANDIDATES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Candidate[]) : [];
    } catch {
      return [];
    }
  });
  const [snapshotName, setSnapshotName] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(CANDIDATES_STORAGE_KEY, JSON.stringify(candidates));
    } catch {
      // Ignore storage errors (e.g. private mode).
    }
  }, [candidates]);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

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

  const handleSyncToServer = async () => {
    clearError();
    const payload = candidates.map((candidate, index) => ({
      params: candidate.params,
      name: `候选 ${index + 1}`,
    }));
    for (const candidate of payload) {
      await saveSnapshot(candidate.params, candidate.name);
    }
  };

  const handleSaveSnapshot = async () => {
    clearError();
    const name = snapshotName.trim() || '未命名快照';
    const saved = await saveSnapshot(params, name);
    if (saved) {
      setSnapshotName('');
    }
  };

  const formatLabel = params.outputRecipe.format === 'png' ? 'PNG' : 'TIFF';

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

      <OutputRecipeFields
        outputRecipe={params.outputRecipe}
        onChange={updateParam}
        defaults={DEFAULT_PARAMS.outputRecipe}
      />

      <button
        type="button"
        className="export-button"
        onClick={() => submitRender(params)}
        disabled={job.status === 'queued' || job.status === 'running'}
      >
        {job.status === 'queued' || job.status === 'running'
          ? '渲染中...'
          : `导出 ${formatLabel}`}
      </button>

      {job.status !== 'idle' && (
        <div className="job-status">
          <div>状态: {job.status}</div>
          {job.status === 'running' && (
            <div className="job-progress">
              进度: {Math.round(job.progress * 100)}%
            </div>
          )}
          {job.error && <div className="job-error">{job.error}</div>}
          {downloadUrl && (
            <a href={downloadUrl} download className="download-link">
              下载 {formatLabel}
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

        <div className="snapshot-sync-row">
          <button
            type="button"
            className="candidate-sync-button"
            onClick={handleSyncToServer}
            disabled={snapshotsLoading || candidates.length === 0}
          >
            同步到服务器
          </button>
          <button
            type="button"
            className="candidate-load-button"
            onClick={() => {
              clearError();
              loadSnapshots();
            }}
            disabled={snapshotsLoading}
          >
            从服务器加载
          </button>
        </div>

        {snapshotsError && <div className="snapshot-error">{snapshotsError}</div>}

        <div className="snapshot-save-row">
          <input
            type="text"
            placeholder="快照名称"
            value={snapshotName}
            onChange={(event) => setSnapshotName(event.target.value)}
            className="snapshot-name-input"
          />
          <button
            type="button"
            className="snapshot-save-button"
            onClick={handleSaveSnapshot}
            disabled={snapshotsLoading || snapshotsSaving}
          >
            保存快照
          </button>
        </div>

        {snapshots.length > 0 && (
          <div className="server-snapshots">
            <h3>我的快照</h3>
            <ul className="snapshot-list">
              {snapshots.map((snapshot) => (
                <li key={snapshot.id} className="snapshot-item">
                  <span className="snapshot-name">{snapshot.name}</span>
                  <div className="snapshot-actions">
                    <button
                      type="button"
                      className="snapshot-apply-button"
                      onClick={() => applyCandidate({ id: snapshot.id, params: snapshot.params, createdAt: snapshot.createdAt })}
                    >
                      应用
                    </button>
                    <button
                      type="button"
                      className="snapshot-delete-button"
                      onClick={() => deleteSnapshotById(snapshot.id)}
                      disabled={deletingId === snapshot.id}
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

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
