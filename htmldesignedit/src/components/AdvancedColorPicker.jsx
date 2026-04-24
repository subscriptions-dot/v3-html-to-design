import React, { useEffect, useMemo, useRef, useState } from 'react';

/**
 * AdvancedColorPicker — Photoshop-style color picker with HSV/RGB/HEX modes,
 * eyedropper, swatches, and color harmonies.
 *
 * Props:
 *   value: string (e.g. '#ff0000')
 *   onChange: (hex) => void
 *   onClose?: () => void
 *   recentColors?: string[]
 *   savedSwatches?: string[]
 *   onSaveSwatch?: (hex) => void
 */

// ─ Color conversion helpers ────────────────────────────────────────────
function hexToRgb(hex) {
  const h = (hex || '#000000').replace('#', '');
  return {
    r: parseInt(h.substr(0, 2), 16) || 0,
    g: parseInt(h.substr(2, 2), 16) || 0,
    b: parseInt(h.substr(4, 2), 16) || 0,
  };
}
function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [r, g, b].map(v => clamp(v).toString(16).padStart(2, '0')).join('');
}
function rgbToHsv({ r, g, b }) {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
  }
  h = (h * 60 + 360) % 360;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}
function hsvToRgb({ h, s, v }) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if      (h < 60)  [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else              [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

const HARMONIES = [
  { id: 'complementary',  label: 'Complementary', offsets: [180] },
  { id: 'triadic',        label: 'Triadic',       offsets: [120, 240] },
  { id: 'split-comp',     label: 'Split Comp.',   offsets: [150, 210] },
  { id: 'analogous',      label: 'Analogous',     offsets: [-30, 30] },
  { id: 'tetradic',       label: 'Tetradic',      offsets: [90, 180, 270] },
];

export default function AdvancedColorPicker({
  value = '#000000',
  onChange,
  onClose,
  recentColors = [],
  savedSwatches = [],
  onSaveSwatch,
}) {
  const rgb = useMemo(() => hexToRgb(value), [value]);
  const hsv = useMemo(() => rgbToHsv(rgb), [rgb]);
  const [mode, setMode] = useState('hsv'); // hsv | rgb | hex
  const [activeHarmony, setActiveHarmony] = useState(null);
  const svRef = useRef(null);

  const update = (newRgb) => {
    onChange?.(rgbToHex(newRgb));
  };

  const setHue = (h) => {
    const nr = hsvToRgb({ ...hsv, h });
    update(nr);
  };
  const setSV = (s, v) => {
    const nr = hsvToRgb({ ...hsv, s, v });
    update(nr);
  };

  // SV square drag
  const onSVMouseDown = (e) => {
    const rect = svRef.current.getBoundingClientRect();
    const updateFromEvent = (ev) => {
      const x = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
      setSV(x, 1 - y);
    };
    updateFromEvent(e);
    const move = (ev) => updateFromEvent(ev);
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // EyeDropper API (Chromium)
  const useEyedropper = async () => {
    if (!window.EyeDropper) return;
    try {
      const dropper = new window.EyeDropper();
      const res = await dropper.open();
      if (res?.sRGBHex) onChange?.(res.sRGBHex);
    } catch {/* cancelled */}
  };

  const harmonyColors = useMemo(() => {
    if (!activeHarmony) return [];
    const h = HARMONIES.find(x => x.id === activeHarmony);
    if (!h) return [];
    return h.offsets.map(offset => {
      const nh = (hsv.h + offset + 360) % 360;
      return rgbToHex(hsvToRgb({ ...hsv, h: nh }));
    });
  }, [activeHarmony, hsv]);

  const hueHex = rgbToHex(hsvToRgb({ h: hsv.h, s: 1, v: 1 }));

  const label = (t) => (
    <span style={{ fontSize: 10, color: '#6b7f96', fontWeight: 600, marginRight: 4 }}>{t}</span>
  );
  const input = (v, onchg, min=0, max=255) => (
    <input type="number" min={min} max={max} value={Math.round(v)} onChange={e => onchg(parseFloat(e.target.value) || 0)}
      style={{ width: 50, background: '#131c28', color: '#e8edf5', border: '1px solid #2f3f55', borderRadius: 4, padding: '3px 6px', fontSize: 11, outline: 'none' }} />
  );

  return (
    <div style={{
      width: 280, background: '#1a2535', border: '1px solid #2f3f55',
      borderRadius: 8, padding: 12, color: '#e8edf5',
      boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
      fontFamily: 'system-ui, sans-serif',
    }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 700 }}><i className="ri-palette-line" /> Color Picker</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {'EyeDropper' in window && (
            <button onClick={useEyedropper} title="Pick from screen" style={{ background: 'transparent', border: 'none', color: '#a3b3c8', cursor: 'pointer', fontSize: 13 }}><i className="ri-contrast-drop-line" /></button>
          )}
          {onClose && <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#a3b3c8', cursor: 'pointer', fontSize: 13 }}><i className="ri-close-line" /></button>}
        </div>
      </div>

      {/* SV Square */}
      <div
        ref={svRef}
        onMouseDown={onSVMouseDown}
        style={{
          width: '100%', height: 140, borderRadius: 4, cursor: 'crosshair',
          position: 'relative',
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hueHex})`,
        }}
      >
        <div style={{
          position: 'absolute',
          left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`,
          width: 12, height: 12, borderRadius: '50%',
          border: '2px solid #fff', boxShadow: '0 0 0 1px #000',
          transform: 'translate(-50%,-50%)',
        }} />
      </div>

      {/* Hue slider */}
      <input
        type="range" min="0" max="360" value={hsv.h}
        onChange={(e) => setHue(parseFloat(e.target.value))}
        style={{
          width: '100%', marginTop: 8, height: 10,
          appearance: 'none',
          background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
          borderRadius: 5,
        }}
      />

      {/* Mode tabs + value fields */}
      <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
        {['hex', 'rgb', 'hsv'].map(m => (
          <button key={m} onClick={() => setMode(m)} style={{
            flex: 1, padding: '4px 8px', border: `1px solid ${mode === m ? '#2d8fff' : '#2f3f55'}`,
            background: mode === m ? 'rgba(45,143,255,0.12)' : 'transparent',
            color: mode === m ? '#2d8fff' : '#a3b3c8',
            fontSize: 10, fontWeight: 700, borderRadius: 4, cursor: 'pointer', textTransform: 'uppercase',
          }}>{m}</button>
        ))}
      </div>

      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
        {mode === 'hex' && (
          <>
            {label('#')}
            <input type="text" value={value.replace('#','')}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9a-fA-F]/g,'').slice(0,6);
                if (v.length === 6) onChange?.('#' + v);
              }}
              style={{ width: '100%', background: '#131c28', color: '#e8edf5', border: '1px solid #2f3f55', borderRadius: 4, padding: '3px 8px', fontSize: 11, outline: 'none', fontFamily: 'monospace' }}
            />
          </>
        )}
        {mode === 'rgb' && (
          <>
            {label('R')} {input(rgb.r, (v) => update({ ...rgb, r: v }))}
            {label('G')} {input(rgb.g, (v) => update({ ...rgb, g: v }))}
            {label('B')} {input(rgb.b, (v) => update({ ...rgb, b: v }))}
          </>
        )}
        {mode === 'hsv' && (
          <>
            {label('H')} {input(hsv.h, (v) => update(hsvToRgb({ ...hsv, h: v })), 0, 360)}
            {label('S')} {input(hsv.s * 100, (v) => update(hsvToRgb({ ...hsv, s: v/100 })), 0, 100)}
            {label('V')} {input(hsv.v * 100, (v) => update(hsvToRgb({ ...hsv, v: v/100 })), 0, 100)}
          </>
        )}
      </div>

      {/* Current color preview + save */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
        <div style={{ width: 44, height: 32, borderRadius: 4, background: value, border: '1px solid #2f3f55', flexShrink: 0 }} />
        <button onClick={() => onSaveSwatch?.(value)} disabled={!onSaveSwatch} style={{
          padding: '5px 10px', border: '1px solid #2f3f55', background: '#131c28', color: '#a3b3c8',
          borderRadius: 4, fontSize: 11, cursor: onSaveSwatch ? 'pointer' : 'not-allowed',
        }}><i className="ri-star-line" /> Save swatch</button>
      </div>

      {/* Recent colors */}
      {recentColors.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 9, fontWeight: 700, color: '#6b7f96', marginBottom: 4, letterSpacing: 1 }}>RECENT</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {recentColors.slice(0, 10).map((c, i) => (
              <button key={i} title={c} onClick={() => onChange?.(c)}
                style={{ width: 18, height: 18, borderRadius: 3, background: c, border: '1px solid #2f3f55', cursor: 'pointer' }} />
            ))}
          </div>
        </div>
      )}

      {/* Saved swatches */}
      {savedSwatches.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 9, fontWeight: 700, color: '#6b7f96', marginBottom: 4, letterSpacing: 1 }}>SWATCHES</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {savedSwatches.map((c, i) => (
              <button key={i} title={c} onClick={() => onChange?.(c)}
                style={{ width: 18, height: 18, borderRadius: 3, background: c, border: '1px solid #2f3f55', cursor: 'pointer' }} />
            ))}
          </div>
        </div>
      )}

      {/* Harmonies */}
      <div style={{ marginTop: 10 }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: '#6b7f96', marginBottom: 4, letterSpacing: 1 }}>HARMONY</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 6 }}>
          {HARMONIES.map(h => (
            <button key={h.id} onClick={() => setActiveHarmony(activeHarmony === h.id ? null : h.id)}
              style={{
                padding: '3px 8px', fontSize: 9, fontWeight: 600,
                border: `1px solid ${activeHarmony === h.id ? '#2d8fff' : '#2f3f55'}`,
                background: activeHarmony === h.id ? 'rgba(45,143,255,0.12)' : 'transparent',
                color: activeHarmony === h.id ? '#2d8fff' : '#a3b3c8',
                borderRadius: 3, cursor: 'pointer',
              }}>{h.label}</button>
          ))}
        </div>
        {harmonyColors.length > 0 && (
          <div style={{ display: 'flex', gap: 4 }}>
            <div title="base" style={{ width: 24, height: 24, borderRadius: 3, background: value, border: '2px solid #2d8fff' }} />
            {harmonyColors.map((c, i) => (
              <button key={i} title={c} onClick={() => onChange?.(c)}
                style={{ width: 24, height: 24, borderRadius: 3, background: c, border: '1px solid #2f3f55', cursor: 'pointer' }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
