import React from 'react';
export function Switch({ checked, onCheckedChange, className = '', ...props }) {
  return (
    <button
      role="switch"
      aria-checked={!!checked}
      onClick={() => onCheckedChange?.(!checked)}
      className={className}
      style={{
        width: 36, height: 20, borderRadius: 10, border: 'none', cursor: 'pointer',
        backgroundColor: checked ? '#3b82f6' : '#4b5563',
        position: 'relative', transition: 'background 0.2s', flexShrink: 0,
      }}
      {...props}
    >
      <span style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2,
        width: 16, height: 16, borderRadius: '50%', background: '#fff',
        transition: 'left 0.2s',
      }} />
    </button>
  );
}
