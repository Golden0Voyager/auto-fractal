import { WebGLCanvas } from '../preview/WebGLCanvas';
import type { CliffordParams } from '../../lib/types';

interface CenterPanelProps {
  params: CliffordParams;
}

export function CenterPanel({ params }: CenterPanelProps) {
  return (
    <div className="center-panel">
      <h2>实时预览</h2>
      <WebGLCanvas params={params} />
    </div>
  );
}
