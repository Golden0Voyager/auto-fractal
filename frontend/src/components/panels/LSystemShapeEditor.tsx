import { NumberSlider } from '../ui/NumberSlider';
import type { LSystemRule, LSystemSpecific } from '../../lib/types';

interface LSystemShapeEditorProps {
  params: LSystemSpecific;
  onChange: (path: string, value: unknown) => void;
}

const TRIGGER_OPTIONS = [
  { value: 'drag', label: '拖动时' },
  { value: 'release', label: '松手时' },
  { value: 'manual', label: '手动' },
] as const;

const QUALITY_OPTIONS = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
] as const;

export function LSystemShapeEditor({ params, onChange }: LSystemShapeEditorProps) {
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

  return (
    <div className="lsystem-shape-editor">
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
        <label htmlFor="lsys-quality">预览精度</label>
        <select
          id="lsys-quality"
          value={params.lSystemPreview.quality}
          onChange={(e) =>
            onChange('lSystemPreview', { ...params.lSystemPreview, quality: e.target.value })
          }
        >
          {QUALITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      <details className="lsystem-rules-drawer">
        <summary>展开公理与重写规则</summary>
        <div className="lsystem-field">
          <label htmlFor="lsystem-axiom">公理 (Axiom)</label>
          <input
            id="lsystem-axiom"
            type="text"
            value={params.axiom}
            onChange={(e) => onChange('axiom', e.target.value)}
          />
        </div>

        <div className="lsystem-rules">
          <div className="lsystem-rules-header">
            <span>重写规则</span>
            <button type="button" className="lsystem-add-rule" onClick={addRule}>
              + 规则
            </button>
          </div>
          {params.rules.map((rule, index) => (
            <div key={index} className="lsystem-rule-row">
              <input
                className="lsystem-rule-symbol"
                type="text"
                maxLength={1}
                value={rule.symbol}
                onChange={(e) => updateRule(index, 'symbol', e.target.value)}
                aria-label={`规则 ${index + 1} 符号`}
              />
              <span className="lsystem-rule-arrow">→</span>
              <input
                className="lsystem-rule-replacement"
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
      </details>
    </div>
  );
}
