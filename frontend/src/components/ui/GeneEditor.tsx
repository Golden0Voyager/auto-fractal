import { useState, useEffect, type Dispatch, type SetStateAction } from 'react';
import type { CliffordParams } from '../../lib/types';

/** Schedule a state update outside the current effect cycle. */
function scheduleStateUpdate<T>(
  setter: Dispatch<SetStateAction<T>>,
  value: T
) {
  setTimeout(() => setter(value), 0);
}

interface GeneEditorProps {
  params: CliffordParams;
  onChange: (params: CliffordParams) => void;
}

export function GeneEditor({ params, onChange }: GeneEditorProps) {
  const [text, setText] = useState(() => JSON.stringify(params, null, 2));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    scheduleStateUpdate(setText, JSON.stringify(params, null, 2));
  }, [params]);

  const handleBlur = () => {
    try {
      const parsed = JSON.parse(text) as CliffordParams;
      setError(null);
      onChange(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  return (
    <div className="gene-editor">
      <label htmlFor="gene-editor">基因编辑器</label>
      <textarea
        id="gene-editor"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={handleBlur}
        rows={20}
        spellCheck={false}
      />
      {error && <span className="gene-error">{error}</span>}
    </div>
  );
}
