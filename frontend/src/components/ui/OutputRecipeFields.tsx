import type { OutputRecipe } from '../../lib/types';

interface OutputRecipeFieldsProps {
  outputRecipe: OutputRecipe;
  onChange: (path: string, value: unknown) => void;
  defaults?: OutputRecipe;
  disabled?: boolean;
}

export function OutputRecipeFields({
  outputRecipe,
  onChange,
  defaults,
  disabled,
}: OutputRecipeFieldsProps) {
  const update = (key: keyof OutputRecipe, value: unknown) => {
    onChange(`outputRecipe.${key}`, value);
  };

  const renderNumberField = (
    key: keyof OutputRecipe,
    label: string,
    min: number,
    max: number,
    step: number
  ) => (
    <div
      className="setting-row"
      onDoubleClick={() => defaults && update(key, defaults[key])}
      key={key}
    >
      <label htmlFor={`output-${key}`}>{label}</label>
      <input
        id={`output-${key}`}
        type="number"
        min={min}
        max={max}
        step={step}
        value={outputRecipe[key]}
        disabled={disabled}
        onChange={(e) => update(key, Number(e.target.value))}
        className="setting-input"
      />
    </div>
  );

  return (
    <div className="output-recipe-settings">
      {renderNumberField('width', '宽度', 64, 8192, 1)}
      {renderNumberField('height', '高度', 64, 8192, 1)}
      {renderNumberField('iterations', '迭代次数', 1000, 500000000, 1000)}
      {renderNumberField('dpi', 'DPI', 72, 600, 1)}
      <div className="setting-row">
        <label htmlFor="output-format">导出格式</label>
        <select
          id="output-format"
          value={outputRecipe.format}
          disabled={disabled}
          onChange={(e) => update('format', e.target.value)}
          className="setting-input"
        >
          <option value="tiff">TIFF</option>
          <option value="png">PNG</option>
        </select>
      </div>
      <div className="setting-row">
        <label htmlFor="output-color-space">色彩空间</label>
        <select
          id="output-color-space"
          value={outputRecipe.colorSpace}
          disabled={disabled}
          onChange={(e) => update('colorSpace', e.target.value)}
          className="setting-input"
        >
          <option value="sRGB">sRGB</option>
          <option value="AdobeRGB">Adobe RGB</option>
          <option value="DisplayP3">Display P3</option>
        </select>
      </div>
      <div className="setting-row">
        <label htmlFor="output-device">渲染设备</label>
        <select
          id="output-device"
          value={outputRecipe.device}
          disabled={disabled}
          onChange={(e) => update('device', e.target.value)}
          className="setting-input"
        >
          <option value="auto">自动</option>
          <option value="cpu">CPU</option>
          <option value="cuda">CUDA</option>
          <option value="mlx">MLX</option>
        </select>
      </div>
    </div>
  );
}
