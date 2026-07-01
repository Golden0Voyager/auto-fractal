import { AttractorShapeEditor } from './AttractorShapeEditor';
import { IFSShapeEditor } from './IFSShapeEditor';
import { LSystemShapeEditor } from './LSystemShapeEditor';
import {
  isAttractorParams,
  isIFSParams,
  isLSystemParams,
  type CliffordParams,
} from '../../lib/types';

interface ShapeParamsPanelProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
  onRecalculateLSystem?: () => void;
}

export function ShapeParamsPanel({ params, onChange, onRecalculateLSystem }: ShapeParamsPanelProps) {
  if (isAttractorParams(params)) {
    return <AttractorShapeEditor params={params} onChange={onChange} />;
  }
  if (isIFSParams(params)) {
    return <IFSShapeEditor params={params} onChange={onChange} />;
  }
  if (isLSystemParams(params)) {
    return <LSystemShapeEditor params={params} onChange={onChange} onRecalculate={onRecalculateLSystem} />;
  }
  return null;
}
