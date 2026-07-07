import { LSYSTEM_SHAPE_TEMPLATES } from '../../lib/familyShapeTemplates';

interface LSystemShapeTemplateBarProps {
  onApply: (patch: Record<string, unknown>) => void;
}

export function LSystemShapeTemplateBar({ onApply }: LSystemShapeTemplateBarProps) {
  return (
    <div className="shape-template-bar" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
      {Object.entries(LSYSTEM_SHAPE_TEMPLATES).map(([key, template]) => (
        <button
          key={key}
          type="button"
          onClick={() =>
            onApply({
              axiom: template.axiom,
              rules: template.rules.map((r) => ({ ...r })),
              angle: template.angle,
              iterations: template.iterations,
            })
          }
        >
          {template.name}
        </button>
      ))}
    </div>
  );
}
