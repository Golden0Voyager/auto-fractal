import { useState } from 'react';
import type { CliffordParams } from '../../lib/types';

interface GeneEditorProps {
  params: CliffordParams;
  onChange: (params: CliffordParams) => void;
}

export function GeneEditor({ params, onChange }: GeneEditorProps) {
  // Only initialize from params on mount; no effect sync to avoid
  // clobbering in-progress edits when external params change.
  const [text, setText] = useState(() => JSON.stringify(params, null, 2));
  const [error, setError] = useState<string | null>(null);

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
