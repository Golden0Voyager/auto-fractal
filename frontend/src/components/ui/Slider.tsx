import type { SensoryMapping } from '../../lib/types';

interface SliderProps {
  mapping: SensoryMapping;
  value: number;
  defaultValue?: number;
  onChange: (value: number) => void;
}

export function Slider({ mapping, value, defaultValue, onChange }: SliderProps) {
  return (
    <div className="slider-control">
      <label htmlFor={mapping.name}>
        <span className="slider-label-text">{mapping.label}</span>
        <span className="slider-value">{Math.round(value)}</span>
      </label>
      <input
        id={mapping.name}
        type="range"
        min={mapping.min}
        max={mapping.max}
        step={mapping.step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onDoubleClick={() => {
          if (defaultValue !== undefined) {
            onChange(defaultValue);
          }
        }}
      />
    </div>
  );
}
