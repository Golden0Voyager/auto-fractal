import { useState } from 'react';
import type { CliffordParams, Timeline } from '../../lib/types';
import { toBackendParams } from '../../lib/paramConvert';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

interface AgentDraftSectionProps {
  baseParams: CliffordParams;
  duration: number;
  onDraftLoaded: (timeline: Timeline) => void;
}

export function AgentDraftSection({ baseParams, duration, onDraftLoaded }: AgentDraftSectionProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/api/v1/agent/animation-draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          base_params: toBackendParams(baseParams),
          duration,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || '生成失败');
      }

      const data = (await response.json()) as { timeline: Timeline };
      onDraftLoaded(data.timeline);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="agent-draft-section" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <input
        type="text"
        placeholder="描述你想要的动画效果，例如：从混沌渐变到稳定..."
        value={prompt}
        onChange={(event) => setPrompt(event.target.value)}
        disabled={loading}
        style={{ width: '100%' }}
      />
      <button type="button" onClick={handleGenerate} disabled={loading || !prompt.trim()}>
        {loading ? '生成中...' : 'AI 生成草稿'}
      </button>
      {error && <span className="agent-error" style={{ color: 'var(--error)', fontSize: '0.75rem' }}>{error}</span>}
    </div>
  );
}
