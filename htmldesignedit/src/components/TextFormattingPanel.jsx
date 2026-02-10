import React, { useEffect, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import WebFont from 'webfontloader';

const SYSTEM_FONTS = [
  'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New',
  'Verdana', 'Trebuchet MS', 'Impact', 'Comic Sans MS', 'Palatino'
];

const GOOGLE_FONTS = [
  'Open Sans', 'Roboto', 'Lato', 'Montserrat', 'Poppins', 'Inter',
  'Playfair Display', 'Oswald', 'Raleway', 'Merriweather', 'Ubuntu',
  'Nunito', 'Rubik', 'Work Sans', 'Quicksand', 'Fira Sans',
  'Josefin Sans', 'Bebas Neue', 'Anton', 'Lobster', 'Pacifico',
  'Dancing Script', 'Comfortaa', 'Righteous', 'Bangers', 'Abril Fatface'
];

const ALL_FONTS = [...SYSTEM_FONTS, ...GOOGLE_FONTS];
const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 96];
const LEADING_PT_OPTIONS = [6, 8, 9, 10, 11, 12, 14, 16, 18, 24, 30, 36, 48, 60, 72, 150, 300];
const TRACKING_OPTIONS = [-100, -75, -50, -25, -10, -5, 0, 5, 10, 25, 50, 75, 100, 200];
const loadedFonts = new Set(SYSTEM_FONTS);
const INLINE_STYLE_KEYS = new Set([
  'fill',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'textDecoration'
]);
const FONT_SUBFAMILIES = [
  { id: 'thin', label: '100 Thin', weight: 100, italic: false },
  { id: 'light', label: '300 Light', weight: 300, italic: false },
  { id: 'regular', label: '400 Regular', weight: 400, italic: false },
  { id: 'regular-italic', label: '400 Regular Italic', weight: 400, italic: true },
  { id: 'medium', label: '500 Medium', weight: 500, italic: false },
  { id: 'medium-italic', label: '500 Medium Italic', weight: 500, italic: true },
  { id: 'semibold', label: '600 SemiBold', weight: 600, italic: false },
  { id: 'bold', label: '700 Bold', weight: 700, italic: false },
  { id: 'bold-italic', label: '700 Bold Italic', weight: 700, italic: true },
  { id: 'black', label: '900 Black', weight: 900, italic: false }
];

function Section({ title, open, onToggle, children, isDark }) {
  return (
    <div style={{ borderTop: `1px solid ${isDark ? '#444' : '#d7d7d7'}` }}>
      <button
        onClick={onToggle}
        style={{
          width: '100%',
          padding: '10px 12px',
          background: 'transparent',
          border: 'none',
          color: isDark ? '#e8eaed' : '#1f1f1f',
          fontSize: 13,
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
          textAlign: 'left'
        }}
      >
        <span style={{ fontSize: 11, opacity: 0.8 }}>{open ? '▾' : '▸'}</span>
        <span>{title}</span>
      </button>
      {open && <div style={{ padding: '0 12px 12px 12px' }}>{children}</div>}
    </div>
  );
}

function IconBtn({ title, active, onClick, children, isDark }) {
  return (
    <button
      title={title}
      onClick={onClick}
      style={{
        width: 34,
        height: 30,
        borderRadius: 4,
        border: `1px solid ${isDark ? '#515151' : '#cccccc'}`,
        background: active ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f2f2f2'),
        color: active ? '#fff' : (isDark ? '#e8eaed' : '#222'),
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer'
      }}
    >
      {children}
    </button>
  );
}

const inputStyle = (isDark) => ({
  width: '100%',
  padding: '6px 8px',
  borderRadius: 4,
  border: `1px solid ${isDark ? '#4f4f4f' : '#cdcdcd'}`,
  background: isDark ? '#3a3a3a' : '#f4f4f4',
  color: isDark ? '#e8eaed' : '#1a1a1a',
  fontSize: 12,
  outline: 'none',
  boxSizing: 'border-box'
});

const pickBaseStyleFromNode = (node) => ({
  fill: node.fill || '#000000',
  fontFamily: node.fontFamily || 'Arial',
  fontSize: node.fontSize || 16,
  fontWeight: node.fontWeight || ((node.fontStyle || '').includes('bold') ? 700 : 400),
  fontStyle: (node.fontStyle || '').includes('italic') ? 'italic' : 'normal',
  textDecoration: node.textDecoration || ''
});

const mergeAdjacentRuns = (runs) => {
  const out = [];
  runs.forEach((run) => {
    const text = String(run?.text || '');
    if (!text.length) return;
    const style = {
      fill: run.fill,
      fontFamily: run.fontFamily,
      fontSize: run.fontSize,
      fontWeight: run.fontWeight,
      fontStyle: run.fontStyle,
      textDecoration: run.textDecoration
    };
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.fill === style.fill &&
      prev.fontFamily === style.fontFamily &&
      prev.fontSize === style.fontSize &&
      prev.fontWeight === style.fontWeight &&
      prev.fontStyle === style.fontStyle &&
      prev.textDecoration === style.textDecoration
    ) {
      prev.text += text;
    } else {
      out.push({ ...style, text });
    }
  });
  return out;
};

const buildRunsFromNode = (node) => {
  const text = node.text || '';
  const base = pickBaseStyleFromNode(node);
  if (Array.isArray(node.richRuns) && node.richRuns.length) {
    const combined = node.richRuns.map((run) => ({
      ...base,
      ...run,
      text: String(run?.text || '')
    }));
    const joined = combined.map((r) => r.text).join('');
    if (joined === text) return mergeAdjacentRuns(combined);
  }
  return [{ ...base, text }];
};

const applyInlineStyleToRange = (node, start, end, patch) => {
  const text = node.text || '';
  const safeStart = Math.max(0, Math.min(start, text.length));
  const safeEnd = Math.max(safeStart, Math.min(end, text.length));
  if (safeStart === safeEnd) return null;

  const runs = buildRunsFromNode(node);
  let offset = 0;
  const next = [];
  runs.forEach((run) => {
    const runText = String(run.text || '');
    const runStart = offset;
    const runEnd = offset + runText.length;
    offset = runEnd;
    if (safeEnd <= runStart || safeStart >= runEnd) {
      next.push(run);
      return;
    }

    const localStart = Math.max(0, safeStart - runStart);
    const localEnd = Math.min(runText.length, safeEnd - runStart);
    const before = runText.slice(0, localStart);
    const selected = runText.slice(localStart, localEnd);
    const after = runText.slice(localEnd);
    const stylePart = { ...run, ...patch };

    if (before) next.push({ ...run, text: before });
    if (selected) next.push({ ...stylePart, text: selected });
    if (after) next.push({ ...run, text: after });
  });

  return mergeAdjacentRuns(next);
};

export default function TextFormattingPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const theme = useEditorStore((s) => s.theme);
  const isDark = theme === 'dark';
  const selectedNode = selectedIds.length === 1 ? nodes.find((n) => n.id === selectedIds[0]) : null;

  const [loadingFont, setLoadingFont] = useState(null);
  const [recentTextColors, setRecentTextColors] = useState([]);
  const [fontSizeDraft, setFontSizeDraft] = useState('');
  const [leadingDraft, setLeadingDraft] = useState('');
  const [trackingDraft, setTrackingDraft] = useState('');
  const [openSections, setOpenSections] = useState({
    character: true,
    typeOptions: true,
    paragraph: true,
    dynamic: false,
    bullets: false,
    content: false
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateText = (props) => {
    if (!selectedNode) return;
    const patchKeys = Object.keys(props);
    const isInlinePatch = patchKeys.some((k) => INLINE_STYLE_KEYS.has(k));
    const selStart = Number(selectedNode._editingSelectionStart || 0);
    const selEnd = Number(selectedNode._editingSelectionEnd || 0);
    const hasRange = selEnd > selStart;

    if (isInlinePatch && hasRange) {
      const richRuns = applyInlineStyleToRange(selectedNode, selStart, selEnd, props);
      if (richRuns) {
        updateNode(selectedNode.id, { richRuns }, { withHistory: false });
        return;
      }
    }

    const next = { ...props };
    if (Object.prototype.hasOwnProperty.call(props, 'text')) {
      next.richRuns = undefined;
    }
    updateNode(selectedNode.id, next, { withHistory: true });
  };

  const loadGoogleFont = (fontName) => {
    if (!fontName || loadedFonts.has(fontName) || SYSTEM_FONTS.includes(fontName)) return;
    setLoadingFont(fontName);
    WebFont.load({
      google: { families: [fontName + ':100,300,400,500,600,700,900,100italic,300italic,400italic,500italic,700italic,900italic'] },
      active: () => {
        loadedFonts.add(fontName);
        setLoadingFont(null);
      },
      inactive: () => setLoadingFont(null)
    });
  };

  useEffect(() => {
    if (selectedNode?.fontFamily) loadGoogleFont(selectedNode.fontFamily);
  }, [selectedNode?.fontFamily]);

  const fontFamily = selectedNode?.fontFamily || 'Arial';
  const fontSize = selectedNode?.fontSize || 16;
  const align = selectedNode?.align || 'left';
  const justifyMode = selectedNode?.justifyMode || 'all';
  const fontStyle = selectedNode?.fontStyle || '';
  const isBold = fontStyle.includes('bold');
  const isItalic = fontStyle.includes('italic');
  const fontWeight = selectedNode?.fontWeight || (isBold ? 700 : 400);
  const textType = selectedNode?.textType || (selectedNode?.wrap === 'none' ? 'point' : 'paragraph');
  const direction = selectedNode?.direction || 'horizontal';
  const listType = selectedNode?.listType || 'none';
  const leadingMode = selectedNode?.leadingMode || 'auto';
  const lineHeight = selectedNode?.lineHeight || 1.2;
  const trackingValue = selectedNode?.letterSpacing || 0;
  const leadingPtValue = selectedNode?.leadingPt || Math.max(1, Math.round(lineHeight * fontSize));
  const parsedFontSizeDraft = parseInt(fontSizeDraft, 10);
  const fontSizeControlValue = Number.isFinite(parsedFontSizeDraft) && parsedFontSizeDraft > 0
    ? String(parsedFontSizeDraft)
    : String(fontSize);
  const fontSizeOptionValues = (() => {
    const base = FONT_SIZES.map((n) => Number(n));
    const current = parseInt(fontSizeControlValue, 10);
    if (Number.isFinite(current) && current > 0 && !base.includes(current)) {
      return [...base, current].sort((a, b) => a - b);
    }
    return base;
  })();

  useEffect(() => {
    setFontSizeDraft(String(fontSize));
  }, [selectedNode?.id, fontSize]);

  useEffect(() => {
    setLeadingDraft(leadingMode === 'auto' ? '' : String(Math.round(leadingPtValue)));
  }, [selectedNode?.id, leadingMode, leadingPtValue]);

  useEffect(() => {
    setTrackingDraft(String(trackingValue));
  }, [selectedNode?.id, trackingValue]);

  if (!selectedNode || selectedNode.type !== 'text') {
    return (
      <div style={{ padding: 16, color: isDark ? '#9aa0a6' : '#666', fontSize: 12 }}>
        Select a text layer to edit.
      </div>
    );
  }

  const setJustifyMode = (mode) => updateText({ align: 'justify', justifyMode: mode });

  const toggleBold = () => {
    let next = (fontStyle || '').replace('bold', '').trim();
    if (!isBold) next = next ? `bold ${next}` : 'bold';
    updateText({ fontStyle: next });
  };

  const toggleItalic = () => {
    let next = (fontStyle || '').replace('italic', '').trim();
    if (!isItalic) next = next ? `${next} italic` : 'italic';
    updateText({ fontStyle: next });
  };

  const currentSubfamilyId = (() => {
    const byWeight = FONT_SUBFAMILIES.find((s) => s.weight === fontWeight && s.italic === isItalic);
    if (byWeight) return byWeight.id;
    return isItalic ? 'regular-italic' : 'regular';
  })();

  const applySubfamily = (id) => {
    const sub = FONT_SUBFAMILIES.find((s) => s.id === id);
    if (!sub) return;
    let nextStyle = '';
    if (sub.weight >= 700) nextStyle = 'bold';
    if (sub.italic) nextStyle = nextStyle ? `${nextStyle} italic` : 'italic';
    updateText({ fontWeight: sub.weight, fontStyle: nextStyle });
  };

  const applyTextColor = (color) => {
    updateText({ fill: color });
    setRecentTextColors((prev) => [color, ...prev.filter((c) => c !== color)].slice(0, 10));
  };

  const normalizeLines = (text) => (text || '').split('\n');
  const applyBullets = () => {
    const lines = normalizeLines(selectedNode.text).map((line) => {
      const clean = line.replace(/^\s*([•\-*]|\d+[.)])\s+/, '');
      return clean.length ? `• ${clean}` : '• ';
    });
    updateText({ text: lines.join('\n'), listType: 'bulleted' });
  };

  const applyNumbering = () => {
    const lines = normalizeLines(selectedNode.text).map((line, i) => {
      const clean = line.replace(/^\s*([•\-*]|\d+[.)])\s+/, '');
      return `${i + 1}. ${clean}`;
    });
    updateText({ text: lines.join('\n'), listType: 'numbered' });
  };

  const clearList = () => {
    const lines = normalizeLines(selectedNode.text).map((line) => line.replace(/^\s*([•\-*]|\d+[.)])\s+/, ''));
    updateText({ text: lines.join('\n'), listType: 'none' });
  };

  const pastePlainTextFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (typeof text === 'string') updateText({ text });
    } catch {
      // ignore clipboard permission errors
    }
  };

  return (
    <div style={{ height: '100%', overflowY: 'auto', background: isDark ? '#2f2f2f' : '#fff', fontFamily: '"Open Sans", sans-serif' }}>
      <div style={{ padding: '8px 12px', borderBottom: `1px solid ${isDark ? '#444' : '#ddd'}`, color: isDark ? '#e8eaed' : '#222', fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
        <span>Type Layer</span>
        <span style={{ color: '#3b82f6' }}>{loadingFont ? 'Loading font…' : ''}</span>
      </div>

      <Section title="Character" open={openSections.character} onToggle={() => toggleSection('character')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 8 }}>
          <select value={fontFamily} onChange={(e) => { loadGoogleFont(e.target.value); updateText({ fontFamily: e.target.value }); }} style={inputStyle(isDark)}>
            {ALL_FONTS.map((font) => <option key={font} value={font}>{font}</option>)}
          </select>
          <select value={currentSubfamilyId} onChange={(e) => applySubfamily(e.target.value)} style={inputStyle(isDark)}>
            {FONT_SUBFAMILIES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 82px', gap: 6 }}>
              <input
                type="number"
                min="1"
                step="1"
                value={fontSizeDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setFontSizeDraft(raw);
                  const next = parseInt(raw, 10);
                  if (Number.isFinite(next) && next > 0) {
                    updateText({ fontSize: next });
                  }
                }}
                onBlur={() => {
                  const next = parseInt(fontSizeDraft, 10);
                  if (Number.isFinite(next) && next > 0) updateText({ fontSize: next });
                  else setFontSizeDraft(String(fontSize));
                }}
                style={inputStyle(isDark)}
              />
              <select
                value={fontSizeControlValue}
                onChange={(e) => {
                  const next = parseInt(e.target.value, 10);
                  if (Number.isFinite(next) && next > 0) {
                    setFontSizeDraft(String(next));
                    updateText({ fontSize: next });
                  }
                }}
                style={inputStyle(isDark)}
              >
                {fontSizeOptionValues.map((size) => <option key={size} value={String(size)}>{size} pt</option>)}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ fontSize: 11, color: isDark ? '#c8c8c8' : '#444' }}>Color</div>
              <input
                type="color"
                value={selectedNode.fill || '#000000'}
                onChange={(e) => applyTextColor(e.target.value)}
                style={{ width: 44, height: 28, border: `1px solid ${isDark ? '#4f4f4f' : '#cdcdcd'}`, borderRadius: 4, background: 'transparent' }}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '22px 1fr', gap: 6, alignItems: 'center', minWidth: 0 }}>
              <span style={{ fontSize: 11, color: isDark ? '#c8c8c8' : '#444' }}>A↕</span>
              <select
                value={leadingMode === 'auto' ? 'auto' : String(Math.round(leadingPtValue))}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === 'auto') {
                    updateText({ leadingMode: 'auto' });
                    return;
                  }
                  const pt = parseFloat(v);
                  if (!Number.isFinite(pt) || pt <= 0) return;
                  const computed = Math.max(0.1, pt / Math.max(1, fontSize));
                  updateText({ leadingMode: 'manual', leadingPt: pt, lineHeight: computed });
                }}
                style={inputStyle(isDark)}
              >
                <option value="auto">(Auto)</option>
                {LEADING_PT_OPTIONS.map((pt) => <option key={pt} value={String(pt)}>{pt} pt</option>)}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '22px 1fr', gap: 6, alignItems: 'center', minWidth: 0 }}>
              <span style={{ fontSize: 11, color: isDark ? '#c8c8c8' : '#444' }}>VA↔</span>
              <input
                type="number"
                step="1"
                value={trackingDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setTrackingDraft(raw);
                  const next = parseFloat(raw);
                  if (Number.isFinite(next)) updateText({ letterSpacing: next });
                }}
                onBlur={() => {
                  const next = parseFloat(trackingDraft);
                  if (Number.isFinite(next)) updateText({ letterSpacing: next });
                  else setTrackingDraft(String(trackingValue));
                }}
                style={inputStyle(isDark)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <IconBtn title="Bold" active={isBold} onClick={toggleBold} isDark={isDark}><b>B</b></IconBtn>
            <IconBtn title="Italic" active={isItalic} onClick={toggleItalic} isDark={isDark}><i>I</i></IconBtn>
            <IconBtn title="Underline" active={selectedNode.textDecoration === 'underline'} onClick={() => updateText({ textDecoration: selectedNode.textDecoration === 'underline' ? '' : 'underline' })} isDark={isDark}><span style={{ textDecoration: 'underline' }}>U</span></IconBtn>
            <IconBtn title="Strikethrough" active={selectedNode.textDecoration === 'line-through'} onClick={() => updateText({ textDecoration: selectedNode.textDecoration === 'line-through' ? '' : 'line-through' })} isDark={isDark}><span style={{ textDecoration: 'line-through' }}>S</span></IconBtn>
            <IconBtn title="All Caps" active={(selectedNode.textCase || 'normal') === 'all-caps'} onClick={() => updateText({ textCase: (selectedNode.textCase || 'normal') === 'all-caps' ? 'normal' : 'all-caps' })} isDark={isDark}>TT</IconBtn>
            <IconBtn title="Small Caps" active={(selectedNode.textCase || 'normal') === 'small-caps'} onClick={() => updateText({ textCase: (selectedNode.textCase || 'normal') === 'small-caps' ? 'normal' : 'small-caps' })} isDark={isDark}>Tt</IconBtn>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select value={selectedNode.scriptMode || 'normal'} onChange={(e) => updateText({ scriptMode: e.target.value })} style={inputStyle(isDark)}>
              <option value="normal">Normal script</option>
              <option value="superscript">Superscript</option>
              <option value="subscript">Subscript</option>
            </select>
            <select value={selectedNode.antiAlias || 'sharp'} onChange={(e) => updateText({ antiAlias: e.target.value })} style={inputStyle(isDark)}>
              <option value="sharp">Sharp</option>
              <option value="smooth">Smooth</option>
              <option value="strong">Strong</option>
              <option value="crisp">Crisp</option>
              <option value="none">None</option>
            </select>
          </div>
        </div>
      </Section>

      <Section title="Type Options" open={openSections.typeOptions} onToggle={() => toggleSection('typeOptions')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button onClick={() => updateText({ textType: 'point', wrap: 'none', width: undefined, height: undefined })} style={{ ...inputStyle(isDark), cursor: 'pointer', background: textType === 'point' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f4f4f4'), color: textType === 'point' ? '#fff' : (isDark ? '#e8eaed' : '#111') }}>Point</button>
            <button onClick={() => updateText({ textType: 'paragraph', wrap: 'word', width: selectedNode.width || 320, height: selectedNode.height || 180 })} style={{ ...inputStyle(isDark), cursor: 'pointer', background: textType !== 'point' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f4f4f4'), color: textType !== 'point' ? '#fff' : (isDark ? '#e8eaed' : '#111') }}>Paragraph</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button onClick={() => updateText({ direction: 'horizontal' })} style={{ ...inputStyle(isDark), cursor: 'pointer', background: direction === 'horizontal' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f4f4f4'), color: direction === 'horizontal' ? '#fff' : (isDark ? '#e8eaed' : '#111') }}>Horizontal</button>
            <button onClick={() => updateText({ direction: 'vertical' })} style={{ ...inputStyle(isDark), cursor: 'pointer', background: direction === 'vertical' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f4f4f4'), color: direction === 'vertical' ? '#fff' : (isDark ? '#e8eaed' : '#111') }}>Vertical</button>
          </div>
          <label style={{ fontSize: 12, color: isDark ? '#e8eaed' : '#222', display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={!!selectedNode.commitWithEnter} onChange={(e) => updateText({ commitWithEnter: e.target.checked })} />
            Commit on Enter
          </label>
        </div>
      </Section>

      <Section title="Paragraph" open={openSections.paragraph} onToggle={() => toggleSection('paragraph')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 34px)', gap: 6 }}>
            <IconBtn title="Align Left" active={align === 'left'} onClick={() => updateText({ align: 'left', justifyMode: 'all' })} isDark={isDark}><span style={{ fontSize: 12 }}>≡</span></IconBtn>
            <IconBtn title="Align Center" active={align === 'center'} onClick={() => updateText({ align: 'center', justifyMode: 'all' })} isDark={isDark}><span style={{ fontSize: 12 }}>≣</span></IconBtn>
            <IconBtn title="Align Right" active={align === 'right'} onClick={() => updateText({ align: 'right', justifyMode: 'all' })} isDark={isDark}><span style={{ fontSize: 12 }}>☰</span></IconBtn>
            <IconBtn title="Justify Last Left" active={align === 'justify' && justifyMode === 'last-left'} onClick={() => setJustifyMode('last-left')} isDark={isDark}><span style={{ fontSize: 11 }}>▤</span></IconBtn>
            <IconBtn title="Justify Last Center" active={align === 'justify' && justifyMode === 'last-center'} onClick={() => setJustifyMode('last-center')} isDark={isDark}><span style={{ fontSize: 11 }}>▥</span></IconBtn>
            <IconBtn title="Justify Last Right" active={align === 'justify' && justifyMode === 'last-right'} onClick={() => setJustifyMode('last-right')} isDark={isDark}><span style={{ fontSize: 11 }}>▦</span></IconBtn>
            <IconBtn title="Justify All" active={align === 'justify' && justifyMode === 'all'} onClick={() => setJustifyMode('all')} isDark={isDark}><span style={{ fontSize: 11 }}>▧</span></IconBtn>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input type="number" title="Left Indent" value={selectedNode.paragraphIndentLeft || 0} onChange={(e) => updateText({ paragraphIndentLeft: parseFloat(e.target.value) || 0 })} placeholder="Left Indent" style={inputStyle(isDark)} />
            <input type="number" title="Right Indent" value={selectedNode.paragraphIndentRight || 0} onChange={(e) => updateText({ paragraphIndentRight: parseFloat(e.target.value) || 0 })} placeholder="Right Indent" style={inputStyle(isDark)} />
            <input type="number" title="First Line Indent" value={selectedNode.paragraphIndentFirstLine || 0} onChange={(e) => updateText({ paragraphIndentFirstLine: parseFloat(e.target.value) || 0 })} placeholder="First Line" style={inputStyle(isDark)} />
            <input type="number" title="Space Before" value={selectedNode.paragraphSpacingBefore || 0} onChange={(e) => updateText({ paragraphSpacingBefore: parseFloat(e.target.value) || 0 })} placeholder="Space Before" style={inputStyle(isDark)} />
            <input type="number" title="Space After" value={selectedNode.paragraphSpacingAfter || 0} onChange={(e) => updateText({ paragraphSpacingAfter: parseFloat(e.target.value) || 0 })} placeholder="Space After" style={inputStyle(isDark)} />
            <label style={{ fontSize: 12, color: isDark ? '#e8eaed' : '#222', display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={!!selectedNode.hyphenate} onChange={(e) => updateText({ hyphenate: e.target.checked })} />
              Hyphenate
            </label>
          </div>
        </div>
      </Section>

      <Section title="Dynamic Text" open={openSections.dynamic} onToggle={() => toggleSection('dynamic')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={{ fontSize: 12, color: isDark ? '#e8eaed' : '#222', display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={!!selectedNode.dynamicTextEnabled} onChange={(e) => updateText({ dynamicTextEnabled: e.target.checked, textType: e.target.checked ? 'dynamic' : (textType === 'dynamic' ? 'paragraph' : textType), wrap: 'word' })} />
            Enable Dynamic Text
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select value={selectedNode.dynamicShapeMode || 'block'} onChange={(e) => updateText({ dynamicShapeMode: e.target.value })} style={inputStyle(isDark)}>
              <option value="block">Block</option>
              <option value="circle">Circle</option>
              <option value="arch">Arch</option>
              <option value="bow">Bow</option>
            </select>
            <input type="number" value={selectedNode.dynamicWordSpacing || 0} onChange={(e) => updateText({ dynamicWordSpacing: parseFloat(e.target.value) || 0 })} placeholder="Word Spacing" style={inputStyle(isDark)} />
            <input type="number" value={selectedNode.dynamicLineSpacing || 0} onChange={(e) => updateText({ dynamicLineSpacing: parseFloat(e.target.value) || 0 })} placeholder="Line Spacing" style={inputStyle(isDark)} />
            <input type="number" value={selectedNode.dynamicMinFontSize || 8} onChange={(e) => updateText({ dynamicMinFontSize: parseInt(e.target.value, 10) || 8 })} placeholder="Min Size" style={inputStyle(isDark)} />
            <input type="number" value={selectedNode.dynamicMaxFontSize || fontSize} onChange={(e) => updateText({ dynamicMaxFontSize: parseInt(e.target.value, 10) || fontSize })} placeholder="Max Size" style={inputStyle(isDark)} />
            <button onClick={() => updateText({ dynamicTextEnabled: true, textType: 'dynamic', wrap: 'word' })} style={{ ...inputStyle(isDark), cursor: 'pointer' }}>Convert to Dynamic</button>
            <button onClick={() => updateText({ dynamicTextEnabled: false, textType: 'paragraph', wrap: 'word' })} style={{ ...inputStyle(isDark), cursor: 'pointer' }}>Dynamic to Paragraph</button>
          </div>
        </div>
      </Section>

      <Section title="Bullets and Numbering" open={openSections.bullets} onToggle={() => toggleSection('bullets')} isDark={isDark}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={applyBullets} style={{ ...inputStyle(isDark), cursor: 'pointer', background: listType === 'bulleted' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f4f4f4'), color: listType === 'bulleted' ? '#fff' : (isDark ? '#e8eaed' : '#111') }}>• List</button>
          <button onClick={applyNumbering} style={{ ...inputStyle(isDark), cursor: 'pointer', background: listType === 'numbered' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f4f4f4'), color: listType === 'numbered' ? '#fff' : (isDark ? '#e8eaed' : '#111') }}>1. List</button>
          <button onClick={clearList} style={{ ...inputStyle(isDark), cursor: 'pointer' }}>Clear</button>
        </div>
      </Section>

      <Section title="Content" open={openSections.content} onToggle={() => toggleSection('content')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 8 }}>
          <input type="color" value={selectedNode.fill || '#000000'} onChange={(e) => applyTextColor(e.target.value)} style={{ width: '100%', height: 34, border: `1px solid ${isDark ? '#4f4f4f' : '#cdcdcd'}`, borderRadius: 4, background: 'transparent' }} />
          {recentTextColors.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {recentTextColors.map((color) => (
                <button key={color} title={color} onClick={() => applyTextColor(color)} style={{ width: 18, height: 18, borderRadius: 3, border: `1px solid ${isDark ? '#505050' : '#c9c9c9'}`, background: color, cursor: 'pointer' }} />
              ))}
            </div>
          )}
          <textarea value={selectedNode.text || ''} onChange={(e) => updateText({ text: e.target.value })} style={{ ...inputStyle(isDark), minHeight: 90, resize: 'vertical' }} />
          <button onClick={pastePlainTextFromClipboard} style={{ ...inputStyle(isDark), cursor: 'pointer' }}>Paste Plain Text</button>
        </div>
      </Section>
    </div>
  );
}
