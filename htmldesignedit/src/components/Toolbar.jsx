import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { Icons } from '../icons/IconStore';

export default function Toolbar() {
  const { activeTool, setActiveTool, activeColor, setActiveColor } = useEditorStore();
  const [hoveredTool, setHoveredTool] = useState(null);
  const [expandedGroup, setExpandedGroup] = useState(null);

  // Tool groups with nested tools
  const toolGroups = [
    {
      id: "move",
      primary: { id: "select", iconClass: "ri-cursor-fill", label: "Move Tool", shortcut: "V" }, // Cursor/Move
      nested: []
    },
    {
      id: "selection",
      primary: { id: "marquee", iconClass: "ri-checkbox-blank-line", label: "Rectangle Select", shortcut: "M" }, // Marquee
      nested: [
        { id: "lasso", iconClass: "ri-anticlockwise-2-line", label: "Lasso Select", shortcut: "L" } // Lasso approximation
      ]
    },
    {
      id: "magic",
      primary: { id: "magic-wand", iconClass: "ri-magic-line", label: "Magic Wand", shortcut: "W" },
      nested: [
        { id: "quick-select", iconClass: "ri-focus-3-line", label: "Quick Selection", shortcut: "W" }
      ]
    },
    {
      id: "crop",
      primary: { id: "crop", iconClass: "ri-crop-line", label: "Crop Tool", shortcut: "C" },
      nested: []
    },
    {
      id: "eyedropper",
      primary: { id: "eyedropper", iconClass: "ri-contrast-drop-line", label: "Eyedropper", shortcut: "I" },
      nested: []
    },
    {
      id: "paint",
      primary: { id: "brush", iconClass: "ri-brush-line", label: "Brush Tool", shortcut: "B" },
      nested: [
        { id: "eraser", iconClass: "ri-eraser-line", label: "Eraser Tool", shortcut: "E" }
      ]
    },
    {
      id: "healing",
      primary: { id: "clone-stamp", iconClass: "ri-stamp-line", label: "Clone Stamp", shortcut: "S" },
      nested: [
        { id: "healing-brush", iconClass: "ri-first-aid-kit-line", label: "Healing Brush", shortcut: "J" },
        { id: "patch", iconClass: "ri-band-aid-line", label: "Patch Tool", shortcut: "J" }
      ]
    },
    {
      id: "fill",
      primary: { id: "gradient", iconClass: "ri-contrast-2-line", label: "Gradient Tool", shortcut: "G" },
      nested: [
        { id: "paint-bucket", iconClass: "ri-paint-fill", label: "Paint Bucket", shortcut: "G" }
      ]
    },
    {
      id: "vector",
      primary: { id: "pen", iconClass: "ri-pen-nib-line", label: "Pen Tool", shortcut: "P" },
      nested: []
    },
    {
      id: "text",
      primary: { id: "text", iconClass: "ri-text", label: "Type Tool", shortcut: "T" },
      nested: []
    },
    {
      id: "shapes",
      primary: { id: "rect", iconClass: "ri-square-fill", label: "Rectangle", shortcut: "U" },
      nested: [
        { id: "circle", iconClass: "ri-circle-fill", label: "Ellipse", shortcut: "U" },
        { id: "arrow", iconClass: "ri-arrow-right-line", label: "Arrow Tool", shortcut: "U" },
        { id: "polygon", iconClass: "ri-hexagon-fill", label: "Polygon", shortcut: "U" },
        { id: "star", iconClass: "ri-star-fill", label: "Star", shortcut: "U" }
      ]
    },
    {
      id: "navigation",
      primary: { id: "hand", iconClass: "ri-hand", label: "Hand Tool", shortcut: "H" },
      nested: [
        { id: "zoom", iconClass: "ri-search-line", label: "Zoom Tool", shortcut: "Z" }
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

  return (
    <div className="toolbar-vertical" style={{
        display: 'flex',
        flexDirection: 'column',
        width: '52px',
        backgroundColor: '#535353',
        borderRight: '1px solid #3a3a3a',
        alignItems: 'center',
        paddingTop: '8px',
        height: '100%',
        color: '#e0e0e0',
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
                    borderLeft: isActive ? '3px solid #1a73e8' : '3px solid transparent',
                    borderRadius: isActive ? '0 6px 6px 0' : '6px',
                    backgroundColor: isActive ? '#3a3a3a' : (hoveredTool === group.id ? '#4a4a4a' : 'transparent'),
                    color: isActive ? '#fff' : '#e0e0e0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.25s ease-in-out',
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

      {/* Color Swatches */}
      <div style={{ 
        padding: '8px', 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center',
        gap: '4px'
      }}>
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
