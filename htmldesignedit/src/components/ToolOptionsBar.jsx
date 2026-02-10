import React from 'react';
import { useEditorStore } from '../store/editorStore';

export default function ToolOptionsBar() {
  const { 
    activeTool,
    magicWandTolerance, setMagicWandTolerance,
    magicWandContiguous, setMagicWandContiguous,
    magicWandAntiAlias, setMagicWandAntiAlias,
    clearSelection,
    selectionMask,
    brushSize, setBrushSize,
    brushHardness, setBrushHardness,
    theme
  } = useEditorStore();

  const isDark = theme === 'dark';
  const colors = {
    bg: isDark ? '#3c3c3c' : '#f0f0f0',
    border: isDark ? '#555' : '#ccc',
    text: isDark ? '#e8eaed' : '#333',
    accent: '#1a73e8'
  };

    const renderMagicWandOptions = () => {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: colors.text, fontWeight: '500' }}>Sensitivity:</label>
            <input
              type="range"
              min="0"
              max="255"
              value={magicWandTolerance}
              onChange={(e) => setMagicWandTolerance(parseInt(e.target.value))}
              style={{ width: '80px', cursor: 'pointer' }}
            />
            <input
              type="number"
              min="0"
              max="255"
              value={magicWandTolerance}
              onChange={(e) => setMagicWandTolerance(parseInt(e.target.value) || 0)}
              style={{
                width: '45px',
                padding: '2px 4px',
                border: `1px solid ${colors.border}`,
                borderRadius: '4px',
                backgroundColor: isDark ? '#2a2a2a' : '#fff',
                color: colors.text,
                fontSize: '11px'
              }}
            />
          </div>
  
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', borderLeft: `1px solid ${colors.border}`, paddingLeft: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: colors.text, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={magicWandContiguous}
                onChange={(e) => setMagicWandContiguous(e.target.checked)}
                style={{ cursor: 'pointer' }}
              />
              Contiguous
            </label>
  
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: colors.text, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={magicWandAntiAlias}
                onChange={(e) => setMagicWandAntiAlias(e.target.checked)}
                style={{ cursor: 'pointer' }}
              />
              Anti-alias
            </label>
          </div>
  
          {selectionMask && (
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '11px', color: colors.text, opacity: 0.7 }}>Selection Active</span>
              <button
                onClick={clearSelection}
                style={{
                  padding: '4px 12px',
                  fontSize: '11px',
                  border: `1px solid #d93025`,
                  borderRadius: '4px',
                  backgroundColor: '#d93025',
                  color: '#fff',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.2)'
                }}
              >
                Deselect (Ctrl+D)
              </button>
            </div>
          )}
          
          {!selectionMask && (
            <div style={{ marginLeft: 'auto', fontSize: '11px', color: colors.text, opacity: 0.6 }}>
              <i className="ri-information-line" style={{ marginRight: 4 }} />
              Click on the image to select a color area
            </div>
          )}
        </div>
      );
    };

  const renderBrushOptions = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label style={{ fontSize: '12px', color: colors.text }}>Size:</label>
        <input
          type="range"
          min="1"
          max="500"
          value={brushSize || 20}
          onChange={(e) => setBrushSize && setBrushSize(parseInt(e.target.value))}
          style={{ width: '100px', cursor: 'pointer' }}
        />
        <span style={{ fontSize: '12px', color: colors.text, minWidth: '40px' }}>{brushSize || 20}px</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label style={{ fontSize: '12px', color: colors.text }}>Hardness:</label>
        <input
          type="range"
          min="0"
          max="100"
          value={brushHardness || 100}
          onChange={(e) => setBrushHardness && setBrushHardness(parseInt(e.target.value))}
          style={{ width: '80px', cursor: 'pointer' }}
        />
        <span style={{ fontSize: '12px', color: colors.text, minWidth: '35px' }}>{brushHardness || 100}%</span>
      </div>
    </div>
  );

  const { 
    autoSelect, setAutoSelect,
    autoSelectMode, setAutoSelectMode 
  } = useEditorStore();

  const renderSelectOptions = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: colors.text, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={autoSelect}
            onChange={(e) => setAutoSelect(e.target.checked)}
            style={{ cursor: 'pointer' }}
          />
          Auto-Select:
        </label>
        <select
          value={autoSelectMode}
          onChange={(e) => setAutoSelectMode(e.target.value)}
          style={{
            padding: '2px 4px',
            backgroundColor: isDark ? '#2a2a2a' : '#fff',
            color: colors.text,
            border: `1px solid ${colors.border}`,
            borderRadius: '4px',
            fontSize: '11px',
            cursor: 'pointer',
            outline: 'none'
          }}
        >
          <option value="layer">Layer</option>
          <option value="group">Group</option>
        </select>
      </div>
      <div style={{ width: '1px', height: '16px', backgroundColor: colors.border }} />
      <span style={{ fontSize: '12px', color: colors.text, opacity: 0.8 }}>
        Click to select, drag to move
      </span>
    </div>
  );

  const renderMarqueeOptions = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
      <span style={{ fontSize: '12px', color: colors.text }}>
        <i className="ri-checkbox-blank-line" style={{ marginRight: 6 }} />
        Marquee - Drag to create rectangular selection
      </span>
      <button
        onClick={clearSelection}
        style={{
          padding: '4px 12px',
          fontSize: '11px',
          border: `1px solid ${colors.border}`,
          borderRadius: '4px',
          backgroundColor: isDark ? '#2a2a2a' : '#fff',
          color: colors.text,
          cursor: 'pointer'
        }}
      >
        Deselect
      </button>
    </div>
  );

  const getToolOptions = () => {
    switch (activeTool) {
      case 'magic-wand':
      case 'quick-select':
        return renderMagicWandOptions();
      case 'brush':
      case 'eraser':
        return renderBrushOptions();
      case 'select':
      case 'move':
        return renderSelectOptions();
      case 'marquee':
      case 'lasso':
        return renderMarqueeOptions();
      default:
        return (
          <span style={{ fontSize: '12px', color: colors.text }}>
            {activeTool ? activeTool.charAt(0).toUpperCase() + activeTool.slice(1).replace('-', ' ') : 'Select'} Tool
          </span>
        );
    }
  };

  return (
    <div style={{
      height: '36px',
      backgroundColor: colors.bg,
      borderBottom: `1px solid ${colors.border}`,
      display: 'flex',
      alignItems: 'center',
      padding: '0 16px',
      fontFamily: '"Open Sans", sans-serif'
    }}>
      {getToolOptions()}
    </div>
  );
}
