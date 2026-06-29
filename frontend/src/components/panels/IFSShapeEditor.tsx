import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
import {
  getDefaultParams,
  paramsToSliderValues,
  sliderToParam,
  SENSORY_MAPPINGS,
} from '../../lib/paramBridge';
import type { IFSSpecific, IFSTransform } from '../../lib/types';

interface IFSShapeEditorProps {
  params: IFSSpecific;
  onChange: (path: string, value: unknown) => void;
}

const FIELD_CONFIG: { key: keyof IFSTransform; label: string; min: number; max: number; step: number }[] = [
  { key: 'a', label: 'a 水平缩放', min: -2, max: 2, step: 0.01 },
  { key: 'b', label: 'b 垂直斜切', min: -2, max: 2, step: 0.01 },
  { key: 'c', label: 'c 水平斜切', min: -2, max: 2, step: 0.01 },
  { key: 'd', label: 'd 垂直缩放', min: -2, max: 2, step: 0.01 },
  { key: 'e', label: 'e 水平平移', min: -2, max: 2, step: 0.01 },
  { key: 'f', label: 'f 垂直平移', min: -2, max: 2, step: 0.01 },
  { key: 'prob', label: 'prob 权重', min: 0, max: 1, step: 0.01 },
];

const MAX_TRANSFORMS = 6;

export function IFSShapeEditor({ params, onChange }: IFSShapeEditorProps) {
  const { transforms } = params;
  const probSum = transforms.reduce((acc, t) => acc + t.prob, 0);
  const sliderValues = paramsToSliderValues(params);
  const defaultParams = getDefaultParams('ifs') as IFSSpecific;

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    const paramValue = sliderToParam(mapping, value);
    onChange(mapping.paramPath, paramValue);
  };

  const updateTransform = (index: number, key: keyof IFSTransform, value: number) => {
    const next = transforms.map((t, i) => (i === index ? { ...t, [key]: value } : t));
    onChange('transforms', next);
  };

  const addTransform = () => {
    if (transforms.length >= MAX_TRANSFORMS) return;
    onChange('transforms', [...transforms, { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 0.25 }]);
  };

  const removeTransform = (index: number) => {
    if (transforms.length <= 1) return;
    onChange('transforms', transforms.filter((_, i) => i !== index));
  };

  return (
    <div className="ifs-shape-editor">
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

      {Math.abs(probSum - 1) > 0.01 && (
        <p className="ifs-prob-warning">
          权重之和为 {probSum.toFixed(2)}（≠ 1），渲染时将自动归一化。
        </p>
      )}

      <p className="ifs-summary">{transforms.length} 个仿射变换</p>

      {transforms.map((t, index) => (
        <details key={index} className="ifs-transform-card" open={index === 0}>
          <summary>
            变换 {index + 1}
            <span className="ifs-prob-badge">
              {probSum > 0 ? ((t.prob / probSum) * 100).toFixed(0) : 0}%
            </span>
            {transforms.length > 1 && (
              <button
                type="button"
                className="ifs-remove-btn"
                onClick={(e) => {
                  e.preventDefault();
                  removeTransform(index);
                }}
                title="删除该变换"
              >
                删除
              </button>
            )}
          </summary>
          {FIELD_CONFIG.map((field) => (
            <NumberSlider
              key={field.key}
              label={field.label}
              value={t[field.key]}
              min={field.min}
              max={field.max}
              step={field.step}
              onChange={(value) => updateTransform(index, field.key, value)}
            />
          ))}
        </details>
      ))}

      {transforms.length < MAX_TRANSFORMS && (
        <button type="button" className="ifs-add-btn" onClick={addTransform}>
          + 添加变换
        </button>
      )}
    </div>
  );
}
