import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';

export default function Toolbar() {
  const { activeTool, setActiveTool, activeColor, setActiveColor, theme, toggleTheme } = useEditorStore();
  const [hoveredTool, setHoveredTool] = useState(null);
  const [expandedGroup, setExpandedGroup] = useState(null);

  // Tools that are not yet fully implemented (disabled with tooltip)
  const disabledTools = ['healing-brush', 'patch', 'lasso', 'quick-select'];

  // Tool groups with nested tools - cleaned up icons
  const toolGroups = [
    {
      id: "move",
      primary: { id: "select", iconClass: "ri-cursor-fill", label: "Move Tool", shortcut: "V" },
      nested: []
    },
    {
      id: "selection",
      primary: { id: "marquee", iconClass: "ri-checkbox-blank-line", label: "Rectangle Select", shortcut: "M" },
      nested: []
    },
    {
      id: "magic",
      primary: { id: "magic-wand", iconClass: "ri-magic-line", label: "Magic Wand", shortcut: "W" },
      nested: []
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
      primary: { id: "clone-stamp", iconClass: "ri-stamp-line", label: "Clone Stamp", shortcut: "S" },
      nested: []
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
    setActiveTool(toolId);
    setExpandedGroup(null);
  };

  const handleGroupClick = (group, e) => {
    e.stopPropagation();
    if (group.nested.length > 0) {
      setExpandedGroup(expandedGroup === group.id ? null : group.id);
    } else {
      setActiveTool(group.primary.id);
    }
  };

  const getActiveToolInGroup = (group) => {
    if (activeTool === group.primary.id) return group.primary;
    const nestedTool = group.nested.find(t => t.id === activeTool);
    return nestedTool || group.primary;
  };

  // Theme-aware colors
  const isDark = theme === 'dark';
  const colors = {
    bg: isDark ? '#535353' : '#e8e8e8',
    bgHover: isDark ? '#4a4a4a' : '#d0d0d0',
    bgActive: isDark ? '#3a3a3a' : '#c0c0c0',
    border: isDark ? '#3a3a3a' : '#c0c0c0',
    text: isDark ? '#e0e0e0' : '#333333',
    textMuted: isDark ? '#9aa0a6' : '#666666',
    accent: '#1a73e8'
  };

  return (
    <div className="toolbar-vertical" style={{
        display: 'flex',
        flexDirection: 'column',
        width: '52px',
        backgroundColor: colors.bg,
        borderRight: `1px solid ${colors.border}`,
        alignItems: 'center',
        paddingTop: '8px',
        height: '100%',
        color: colors.text,
        position: 'relative',
        fontFamily: '"Open Sans", "Segoe UI", sans-serif'
    }}>
      {/* Tool Groups */}
      <div className="tool-group" style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        width: '100%',
        padding: '0 4px'
      }}>
        {toolGroups.map((group) => {
          const displayTool = getActiveToolInGroup(group);
          const isActive = activeTool === displayTool.id;
          const hasNested = group.nested.length > 0;
          const isExpanded = expandedGroup === group.id;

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
                    width: '44px',
                    height: '44px',
                    margin: '2px 0',
                    border: 'none',
                    borderLeft: isActive ? `3px solid ${colors.accent}` : '3px solid transparent',
                    borderRadius: isActive ? '0 6px 6px 0' : '6px',
                    backgroundColor: isActive ? colors.bgActive : (hoveredTool === group.id ? colors.bgHover : 'transparent'),
                    color: isActive ? colors.text : colors.text,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.2s ease',
                    marginLeft: isActive ? '-3px' : '0',
                    outline: 'none'
                }}
              >
                <i className={displayTool.iconClass} style={{ fontSize: '20px' }} />
                {/* Tiny arrow for nested tools */}
                {hasNested && (
                    <span style={{ 
                      position: 'absolute', 
                      bottom: '4px', 
                      right: '4px', 
                      fontSize: '8px', 
                      color: '#9aa0a6',
                      transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s'
                    }}>
                      ▶
                    </span>
                )}
              </button>

              {/* Tooltip */}
              {hoveredTool === group.id && !isExpanded && (
                <div style={{
                  position: 'absolute',
                  left: '56px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  backgroundColor: '#2a2a2a',
                  color: '#e8eaed',
                  padding: '6px 10px',
                  borderRadius: '4px',
                  fontSize: '11px',
                  whiteSpace: 'nowrap',
                  zIndex: 1000,
                  border: '1px solid #3a3a3a',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                  pointerEvents: 'none'
                }}>
                  {displayTool.label} <span style={{ color: '#9aa0a6', marginLeft: '8px' }}>({displayTool.shortcut})</span>
                </div>
              )}

              {/* Nested Tools Dropdown */}
              {isExpanded && hasNested && (
                <div style={{
                  position: 'absolute',
                  left: '56px',
                  top: '0',
                  backgroundColor: '#2a2a2a',
                  border: '1px solid #3a3a3a',
                  borderRadius: '6px',
                  padding: '4px',
                  zIndex: 1000,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                  minWidth: '180px'
                }}>
                  {/* Primary tool */}
                  <div
                    onClick={() => handleToolClick(group.primary.id, group.id)}
                    style={{
                      padding: '8px 12px',
                      cursor: 'pointer',
                      borderRadius: '4px',
                      backgroundColor: activeTool === group.primary.id ? '#1a73e8' : 'transparent',
                      color: '#e8eaed',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      transition: 'background 0.2s'
                    }}
                    onMouseEnter={(e) => {
                      if (activeTool !== group.primary.id) e.target.style.backgroundColor = '#3a3a3a';
                    }}
                    onMouseLeave={(e) => {
                      if (activeTool !== group.primary.id) e.target.style.backgroundColor = 'transparent';
                    }}
                  >
                    <i className={group.primary.iconClass} style={{ fontSize: '18px' }} />
                    <span style={{ flex: 1 }}>{group.primary.label}</span>
                    <span style={{ color: '#9aa0a6', fontSize: '10px' }}>{group.primary.shortcut}</span>
                  </div>

                  {/* Nested tools */}
                  {group.nested.map((tool) => (
                    <div
                      key={tool.id}
                      onClick={() => handleToolClick(tool.id, group.id)}
                      style={{
                        padding: '8px 12px',
                        cursor: 'pointer',
                        borderRadius: '4px',
                        backgroundColor: activeTool === tool.id ? '#1a73e8' : 'transparent',
                        color: '#e8eaed',
                        fontSize: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={(e) => {
                        if (activeTool !== tool.id) e.target.style.backgroundColor = '#3a3a3a';
                      }}
                      onMouseLeave={(e) => {
                        if (activeTool !== tool.id) e.target.style.backgroundColor = 'transparent';
                      }}
                    >
                      <i className={tool.iconClass} style={{ fontSize: '18px' }} />
                      <span style={{ flex: 1 }}>{tool.label}</span>
                      <span style={{ color: '#9aa0a6', fontSize: '10px' }}>{tool.shortcut}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Theme Toggle */}
      <button
        onClick={() => toggleTheme && toggleTheme()}
        onMouseEnter={() => setHoveredTool('theme')}
        onMouseLeave={() => setHoveredTool(null)}
        style={{
          width: '36px',
          height: '36px',
          margin: '4px',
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

      {/* Color Palette */}
      <div style={{ 
        padding: '8px', 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center',
        gap: '6px'
      }}>
        {/* Quick Color Swatches */}
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(2, 1fr)', 
          gap: '3px',
          marginBottom: '4px'
        }}>
          {['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff'].map(color => (
            <div
              key={color}
              onClick={() => setActiveColor(color)}
              style={{
                width: '12px',
                height: '12px',
                backgroundColor: color,
                border: activeColor === color ? '2px solid #1a73e8' : '1px solid #555',
                borderRadius: '2px',
                cursor: 'pointer'
              }}
            />
          ))}
        </div>
        
        {/* Main Color Picker */}
        <div style={{ position: 'relative', width: '28px', height: '28px' }}>
          <input
            type="color"
            value={activeColor}
            onChange={(e) => setActiveColor(e.target.value)}
            style={{
              width: '28px',
              height: '28px',
              border: '2px solid #e0e0e0',
              borderRadius: '4px',
              cursor: 'pointer',
              backgroundColor: activeColor
            }}
          />
        </div>
      </div>
    </div>
  );
}
