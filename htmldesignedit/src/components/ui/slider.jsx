import React from 'react';
export function Slider({ value, onValueChange, min = 0, max = 100, step = 1, className = '', ...props }) {
  const val = Array.isArray(value) ? value[0] : (value ?? min);
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={val}
      onChange={e => onValueChange?.([Number(e.target.value)])}
      className={className}
      style={{ width: '100%', accentColor: '#3b82f6' }}
      {...props}
    />
  );
}
