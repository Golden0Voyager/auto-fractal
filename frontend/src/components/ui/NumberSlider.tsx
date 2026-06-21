interface NumberSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}

export function NumberSlider({
  label,
  value,
  min,
  max,
  step,
  defaultValue,
  onChange,
  format = (v) => v.toFixed(2),
}: NumberSliderProps) {
  return (
    <div className="slider-control">
      <label htmlFor={label}>
        {label}
        <span className="slider-value">{format(value)}</span>
      </label>
      <input
        id={label}
        type="range"
        min={min}
        max={max}
        step={step}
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
