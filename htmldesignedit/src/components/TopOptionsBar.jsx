import React from "react";
import { useEditorStore } from "../store/editorStore";

export default function TopOptionsBar() {
  const { 
    selectedIds, 
    nodes, 
    updateNode, 
    autoSelect, 
    setAutoSelect, 
    autoSelectMode, 
    setAutoSelectMode,
    activeTool
  } = useEditorStore();
  
  // Show only if selection exists (or for specific tools)
  if (selectedIds.length === 0 && activeTool !== 'move' && activeTool !== 'select') {
      return (
          <div style={{
            height: '36px',
            backgroundColor: '#353535',
            borderBottom: '1px solid #222',
            display: 'flex',
            alignItems: 'center',
            padding: '0 10px',
            color: '#a0a0a0',
            fontSize: '12px'
          }}>
              No selection
          </div>
      );
  }

  // Helper to align
  const align = (type) => {
    if (selectedIds.length === 0) return;
    
    // Get all selected nodes
    const selectedNodes = nodes.filter(n => selectedIds.includes(n.id));
    if (selectedNodes.length === 0) return;

    // Calculate bounding box of the SELECTION
    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;
    
    selectedNodes.forEach(n => {
        if(n.x < minX) minX = n.x;
        if(n.y < minY) minY = n.y;
        // Approximation for width/height if not rotated
        const rWidth = n.w * (n.scaleX || 1);
        const rHeight = n.h * (n.scaleY || 1);
        if(n.x + rWidth > maxX) maxX = n.x + rWidth;
        if(n.y + rHeight > maxY) maxY = n.y + rHeight;
    });

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    selectedNodes.forEach(n => {
        let newX = n.x;
        let newY = n.y;
        const rWidth = n.w * (n.scaleX || 1);
        const rHeight = n.h * (n.scaleY || 1);

        switch (type) {
            case 'left': newX = minX; break;
            case 'center': newX = centerX - (rWidth / 2); break;
            case 'right': newX = maxX - rWidth; break;
            case 'top': newY = minY; break;
            case 'middle': newY = centerY - (rHeight / 2); break;
            case 'bottom': newY = maxY - rHeight; break;
        }

        updateNode(n.id, { x: newX, y: newY }, { withHistory: true });
    });
  };

  const btnStyle = {
      background: 'transparent',
      border: 'none',
      color: '#dedede',
      padding: '4px',
      margin: '0 2px',
      cursor: 'pointer',
      borderRadius: '3px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: '16px' // For Remix Icons
  };

  return (
    <div style={{
      height: '36px',
      backgroundColor: '#353535',
      borderBottom: '1px solid #222',
      display: 'flex',
      alignItems: 'center',
      padding: '0 10px',
      color: '#fff',
      fontSize: '12px',
      gap: '10px'
    }}>
      {/* Auto Select & Transform Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label style={{ display: 'flex', gap: '5px', alignItems: 'center', cursor: 'pointer' }}>
          <input 
            type="checkbox" 
            checked={autoSelect} 
            onChange={(e) => setAutoSelect(e.target.checked)}
            style={{ accentColor: '#3183c8' }}
          />
          Auto-Select
        </label>
        
        <select 
          value={autoSelectMode} 
          onChange={(e) => setAutoSelectMode(e.target.value)}
          style={{
            background: '#444',
            color: '#fff',
            border: '1px solid #555',
            fontSize: '11px',
            padding: '2px 4px',
            borderRadius: '2px',
            outline: 'none'
          }}
        >
          <option value="layer">Layer</option>
          <option value="group">Group</option>
        </select>
      </div>
      
      <div style={{width:'1px', height:'20px', background:'#555', margin:'0 5px'}} />

      {/* Alignment Tools using Remix Icons */}
      <button style={btnStyle} onClick={() => align('left')} title="Align Left">
          <i className="ri-align-left" />
      </button>
      <button style={btnStyle} onClick={() => align('center')} title="Align Center Horizontal">
          <i className="ri-align-center" />
      </button>
      <button style={btnStyle} onClick={() => align('right')} title="Align Right">
          <i className="ri-align-right" />
      </button>
      
      <div style={{width:'1px', height:'20px', background:'#555', margin:'0 5px'}} />

      <button style={btnStyle} onClick={() => align('top')} title="Align Top">
          <i className="ri-align-top" />
      </button>
      <button style={btnStyle} onClick={() => align('middle')} title="Align Center Vertical">
          <i className="ri-align-vertically" />
      </button>
      <button style={btnStyle} onClick={() => align('bottom')} title="Align Bottom">
          <i className="ri-align-bottom" />
      </button>
    </div>
  );
}
