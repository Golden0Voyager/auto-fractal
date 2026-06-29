import { useEffect, useRef, useState } from 'react';
import { useParamHistory } from '../../hooks/useParamHistory';
import { GeneEditor } from '../ui/GeneEditor';
import { NumberSlider } from '../ui/NumberSlider';
import { Slider } from '../ui/Slider';
import { IFSEditor } from './IFSEditor';
import { LSystemEditor } from './LSystemEditor';
import { LSysPreviewSettings } from './LSysPreviewSettings';
import {
  applySliderChange,
  DEFAULT_PARAMS,
  getDefaultParams,
  paramsToSliderValues,
  randomizeParams,
  setParamValue,
  SENSORY_MAPPINGS,
} from '../../lib/paramBridge';
import { PARAM_HINTS } from '../../lib/paramHints';
import {
  isAttractorParams,
  isIFSParams,
  isLSystemParams,
  type AttractorFamily,
  type CliffordParams,
  type LSystemPreviewSettings,
  type RenderSettings,
} from '../../lib/types';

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

const SPLAT_MODES: { value: RenderSettings['splatMode']; label: string }[] = [
  { value: 'gaussian', label: '高斯柔化' },
  { value: 'binning', label: '硬分箱' },
];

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

export function LeftPanel({ params, onChange }: LeftPanelProps) {
  const sliderValues = paramsToSliderValues(params);
  const defaultSliderValues = paramsToSliderValues(DEFAULT_PARAMS);
  const paramsRef = useRef(params);
  const [lsysPreview, setLsysPreview] = useState<LSystemPreviewSettings>({
    triggerMode: 'release',
    quality: 'medium',
  });
  const {
    push: commitChange,
    undo: handleUndo,
    redo: handleRedo,
    canUndo,
    canRedo,
  } = useParamHistory(params, onChange);

  // Propagate L-System preview settings into the params object so
  // WebGLCanvas can read quality/triggerMode without a separate prop.
  useEffect(() => {
    if (!isLSystemParams(params)) return;
    if (
      params.lSystemPreview.triggerMode !== lsysPreview.triggerMode ||
      params.lSystemPreview.quality !== lsysPreview.quality
    ) {
      onChange({
        ...params,
        lSystemPreview: { ...lsysPreview },
      });
    }
    // onChange is the stable setter from parent (App.tsx useState); safe to
    // omit from deps to avoid re-firing on every parent render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lsysPreview, params]);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('#gene-editor'))
      ) {
        return;
      }

      if (event.key === 'z' || event.key === 'Z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (event.key === 'y' || event.key === 'Y') {
        event.preventDefault();
        handleRedo();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  const handleSliderChange = (name: string, value: number) => {
    const mapping = SENSORY_MAPPINGS.find((m) => m.name === name);
    if (!mapping) return;
    commitChange(applySliderChange(paramsRef.current, mapping, value));
  };

  const updateParam = <T, >(path: string, value: T) => {
    commitChange(setParamValue(paramsRef.current, path, value));
  };

  const handleRandomize = () => {
    commitChange(randomizeParams(paramsRef.current));
  };

  const rgbToHex = (rgb: [number, number, number]) => {
    const toHex = (n: number) => {
      const clamped = Math.max(0, Math.min(1, n));
      return Math.round(clamped * 255)
        .toString(16)
        .padStart(2, '0');
    };
    return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
  };

  const hexToRgb = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [
      isNaN(r) ? 0 : r / 255,
      isNaN(g) ? 0 : g / 255,
      isNaN(b) ? 0 : b / 255,
    ];
  };

  const familyHints = PARAM_HINTS[params.family];
  const isAttractor = isAttractorParams(params);
  const isLs = isLSystemParams(params);
  const isIfs = isIFSParams(params);
  const equationConfigs = isAttractorParams(params) ? EQUATION_CONFIGS[params.family] : null;
  const defaultParams = getDefaultParams(params.family);
  const defaultEquations = isAttractorParams(defaultParams)
    ? defaultParams.equations
    : { a: 0, b: 0, c: 0, d: 0 };

  return (
    <div className="left-panel">
      <section className="panel-section">
        <h2>算法家族</h2>
        <div className="select-control">
          <select
            id="attractor-family"
            value={params.family}
            onChange={(event) => {
              const selectedFamily = event.target.value as CliffordParams['family'];
              commitChange(getDefaultParams(selectedFamily));
            }}
          >
            <option value="clifford">Clifford 吸引子</option>
            <option value="dejong">Peter de Jong 吸引子</option>
            <option value="svensson">Svensson 吸引子</option>
            <option value="gumowskimira">Gumowski-Mira 吸引子</option>
            <option value="hopalong">Hopalong 吸引子</option>
            <option value="ikeda">Ikeda 吸引子</option>
            <option value="ifs">IFS 迭代函数系统</option>
            <option value="lsystem">L-System 林氏系统</option>
          </select>
        </div>
      </section>

      {!isLs && (
        <section className="panel-section">
          <h2>技术参数</h2>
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
      )}

      <section className="panel-section">
        <div className="section-header">
          <h2>{isAttractor ? '方程参数' : isIfs ? '仿射变换' : 'L-System 规则'}</h2>
          <div className="section-actions">
            <button
              type="button"
              className="undo-button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="撤销"
            >
              撤销
            </button>
            <button
              type="button"
              className="redo-button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="重做"
            >
              重做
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
        {isAttractorParams(params) && equationConfigs ? (
          <>
            <NumberSlider
              label={equationConfigs.a.label}
              value={params.equations.a}
              defaultValue={defaultEquations.a}
              min={equationConfigs.a.min}
              max={equationConfigs.a.max}
              step={equationConfigs.a.step}
              disabled={equationConfigs.a.disabled}
              hint={familyHints.a}
              onChange={(value) => updateParam('equations.a', value)}
            />
            <NumberSlider
              label={equationConfigs.b.label}
              value={params.equations.b}
              defaultValue={defaultEquations.b}
              min={equationConfigs.b.min}
              max={equationConfigs.b.max}
              step={equationConfigs.b.step}
              disabled={equationConfigs.b.disabled}
              hint={familyHints.b}
              onChange={(value) => updateParam('equations.b', value)}
            />
            <NumberSlider
              label={equationConfigs.c.label}
              value={params.equations.c}
              defaultValue={defaultEquations.c}
              min={equationConfigs.c.min}
              max={equationConfigs.c.max}
              step={equationConfigs.c.step}
              disabled={equationConfigs.c.disabled}
              hint={familyHints.c}
              onChange={(value) => updateParam('equations.c', value)}
            />
            <NumberSlider
              label={equationConfigs.d.label}
              value={params.equations.d}
              defaultValue={defaultEquations.d}
              min={equationConfigs.d.min}
              max={equationConfigs.d.max}
              step={equationConfigs.d.step}
              disabled={equationConfigs.d.disabled}
              hint={familyHints.d}
              onChange={(value) => updateParam('equations.d', value)}
            />
          </>
        ) : isIFSParams(params) ? (
          <IFSEditor
            transforms={params.transforms}
            onChange={(transforms) => updateParam('transforms', transforms)}
          />
        ) : isLSystemParams(params) ? (
          <>
            <LSystemEditor params={params} onChange={updateParam} />
            <LSysPreviewSettings
              triggerMode={lsysPreview.triggerMode}
              quality={lsysPreview.quality}
              onChange={(key, value) =>
                setLsysPreview((prev) => ({ ...prev, [key]: value }))
              }
            />
          </>
        ) : null}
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
        {!isLSystemParams(params) && (
          <div
            className="select-control"
            onDoubleClick={() =>
              updateParam('render.splatMode', DEFAULT_PARAMS.render.splatMode)
            }
          >
            <label htmlFor="splat-mode">分布模式</label>
            <select
              id="splat-mode"
              value={params.render.splatMode}
              onChange={(event) =>
                updateParam(
                  'render.splatMode',
                  event.target.value as RenderSettings['splatMode']
                )
              }
            >
              {SPLAT_MODES.map((mode) => (
                <option key={mode.value} value={mode.value}>
                  {mode.label}
                </option>
              ))}
            </select>
          </div>
        )}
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

      <GeneEditor params={params} onChange={commitChange} />
    </div>
  );
}
