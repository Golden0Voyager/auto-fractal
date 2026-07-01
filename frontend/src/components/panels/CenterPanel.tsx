import { type RefObject } from 'react';
import { WebGLCanvas } from '../preview/WebGLCanvas';
import { isAttractorParams, isIFSParams, type CliffordParams } from '../../lib/types';
import { type Segment } from '../../lib/lsystemTurtle';

interface CenterPanelProps {
  params: CliffordParams;
  isInteractingRef?: RefObject<boolean>;
  lSystemSegments?: Segment[];
}

function describeParams(params: CliffordParams): string {
  if (isAttractorParams(params)) {
    const e = params.equations;
    return `COEFFS: a=${e.a.toFixed(2)} b=${e.b.toFixed(2)} c=${e.c.toFixed(2)} d=${e.d.toFixed(2)}`;
  }
  if (isIFSParams(params)) {
    return `TRANSFORMS: ${params.transforms.length}`;
  }
  return `AXIOM: ${params.axiom} // GEN: ${params.iterations}`;
}

export function CenterPanel({ params, isInteractingRef, lSystemSegments }: CenterPanelProps) {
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
        <WebGLCanvas params={params} isInteractingRef={isInteractingRef} lSystemSegments={lSystemSegments} />
      </div>
      <div className="canvas-signature">
        <span className="sig-item">FAMILY: {params.family.toUpperCase()}</span>
        <span className="sig-divider">//</span>
        <span className="sig-item">{describeParams(params)}</span>
        <span className="sig-divider">//</span>
        <span className="sig-item">RES: {params.outputRecipe.width}x{params.outputRecipe.height}</span>
      </div>
    </div>
  );
}
