import { useVisualAnchors } from '../../hooks/useVisualAnchors';
import type { FractalParams } from '../../lib/types';

interface VisualAnchorPanelProps {
  currentFamily: FractalParams['family'];
  onApplyAnchor: (params: FractalParams) => void;
}

export function VisualAnchorPanel({ currentFamily, onApplyAnchor }: VisualAnchorPanelProps) {
  const { visualAnchors, loading, error } = useVisualAnchors();
  const filtered = visualAnchors.filter((a) => a.family === currentFamily);

  return (
    <div className="visual-anchor-panel">
      {loading && <div>加载中...</div>}
      {error && <div className="error">{error}</div>}
      {filtered.length === 0 && !loading && <div>暂无该家族的视觉锚点</div>}
      <ul className="anchor-list">
        {filtered.map((anchor) => (
          <li key={anchor.id} className="anchor-item">
            <button
              type="button"
              className="anchor-button"
              onClick={() => onApplyAnchor(anchor.params)}
            >
              {anchor.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
