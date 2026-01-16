import React, { useState } from "react";
import { useEditorStore } from "../store/editorStore";

export default function ToolMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const { activeTool, setActiveTool, selectedIds, nodes, updateNode } = useEditorStore();

  const handleToolClick = (tool) => {
    setActiveTool(tool);
    setIsOpen(false);
  };

  const handleShadow = () => {
    // Enable shadow on selected node if single selection
    if (selectedIds.length === 1) {
       const id = selectedIds[0];
       // Default shadow
       updateNode(id, {
           shadowColor: '#000000',
           shadowBlur: 10,
           shadowOpacity: 0.5,
           shadowOffsetX: 5,
           shadowOffsetY: 5,
           shadowEnabled: true
       }, { withHistory: true });
       alert("Shadow added! Check Inspector to edit.");
    } else {
        alert("Select one layer to add shadow.");
    }
    setIsOpen(false);
  };

  const activeStyle = { width: 12, display: 'inline-block' };

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button 
        className={`btn ${activeTool !== 'select' ? 'highlight' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        style={{ fontWeight: 600 }}
      >
        Tools ▾
      </button>

      {isOpen && (
        <>
          {/* Backdrop */}
          <div 
            onClick={() => setIsOpen(false)}
            style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}
          />

          {/* Menu */}
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: 4,
            background: '#1a1a1a',
            border: '1px solid #333',
            borderRadius: 4,
            minWidth: 180,
            zIndex: 1000,
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
          }}>
            {/* Crop Tool */}
            <button
              className="menu-item"
              onClick={() => handleToolClick('crop')}
              style={{ width: '100%', padding: '8px 16px', background: 'none', border: 'none', color: 'white', textAlign: 'left', cursor: 'pointer', fontSize: 13 }}
              onMouseEnter={(e) => e.target.style.background = '#333'}
              onMouseLeave={(e) => e.target.style.background = 'none'}
            >
              <span style={activeStyle}>{activeTool === 'crop' ? '✓' : ''}</span> Crop Image (C)
            </button>

            {/* Shadow Effect */}
            <button
              className="menu-item"
              onClick={handleShadow}
              style={{ width: '100%', padding: '8px 16px', background: 'none', border: 'none', color: 'white', textAlign: 'left', cursor: 'pointer', fontSize: 13 }}
              onMouseEnter={(e) => e.target.style.background = '#333'}
              onMouseLeave={(e) => e.target.style.background = 'none'}
            >
              <span style={activeStyle}></span> Add Shadow
            </button>
            
            <div style={{ height: 1, background: '#333', margin: '4px 0' }} />

            {/* Reset / Select */}
            <button
              className="menu-item"
              onClick={() => handleToolClick('select')}
              style={{ width: '100%', padding: '8px 16px', background: 'none', border: 'none', color: 'white', textAlign: 'left', cursor: 'pointer', fontSize: 13 }}
              onMouseEnter={(e) => e.target.style.background = '#333'}
              onMouseLeave={(e) => e.target.style.background = 'none'}
            >
              <span style={activeStyle}>{activeTool === 'select' ? '✓' : ''}</span> Select / Move (V)
            </button>

          </div>
        </>
      )}
    </div>
  );
}
