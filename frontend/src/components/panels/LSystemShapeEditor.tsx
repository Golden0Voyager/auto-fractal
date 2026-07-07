import { NumberSlider } from '../ui/NumberSlider';
import { LSystemShapeTemplateBar } from './LSystemShapeTemplateBar';
import type { LSystemRule, LSystemSpecific } from '../../lib/types';

interface LSystemShapeEditorProps {
  params: LSystemSpecific;
  onChange: (path: string, value: unknown) => void;
  onRecalculate?: () => void;
}

const TRIGGER_OPTIONS = [
  { value: 'drag', label: '拖动时' },
  { value: 'release', label: '松手时' },
  { value: 'manual', label: '手动' },
] as const;

const PRECISION_OPTIONS = [
  { value: 'low', label: '低（快）' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高（慢）' },
] as const;

const isInvalidSymbol = (s: string) => s.length !== 1;
const isInvalidReplacement = (r: string) => r.length === 0;

export function LSystemShapeEditor({ params, onChange, onRecalculate }: LSystemShapeEditorProps) {
  const updateRule = (index: number, key: keyof LSystemRule, value: string) => {
    const next = params.rules.map((r, i) => (i === index ? { ...r, [key]: value } : r));
    onChange('rules', next);
  };

  const addRule = () => {
    onChange('rules', [...params.rules, { symbol: 'X', replacement: 'X' }]);
  };

  const removeRule = (index: number) => {
    if (params.rules.length <= 1) return;
    onChange('rules', params.rules.filter((_, i) => i !== index));
  };

  const applyPatch = (patch: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(patch)) {
      onChange(key, value);
    }
  };

  return (
    <div className="lsystem-shape-editor">
      <LSystemShapeTemplateBar onApply={applyPatch} />

      <NumberSlider
        label="代数"
        value={params.iterations}
        min={1}
        max={9}
        step={1}
        defaultValue={4}
        format={(v) => String(Math.round(v))}
        onChange={(value) => onChange('iterations', Math.round(value))}
      />
      <NumberSlider
        label="转角"
        value={params.angle}
        min={0}
        max={180}
        step={1}
        defaultValue={60}
        onChange={(value) => onChange('angle', value)}
      />
      <NumberSlider
        label="步长"
        value={params.stepLength}
        min={1}
        max={50}
        step={1}
        defaultValue={10}
        onChange={(value) => onChange('stepLength', value)}
      />
      <NumberSlider
        label="初始角"
        value={params.startingAngle}
        min={0}
        max={360}
        step={1}
        defaultValue={0}
        onChange={(value) => onChange('startingAngle', value)}
      />

      <div className="lsystem-preview-row">
        <label htmlFor="lsys-trigger">重算时机</label>
        <select
          id="lsys-trigger"
          value={params.lSystemPreview.triggerMode}
          onChange={(e) =>
            onChange('lSystemPreview', { ...params.lSystemPreview, triggerMode: e.target.value })
          }
        >
          {TRIGGER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <div className="lsystem-preview-row">
        <label htmlFor="lsys-precision">预览精度</label>
        <select
          id="lsys-precision"
          value={params.lSystemPreview.precision}
          onChange={(e) =>
            onChange('lSystemPreview', { ...params.lSystemPreview, precision: e.target.value })
          }
        >
          {PRECISION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      {params.lSystemPreview.triggerMode === 'manual' && (
        <button type="button" className="lsystem-recalc-btn" onClick={onRecalculate}>
          重算预览
        </button>
      )}

      <div className="lsystem-field">
        <label htmlFor="lsystem-axiom">公理 (Axiom)</label>
        <input
          id="lsystem-axiom"
          type="text"
          value={params.axiom}
          onChange={(e) => onChange('axiom', e.target.value)}
        />
      </div>

      <div className="lsystem-rules-table">
        <div className="lsystem-rules-header">
          <span>重写规则</span>
          <button type="button" className="lsystem-add-rule" onClick={addRule}>
            + 规则
          </button>
        </div>
        {params.rules.map((rule, index) => (
          <div key={index} className="lsystem-rule-row">
            <input
              className={`lsystem-rule-symbol ${isInvalidSymbol(rule.symbol) ? 'invalid' : ''}`}
              type="text"
              maxLength={1}
              value={rule.symbol}
              onChange={(e) => updateRule(index, 'symbol', e.target.value)}
              aria-label={`规则 ${index + 1} 符号`}
            />
            <span className="lsystem-rule-arrow">→</span>
            <input
              className={`lsystem-rule-replacement ${isInvalidReplacement(rule.replacement) ? 'invalid' : ''}`}
              type="text"
              value={rule.replacement}
              onChange={(e) => updateRule(index, 'replacement', e.target.value)}
              aria-label={`规则 ${index + 1} 替换`}
            />
            {params.rules.length > 1 && (
              <button
                type="button"
                className="lsystem-remove-rule"
                onClick={() => removeRule(index)}
                title="删除该规则"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
