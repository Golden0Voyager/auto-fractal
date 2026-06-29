import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
import { PARAM_HINTS } from '../../lib/paramHints';
import {
  getDefaultParams,
  paramsToSliderValues,
  sliderToParam,
  SENSORY_MAPPINGS,
} from '../../lib/paramBridge';
import type { AttractorFamily, AttractorParams } from '../../lib/types';

interface AttractorShapeEditorProps {
  params: AttractorParams;
  onChange: (path: string, value: unknown) => void;
}

const EQUATION_CONFIGS: Record<
  AttractorFamily,
  Record<
    'a' | 'b' | 'c' | 'd',
    { label: string; min: number; max: number; step: number; disabled?: boolean }
  >
> = {
  clifford: {
    a: { label: 'a', min: -3, max: 3, step: 0.01 },
    b: { label: 'b', min: -3, max: 3, step: 0.01 },
    c: { label: 'c', min: -3, max: 3, step: 0.01 },
    d: { label: 'd', min: -3, max: 3, step: 0.01 },
  },
  dejong: {
    a: { label: 'a', min: -3, max: 3, step: 0.01 },
    b: { label: 'b', min: -3, max: 3, step: 0.01 },
    c: { label: 'c', min: -3, max: 3, step: 0.01 },
    d: { label: 'd', min: -3, max: 3, step: 0.01 },
  },
  svensson: {
    a: { label: 'a', min: -3, max: 3, step: 0.01 },
    b: { label: 'b', min: -3, max: 3, step: 0.01 },
    c: { label: 'c', min: -3, max: 3, step: 0.01 },
    d: { label: 'd', min: -3, max: 3, step: 0.01 },
  },
  gumowskimira: {
    a: { label: 'a (分歧)', min: -1, max: 1, step: 0.01 },
    b: { label: 'b (耗散)', min: 0.1, max: 1.5, step: 0.01 },
    c: { label: 'c (形变)', min: -1.5, max: 1.5, step: 0.01 },
    d: { label: 'd (收敛度)', min: 0.1, max: 2, step: 0.01 },
  },
  hopalong: {
    a: { label: 'a (星系扰动)', min: 0.1, max: 5.0, step: 0.01 },
    b: { label: 'b (收敛阻尼)', min: 0.1, max: 3.0, step: 0.01 },
    c: { label: 'c (对称相移)', min: -5, max: 5, step: 0.01 },
    d: { label: 'd (未使用)', min: -3, max: 3, step: 0.01, disabled: true },
  },
  ikeda: {
    a: { label: 'a (初始相位)', min: 0.0, max: 2.0, step: 0.01 },
    b: { label: 'b (弯曲变形)', min: 1.0, max: 15.0, step: 0.1 },
    c: { label: 'c (相移保护)', min: 0.1, max: 3.0, step: 0.01 },
    d: { label: 'd (衰减因子)', min: 0.5, max: 0.99, step: 0.01 },
  },
};

export function AttractorShapeEditor({ params, onChange }: AttractorShapeEditorProps) {
  const sliderValues = paramsToSliderValues(params);
  const defaultParams = getDefaultParams(params.family) as AttractorParams;
  const equationConfigs = EQUATION_CONFIGS[params.family];
  const familyHints = PARAM_HINTS[params.family];

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    onChange(mapping.paramPath, sliderToParam(mapping, value));
  };

  return (
    <div className="attractor-shape-editor">
      <div className="shape-quick-controls">
        {SENSORY_MAPPINGS.filter((m) => m.name === 'density' || m.name === 'chaos').map((mapping) => (
          <Slider
            key={mapping.name}
            mapping={mapping}
            value={sliderValues[mapping.name] ?? mapping.min}
            defaultValue={paramsToSliderValues(defaultParams)[mapping.name] ?? mapping.min}
            onChange={(value) => handleSliderChange(mapping.name, value)}
          />
        ))}
      </div>
      <NumberSlider
        label={equationConfigs.a.label}
        value={params.equations.a}
        defaultValue={defaultParams.equations.a}
        min={equationConfigs.a.min}
        max={equationConfigs.a.max}
        step={equationConfigs.a.step}
        disabled={equationConfigs.a.disabled}
        hint={familyHints.a}
        onChange={(value) => onChange('equations.a', value)}
      />
      <NumberSlider
        label={equationConfigs.b.label}
        value={params.equations.b}
        defaultValue={defaultParams.equations.b}
        min={equationConfigs.b.min}
        max={equationConfigs.b.max}
        step={equationConfigs.b.step}
        disabled={equationConfigs.b.disabled}
        hint={familyHints.b}
        onChange={(value) => onChange('equations.b', value)}
      />
      <NumberSlider
        label={equationConfigs.c.label}
        value={params.equations.c}
        defaultValue={defaultParams.equations.c}
        min={equationConfigs.c.min}
        max={equationConfigs.c.max}
        step={equationConfigs.c.step}
        disabled={equationConfigs.c.disabled}
        hint={familyHints.c}
        onChange={(value) => onChange('equations.c', value)}
      />
      <NumberSlider
        label={equationConfigs.d.label}
        value={params.equations.d}
        defaultValue={defaultParams.equations.d}
        min={equationConfigs.d.min}
        max={equationConfigs.d.max}
        step={equationConfigs.d.step}
        disabled={equationConfigs.d.disabled}
        hint={familyHints.d}
        onChange={(value) => onChange('equations.d', value)}
      />
    </div>
  );
}
