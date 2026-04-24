import React, { useState, useEffect, useRef } from 'react';
import {
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  Strikethrough,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { getBaseTextStyle } from '../utils/text/richTextRuns';

const FONT_FAMILIES = [
  'Inter', 'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 
  'Courier New', 'Verdana', 'Trebuchet MS', 'Comic Sans MS',
  'Impact', 'Palatino', 'Garamond', 'Bookman', 'Avant Garde',
  'Myriad Pro', 'Roboto', 'Open Sans', 'Lato', 'Montserrat'
];

const FONT_SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 56, 64, 72, 84, 96, 108, 120, 144, 168, 192];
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
  { id: 'black', label: '900 Black', weight: 900, italic: false },
];

export default function FloatingTextToolbar({ nodeId, position, onCommit, onCancel, onPositionChange }) {
  const { nodes, updateNode } = useEditorStore();
  const node = nodes.find(n => n.id === nodeId);
  const isTextNode = node?.type === 'text';
  const toolbarRef = useRef(null);
  const [showFontMenu, setShowFontMenu] = useState(false);
  const [showWeightMenu, setShowWeightMenu] = useState(false);
  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [customSize, setCustomSize] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [toolbarPos, setToolbarPos] = useState(position);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);

  const selStart = node?._editingSelectionStart ?? 0;
  const selEnd = node?._editingSelectionEnd ?? 0;
  const selectionStyle = getBaseTextStyle(node);
  const fontSize = selectionStyle.fontSize || node?.fontSize || 16;
  const fontFamily = selectionStyle.fontFamily || node?.fontFamily || 'Inter';
  const textAlign = node?.align || 'left';
  const fill = selectionStyle.fill || node?.fill || '#000000';
  const activeFontStyle = selectionStyle.fontStyle || node?.fontStyle || '';
  const activeFontWeight = Number(selectionStyle.fontWeight || node?.fontWeight || 400);
  const isBoldActive = activeFontStyle.includes('bold') || activeFontWeight >= 600;
  const isItalicActive = activeFontStyle.includes('italic');
  const textDecoration = selectionStyle.textDecoration || node?.textDecoration || '';
  const isUnderlineActive = textDecoration === 'underline';
  const isStrikeActive = textDecoration === 'line-through';
  const lineHeightValue = Number(node?.lineHeight || 1.2);
  const currentSubfamilyId = (() => {
    const byWeight = FONT_SUBFAMILIES.find((s) => s.weight === activeFontWeight && s.italic === isItalicActive);
    if (byWeight) return byWeight.id;
    return isItalicActive ? 'regular-italic' : 'regular';
  })();
  const currentSubfamilyLabel =
    FONT_SUBFAMILIES.find((s) => s.id === currentSubfamilyId)?.label || '400 Regular';

  const saveSelectionToStore = () => {
    const editor = document.querySelector(`[data-text-editor-id="${nodeId}"]`);
    if (
      !editor ||
      typeof editor.selectionStart !== 'number' ||
      typeof editor.selectionEnd !== 'number'
    ) {
      return {
        start: node?._editingSelectionStart ?? 0,
        end: node?._editingSelectionEnd ?? 0,
      };
    }
    const offsets = {
      start: editor.selectionStart,
      end: editor.selectionEnd,
    };
    updateNode(nodeId, {
      _editingSelectionStart: offsets.start,
      _editingSelectionEnd: offsets.end,
    }, { withHistory: false });
    return offsets;
  };

  const restoreEditorSelection = (start = selStart, end = selEnd) => {
    if (!onCommit) return;
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-text-editor-id="${nodeId}"]`);
      if (!el) return;
      el.focus({ preventScroll: true });
      if (typeof el.setSelectionRange === 'function') {
        el.setSelectionRange(start, end);
      }
    });
  };

  const handleFontChange = (font) => {
    applyStyleToSelection({ fontFamily: font });
    setShowFontMenu(false);
  };

  const handleSubfamilyChange = (id) => {
    const sub = FONT_SUBFAMILIES.find((item) => item.id === id);
    if (!sub) return;
    let nextStyle = '';
    if (sub.weight >= 700) nextStyle = 'bold';
    if (sub.italic) nextStyle = nextStyle ? `${nextStyle} italic` : 'italic';
    applyStyleToSelection({ fontWeight: sub.weight, fontStyle: nextStyle || 'normal' });
    setShowWeightMenu(false);
  };

  const handleSizeChange = (size) => {
    applyStyleToSelection({ fontSize: size });
    setShowSizeMenu(false);
  };

  const handleCustomSize = () => {
    const size = parseInt(customSize);
    if (size && size > 0 && size <= 1296) {
      applyStyleToSelection({ fontSize: size });
      setCustomSize('');
      setShowSizeMenu(false);
    }
  };

  const handleAlignChange = (align) => {
    updateNode(nodeId, { align }, { withHistory: !onCommit });
    restoreEditorSelection();
  };

  const handleLineHeightChange = (raw) => {
    const next = Number(raw);
    if (!Number.isFinite(next)) return;
    updateNode(nodeId, { lineHeight: Math.max(0.5, Math.min(4, next)) }, { withHistory: !onCommit });
    restoreEditorSelection();
  };

  const applyStyleToSelection = (patch) => {
    const range = saveSelectionToStore();
    const editingNode = useEditorStore.getState().nodes.find((n) => n.id === nodeId);
    if (!editingNode) return;
    updateNode(nodeId, {
      ...patch,
      richRuns: undefined,
      _editingTypingStyle: undefined,
      _editingSelectionStart: range.start,
      _editingSelectionEnd: range.end,
    }, { withHistory: false });
    restoreEditorSelection(range.start, range.end);
  };

  const handleBoldChange = () => {
    const currentStyle = activeFontStyle || '';
    const isBold = currentStyle.includes('bold') || activeFontWeight >= 600;
    const nextStyle = isBold ? currentStyle.replace('bold', '').trim() : `bold ${currentStyle}`.trim();
    applyStyleToSelection({ fontStyle: nextStyle, fontWeight: isBold ? 400 : 700 });
  };

  const handleItalicChange = () => {
    const currentStyle = activeFontStyle || '';
    const isItalic = currentStyle.includes('italic');
    const nextStyle = isItalic ? currentStyle.replace('italic', '').trim() : `${currentStyle} italic`.trim();
    applyStyleToSelection({ fontStyle: nextStyle });
  };

  const handleDecorationChange = (decoration) => {
    const nextDecoration = textDecoration === decoration ? '' : decoration;
    applyStyleToSelection({ textDecoration: nextDecoration });
  };

  const handleColorChange = (e) => {
    const newColor = e.target.value;
    applyStyleToSelection({ fill: newColor });
  };

  useEffect(() => {
    setToolbarPos(position);
  }, [position]);

  // Drag handlers
  const handleDragStart = (e) => {
    if (e.target.closest('button') || e.target.closest('input') || e.target.closest('label')) return;
    isDraggingRef.current = true;
    dragOffsetRef.current = {
      x: e.clientX - toolbarPos.x,
      y: e.clientY - toolbarPos.y,
    };
    setIsDragging(true);
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDraggingRef.current) return;
      const nextPosition = {
        x: e.clientX - dragOffsetRef.current.x,
        y: e.clientY - dragOffsetRef.current.y,
      };
      setToolbarPos(nextPosition);
      onPositionChange?.(nextPosition);
    };
    const handleMouseUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setShowFontMenu(false);
        setShowWeightMenu(false);
        setShowSizeMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!isTextNode) return null;

  return (
    <div
      ref={toolbarRef}
      data-text-edit-ui="true"
      className="floating-text-toolbar"
      onMouseDownCapture={(e) => {
        if (e.target.closest('button') || e.target.closest('input') || e.target.closest('label') || e.target.closest('select')) {
          saveSelectionToStore();
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onMouseDown={handleDragStart}
      style={{
        position: 'absolute',
        left: `${toolbarPos.x}px`,
        top: `${toolbarPos.y}px`,
        zIndex: 10000,
        background: 'rgba(30, 30, 30, 0.95)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: '8px',
        padding: '6px 8px',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
        fontFamily: 'Inter, system-ui, sans-serif',
        cursor: isDragging ? 'grabbing' : 'grab',
        userSelect: 'none',
      }}
    >
      {/* Font Family Dropdown */}
      <div style={{ position: 'relative' }}>
        <button
          onClick={() => {
            setShowFontMenu(!showFontMenu);
            setShowWeightMenu(false);
            setShowSizeMenu(false);
          }}
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            padding: '4px 8px',
            color: '#fff',
            fontSize: '12px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            minWidth: '120px',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {fontFamily}
          </span>
          <svg width="10" height="6" viewBox="0 0 10 6" fill="none">
            <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        
        {showFontMenu && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              marginTop: '4px',
              background: 'rgba(30, 30, 30, 0.98)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '6px',
              padding: '4px',
              minWidth: '180px',
              maxHeight: '300px',
              overflowY: 'auto',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
              zIndex: 10001,
            }}
            className="custom-scrollbar"
          >
            {FONT_FAMILIES.map((font) => (
              <button
                key={font}
                onClick={() => handleFontChange(font)}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  background: fontFamily === font ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#fff',
                  fontSize: '13px',
                  fontFamily: font,
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (fontFamily !== font) e.target.style.background = 'rgba(255, 255, 255, 0.08)';
                }}
                onMouseLeave={(e) => {
                  if (fontFamily !== font) e.target.style.background = 'transparent';
                }}
              >
                {font}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Font Weight / Style Dropdown */}
      <div style={{ position: 'relative' }}>
        <button
          onClick={() => {
            setShowWeightMenu(!showWeightMenu);
            setShowFontMenu(false);
            setShowSizeMenu(false);
          }}
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            padding: '4px 8px',
            color: '#fff',
            fontSize: '12px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            minWidth: '132px',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {currentSubfamilyLabel}
          </span>
          <svg width="10" height="6" viewBox="0 0 10 6" fill="none">
            <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>

        {showWeightMenu && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              marginTop: '4px',
              background: 'rgba(30, 30, 30, 0.98)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '6px',
              padding: '4px',
              minWidth: '190px',
              maxHeight: '300px',
              overflowY: 'auto',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
              zIndex: 10001,
            }}
            className="custom-scrollbar"
          >
            {FONT_SUBFAMILIES.map((subfamily) => (
              <button
                key={subfamily.id}
                onClick={() => handleSubfamilyChange(subfamily.id)}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  background: currentSubfamilyId === subfamily.id ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#fff',
                  fontSize: '13px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (currentSubfamilyId !== subfamily.id) e.target.style.background = 'rgba(255, 255, 255, 0.08)';
                }}
                onMouseLeave={(e) => {
                  if (currentSubfamilyId !== subfamily.id) e.target.style.background = 'transparent';
                }}
              >
                {subfamily.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Font Size Dropdown */}
      <div style={{ position: 'relative' }}>
        <button
          onClick={() => {
            setShowSizeMenu(!showSizeMenu);
            setShowFontMenu(false);
            setShowWeightMenu(false);
          }}
          style={{
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            padding: '4px 8px',
            color: '#fff',
            fontSize: '12px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            minWidth: '60px',
            justifyContent: 'space-between',
          }}
        >
          <Type size={14} />
          <span>{fontSize} pt</span>
          <svg width="10" height="6" viewBox="0 0 10 6" fill="none">
            <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        
        {showSizeMenu && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              marginTop: '4px',
              background: 'rgba(30, 30, 30, 0.98)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '6px',
              padding: '4px',
              minWidth: '100px',
              maxHeight: '300px',
              overflowY: 'auto',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
              zIndex: 10001,
            }}
            className="custom-scrollbar"
          >
            {/* Custom size input */}
            <div style={{ padding: '4px', borderBottom: '1px solid rgba(255, 255, 255, 0.1)', marginBottom: '4px' }}>
              <input
                type="number"
                value={customSize}
                onChange={(e) => setCustomSize(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCustomSize();
                }}
                placeholder="Custom..."
                style={{
                  width: '100%',
                  padding: '4px 8px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '4px',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
            </div>
            
            {FONT_SIZES.map((size) => (
              <button
                key={size}
                onClick={() => handleSizeChange(size)}
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  background: fontSize === size ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#fff',
                  fontSize: '13px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (fontSize !== size) e.target.style.background = 'rgba(255, 255, 255, 0.08)';
                }}
                onMouseLeave={(e) => {
                  if (fontSize !== size) e.target.style.background = 'transparent';
                }}
              >
                {size} pt
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Divider */}
      <div style={{ width: '1px', height: '20px', background: 'rgba(255, 255, 255, 0.1)' }} />

      {/* Line Height */}
      <input
        title="Line height"
        type="number"
        min="0.5"
        max="4"
        step="0.05"
        value={Number.isFinite(lineHeightValue) ? lineHeightValue : 1.2}
        onChange={(e) => handleLineHeightChange(e.target.value)}
        style={{
          width: '54px',
          height: '30px',
          background: 'rgba(255, 255, 255, 0.08)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '4px',
          padding: '0 6px',
          color: '#fff',
          fontSize: '12px',
          outline: 'none',
        }}
      />

      {/* Divider */}
      <div style={{ width: '1px', height: '20px', background: 'rgba(255, 255, 255, 0.1)' }} />

      {/* Color Picker */}
      <label
        style={{
          width: '28px',
          height: '28px',
          borderRadius: '4px',
          border: '2px solid rgba(255, 255, 255, 0.2)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            background: fill,
          }}
        />
        <input
          type="color"
          value={fill}
          onChange={handleColorChange}
          style={{
            position: 'absolute',
            opacity: 0,
            width: '100%',
            height: '100%',
            cursor: 'pointer',
          }}
        />
      </label>

      {/* Divider */}
      <div style={{ width: '1px', height: '20px', background: 'rgba(255, 255, 255, 0.1)' }} />

      {/* Bold/Italic Buttons */}
      <div style={{ display: 'flex', gap: '2px' }}>
        <button
          onClick={handleBoldChange}
          title="Bold"
          style={{
            background: isBoldActive ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            padding: '6px',
            color: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '30px',
            height: '30px',
          }}
        >
          <Bold size={14} />
        </button>
        <button
          onClick={handleItalicChange}
          title="Italic"
          style={{
            background: isItalicActive ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            padding: '6px',
            color: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '30px',
            height: '30px',
          }}
        >
          <Italic size={14} />
        </button>
        <button
          onClick={() => handleDecorationChange('underline')}
          title="Underline"
          style={{
            background: isUnderlineActive ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            padding: '6px',
            color: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '30px',
            height: '30px',
          }}
        >
          <Underline size={14} />
        </button>
        <button
          onClick={() => handleDecorationChange('line-through')}
          title="Strikethrough"
          style={{
            background: isStrikeActive ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '4px',
            padding: '6px',
            color: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '30px',
            height: '30px',
          }}
        >
          <Strikethrough size={14} />
        </button>
      </div>

      {/* Divider */}
      <div style={{ width: '1px', height: '20px', background: 'rgba(255, 255, 255, 0.1)' }} />

      {/* Alignment Buttons */}
      <div style={{ display: 'flex', gap: '2px' }}>
        {[
          { align: 'left', icon: AlignLeft },
          { align: 'center', icon: AlignCenter },
          { align: 'right', icon: AlignRight },
          { align: 'justify', icon: AlignJustify },
        ].map(({ align, icon: Icon }) => (
          <button
            key={align}
            onClick={() => handleAlignChange(align)}
            style={{
              background: textAlign === align ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '4px',
              padding: '6px',
              color: '#fff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => {
              if (textAlign !== align) e.target.style.background = 'rgba(255, 255, 255, 0.12)';
            }}
            onMouseLeave={(e) => {
              if (textAlign !== align) e.target.style.background = 'rgba(255, 255, 255, 0.08)';
            }}
          >
            <Icon size={14} />
          </button>
        ))}
      </div>

    </div>
  );
}
