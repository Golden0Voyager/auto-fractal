import { IFS_SHAPE_TEMPLATES } from '../../lib/familyShapeTemplates';
import type { IFSTransform } from '../../lib/types';

interface IFSShapeTemplateBarProps {
  onApply: (transforms: IFSTransform[]) => void;
}

export function IFSShapeTemplateBar({ onApply }: IFSShapeTemplateBarProps) {
  return (
    <div className="shape-template-bar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {Object.entries(IFS_SHAPE_TEMPLATES).map(([key, template]) => (
        <button key={key} type="button" onClick={() => onApply(template.transforms.map((t) => ({ ...t })))}>
          {template.name}
        </button>
      ))}
    </div>
  );
}
