import React, { useEffect, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { showToast } from './toastService';

const STORAGE_KEY = 'lumixai_text_styles';

/**
 * Fields saved in a Text Style preset (character + paragraph level).
 */
const STYLE_FIELDS = [
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle',
  'fill', 'stroke', 'strokeWidth',
  'letterSpacing', 'lineHeight', 'leadingMode', 'leadingPt',
  'textDecoration', 'textCase', 'scriptMode', 'antiAlias',
  'align', 'justifyMode',
  'paragraphIndentLeft', 'paragraphIndentRight', 'paragraphIndentFirstLine',
  'paragraphSpacingBefore', 'paragraphSpacingAfter',
  'shadowEnabled', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'shadowOpacity',
];

const pickStyleFrom = (node) => {
  const out = {};
  if (!node) return out;
  STYLE_FIELDS.forEach(k => {
    if (node[k] !== undefined) out[k] = node[k];
  });
  return out;
};

export default function TextStylesPanel() {
  const theme = useEditorStore(s => s.theme);
  const isDark = theme === 'dark';
  const nodes = useEditorStore(s => s.nodes);
  const selectedIds = useEditorStore(s => s.selectedIds);
  const updateNode = useEditorStore(s => s.updateNode);

  const [styles, setStyles] = useState([]);
  const [newName, setNewName] = useState('Heading');

  const selectedTextNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0] && n.type === 'text') : null;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setStyles(JSON.parse(raw));
    } catch {/* noop */}
  }, []);

  const persist = (next) => {
    setStyles(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {/* noop */}
  };

  const saveCurrentAsStyle = () => {
    if (!selectedTextNode) {
      showToast('Select a text layer first', 'warning');
      return;
    }
    const name = (newName || '').trim() || `Style ${styles.length + 1}`;
    const style = {
      id: `tstyle_${Date.now()}`,
      name,
      props: pickStyleFrom(selectedTextNode),
      createdAt: new Date().toISOString(),
    };
    persist([...styles, style]);
    showToast(`Text style "${name}" saved`, 'success');
    setNewName('');
  };

  const applyStyle = (style) => {
    const textIds = selectedIds.filter(id => nodes.find(n => n.id === id)?.type === 'text');
    if (textIds.length === 0) {
      showToast('Select text layer(s) first', 'warning');
      return;
    }
    textIds.forEach(id => {
      // Clear rich runs so style applies uniformly
      updateNode(id, { ...style.props, richRuns: undefined }, { withHistory: false });
    });
    useEditorStore.getState().pushHistory();
    showToast(`Applied "${style.name}" to ${textIds.length} layer(s)`, 'success');
  };

  const deleteStyle = (id) => persist(styles.filter(s => s.id !== id));
  const renameStyle = (id, name) => persist(styles.map(s => s.id === id ? { ...s, name } : s));
  const updateStyle = (id) => {
    if (!selectedTextNode) {
      showToast('Select a text layer to update the preset from', 'warning');
      return;
    }
    persist(styles.map(s => s.id === id ? { ...s, props: pickStyleFrom(selectedTextNode) } : s));
    showToast('Style updated', 'success');
  };

  const exportStyles = () => {
    const blob = new Blob([JSON.stringify(styles, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lumixai-text-styles.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importStyles = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const arr = JSON.parse(e.target.result);
        if (Array.isArray(arr)) {
          persist([...styles, ...arr]);
          showToast(`Imported ${arr.length} styles`, 'success');
        }
      } catch { showToast('Invalid file', 'error'); }
    };
    reader.readAsText(file);
  };

  const BG = isDark ? '#1c2128' : '#fff';
  const INPUT_BG = isDark ? '#131c28' : '#f0f4f8';
  const BORDER = '1px solid #2f3f55';

  return (
    <div style={{ height: '100%', overflowY: 'auto', background: BG, color: isDark ? '#e8edf5' : '#1f2a38', padding: 10, fontSize: 12 }}>
      <div style={{ fontSize: 11, color: '#6b7f96', marginBottom: 10 }}>
        <i className="ri-palette-line" style={{ marginRight: 6 }} />
        Save text formatting as a preset (Heading, Body, Caption, etc.) and apply with 1 click.
      </div>

      {/* Save current */}
      <div style={{ padding: 10, borderRadius: 6, border: BORDER, background: INPUT_BG, marginBottom: 12 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
          Save Current Style
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            value={newName}
            onChange={e => setNewName(e.target.value)}
            placeholder="Style name (e.g. Heading)"
            style={{ flex: 1, padding: '5px 8px', borderRadius: 4, border: BORDER, background: isDark ? '#0f1826' : '#fff', color: 'inherit', fontSize: 11, outline: 'none' }}
          />
          <button
            onClick={saveCurrentAsStyle}
            disabled={!selectedTextNode}
            style={{
              padding: '5px 12px', borderRadius: 4, border: 'none',
              background: selectedTextNode ? '#2d8fff' : '#3a4d67',
              color: '#fff', fontSize: 11, fontWeight: 600,
              cursor: selectedTextNode ? 'pointer' : 'not-allowed',
            }}
          >
            <i className="ri-save-line" /> Save
          </button>
        </div>
        {!selectedTextNode && (
          <div style={{ fontSize: 10, color: '#6b7f96', marginTop: 6 }}>
            💡 Select a text layer to save its current formatting as a reusable style.
          </div>
        )}
      </div>

      {/* List */}
      <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
        Saved Styles ({styles.length})
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {styles.map(style => {
          const p = style.props || {};
          return (
            <div
              key={style.id}
              style={{
                padding: '8px 10px', borderRadius: 6,
                background: INPUT_BG, border: BORDER,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {/* Mini preview */}
                <div
                  style={{
                    padding: '4px 8px', borderRadius: 4,
                    background: isDark ? '#0f1826' : '#fff',
                    border: '1px solid #2f3f55',
                    fontFamily: p.fontFamily || 'Inter',
                    fontWeight: p.fontWeight || 400,
                    fontStyle: (p.fontStyle || '').includes('italic') ? 'italic' : 'normal',
                    color: p.fill || (isDark ? '#e8edf5' : '#1f2a38'),
                    fontSize: Math.min(14, Math.max(10, (p.fontSize || 16) * 0.4)),
                    textDecoration: p.textDecoration || 'none',
                    minWidth: 40, textAlign: 'center',
                    textTransform: p.textCase === 'all-caps' ? 'uppercase' : 'none',
                  }}
                >
                  Aa
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>{style.name}</div>
                  <div style={{ fontSize: 9, color: '#6b7f96' }}>
                    {p.fontFamily || 'Inter'} · {p.fontSize || 16}pt · {p.fontWeight || 400}
                  </div>
                </div>
                <button onClick={() => applyStyle(style)} title="Apply" style={{ background: 'transparent', border: 'none', color: '#22c55e', cursor: 'pointer', fontSize: 14 }}><i className="ri-arrow-right-line" /></button>
                <button onClick={() => updateStyle(style.id)} title="Update from current" style={{ background: 'transparent', border: 'none', color: '#a3b3c8', cursor: 'pointer', fontSize: 12 }}><i className="ri-refresh-line" /></button>
                <button onClick={() => { const n = prompt('Rename style:', style.name); if (n && n.trim()) renameStyle(style.id, n.trim()); }} title="Rename" style={{ background: 'transparent', border: 'none', color: '#a3b3c8', cursor: 'pointer', fontSize: 12 }}><i className="ri-edit-line" /></button>
                <button onClick={() => deleteStyle(style.id)} title="Delete" style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 12 }}><i className="ri-delete-bin-line" /></button>
              </div>
            </div>
          );
        })}
        {styles.length === 0 && (
          <div style={{ fontSize: 11, color: '#6b7f96', textAlign: 'center', padding: 20 }}>
            No styles saved. Pick a text layer → name → Save.
          </div>
        )}
      </div>

      {/* Import/Export */}
      <div style={{ marginTop: 16, display: 'flex', gap: 6 }}>
        <button onClick={exportStyles} disabled={!styles.length} style={{ flex: 1, padding: '6px 10px', borderRadius: 4, border: BORDER, background: INPUT_BG, color: 'inherit', fontSize: 11, cursor: styles.length ? 'pointer' : 'not-allowed', opacity: styles.length ? 1 : 0.5 }}>
          <i className="ri-download-2-line" /> Export
        </button>
        <label style={{ flex: 1, padding: '6px 10px', borderRadius: 4, border: BORDER, background: INPUT_BG, color: 'inherit', fontSize: 11, cursor: 'pointer', textAlign: 'center' }}>
          <i className="ri-upload-2-line" /> Import
          <input type="file" accept="application/json" style={{ display: 'none' }} onChange={e => importStyles(e.target.files?.[0])} />
        </label>
      </div>
    </div>
  );
}
