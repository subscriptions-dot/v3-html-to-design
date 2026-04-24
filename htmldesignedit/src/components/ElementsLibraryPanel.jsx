import React, { useState, useMemo } from 'react';
import { useEditorStore } from '../store/editorStore';

/**
 * ElementsLibraryPanel — built-in library of shapes, icons, decorative elements.
 * Canva-style quick insertion into canvas.
 */

// ─ SVG shape library (minimal, dependency-free) ─────────────────────────
const SVG_ELEMENTS = [
  // --- Basic Shapes ---
  { cat: 'Shapes', label: 'Circle',    svg: `<circle cx="50" cy="50" r="40" fill="currentColor"/>` },
  { cat: 'Shapes', label: 'Square',    svg: `<rect x="10" y="10" width="80" height="80" fill="currentColor"/>` },
  { cat: 'Shapes', label: 'Triangle',  svg: `<polygon points="50,10 90,90 10,90" fill="currentColor"/>` },
  { cat: 'Shapes', label: 'Star',      svg: `<polygon points="50,5 61,38 97,38 68,59 79,93 50,73 21,93 32,59 3,38 39,38" fill="currentColor"/>` },
  { cat: 'Shapes', label: 'Diamond',   svg: `<polygon points="50,5 95,50 50,95 5,50" fill="currentColor"/>` },
  { cat: 'Shapes', label: 'Hexagon',   svg: `<polygon points="25,10 75,10 95,50 75,90 25,90 5,50" fill="currentColor"/>` },
  { cat: 'Shapes', label: 'Heart',     svg: `<path d="M50 30 Q50 10 30 10 Q10 10 10 30 Q10 50 50 80 Q90 50 90 30 Q90 10 70 10 Q50 10 50 30Z" fill="currentColor"/>` },
  { cat: 'Shapes', label: 'Speech',    svg: `<path d="M10 10 H90 V70 H55 L40 90 L35 70 H10 Z" fill="currentColor"/>` },

  // --- Arrows ---
  { cat: 'Arrows', label: 'Right',     svg: `<path d="M10 45 H70 V30 L95 50 L70 70 V55 H10 Z" fill="currentColor"/>` },
  { cat: 'Arrows', label: 'Left',      svg: `<path d="M90 45 H30 V30 L5 50 L30 70 V55 H90 Z" fill="currentColor"/>` },
  { cat: 'Arrows', label: 'Up',        svg: `<path d="M45 90 V30 H30 L50 5 L70 30 H55 V90 Z" fill="currentColor"/>` },
  { cat: 'Arrows', label: 'Down',      svg: `<path d="M45 10 V70 H30 L50 95 L70 70 H55 V10 Z" fill="currentColor"/>` },

  // --- Ribbons & Banners ---
  { cat: 'Banners', label: 'Ribbon',   svg: `<path d="M5 30 H95 V70 H5 L15 50 Z" fill="currentColor"/>` },
  { cat: 'Banners', label: 'Tag',      svg: `<path d="M10 20 H70 L90 50 L70 80 H10 Z" fill="currentColor"/>` },
  { cat: 'Banners', label: 'Badge',    svg: `<polygon points="50,5 65,20 85,20 75,38 95,50 75,62 85,80 65,80 50,95 35,80 15,80 25,62 5,50 25,38 15,20 35,20" fill="currentColor"/>` },

  // --- Decorative ---
  { cat: 'Deco', label: 'Burst',       svg: `<g fill="currentColor"><circle cx="50" cy="50" r="18"/><rect x="48" y="5" width="4" height="15"/><rect x="48" y="80" width="4" height="15"/><rect x="5" y="48" width="15" height="4"/><rect x="80" y="48" width="15" height="4"/></g>` },
  { cat: 'Deco', label: 'Checkmark',   svg: `<path d="M15 50 L40 75 L85 25" stroke="currentColor" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` },
  { cat: 'Deco', label: 'Cross',       svg: `<g stroke="currentColor" stroke-width="10" stroke-linecap="round"><line x1="20" y1="20" x2="80" y2="80"/><line x1="80" y1="20" x2="20" y2="80"/></g>` },
  { cat: 'Deco', label: 'Sparkle',     svg: `<g fill="currentColor"><path d="M50 10 L55 45 L90 50 L55 55 L50 90 L45 55 L10 50 L45 45 Z"/></g>` },
];

const CATEGORIES = ['All', ...Array.from(new Set(SVG_ELEMENTS.map(e => e.cat)))];

const svgToDataUrl = (svgContent, color = '#3b82f6') => {
  const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100" style="color:${color}">${svgContent}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(wrapped)}`;
};

export default function ElementsLibraryPanel() {
  const theme = useEditorStore(s => s.theme);
  const isDark = theme === 'dark';
  const addNodes = useEditorStore(s => s.addNodes);
  const activeColor = useEditorStore(s => s.activeColor);
  const page = useEditorStore(s => s.page);

  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');

  const items = useMemo(() => {
    let list = SVG_ELEMENTS;
    if (cat !== 'All') list = list.filter(e => e.cat === cat);
    if (q.trim()) {
      const t = q.toLowerCase();
      list = list.filter(e => e.label.toLowerCase().includes(t) || e.cat.toLowerCase().includes(t));
    }
    return list;
  }, [cat, q]);

  const insertElement = (el) => {
    const src = svgToDataUrl(el.svg, activeColor || '#3b82f6');
    const size = 200;
    addNodes([{
      id: `elem_${Date.now()}`,
      type: 'image',
      name: el.label,
      src, imageSrc: src,
      x: page.width / 2 - size / 2,
      y: page.height / 2 - size / 2,
      w: size, h: size,
      visible: true,
    }]);
  };

  return (
    <div style={{
      height: '100%', overflowY: 'auto',
      background: isDark ? '#1c2128' : '#fff',
      color: isDark ? '#e8edf5' : '#1f2a38',
      padding: 10, fontSize: 12,
    }}>
      <div style={{ fontSize: 11, color: '#6b7f96', marginBottom: 10 }}>
        <i className="ri-shapes-line" style={{ marginRight: 6 }} />
        Click any element to add to canvas. Color follows active color.
      </div>

      {/* Search */}
      <input
        type="text"
        placeholder="Search shapes, arrows, banners..."
        value={q}
        onChange={e => setQ(e.target.value)}
        style={{
          width: '100%', padding: '6px 10px', borderRadius: 5,
          background: isDark ? '#131c28' : '#f0f4f8',
          border: '1px solid #2f3f55', color: isDark ? '#e8edf5' : '#1f2a38',
          fontSize: 11, outline: 'none', marginBottom: 8, boxSizing: 'border-box',
        }}
      />

      {/* Categories */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
        {CATEGORIES.map(c => (
          <button
            key={c}
            onClick={() => setCat(c)}
            style={{
              padding: '3px 10px', fontSize: 10, fontWeight: 600, borderRadius: 12,
              border: `1px solid ${cat === c ? '#2d8fff' : '#2f3f55'}`,
              background: cat === c ? 'rgba(45,143,255,0.15)' : 'transparent',
              color: cat === c ? '#2d8fff' : '#a3b3c8',
              cursor: 'pointer',
            }}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
        {items.map((el, i) => (
          <button
            key={i}
            onClick={() => insertElement(el)}
            title={el.label}
            style={{
              aspectRatio: '1', borderRadius: 5,
              border: '1px solid #2f3f55',
              background: isDark ? '#131c28' : '#f0f4f8',
              cursor: 'pointer', padding: 6,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: activeColor || '#3b82f6',
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = isDark ? '#1e2d42' : '#dce8f8'; e.currentTarget.style.borderColor = '#2d8fff'; }}
            onMouseLeave={e => { e.currentTarget.style.background = isDark ? '#131c28' : '#f0f4f8'; e.currentTarget.style.borderColor = '#2f3f55'; }}
          >
            <svg viewBox="0 0 100 100" width="80%" height="80%" dangerouslySetInnerHTML={{ __html: el.svg }} />
          </button>
        ))}
      </div>

      {items.length === 0 && (
        <div style={{ textAlign: 'center', padding: 24, color: '#6b7f96', fontSize: 11 }}>
          No elements match "{q}"
        </div>
      )}

      <div style={{ textAlign: 'center', padding: '12px 0 4px', fontSize: 10, color: '#6b7f96' }}>
        {items.length} of {SVG_ELEMENTS.length} elements
      </div>
    </div>
  );
}
