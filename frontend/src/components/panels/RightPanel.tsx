import { useEffect, useState } from 'react';
import type { CliffordParams } from '../../lib/types';
import { useExport } from '../../hooks/useExport';
import { usePresets } from '../../hooks/usePresets';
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
  const {
    serverPresets,
    loading: presetsLoading,
    error: presetsError,
    saveToServer,
    loadFromServer,
    deleteFromServer,
    syncToServer,
    clearError,
  } = usePresets();

  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    try {
      const raw = localStorage.getItem(CANDIDATES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Candidate[]) : [];
    } catch {
      return [];
    }
  });
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(CANDIDATES_STORAGE_KEY, JSON.stringify(candidates));
    } catch {
      // Ignore storage errors (e.g. private mode).
    }
  }, [candidates]);

  useEffect(() => {
    loadFromServer();
  }, [loadFromServer]);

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
    await syncToServer(payload);
  };

  const handleSavePreset = async () => {
    clearError();
    const name = presetName.trim() || '未命名预设';
    await saveToServer(params, name);
    setPresetName('');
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

      <div className="render-settings">
        <div
          className="setting-row"
          onDoubleClick={() => updateParam('outputRecipe.width', DEFAULT_PARAMS.outputRecipe.width)}
        >
          <label htmlFor="output-width">宽度</label>
          <input
            id="output-width"
            type="number"
            min={64}
            max={8192}
            step={1}
            value={params.outputRecipe.width}
            onChange={(event) =>
              updateParam('outputRecipe.width', Number(event.target.value))
            }
            className="setting-input"
          />
        </div>
        <div
          className="setting-row"
          onDoubleClick={() => updateParam('outputRecipe.height', DEFAULT_PARAMS.outputRecipe.height)}
        >
          <label htmlFor="output-height">高度</label>
          <input
            id="output-height"
            type="number"
            min={64}
            max={8192}
            step={1}
            value={params.outputRecipe.height}
            onChange={(event) =>
              updateParam('outputRecipe.height', Number(event.target.value))
            }
            className="setting-input"
          />
        </div>
        <div
          className="setting-row"
          onDoubleClick={() => updateParam('outputRecipe.iterations', DEFAULT_PARAMS.outputRecipe.iterations)}
        >
          <label htmlFor="output-iterations">迭代次数</label>
          <input
            id="output-iterations"
            type="number"
            min={1000}
            max={500000000}
            step={1000}
            value={params.outputRecipe.iterations}
            onChange={(event) =>
              updateParam('outputRecipe.iterations', Number(event.target.value))
            }
            className="setting-input"
          />
        </div>
        <div
          className="setting-row"
          onDoubleClick={() => updateParam('outputRecipe.dpi', DEFAULT_PARAMS.outputRecipe.dpi)}
        >
          <label htmlFor="output-dpi">DPI</label>
          <input
            id="output-dpi"
            type="number"
            min={72}
            max={2400}
            step={1}
            value={params.outputRecipe.dpi}
            onChange={(event) =>
              updateParam('outputRecipe.dpi', Number(event.target.value))
            }
            className="setting-input"
          />
        </div>
        <div className="setting-row">
          <label htmlFor="output-format">导出格式</label>
          <select
            id="output-format"
            value={params.outputRecipe.format}
            onChange={(event) =>
              updateParam(
                'outputRecipe.format',
                event.target.value as CliffordParams['outputRecipe']['format']
              )
            }
            className="setting-input"
          >
            <option value="tiff">TIFF</option>
            <option value="png">PNG</option>
          </select>
        </div>
        <div className="setting-row">
          <label htmlFor="output-color-space">色彩空间</label>
          <select
            id="output-color-space"
            value={params.outputRecipe.colorSpace}
            onChange={(event) =>
              updateParam(
                'outputRecipe.colorSpace',
                event.target.value as CliffordParams['outputRecipe']['colorSpace']
              )
            }
            className="setting-input"
          >
            <option value="sRGB">sRGB</option>
            <option value="AdobeRGB">Adobe RGB</option>
            <option value="DisplayP3">Display P3</option>
          </select>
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

        <div className="preset-sync-row">
          <button
            type="button"
            className="candidate-sync-button"
            onClick={handleSyncToServer}
            disabled={presetsLoading || candidates.length === 0}
          >
            同步到服务器
          </button>
          <button
            type="button"
            className="candidate-load-button"
            onClick={() => {
              clearError();
              loadFromServer();
            }}
            disabled={presetsLoading}
          >
            从服务器加载
          </button>
        </div>

        {presetsError && <div className="preset-error">{presetsError}</div>}

        <div className="preset-save-row">
          <input
            type="text"
            placeholder="预设名称"
            value={presetName}
            onChange={(event) => setPresetName(event.target.value)}
            className="preset-name-input"
          />
          <button
            type="button"
            className="preset-save-button"
            onClick={handleSavePreset}
            disabled={presetsLoading}
          >
            保存为预设
          </button>
        </div>

        {serverPresets.length > 0 && (
          <div className="server-presets">
            <h3>服务端预设</h3>
            <ul className="preset-list">
              {serverPresets.map((preset) => (
                <li key={preset.id} className="preset-item">
                  <span className="preset-name">{preset.name}</span>
                  <div className="preset-actions">
                    <button
                      type="button"
                      className="preset-apply-button"
                      onClick={() => applyCandidate({ id: preset.id, params: preset.params, createdAt: preset.createdAt })}
                    >
                      应用
                    </button>
                    <button
                      type="button"
                      className="preset-delete-button"
                      onClick={() => deleteFromServer(preset.id)}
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
