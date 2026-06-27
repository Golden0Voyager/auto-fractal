import { NumberSlider } from '../ui/NumberSlider';
import type { LSystemRule, LSystemSpecific } from '../../lib/types';

interface LSystemEditorProps {
  params: LSystemSpecific;
  onChange: (path: string, value: unknown) => void;
}

/** L-System 编辑器：公理 + 重写规则表 + turtle 几何滑块。 */
export function LSystemEditor({ params, onChange }: LSystemEditorProps) {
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
    <div className="lsystem-editor">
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

      <NumberSlider
        label="代数 (迭代次数)"
        value={params.iterations}
        min={1}
        max={9}
        step={1}
        defaultValue={4}
        format={(v) => String(Math.round(v))}
        onChange={(value) => onChange('iterations', Math.round(value))}
      />
      <NumberSlider
        label="转角 (度)"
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
        label="初始角 (度)"
        value={params.startingAngle}
        min={0}
        max={360}
        step={1}
        defaultValue={0}
        onChange={(value) => onChange('startingAngle', value)}
      />
    </div>
  );
}
