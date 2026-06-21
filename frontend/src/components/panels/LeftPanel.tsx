import { useRef, useState } from 'react';
import { GeneEditor } from '../ui/GeneEditor';
import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
import {
  applySliderChange,
  DEFAULT_PARAMS,
  paramsToSliderValues,
  randomizeParams,
  setParamValue,
  SENSORY_MAPPINGS,
} from '../../lib/paramBridge';
import type { CliffordParams } from '../../lib/types';

interface LeftPanelProps {
  params: CliffordParams;
  onChange: (params: CliffordParams) => void;
}

const PALETTES: CliffordParams['color']['palette'][] = [
  'inferno',
  'plasma',
  'viridis',
  'magma',
  'custom',
];

const BLEND_MODES: { value: CliffordParams['color']['blendMode']; label: string }[] = [
  { value: 'normal', label: '正常' },
  { value: 'multiply', label: '正片叠底' },
  { value: 'screen', label: '滤色' },
  { value: 'lighten', label: '加亮' },
  { value: 'darken', label: '加暗' },
  { value: 'invert', label: '反相' },
];

export function LeftPanel({ params, onChange }: LeftPanelProps) {
  const sliderValues = paramsToSliderValues(params);
  const defaultSliderValues = paramsToSliderValues(DEFAULT_PARAMS);
  const previousParamsRef = useRef<CliffordParams | null>(null);
  const [canUndo, setCanUndo] = useState(false);

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    onChange(applySliderChange(params, mapping, value));
  };

  const updateParam = <T, >(path: string, value: T) => {
    onChange(setParamValue(params, path, value));
  };

  const handleRandomize = () => {
    previousParamsRef.current = params;
    setCanUndo(true);
    onChange(randomizeParams(params));
  };

  const handleUndo = () => {
    if (previousParamsRef.current) {
      onChange(previousParamsRef.current);
      previousParamsRef.current = null;
      setCanUndo(false);
    }
  };

  const rgbToHex = (rgb: [number, number, number]) => {
    const toHex = (n: number) =>
      Math.round(n * 255)
        .toString(16)
        .padStart(2, '0');
    return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
  };

  const hexToRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  };

  return (
    <div className="left-panel">
      <section className="panel-section">
        <h2>感官参数</h2>
        {SENSORY_MAPPINGS.map((mapping) => (
          <Slider
            key={mapping.name}
            mapping={mapping}
            value={sliderValues[mapping.name] ?? mapping.min}
            defaultValue={defaultSliderValues[mapping.name] ?? mapping.min}
            onChange={(value) => handleSliderChange(mapping.name, value)}
          />
        ))}
      </section>

      <section className="panel-section">
        <div className="section-header">
          <h2>方程参数</h2>
          <div className="section-actions">
            <button
              type="button"
              className="undo-button"
              onClick={handleUndo}
              disabled={!canUndo}
            >
              撤销
            </button>
            <button
              type="button"
              className="randomize-button"
              onClick={handleRandomize}
            >
              随机生成
            </button>
          </div>
        </div>
        <NumberSlider
          label="a"
          value={params.equations.a}
          defaultValue={DEFAULT_PARAMS.equations.a}
          min={-3}
          max={3}
          step={0.01}
          onChange={(value) => updateParam('equations.a', value)}
        />
        <NumberSlider
          label="b"
          value={params.equations.b}
          defaultValue={DEFAULT_PARAMS.equations.b}
          min={-3}
          max={3}
          step={0.01}
          onChange={(value) => updateParam('equations.b', value)}
        />
        <NumberSlider
          label="c"
          value={params.equations.c}
          defaultValue={DEFAULT_PARAMS.equations.c}
          min={-3}
          max={3}
          step={0.01}
          onChange={(value) => updateParam('equations.c', value)}
        />
        <NumberSlider
          label="d"
          value={params.equations.d}
          defaultValue={DEFAULT_PARAMS.equations.d}
          min={-3}
          max={3}
          step={0.01}
          onChange={(value) => updateParam('equations.d', value)}
        />
      </section>

      <section className="panel-section">
        <h2>视图参数</h2>
        <NumberSlider
          label="缩放"
          value={params.render.zoom}
          defaultValue={DEFAULT_PARAMS.render.zoom}
          min={0.1}
          max={5}
          step={0.01}
          onChange={(value) => updateParam('render.zoom', value)}
        />
        <NumberSlider
          label="水平偏移"
          value={params.render.offsetX}
          defaultValue={DEFAULT_PARAMS.render.offsetX}
          min={-2}
          max={2}
          step={0.01}
          onChange={(value) => updateParam('render.offsetX', value)}
        />
        <NumberSlider
          label="垂直偏移"
          value={params.render.offsetY}
          defaultValue={DEFAULT_PARAMS.render.offsetY}
          min={-2}
          max={2}
          step={0.01}
          onChange={(value) => updateParam('render.offsetY', value)}
        />
      </section>

      <section className="panel-section">
        <h2>色彩参数</h2>
        <div
          className="select-control"
          onDoubleClick={() =>
            updateParam('color.palette', DEFAULT_PARAMS.color.palette)
          }
        >
          <label htmlFor="palette">调色板</label>
          <select
            id="palette"
            value={params.color.palette}
            onChange={(event) =>
              updateParam('color.palette', event.target.value)
            }
          >
            {PALETTES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div
          className="select-control"
          onDoubleClick={() =>
            updateParam('color.blendMode', DEFAULT_PARAMS.color.blendMode)
          }
        >
          <label htmlFor="blend-mode">混合模式</label>
          <select
            id="blend-mode"
            value={params.color.blendMode}
            onChange={(event) =>
              updateParam(
                'color.blendMode',
                event.target.value as CliffordParams['color']['blendMode']
              )
            }
          >
            {BLEND_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </select>
        </div>
        <div
          className="color-control"
          onDoubleClick={() =>
            updateParam('color.background', DEFAULT_PARAMS.color.background)
          }
        >
          <label htmlFor="background">背景色</label>
          <input
            id="background"
            type="color"
            value={rgbToHex(params.color.background)}
            onChange={(event) =>
              updateParam('color.background', hexToRgb(event.target.value))
            }
          />
        </div>
        <div
          className="color-control"
          onDoubleClick={() =>
            updateParam('color.foreground', DEFAULT_PARAMS.color.foreground)
          }
        >
          <label htmlFor="foreground">粒子色</label>
          <input
            id="foreground"
            type="color"
            value={rgbToHex(params.color.foreground)}
            onChange={(event) =>
              updateParam('color.foreground', hexToRgb(event.target.value))
            }
          />
        </div>
      </section>

      <GeneEditor params={params} onChange={onChange} />
    </div>
  );
}
