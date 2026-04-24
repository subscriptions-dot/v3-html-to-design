import React, { useEffect, useState } from 'react';
import { useEditorStore } from '../store/editorStore';

const STORAGE_KEY = 'lumixai_brand_kit';

/**
 * BrandKitPanel — saves colors, fonts, and logos across sessions via localStorage.
 * Canva-style one-click brand consistency.
 */
export default function BrandKitPanel() {
  const theme = useEditorStore(s => s.theme);
  const isDark = theme === 'dark';
  const setActiveColor = useEditorStore(s => s.setActiveColor);
  const addNodes = useEditorStore(s => s.addNodes);

  const [kit, setKit] = useState({ colors: [], fonts: [], logos: [] });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setKit(JSON.parse(raw));
    } catch {/* noop */}
  }, []);

  const persist = (next) => {
    setKit(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {/* noop */}
  };

  const addColor = (hex) => {
    if (!hex || kit.colors.includes(hex)) return;
    persist({ ...kit, colors: [...kit.colors, hex] });
  };
  const removeColor = (hex) => persist({ ...kit, colors: kit.colors.filter(c => c !== hex) });

  const addFont = (name) => {
    if (!name || kit.fonts.includes(name)) return;
    persist({ ...kit, fonts: [...kit.fonts, name] });
  };
  const removeFont = (name) => persist({ ...kit, fonts: kit.fonts.filter(f => f !== name) });

  const addLogo = async (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target.result;
      persist({ ...kit, logos: [...kit.logos, { name: file.name, src }] });
    };
    reader.readAsDataURL(file);
  };
  const removeLogo = (idx) => persist({ ...kit, logos: kit.logos.filter((_, i) => i !== idx) });

  const insertLogo = (logo) => {
    const id = `logo_${Date.now()}`;
    addNodes([{
      id, type: 'image', src: logo.src, imageSrc: logo.src,
      x: 50, y: 50, w: 160, h: 160, visible: true, name: logo.name,
    }]);
  };

  const styles = {
    panel: {
      height: '100%', overflowY: 'auto',
      background: isDark ? '#1c2128' : '#fff',
      color: isDark ? '#e8edf5' : '#1f2a38',
      padding: 10, fontSize: 12,
    },
    section: { marginBottom: 16 },
    header: { fontSize: 10, fontWeight: 800, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    empty: { fontSize: 10, opacity: 0.6, padding: '6px 0' },
  };

  return (
    <div style={styles.panel}>
      <div style={{ marginBottom: 16, fontSize: 11, color: '#6b7f96' }}>
        <i className="ri-briefcase-4-line" style={{ marginRight: 6 }} />
        Save your brand colors, fonts, and logos for quick re-use across all designs.
      </div>

      {/* Brand Colors */}
      <div style={styles.section}>
        <div style={styles.header}>
          <span><i className="ri-palette-line" /> Brand Colors</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {kit.colors.map(c => (
            <div key={c} style={{ position: 'relative' }}>
              <button
                onClick={() => setActiveColor(c)}
                title={`Click to set as active color: ${c}`}
                style={{ width: 32, height: 32, borderRadius: 4, background: c, border: '1px solid #2f3f55', cursor: 'pointer' }}
              />
              <button
                onClick={() => removeColor(c)}
                title="Remove"
                style={{
                  position: 'absolute', top: -4, right: -4, width: 14, height: 14, borderRadius: '50%',
                  background: '#ef4444', color: '#fff', border: 'none', fontSize: 8, cursor: 'pointer', lineHeight: 0,
                }}
              >×</button>
            </div>
          ))}
          <label style={{ width: 32, height: 32, borderRadius: 4, border: '1px dashed #2f3f55', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#6b7f96' }}>
            <i className="ri-add-line" style={{ fontSize: 14 }} />
            <input type="color" style={{ display: 'none' }} onChange={e => addColor(e.target.value)} />
          </label>
        </div>
        {kit.colors.length === 0 && <div style={styles.empty}>No colors saved yet. Click + to add.</div>}
      </div>

      {/* Brand Fonts */}
      <div style={styles.section}>
        <div style={styles.header}>
          <span><i className="ri-font-size" /> Brand Fonts</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {kit.fonts.map(f => (
            <div key={f} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 8px', borderRadius: 4, background: isDark ? '#131c28' : '#f0f4f8', border: '1px solid #2f3f55' }}>
              <span style={{ fontFamily: f, fontSize: 12 }}>{f}</span>
              <button onClick={() => removeFont(f)} style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 10 }}><i className="ri-close-line" /></button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
            <input
              type="text"
              placeholder="Font name (e.g. Inter)"
              onKeyDown={e => { if (e.key === 'Enter') { addFont(e.target.value.trim()); e.target.value = ''; } }}
              style={{ flex: 1, background: isDark ? '#131c28' : '#f0f4f8', color: isDark ? '#e8edf5' : '#1f2a38', border: '1px solid #2f3f55', borderRadius: 4, padding: '4px 8px', fontSize: 11, outline: 'none' }}
            />
          </div>
        </div>
        {kit.fonts.length === 0 && <div style={styles.empty}>No brand fonts yet. Type name + Enter.</div>}
      </div>

      {/* Brand Logos */}
      <div style={styles.section}>
        <div style={styles.header}>
          <span><i className="ri-image-line" /> Logos & Assets</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {kit.logos.map((logo, i) => (
            <div key={i} style={{ position: 'relative', aspectRatio: '1', borderRadius: 4, background: isDark ? '#131c28' : '#f0f4f8', border: '1px solid #2f3f55', overflow: 'hidden' }}>
              <img src={logo.src} alt={logo.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} onClick={() => insertLogo(logo)} />
              <button onClick={() => removeLogo(i)} title="Remove" style={{ position: 'absolute', top: 2, right: 2, width: 14, height: 14, borderRadius: '50%', background: '#ef4444', color: '#fff', border: 'none', fontSize: 8, cursor: 'pointer' }}>×</button>
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 8, padding: '1px 4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {logo.name}
              </div>
            </div>
          ))}
          <label style={{ aspectRatio: '1', borderRadius: 4, border: '1px dashed #2f3f55', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#6b7f96', fontSize: 10, gap: 2 }}>
            <i className="ri-upload-cloud-line" style={{ fontSize: 16 }} />
            Upload
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => addLogo(e.target.files?.[0])} />
          </label>
        </div>
        {kit.logos.length === 0 && <div style={styles.empty}>No logos yet. Upload to add. Click logo to insert into canvas.</div>}
      </div>

      <div style={{ fontSize: 10, color: '#6b7f96', textAlign: 'center', padding: '12px 0 4px', borderTop: `1px solid ${isDark ? '#2f3f55' : '#e8edf5'}` }}>
        Saved locally — survives refresh & reopen
      </div>
    </div>
  );
}
