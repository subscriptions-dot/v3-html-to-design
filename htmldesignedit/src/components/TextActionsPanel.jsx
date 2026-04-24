import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { showToast } from './toastService';
import {
  rasterizeTextNode,
  convertTextToShape,
  applySmartQuotes,
  changeCase,
  applyDropCap,
  GLYPH_CATEGORIES,
} from '../utils/text/textOperations';

/**
 * TextActionsPanel — Photoshop-level pro actions for text layers:
 * Rasterize, Convert to Shape, Smart Quotes, Change Case, Drop Cap, Glyph Panel.
 *
 * Props:
 *   stageRef: ref to Konva Stage (needed for rasterize / convert to shape)
 */
export default function TextActionsPanel() {
  // Stage instance is exposed globally by CanvasStage via window.__lumixaiStage.
  // We read it only inside event handlers to avoid violating React refs-during-render rule.
  const getStage = () => (typeof window !== 'undefined' ? window.__lumixaiStage : null);

  const theme = useEditorStore(s => s.theme);
  const isDark = theme === 'dark';
  const nodes = useEditorStore(s => s.nodes);
  const selectedIds = useEditorStore(s => s.selectedIds);
  const updateNode = useEditorStore(s => s.updateNode);
  const removeNode = useEditorStore(s => s.removeNode);
  const addNodes = useEditorStore(s => s.addNodes);

  const [glyphCat, setGlyphCat] = useState('Punctuation');
  const [dropCapSize, setDropCapSize] = useState(3);

  const selectedTextNode = selectedIds.length === 1
    ? nodes.find(n => n.id === selectedIds[0] && n.type === 'text')
    : null;

  const withText = (fn, label) => () => {
    if (!selectedTextNode) {
      showToast('Select a text layer first', 'warning');
      return;
    }
    try {
      fn();
    } catch (err) {
      showToast(`${label} failed: ${err.message}`, 'error');
    }
  };

  const handleRasterize = withText(() => {
    const rasterNode = rasterizeTextNode(selectedTextNode, getStage());
    if (!rasterNode) throw new Error('Rasterize failed');
    addNodes([rasterNode], { withHistory: false });
    removeNode(selectedTextNode.id, { withHistory: false });
    useEditorStore.getState().pushHistory();
    showToast('Text rasterized to image', 'success');
  }, 'Rasterize');

  const handleConvertToShape = withText(() => {
    const shapeNode = convertTextToShape(selectedTextNode, getStage());
    if (!shapeNode) throw new Error('Convert failed');
    addNodes([shapeNode], { withHistory: false });
    removeNode(selectedTextNode.id, { withHistory: false });
    useEditorStore.getState().pushHistory();
    showToast('Text converted to shape', 'success');
  }, 'Convert to Shape');

  const handleSmartQuotes = withText(() => {
    updateNode(selectedTextNode.id, {
      text: applySmartQuotes(selectedTextNode.text || ''),
    });
    showToast('Smart quotes applied', 'success');
  }, 'Smart Quotes');

  const handleCase = (mode) => withText(() => {
    updateNode(selectedTextNode.id, {
      text: changeCase[mode](selectedTextNode.text || ''),
    });
    showToast(`Case → ${mode}`, 'success');
  }, `Change case: ${mode}`);

  const handleDropCap = withText(() => {
    const updated = applyDropCap(selectedTextNode, dropCapSize);
    updateNode(selectedTextNode.id, updated);
    showToast(`Drop cap applied (×${dropCapSize})`, 'success');
  }, 'Drop Cap');

  const insertGlyph = (g) => withText(() => {
    const cur = selectedTextNode.text || '';
    const pos = selectedTextNode._editingSelectionEnd ?? cur.length;
    updateNode(selectedTextNode.id, {
      text: cur.slice(0, pos) + g + cur.slice(pos),
    });
  }, 'Insert Glyph')();

  const BG = isDark ? '#1c2128' : '#fff';
  const FG = isDark ? '#e8edf5' : '#1f2a38';
  const INPUT_BG = isDark ? '#131c28' : '#f0f4f8';
  const BORDER = '1px solid #2f3f55';
  const btn = (primary, color = '#2d8fff') => ({
    padding: '7px 10px', borderRadius: 5, fontSize: 11, fontWeight: 600,
    border: primary ? 'none' : BORDER,
    background: primary ? color : INPUT_BG,
    color: primary ? '#fff' : FG,
    cursor: selectedTextNode ? 'pointer' : 'not-allowed',
    opacity: selectedTextNode ? 1 : 0.5,
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
  });

  return (
    <div style={{ height: '100%', overflowY: 'auto', background: BG, color: FG, padding: 10, fontSize: 12 }}>
      <div style={{ fontSize: 11, color: '#6b7f96', marginBottom: 10 }}>
        <i className="ri-tools-line" style={{ marginRight: 6 }} />
        Pro text operations: rasterize, vectorize, typography, glyph picker.
      </div>

      {!selectedTextNode && (
        <div style={{
          padding: 10, borderRadius: 5, background: 'rgba(255, 200, 100, 0.08)',
          border: '1px solid rgba(255, 200, 100, 0.3)', color: '#ffcc66',
          fontSize: 11, marginBottom: 10, textAlign: 'center',
        }}>
          <i className="ri-information-line" style={{ marginRight: 4 }} /> Select a text layer to enable actions
        </div>
      )}

      {/* Destructive conversions */}
      <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
        Convert Layer
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 14 }}>
        <button onClick={handleRasterize} style={btn(false)}><i className="ri-image-line" /> Rasterize</button>
        <button onClick={handleConvertToShape} style={btn(false)}><i className="ri-shape-line" /> To Shape</button>
      </div>

      {/* Change Case */}
      <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
        Change Case
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 14 }}>
        <button onClick={handleCase('upper')}    style={btn(false)}>UPPERCASE</button>
        <button onClick={handleCase('lower')}    style={btn(false)}>lowercase</button>
        <button onClick={handleCase('title')}    style={btn(false)}>Title Case</button>
        <button onClick={handleCase('sentence')} style={btn(false)}>Sentence case</button>
      </div>

      {/* Typography helpers */}
      <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
        Typography
      </div>
      <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
        <button onClick={handleSmartQuotes} style={btn(false)}>
          <i className="ri-double-quotes-l" /> Convert to Smart Quotes “ ”
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 6, alignItems: 'center' }}>
          <button onClick={handleDropCap} style={btn(false)}>
            <i className="ri-text" /> Apply Drop Cap
          </button>
          <label style={{ fontSize: 10, color: '#6b7f96' }}>Size×</label>
          <input
            type="number" min="2" max="8" value={dropCapSize}
            onChange={e => setDropCapSize(Math.max(2, Math.min(8, parseInt(e.target.value, 10) || 3)))}
            style={{ width: 48, padding: '4px 6px', borderRadius: 4, border: BORDER, background: INPUT_BG, color: FG, fontSize: 11, outline: 'none' }}
          />
        </div>
      </div>

      {/* Glyph Panel */}
      <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
        Glyph Picker
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 6 }}>
        {GLYPH_CATEGORIES.map(c => (
          <button
            key={c.name}
            onClick={() => setGlyphCat(c.name)}
            style={{
              padding: '3px 8px', fontSize: 10, fontWeight: 600, borderRadius: 10,
              border: `1px solid ${glyphCat === c.name ? '#2d8fff' : '#2f3f55'}`,
              background: glyphCat === c.name ? 'rgba(45,143,255,0.15)' : 'transparent',
              color: glyphCat === c.name ? '#2d8fff' : '#a3b3c8',
              cursor: 'pointer',
            }}
          >{c.name}</button>
        ))}
      </div>
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 2,
        padding: 6, borderRadius: 5, background: INPUT_BG, border: BORDER,
        marginBottom: 14,
      }}>
        {(GLYPH_CATEGORIES.find(c => c.name === glyphCat)?.chars || []).map(ch => (
          <button
            key={ch}
            onClick={() => insertGlyph(ch)}
            title={`Insert ${ch}`}
            disabled={!selectedTextNode}
            style={{
              aspectRatio: '1', background: 'transparent', border: '1px solid transparent',
              color: FG, fontSize: 18, cursor: selectedTextNode ? 'pointer' : 'not-allowed',
              borderRadius: 3, opacity: selectedTextNode ? 1 : 0.4,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
            onMouseEnter={e => { if (selectedTextNode) { e.currentTarget.style.background = 'rgba(45,143,255,0.1)'; e.currentTarget.style.borderColor = '#2d8fff'; } }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'transparent'; }}
          >{ch}</button>
        ))}
      </div>

      <div style={{ fontSize: 10, color: '#6b7f96', textAlign: 'center', paddingTop: 8, borderTop: BORDER }}>
        Tip: Rasterize before export to lock look. Convert to Shape for transforms without font dependency.
      </div>
    </div>
  );
}
