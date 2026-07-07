import { useId } from 'react';

interface NumberSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  hint?: string;
  disabled?: boolean;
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
  hint,
  disabled,
}: NumberSliderProps) {
  const inputId = useId();
  const hintId = useId();

  return (
    <div className={`slider-control ${disabled ? 'slider-disabled' : ''}`}>
      <label htmlFor={inputId}>
        <span className="slider-label-text">
          {label}
          {hint && (
            <>
              <svg
                className="slider-hint-icon"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <title>{hint}</title>
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
              <span id={hintId} className="visually-hidden">
                {hint}
              </span>
            </>
          )}
        </span>
        <span className="slider-value">{format(value)}</span>
      </label>
      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        onDoubleClick={() => {
          if (defaultValue !== undefined && !disabled) {
            onChange(defaultValue);
          }
        }}
        aria-describedby={hint ? hintId : undefined}
      />
    </div>
  );
}

