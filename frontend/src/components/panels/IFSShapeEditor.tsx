import { useState } from 'react';
import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
import { IFSShapeTemplateBar } from './IFSShapeTemplateBar';
import { TransformProbabilityBar } from './TransformProbabilityBar';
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

const FIELD_CONFIG: { key: keyof IFSTransform; label: string; min: number; max: number; step: number; group: 'matrix' | 'translate' | 'prob' }[] = [
  { key: 'a', label: 'a 水平缩放', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'b', label: 'b 垂直斜切', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'c', label: 'c 水平斜切', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'd', label: 'd 垂直缩放', min: -2, max: 2, step: 0.01, group: 'matrix' },
  { key: 'e', label: 'e 水平平移', min: -2, max: 2, step: 0.01, group: 'translate' },
  { key: 'f', label: 'f 垂直平移', min: -2, max: 2, step: 0.01, group: 'translate' },
  { key: 'prob', label: 'prob 权重', min: 0, max: 1, step: 0.01, group: 'prob' },
];

const MAX_TRANSFORMS = 6;

export function IFSShapeEditor({ params, onChange }: IFSShapeEditorProps) {
  const { transforms } = params;
  const probSum = transforms.reduce((acc, t) => acc + t.prob, 0);
  const sliderValues = paramsToSliderValues(params);
  const defaultParams = getDefaultParams('ifs') as IFSSpecific;
  const [autoNormalize, setAutoNormalize] = useState(true);

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    const paramValue = sliderToParam(mapping, value);
    onChange(mapping.paramPath, paramValue);
  };

  const updateTransform = (index: number, key: keyof IFSTransform, value: number) => {
    let next = transforms.map((t, i) => (i === index ? { ...t, [key]: value } : t));
    if (autoNormalize && key === 'prob') {
      const newSum = next.reduce((acc, t) => acc + t.prob, 0);
      if (newSum > 0) {
        next = next.map((t) => ({ ...t, prob: t.prob / newSum }));
      }
    }
    onChange('transforms', next);
  };

  const duplicateTransform = (index: number) => {
    if (transforms.length >= MAX_TRANSFORMS) return;
    const sourceProb = transforms[index].prob;
    const copyProb = sourceProb / 2;
    let next = transforms.map((t, i) => (i === index ? { ...t, prob: copyProb } : { ...t }));
    next.splice(index + 1, 0, { ...transforms[index], prob: copyProb });
    if (autoNormalize) {
      const sum = next.reduce((acc, t) => acc + t.prob, 0);
      if (sum > 0) {
        next = next.map((t) => ({ ...t, prob: t.prob / sum }));
      }
    }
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
      <IFSShapeTemplateBar onApply={(t) => onChange('transforms', t)} />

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

      <TransformProbabilityBar transforms={transforms} />

      {Math.abs(probSum - 1) > 0.01 && !autoNormalize && (
        <p className="ifs-prob-warning">
          权重之和为 {probSum.toFixed(2)}（≠ 1），渲染时将自动归一化。
        </p>
      )}

      <div className="ifs-normalize-row">
        <label>
          <input
            type="checkbox"
            checked={autoNormalize}
            onChange={(e) => setAutoNormalize(e.target.checked)}
          />
          自动归一化概率
        </label>
      </div>

      <p className="ifs-summary">{transforms.length} 个仿射变换</p>

      {transforms.map((t, index) => (
        <details key={index} className="ifs-transform-card" open={index === 0}>
          <summary>
            变换 {index + 1}
            <span className="ifs-prob-badge">
              {probSum > 0 ? ((t.prob / probSum) * 100).toFixed(0) : 0}%
            </span>
            <button
              type="button"
              className="ifs-duplicate-btn"
              onClick={(e) => {
                e.preventDefault();
                duplicateTransform(index);
              }}
              disabled={transforms.length >= MAX_TRANSFORMS}
              title="复制该变换"
            >
              复制
            </button>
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

          <div className="ifs-transform-group">
            <span className="ifs-group-label">矩阵</span>
            {FIELD_CONFIG.filter((f) => f.group === 'matrix').map((field) => (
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
          </div>

          <div className="ifs-transform-group">
            <span className="ifs-group-label">平移</span>
            {FIELD_CONFIG.filter((f) => f.group === 'translate').map((field) => (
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
          </div>

          <div className="ifs-transform-group">
            <span className="ifs-group-label">概率</span>
            {FIELD_CONFIG.filter((f) => f.group === 'prob').map((field) => (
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
          </div>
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
