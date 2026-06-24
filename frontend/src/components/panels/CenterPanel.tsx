import { WebGLCanvas } from '../preview/WebGLCanvas';
import type { CliffordParams } from '../../lib/types';

interface CenterPanelProps {
  params: CliffordParams;
}

export function CenterPanel({ params }: CenterPanelProps) {
  return (
    <div className="center-panel">
      <div className="panel-header-row">
        <h2>实时探索 // Live Exploration</h2>
        <span className="status-indicator"><span className="status-dot"></span>ACTIVE</span>
      </div>
      <div className="canvas-frame">
        <span className="figure-corner figure-corner--tl" aria-hidden="true"></span>
        <span className="figure-corner figure-corner--tr" aria-hidden="true"></span>
        <span className="figure-corner figure-corner--bl" aria-hidden="true"></span>
        <span className="figure-corner figure-corner--br" aria-hidden="true"></span>
        <WebGLCanvas params={params} />
      </div>
      <div className="canvas-signature">
        <span className="sig-item">FAMILY: {params.family.toUpperCase()}</span>
        <span className="sig-divider">//</span>
        <span className="sig-item">COEFFS: a={params.equations.a.toFixed(2)} b={params.equations.b.toFixed(2)} c={params.equations.c.toFixed(2)} d={params.equations.d.toFixed(2)}</span>
        <span className="sig-divider">//</span>
        <span className="sig-item">RES: {params.render.width}x{params.render.height}</span>
      </div>
    </div>
  );
}
