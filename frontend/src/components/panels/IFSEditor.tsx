import { NumberSlider } from '../ui/NumberSlider';
import type { IFSTransform } from '../../lib/types';

interface IFSEditorProps {
  transforms: IFSTransform[];
  onChange: (transforms: IFSTransform[]) => void;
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

/** IFS 仿射变换列表编辑器：每个变换一张可折叠卡片，支持增删与权重归一化提示。 */
export function IFSEditor({ transforms, onChange }: IFSEditorProps) {
  const probSum = transforms.reduce((acc, t) => acc + t.prob, 0);

  const updateTransform = (index: number, key: keyof IFSTransform, value: number) => {
    const next = transforms.map((t, i) => (i === index ? { ...t, [key]: value } : t));
    onChange(next);
  };

  const addTransform = () => {
    if (transforms.length >= MAX_TRANSFORMS) return;
    onChange([...transforms, { a: 0.5, b: 0, c: 0, d: 0.5, e: 0, f: 0, prob: 0.25 }]);
  };

  const removeTransform = (index: number) => {
    if (transforms.length <= 1) return;
    onChange(transforms.filter((_, i) => i !== index));
  };

  return (
    <div className="ifs-editor">
      {Math.abs(probSum - 1) > 0.01 && (
        <p className="ifs-prob-warning">
          权重之和为 {probSum.toFixed(2)}（≠ 1），渲染时将自动归一化。
        </p>
      )}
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
