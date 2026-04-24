import React, { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';

export default function Toolbar(props) {
  const { activeTool, setActiveTool, activeColor, setActiveColor, recentColors, backgroundColor, setBackgroundColor, theme, toggleTheme } = useEditorStore();
  const [hoveredTool, setHoveredTool] = useState(null);
  const [expandedGroup, setExpandedGroup] = useState(null);
  const toolbarRef = useRef(null);

  const toolGroups = [
    {
      id: "templates",
      primary: { id: "templates", iconClass: "ri-sparkling-2-line", label: "Templates", shortcut: "T" },
      nested: []
    },
    {
      id: "move",
      primary: { id: "select", iconClass: "ri-cursor-fill", label: "Move Tool", shortcut: "V" },
      nested: []
    },
    {
      id: "selection",
      primary: { id: "marquee", iconClass: "ri-checkbox-blank-line", label: "Rectangle Select", shortcut: "M" },
      nested: [
        { id: "lasso", iconClass: "ri-lasso-line", label: "Lasso Select", shortcut: "L" },
        { id: "polygon-select", iconClass: "ri-shape-line", label: "Polygon Select", shortcut: "L" }
      ]
    },
    {
      id: "crop",
      primary: { id: "crop", iconClass: "ri-crop-line", label: "Crop Tool", shortcut: "C" },
      nested: []
    },
    {
      id: "eyedropper",
      primary: { id: "eyedropper", iconClass: "ri-drop-line", label: "Eyedropper", shortcut: "I" },
      nested: []
    },
    {
      id: "clone",
      primary: { id: "clone-stamp", iconClass: "ri-file-copy-2-line", label: "Clone Stamp", shortcut: "S" },
      nested: [
        { id: "healing-brush", iconClass: "ri-magic-line", label: "Healing Brush", shortcut: "J" }
      ]
    },
    {
      id: "paint",
      primary: { id: "brush", iconClass: "ri-brush-fill", label: "Brush Tool", shortcut: "B" },
      nested: [
        { id: "eraser", iconClass: "ri-eraser-fill", label: "Eraser Tool", shortcut: "E" }
      ]
    },
    {
      id: "fill",
      primary: { id: "gradient", iconClass: "ri-contrast-2-fill", label: "Gradient Tool", shortcut: "G" },
      nested: [
        { id: "paint-bucket", iconClass: "ri-paint-fill", label: "Paint Bucket", shortcut: "G" }
      ]
    },
    {
      id: "vector",
      primary: { id: "pen", iconClass: "ri-pen-nib-fill", label: "Pen Tool", shortcut: "P" },
      nested: []
    },
    {
      id: "text",
      primary: { id: "text", iconClass: "ri-font-size-2", label: "Type Tool", shortcut: "T" },
      nested: []
    },
    {
      id: "shapes",
      primary: { id: "rect", iconClass: "ri-checkbox-blank-fill", label: "Rectangle", shortcut: "U" },
      nested: [
        { id: "circle", iconClass: "ri-checkbox-blank-circle-fill", label: "Ellipse", shortcut: "U" },
        { id: "arrow", iconClass: "ri-arrow-right-up-line", label: "Arrow Tool", shortcut: "U" },
        { id: "polygon", iconClass: "ri-hexagon-fill", label: "Polygon", shortcut: "U" },
        { id: "star", iconClass: "ri-star-fill", label: "Star", shortcut: "U" }
      ]
    },
    {
      id: "navigation",
      primary: { id: "hand", iconClass: "ri-hand", label: "Hand Tool", shortcut: "H" },
      nested: [
        { id: "zoom", iconClass: "ri-zoom-in-line", label: "Zoom Tool", shortcut: "Z" }
      ]
    }
  ];

  const handleToolClick = (toolId, groupId) => {
    const group = toolGroups.find((g) => g.id === groupId);
    const selectedTool = group
      ? [group.primary, ...group.nested].find((t) => t.id === toolId)
      : null;
    if (selectedTool?.disabled) return;
    setActiveTool(toolId);
    setExpandedGroup(null);
  };

  const handleGroupClick = (group, e) => {
    e.stopPropagation();
    const allDisabled =
      !!group.primary.disabled && group.nested.every((t) => !!t.disabled);
    if (allDisabled) return;
    
    if (group.id === 'templates') {
      if (typeof props.onToggleTemplates === 'function') {
        props.onToggleTemplates();
        return;
      }
    }

    if (group.nested.length > 0) {
      setExpandedGroup(expandedGroup === group.id ? null : group.id);
    } else {
      if (group.primary.disabled) return;
      setActiveTool(group.primary.id);
    }
  };

  const getActiveToolInGroup = (group) => {
    if (activeTool === group.primary.id) return group.primary;
    const nestedTool = group.nested.find(t => t.id === activeTool);
    return nestedTool || group.primary;
  };

  const swapColors = () => {
    const temp = activeColor;
    setActiveColor(backgroundColor || '#ffffff');
    if (setBackgroundColor) setBackgroundColor(temp);
  };

  const resetColors = () => {
    setActiveColor('#000000');
    if (setBackgroundColor) setBackgroundColor('#ffffff');
  };

  const isDark = theme === 'dark';
  const colors = {
    bg: isDark ? '#1a2432' : '#e8e8e8',
    bgHover: isDark ? '#243244' : '#d0d0d0',
    bgActive: isDark ? '#111b28' : '#c0c0c0',
    border: isDark ? '#2f3f55' : '#c0c0c0',
    text: isDark ? '#e6eef8' : '#333333',
    textMuted: isDark ? '#9fb0c5' : '#666666',
    accent: '#2d8fff'
  };
  const popBg = isDark ? '#152031' : '#ffffff';
  const popBorder = isDark ? '#2f3f55' : '#d0d0d0';
  const popText = isDark ? '#e8eaed' : '#1a1a1a';
  const popMuted = isDark ? '#9fb0c5' : '#666';

  useEffect(() => {
    const handleGlobalPointerDown = (event) => {
      if (!toolbarRef.current?.contains(event.target)) {
        setExpandedGroup(null);
        setHoveredTool(null);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setExpandedGroup(null);
        setHoveredTool(null);
      }
    };

    window.addEventListener('pointerdown', handleGlobalPointerDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handleGlobalPointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div ref={toolbarRef} className="toolbar-vertical" style={{
        display: 'flex',
        flexDirection: 'column',
        width: '50px',
        backgroundColor: colors.bg,
        borderRight: `1px solid ${colors.border}`,
        alignItems: 'center',
        paddingTop: '6px',
        height: '100%',
        color: colors.text,
        position: 'relative',
        fontFamily: '"Open Sans", "Segoe UI", sans-serif'
    }}>
      <div className="tool-group" style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        width: '100%',
        padding: '0 4px',
        gap: '1px'
      }}>
        {toolGroups.map((group) => {
          const displayTool = getActiveToolInGroup(group);
          const isActive = activeTool === displayTool.id || group.nested.some(t => t.id === activeTool);
          const hasNested = group.nested.length > 0;
          const isExpanded = expandedGroup === group.id;
          const allDisabled =
            !!group.primary.disabled && group.nested.every((t) => !!t.disabled);

          return (
            <div 
              key={group.id}
              style={{ position: 'relative' }}
              onMouseEnter={() => setHoveredTool(group.id)}
              onMouseLeave={() => setHoveredTool(null)}
            >
              <button
                className={`toolbar-btn ${isActive ? 'active' : ''}`}
                onClick={(e) => handleGroupClick(group, e)}
                style={{
                    width: '40px',
                    height: '34px',
                    margin: '0',
                    border: 'none',
                    borderLeft: isActive ? `3px solid ${colors.accent}` : '3px solid transparent',
                    borderRadius: '0',
                    backgroundColor: isActive ? colors.bgActive : (hoveredTool === group.id ? colors.bgHover : 'transparent'),
                    color: isActive ? colors.text : colors.text,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: allDisabled ? 'not-allowed' : 'pointer',
                    position: 'relative',
                    transition: 'all 0.15s ease',
                    outline: 'none',
                    opacity: allDisabled ? 0.45 : 1,
                  }}
                >
                <i className={displayTool.iconClass} style={{ fontSize: '17px' }} />
                {hasNested && (
                    <span style={{ 
                      position: 'absolute', 
                      bottom: '3px', 
                      right: '3px', 
                      fontSize: '6px', 
                      color: '#9aa0a6',
                      width: 0,
                      height: 0,
                      borderLeft: '4px solid transparent',
                      borderTop: '4px solid #9aa0a6'
                    }} />
                )}
              </button>

              {hoveredTool === group.id && !isExpanded && (
                <div style={{
                  position: 'absolute',
                  left: '60px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  backgroundColor: popBg,
                  color: popText,
                  padding: '6px 12px',
                  borderRadius: '4px',
                  fontSize: '11px',
                  whiteSpace: 'nowrap',
                  zIndex: 1000,
                  border: `1px solid ${popBorder}`,
                  boxShadow: '0 2px 10px rgba(0,0,0,0.4)',
                  pointerEvents: 'none'
                }}>
                  {displayTool.label} <span style={{ color: popMuted, marginLeft: '8px', fontSize: '10px' }}>{displayTool.shortcut}</span>
                </div>
              )}

              {isExpanded && hasNested && (
                <div style={{
                  position: 'absolute',
                  left: '60px',
                  top: '0',
                  backgroundColor: popBg,
                  border: `1px solid ${popBorder}`,
                  borderRadius: '6px',
                  padding: '4px',
                  zIndex: 1000,
                  boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
                  minWidth: '180px'
                }}>
                  <div
                    onClick={() => handleToolClick(group.primary.id, group.id)}
                    style={{
                      padding: '8px 12px',
                      cursor: group.primary.disabled ? 'not-allowed' : 'pointer',
                      borderRadius: '4px',
                      backgroundColor: activeTool === group.primary.id ? '#1a73e8' : 'transparent',
                      color: popText,
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      transition: 'background 0.15s',
                      opacity: group.primary.disabled ? 0.45 : 1,
                    }}
                    onMouseEnter={(e) => {
                        if (!group.primary.disabled && activeTool !== group.primary.id) e.currentTarget.style.backgroundColor = isDark ? '#333' : '#e9e9e9';
                    }}
                    onMouseLeave={(e) => {
                      if (activeTool !== group.primary.id) e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <i className={group.primary.iconClass} style={{ fontSize: '16px' }} />
                    <span style={{ flex: 1 }}>{group.primary.label}</span>
                    <span style={{ color: '#666', fontSize: '10px' }}>{group.primary.shortcut}</span>
                  </div>

                  {group.nested.map((tool) => (
                    <div
                      key={tool.id}
                      onClick={() => handleToolClick(tool.id, group.id)}
                      style={{
                        padding: '8px 12px',
                        cursor: tool.disabled ? 'not-allowed' : 'pointer',
                        borderRadius: '4px',
                        backgroundColor: activeTool === tool.id ? '#1a73e8' : 'transparent',
                      color: popText,
                        fontSize: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        transition: 'background 0.15s',
                        opacity: tool.disabled ? 0.45 : 1,
                      }}
                      onMouseEnter={(e) => {
                        if (!tool.disabled && activeTool !== tool.id) e.currentTarget.style.backgroundColor = isDark ? '#333' : '#e9e9e9';
                      }}
                      onMouseLeave={(e) => {
                        if (activeTool !== tool.id) e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      <i className={tool.iconClass} style={{ fontSize: '16px' }} />
                      <span style={{ flex: 1 }}>{tool.label}</span>
                      <span style={{ color: '#666', fontSize: '10px' }}>{tool.shortcut}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ flex: 1 }} />

      {/* FOREGROUND/BACKGROUND COLOR PICKER */}
      <div style={{ 
        padding: '8px', 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center',
        gap: '8px',
        borderTop: `1px solid ${colors.border}`,
        paddingTop: '12px'
      }}>
        {/* Photoshop-style color boxes */}
        <div style={{ 
          position: 'relative',
          width: '34px',
          height: '34px',
          marginBottom: '4px'
        }}>
          {/* Background color (behind) */}
          <div
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              width: '22px',
              height: '22px',
              backgroundColor: backgroundColor || '#ffffff',
              border: '2px solid #666',
              cursor: 'pointer'
            }}
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = backgroundColor || '#ffffff';
              input.onchange = (e) => setBackgroundColor && setBackgroundColor(e.target.value);
              input.click();
            }}
            title="Background Color"
          />
          
          {/* Foreground color (front) */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: '22px',
              height: '22px',
              backgroundColor: activeColor || '#000000',
              border: '2px solid #e0e0e0',
              cursor: 'pointer',
              zIndex: 2
            }}
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'color';
              input.value = activeColor || '#000000';
              input.onchange = (e) => setActiveColor(e.target.value);
              input.click();
            }}
            title="Foreground Color"
          />

          {/* Swap button */}
          <button
            onClick={swapColors}
            style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              width: '14px',
              height: '14px',
              padding: 0,
              border: 'none',
              background: '#444',
              borderRadius: '2px',
              cursor: 'pointer',
              fontSize: '8px',
              color: '#ccc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 3
            }}
            title="Swap Colors (X)"
          >
            ↔
          </button>

          {/* Reset button */}
          <button
            onClick={resetColors}
            style={{
              position: 'absolute',
              bottom: '-4px',
              left: '-4px',
              width: '14px',
              height: '14px',
              padding: 0,
              border: 'none',
              background: '#444',
              borderRadius: '2px',
              cursor: 'pointer',
              fontSize: '8px',
              color: '#ccc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 3
            }}
            title="Default Colors (D)"
          >
            ◻
          </button>
        </div>

        {/* Quick color swatches — recent colors + save button */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '2px' }}>
          {(recentColors && recentColors.length > 0 ? recentColors.slice(0, 8) : ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff']).map((color, i) => (
            <div
              key={color + i}
              onClick={() => setActiveColor(color)}
              title={color}
              style={{
                width: '10px', height: '10px',
                backgroundColor: color,
                border: activeColor === color ? '1px solid #fff' : '1px solid #444',
                borderRadius: '1px', cursor: 'pointer'
              }}
            />
          ))}
        </div>
      </div>

      {/* Theme Toggle */}
      <button
        onClick={() => toggleTheme && toggleTheme()}
        onMouseEnter={() => setHoveredTool('theme')}
        onMouseLeave={() => setHoveredTool(null)}
        style={{
          width: '36px',
          height: '36px',
          margin: '8px 4px',
          border: 'none',
          borderRadius: '6px',
          backgroundColor: hoveredTool === 'theme' ? colors.bgHover : 'transparent',
          color: colors.text,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          fontSize: '18px'
        }}
        title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      >
        <i className={isDark ? 'ri-sun-line' : 'ri-moon-line'} />
      </button>
    </div>
  );
}
