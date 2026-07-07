import { LSYSTEM_SHAPE_TEMPLATES } from '../../lib/familyPresets';

interface LSystemPresetBarProps {
  onApply: (patch: Record<string, unknown>) => void;
}

export function LSystemPresetBar({ onApply }: LSystemPresetBarProps) {
  return (
    <div className="preset-bar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {Object.entries(LSYSTEM_SHAPE_TEMPLATES).map(([key, preset]) => (
        <button
          key={key}
          type="button"
          onClick={() =>
            onApply({
              axiom: preset.axiom,
              rules: preset.rules.map((r) => ({ ...r })),
              angle: preset.angle,
              iterations: preset.iterations,
            })
          }
        >
          {preset.name}
        </button>
      ))}
    </div>
  );
}
