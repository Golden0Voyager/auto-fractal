import { IFS_SHAPE_TEMPLATES } from '../../lib/familyPresets';
import type { IFSTransform } from '../../lib/types';

interface IFSPresetBarProps {
  onApply: (transforms: IFSTransform[]) => void;
}

export function IFSPresetBar({ onApply }: IFSPresetBarProps) {
  return (
    <div className="preset-bar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {Object.entries(IFS_SHAPE_TEMPLATES).map(([key, preset]) => (
        <button key={key} type="button" onClick={() => onApply(preset.transforms.map((t) => ({ ...t })))}>
          {preset.name}
        </button>
      ))}
    </div>
  );
}
