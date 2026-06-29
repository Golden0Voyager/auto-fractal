import { DEFAULT_PARAMS } from '../../lib/paramBridge';
import type { CliffordParams } from '../../lib/types';

interface ColorParamsPanelProps {
  params: CliffordParams;
  onChange: (path: string, value: unknown) => void;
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

function rgbToHex(rgb: [number, number, number]): string {
  const toHex = (n: number) =>
    Math.round(Math.max(0, Math.min(1, n)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    isNaN(r) ? 0 : r / 255,
    isNaN(g) ? 0 : g / 255,
    isNaN(b) ? 0 : b / 255,
  ];
}

export function ColorParamsPanel({ params, onChange }: ColorParamsPanelProps) {
  const { color } = params;
  const defaultColor = DEFAULT_PARAMS.color;

  return (
    <div className="color-params-panel">
      <div
        className="select-control"
        onDoubleClick={() => onChange('color.palette', defaultColor.palette)}
      >
        <label htmlFor="palette">调色板</label>
        <select
          id="palette"
          value={color.palette}
          onChange={(event) => onChange('color.palette', event.target.value)}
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
        onDoubleClick={() => onChange('color.blendMode', defaultColor.blendMode)}
      >
        <label htmlFor="blend-mode">混合模式</label>
        <select
          id="blend-mode"
          value={color.blendMode}
          onChange={(event) =>
            onChange('color.blendMode', event.target.value as CliffordParams['color']['blendMode'])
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
        onDoubleClick={() => onChange('color.background', defaultColor.background)}
      >
        <label htmlFor="background">背景色</label>
        <input
          id="background"
          type="color"
          value={rgbToHex(color.background)}
          onChange={(event) => onChange('color.background', hexToRgb(event.target.value))}
        />
      </div>
      <div
        className="color-control"
        onDoubleClick={() => onChange('color.foreground', defaultColor.foreground)}
      >
        <label htmlFor="foreground">粒子色</label>
        <input
          id="foreground"
          type="color"
          value={rgbToHex(color.foreground)}
          onChange={(event) => onChange('color.foreground', hexToRgb(event.target.value))}
        />
      </div>
    </div>
  );
}
