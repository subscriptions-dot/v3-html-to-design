import React, { useEffect, useState } from 'react' ;

import { useEditorStore } from '../store/editorStore';
import WebFont from 'webfontloader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import TextStylesPanel from './TextStylesPanel';
import TextActionsPanel from './TextActionsPanel';

import {
  INLINE_STYLE_KEYS,
  getStoredSelectionRange,
} from '../utils/text/richTextRuns';


const getSelectionOffsets = (root) => {
  const selection = window.getSelection();
  if (!root || !selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;

  const startRange = range.cloneRange();
  startRange.selectNodeContents(root);
  startRange.setEnd(range.startContainer, range.startOffset);

  const endRange = range.cloneRange();
  endRange.selectNodeContents(root);
  endRange.setEnd(range.endContainer, range.endOffset);

  return {
    start: startRange.toString().length,
    end: endRange.toString().length,
  };
};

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
const RECENT_FONTS_KEY = 'lumixai_recent_fonts';

const getRecentFonts = () => {
  try {
    const raw = localStorage.getItem(RECENT_FONTS_KEY);
    if (raw) return JSON.parse(raw).slice(0, 5);
  } catch {/* noop */}
  return [];
};
const pushRecentFont = (font) => {
  if (!font) return;
  try {
    const list = getRecentFonts().filter(f => f !== font);
    list.unshift(font);
    localStorage.setItem(RECENT_FONTS_KEY, JSON.stringify(list.slice(0, 5)));
  } catch {/* noop */}
};

const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72, 96];
const LEADING_PT_OPTIONS = [6, 8, 9, 10, 11, 12, 14, 16, 18, 24, 30, 36, 48, 60, 72, 150, 300];
const TRACKING_OPTIONS = [-100, -75, -50, -25, -10, -5, 0, 5, 10, 25, 50, 75, 100, 200];
const loadedFonts = new Set(SYSTEM_FONTS);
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

export default function TextFormattingPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const theme = useEditorStore((s) => s.theme);
  const isDark = theme === 'dark';
  const selectedNode = selectedIds.length === 1 ? nodes.find((n) => n.id === selectedIds[0]) : null;

  const [loadingFont, setLoadingFont] = useState(null);
  const [recentTextColors, setRecentTextColors] = useState([]);
  const [recentFonts, setRecentFonts] = useState(getRecentFonts());

  const [fontSizeDraft, setFontSizeDraft] = useState('');
  const [leadingDraft, setLeadingDraft] = useState('');
  const [trackingDraft, setTrackingDraft] = useState('');
  const [openSections, setOpenSections] = useState({
    character: true,
    typeOptions: true,
    paragraph: true,
    dynamic: false,
    bullets: false,
    content: false,
    typeEffects: true
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const persistEditorSelection = () => {
    if (!selectedNode?._isEditing) return getStoredSelectionRange(selectedNode);
    const editor = document.querySelector(`[data-text-editor-id="${selectedNode.id}"]`);
    const offsets = getSelectionOffsets(editor);
    if (!offsets) return getStoredSelectionRange(selectedNode);
    updateNode(selectedNode.id, {
      _editingSelectionStart: offsets.start,
      _editingSelectionEnd: offsets.end,
    }, { withHistory: false });
    return offsets;
  };

  const updateText = (props, rangeOverride = null) => {
    const currentNode = selectedNode
      ? useEditorStore.getState().nodes.find((n) => n.id === selectedNode.id) || selectedNode
      : null;
    if (!currentNode) return;
    const patchKeys = Object.keys(props);
    const isInlinePatch = patchKeys.some((k) => INLINE_STYLE_KEYS.has(k));

    const next = { ...props };
    if (isInlinePatch || Object.prototype.hasOwnProperty.call(props, 'text')) {
      next.richRuns = undefined;
      next._editingTypingStyle = undefined;
    }
    updateNode(currentNode.id, next, { withHistory: false });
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
  const isBold = fontStyle.includes('bold') || Number(selectedNode?.fontWeight || 0) >= 600;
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

  // BUG-08: show range selection indicator
  const editSelStart = Number(selectedNode._editingSelectionStart || 0);
  const editSelEnd = Number(selectedNode._editingSelectionEnd || 0);
  const hasActiveRange = editSelEnd > editSelStart;

  const setJustifyMode = (mode) => updateText({ align: 'justify', justifyMode: mode });

  const toggleBold = () => {
    let next = (fontStyle || '').replace('bold', '').trim();
    if (!isBold) next = next ? `bold ${next}` : 'bold';
    updateText({ fontStyle: next, fontWeight: isBold ? 400 : 700 });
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
    const range = persistEditorSelection();
    updateText({ fill: color }, range);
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
    <div
      data-text-edit-ui="true"
      onMouseDownCapture={(e) => {
        persistEditorSelection();
        if (e.target.closest('button') || e.target.closest('input') || e.target.closest('label')) {
          e.stopPropagation();
        }
      }}
      style={{ height: '100%', overflowY: 'auto', background: isDark ? '#2f2f2f' : '#fff', fontFamily: '"Open Sans", sans-serif' }}
    >
      <div style={{ padding: '8px 12px', borderBottom: `1px solid ${isDark ? '#444' : '#ddd'}`, color: isDark ? '#e8eaed' : '#222', fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
        <span>Type Layer</span>
        <span style={{ color: '#3b82f6' }}>{loadingFont ? 'Loading font…' : ''}</span>
      </div>

      {/* BUG-08: Per-range styling indicator */}
      {hasActiveRange ? (
        <div style={{ padding: '4px 12px', background: '#1e3a5f', color: '#60a5fa', fontSize: 10, borderBottom: '1px solid #2d4a6f' }}>
          ✏️ Styling chars {editSelStart}–{editSelEnd} (selected range)
        </div>
      ) : selectedNode._isEditing ? (
        <div style={{ padding: '4px 12px', background: '#1a2535', color: '#6b7280', fontSize: 10, borderBottom: '1px solid #2f3f55' }}>
          Select text to style a range
        </div>
      ) : null}

      <Section title="Character" open={openSections.character} onToggle={() => toggleSection('character')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 8 }}>
          <Select
            value={fontFamily}
            onValueChange={(val) => {
              loadGoogleFont(val);
              updateText({ fontFamily: val });
              pushRecentFont(val);
              setRecentFonts(getRecentFonts());
            }}
          >
            <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {recentFonts.length > 0 && (
                <>
                  <div style={{ fontSize: 9, fontWeight: 700, color: isDark ? '#6b7f96' : '#9aa0a6', padding: '6px 10px 2px', textTransform: 'uppercase', letterSpacing: 1 }}>
                    Recent
                  </div>
                  {recentFonts.map((font) => (
                    <SelectItem key={`recent-${font}`} value={font} className="text-xs">
                      <span style={{ fontFamily: font }}>{font}</span>
                    </SelectItem>
                  ))}
                  <div style={{ height: 1, background: isDark ? '#2f3f55' : '#e5e7eb', margin: '6px 0' }} />
                </>
              )}
              <div style={{ fontSize: 9, fontWeight: 700, color: isDark ? '#6b7f96' : '#9aa0a6', padding: '2px 10px 2px', textTransform: 'uppercase', letterSpacing: 1 }}>
                All Fonts
              </div>
              {ALL_FONTS.map((font) => (
                <SelectItem key={font} value={font} className="text-xs">
                  <span style={{ fontFamily: font }}>{font}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={currentSubfamilyId} onValueChange={(val) => applySubfamily(val)}>
            <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FONT_SUBFAMILIES.map((s) => <SelectItem key={s.id} value={s.id} className="text-xs">{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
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
              <Select
                value={fontSizeControlValue}
                onValueChange={(val) => {
                  const next = parseInt(val, 10);
                  if (Number.isFinite(next) && next > 0) {
                    setFontSizeDraft(String(next));
                    updateText({ fontSize: next });
                  }
                }}
              >
                <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {fontSizeOptionValues.map((size) => <SelectItem key={size} value={String(size)} className="text-xs">{size} pt</SelectItem>)}
                </SelectContent>
              </Select>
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
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 84px', gap: 6 }}>
                <input
                  type="text"
                  value={leadingMode === 'auto' ? 'Auto' : leadingDraft}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (/^auto$/i.test(raw.trim())) {
                      setLeadingDraft('');
                      updateText({ leadingMode: 'auto' });
                      return;
                    }
                    setLeadingDraft(raw);
                    const pt = parseFloat(raw);
                    if (!Number.isFinite(pt) || pt <= 0) return;
                    const computed = Math.max(0.1, pt / Math.max(1, fontSize));
                    updateText({ leadingMode: 'manual', leadingPt: pt, lineHeight: computed });
                  }}
                  onBlur={() => {
                    if (leadingMode === 'auto') return;
                    const pt = parseFloat(leadingDraft);
                    if (!Number.isFinite(pt) || pt <= 0) {
                      setLeadingDraft(String(Math.round(leadingPtValue)));
                      return;
                    }
                    const computed = Math.max(0.1, pt / Math.max(1, fontSize));
                    updateText({ leadingMode: 'manual', leadingPt: pt, lineHeight: computed });
                  }}
                  style={inputStyle(isDark)}
                />
                <Select
                  value={leadingMode === 'auto' ? 'auto' : String(Math.round(leadingPtValue))}
                  onValueChange={(v) => {
                    if (v === 'auto') {
                      setLeadingDraft('');
                      updateText({ leadingMode: 'auto' });
                      return;
                    }
                    const pt = parseFloat(v);
                    if (!Number.isFinite(pt) || pt <= 0) return;
                    setLeadingDraft(String(pt));
                    const computed = Math.max(0.1, pt / Math.max(1, fontSize));
                    updateText({ leadingMode: 'manual', leadingPt: pt, lineHeight: computed });
                  }}
                >
                  <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto" className="text-xs">(Auto)</SelectItem>
                    {LEADING_PT_OPTIONS.map((pt) => <SelectItem key={pt} value={String(pt)} className="text-xs">{pt} pt</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '22px 1fr', gap: 6, alignItems: 'center', minWidth: 0 }}>
              <span style={{ fontSize: 11, color: isDark ? '#c8c8c8' : '#444' }}>VA↔</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 84px', gap: 6 }}>
                <input
                  type="text"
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
                <Select
                  value={TRACKING_OPTIONS.includes(Number(trackingValue)) ? String(trackingValue) : ''}
                  onValueChange={(val) => {
                    const next = parseFloat(val);
                    if (!Number.isFinite(next)) return;
                    setTrackingDraft(String(next));
                    updateText({ letterSpacing: next });
                  }}
                >
                  <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
                    <SelectValue placeholder="Preset" />
                  </SelectTrigger>
                  <SelectContent>
                    {TRACKING_OPTIONS.map((v) => (
                      <SelectItem key={v} value={String(v)} className="text-xs">{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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
            <Select value={selectedNode.scriptMode || 'normal'} onValueChange={(val) => updateText({ scriptMode: val })}>
              <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="normal" className="text-xs">Normal script</SelectItem>
                <SelectItem value="superscript" className="text-xs">Superscript</SelectItem>
                <SelectItem value="subscript" className="text-xs">Subscript</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedNode.antiAlias || 'sharp'} onValueChange={(val) => updateText({ antiAlias: val })}>
              <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sharp" className="text-xs">Sharp</SelectItem>
                <SelectItem value="smooth" className="text-xs">Smooth</SelectItem>
                <SelectItem value="strong" className="text-xs">Strong</SelectItem>
                <SelectItem value="crisp" className="text-xs">Crisp</SelectItem>
                <SelectItem value="none" className="text-xs">None</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              type="number"
              title="Kerning"
              value={selectedNode.kerning || 0}
              onChange={(e) => updateText({ kerning: parseFloat(e.target.value) || 0 })}
              placeholder="Kerning"
              style={inputStyle(isDark)}
            />
            <input
              type="number"
              title="Baseline shift"
              value={selectedNode.baselineShift || 0}
              onChange={(e) => updateText({ baselineShift: parseFloat(e.target.value) || 0 })}
              placeholder="Baseline"
              style={inputStyle(isDark)}
            />
            <input
              type="number"
              title="Horizontal scale %"
              value={selectedNode.horizontalScale || 100}
              onChange={(e) => updateText({ horizontalScale: parseFloat(e.target.value) || 100 })}
              placeholder="H Scale %"
              style={inputStyle(isDark)}
            />
            <input
              type="number"
              title="Vertical scale %"
              value={selectedNode.verticalScale || 100}
              onChange={(e) => updateText({ verticalScale: parseFloat(e.target.value) || 100 })}
              placeholder="V Scale %"
              style={inputStyle(isDark)}
            />
          </div>
        </div>
      </Section>

      <Section title="Character Effects" open={openSections.typeEffects} onToggle={() => toggleSection('typeEffects')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 10 }}>
          {/* Stroke */}
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: isDark ? '#c8c8c8' : '#444' }}>Stroke</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="color"
                  value={selectedNode.stroke || '#000000'}
                  onChange={(e) => updateText({ stroke: e.target.value })}
                  style={{ width: 32, height: 20, padding: 0, border: 'none', background: 'none' }}
                />
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={selectedNode.strokeWidth || 0}
                  onChange={(e) => updateText({ strokeWidth: parseFloat(e.target.value) || 0 })}
                  style={{ ...inputStyle(isDark), width: 44 }}
                />
              </div>
            </div>
          </div>

          {/* Shadow */}
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
               <input 
                 type="checkbox" 
                 checked={!!selectedNode.shadowEnabled} 
                 onChange={(e) => updateText({ shadowEnabled: e.target.checked })} 
               />
               <span style={{ fontSize: 11, color: isDark ? '#c8c8c8' : '#444' }}>Shadow</span>
            </div>
            {selectedNode.shadowEnabled && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingLeft: 18 }}>
                <div style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 9, opacity: 0.6 }}>Blur</span>
                  <input
                    type="number"
                    value={selectedNode.shadowBlur || 0}
                    onChange={(e) => updateText({ shadowBlur: parseFloat(e.target.value) || 0 })}
                    style={inputStyle(isDark)}
                  />
                </div>
                <div style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 9, opacity: 0.6 }}>Opacity</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="1"
                    value={selectedNode.shadowOpacity || 0.5}
                    onChange={(e) => updateText({ shadowOpacity: parseFloat(e.target.value) || 0 })}
                    style={inputStyle(isDark)}
                  />
                </div>
                <div style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 9, opacity: 0.6 }}>Offset X</span>
                  <input
                    type="number"
                    value={selectedNode.shadowOffsetX || 0}
                    onChange={(e) => updateText({ shadowOffsetX: parseFloat(e.target.value) || 0 })}
                    style={inputStyle(isDark)}
                  />
                </div>
                <div style={{ display: 'grid', gap: 4 }}>
                  <span style={{ fontSize: 9, opacity: 0.6 }}>Offset Y</span>
                  <input
                    type="number"
                    value={selectedNode.shadowOffsetY || 0}
                    onChange={(e) => updateText({ shadowOffsetY: parseFloat(e.target.value) || 0 })}
                    style={inputStyle(isDark)}
                  />
                </div>
                <div style={{ display: 'grid', gap: 4, gridColumn: 'span 2' }}>
                   <span style={{ fontSize: 9, opacity: 0.6 }}>Color</span>
                   <input
                     type="color"
                     value={selectedNode.shadowColor || '#000000'}
                     onChange={(e) => updateText({ shadowColor: e.target.value })}
                     style={{ width: '100%', height: 20, padding: 0, border: 'none', background: 'none' }}
                   />
                </div>
              </div>
            )}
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

      <Section title="Text Warp / On Path" open={openSections.warp} onToggle={() => toggleSection('warp')} isDark={isDark}>
        <div style={{ display: 'grid', gap: 8 }}>
          <div style={{ fontSize: 10, color: isDark ? '#8aa3c0' : '#5a7090' }}>
            Bend text along a curve. Select a preset or use a custom SVG path.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {[
              { id: '',        label: 'None',   icon: 'ri-text' },
              { id: 'arc',     label: 'Arc',    icon: 'ri-arc-hover-line' },
              { id: 'wave',    label: 'Wave',   icon: 'ri-rhythm-line' },
              { id: 'flag',    label: 'Flag',   icon: 'ri-flag-2-line' },
              { id: 'valley',  label: 'Valley', icon: 'ri-bar-chart-line' },
              { id: 'circle',  label: 'Circle', icon: 'ri-record-circle-line' },
            ].map((w) => {
              const active = (selectedNode.textWarp || '') === w.id && (!!w.id === !!selectedNode.onPath);
              return (
                <button
                  key={w.id || 'none'}
                  onClick={() => {
                    if (!w.id) {
                      updateText({ textWarp: null, onPath: false, textPath: null });
                    } else {
                      updateText({ textWarp: w.id, onPath: true, textPath: null });
                    }
                  }}
                  style={{
                    ...inputStyle(isDark),
                    cursor: 'pointer',
                    padding: '8px 4px',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                    background: active ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f4f4f4'),
                    color: active ? '#fff' : (isDark ? '#e8eaed' : '#111'),
                  }}
                >
                  <i className={w.icon} style={{ fontSize: 14 }} />
                  <span style={{ fontSize: 10 }}>{w.label}</span>
                </button>
              );
            })}
          </div>
          <div>
            <label style={{ fontSize: 11, color: isDark ? '#8aa3c0' : '#5a7090', display: 'block', marginBottom: 3 }}>
              Custom SVG path (optional — overrides preset)
            </label>
            <input
              type="text"
              placeholder="M 0,100 Q 200,0 400,100"
              value={selectedNode.textPath || ''}
              onChange={(e) => updateText({ textPath: e.target.value || null, onPath: !!e.target.value || !!selectedNode.textWarp })}
              style={{ ...inputStyle(isDark), fontFamily: 'monospace', fontSize: 10 }}
            />
          </div>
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
            <Select value={selectedNode.dynamicShapeMode || 'block'} onValueChange={(val) => updateText({ dynamicShapeMode: val })}>
              <SelectTrigger className="w-full h-8 text-xs bg-background border-input text-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="block" className="text-xs">Block</SelectItem>
                <SelectItem value="circle" className="text-xs">Circle</SelectItem>
                <SelectItem value="arch" className="text-xs">Arch</SelectItem>
                <SelectItem value="bow" className="text-xs">Bow</SelectItem>
              </SelectContent>
            </Select>
            <input type="number" value={selectedNode.dynamicWordSpacing || 0} onChange={(e) => updateText({ dynamicWordSpacing: parseFloat(e.target.value) || 0 })} placeholder="Word Spacing" style={inputStyle(isDark)} />
            <input type="number" value={selectedNode.dynamicLineSpacing || 0} onChange={(e) => updateText({ dynamicLineSpacing: parseFloat(e.target.value) || 0 })} placeholder="Line Spacing" style={inputStyle(isDark)} />
            <input type="number" value={selectedNode.dynamicMinFontSize || 8} onChange={(e) => updateText({ dynamicMinFontSize: parseInt(e.target.value, 10) || 8 })} placeholder="Min Size" style={inputStyle(isDark)} />
            <input type="number" value={selectedNode.dynamicMaxFontSize || fontSize} onChange={(e) => updateText({ dynamicMaxFontSize: parseInt(e.target.value, 10) || fontSize })} placeholder="Max Size" style={inputStyle(isDark)} />
            <button onClick={() => updateText({ dynamicTextEnabled: true, textType: 'dynamic', wrap: 'word' })} style={{ ...inputStyle(isDark), cursor: 'pointer' }}>Convert to Dynamic</button>
            <button onClick={() => updateText({ dynamicTextEnabled: false, textType: 'paragraph', wrap: 'word' })} style={{ ...inputStyle(isDark), cursor: 'pointer' }}>Dynamic to Paragraph</button>
          </div>
        </div>
      </Section>

      <Section title="Text Actions (Pro)" open={openSections.actions} onToggle={() => toggleSection('actions')} isDark={isDark}>
        <div style={{ margin: '-4px -12px -12px' }}>
          {/* TextActionsPanel reads stage via window.__lumixaiStage at call time (in event handlers) */}
          <TextActionsPanel />
        </div>
      </Section>


      <Section title="Text Styles (Presets)" open={openSections.styles} onToggle={() => toggleSection('styles')} isDark={isDark}>
        <div style={{ margin: '-4px -12px -12px' }}>
          <TextStylesPanel />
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
