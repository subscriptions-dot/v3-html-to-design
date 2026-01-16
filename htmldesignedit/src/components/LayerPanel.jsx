import React, { useState, useRef, useEffect } from "react";
import Konva from "konva";
import { useEditorStore } from "../store/editorStore";

// Export single layer as PNG
const exportLayerAsPng = (nodeId, stageRef, nodeName = 'layer') => {
  if (!stageRef?.current) {
    console.warn('Stage ref not available for export');
    return;
  }
  
  const stage = stageRef.current;
  const konvaNode = stage.findOne(`#node-${nodeId}`);
  
  if (!konvaNode) {
    console.warn('Layer not found for export:', nodeId);
    return;
  }
  
  try {
    // Get the node's local bounds (without stage transforms)
    const selfRect = konvaNode.getSelfRect ? konvaNode.getSelfRect() : 
                     { x: 0, y: 0, width: konvaNode.width() || 100, height: konvaNode.height() || 100 };
    
    // Get node's position in local coordinates
    const nodeX = konvaNode.x() || 0;
    const nodeY = konvaNode.y() || 0;
    
    // Clone the node
    const clonedNode = konvaNode.clone();
    
    // Calculate proper dimensions from the clone
    const cloneRect = clonedNode.getClientRect({ skipTransform: false, relativeTo: null });
    const width = Math.max(cloneRect.width, 10);
    const height = Math.max(cloneRect.height, 10);
    
    // Create a temporary container
    const tempContainer = document.createElement('div');
    tempContainer.style.position = 'absolute';
    tempContainer.style.left = '-9999px';
    tempContainer.style.top = '-9999px';
    document.body.appendChild(tempContainer);
    
    // Create a temporary stage with exact dimensions
    const tempStage = new Konva.Stage({
      container: tempContainer,
      width: Math.ceil(width) + 20,
      height: Math.ceil(height) + 20
    });
    
    const tempLayer = new Konva.Layer();
    tempStage.add(tempLayer);
    
    // Position the cloned node to be centered in the temp stage
    clonedNode.x(10 - cloneRect.x + nodeX);
    clonedNode.y(10 - cloneRect.y + nodeY);
    
    tempLayer.add(clonedNode);
    tempLayer.draw();
    
    // Export at 2x resolution for quality
    const dataURL = tempStage.toDataURL({
      mimeType: 'image/png',
      quality: 1,
      pixelRatio: 2
    });
    
    // Clean up
    tempStage.destroy();
    document.body.removeChild(tempContainer);
    
    // Sanitize filename
    const safeName = (nodeName || 'layer').replace(/[^a-zA-Z0-9-_]/g, '_');
    
    // Create download link
    const link = document.createElement('a');
    link.download = `${safeName}.png`;
    link.href = dataURL;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (error) {
    console.error('Failed to export layer:', error);
  }
};

// Blend modes supported by Konva
const BLEND_MODES = [
  'source-over', 'source-in', 'source-out', 'source-atop',
  'destination-over', 'destination-in', 'destination-out', 'destination-atop',
  'lighter', 'copy', 'xor', 'multiply', 'screen', 'overlay',
  'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light',
  'soft-light', 'difference', 'exclusion', 'hue', 'saturation',
  'color', 'luminosity'
];

const BLEND_MODE_LABELS = {
  'source-over': 'Normal',
  'multiply': 'Multiply',
  'screen': 'Screen',
  'overlay': 'Overlay',
  'darken': 'Darken',
  'lighten': 'Lighten',
  'color-dodge': 'Color Dodge',
  'color-burn': 'Color Burn',
  'hard-light': 'Hard Light',
  'soft-light': 'Soft-light',
  'difference': 'Difference',
  'exclusion': 'Exclusion',
  'hue': 'Hue',
  'saturation': 'Saturation',
  'color': 'Color',
  'luminosity': 'Luminosity'
};

export default function LayerPanel({ stageRef }) {
  const { 
    nodes, 
    selectedIds, 
    setSelected, 
    toggleSelection, 
    updateNode, 
    removeNode, 
    setBlendMode,
    duplicateLayer,
    reorderNodes,
    moveToGroup,
    removeFromGroup
  } = useEditorStore();
  
  const [editingId, setEditingId] = useState(null);
  const [draggedId, setDraggedId] = useState(null);
  const [dropTargetId, setDropTargetId] = useState(null);
  const [layerSearch, setLayerSearch] = useState('');
  const inputRef = useRef(null);
  const [dropPosition, setDropPosition] = useState(null);

  // Get selected node for properties panel
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  // Drag handlers (simplified from original)
  const handleDragStart = (e, nodeId) => {
    setDraggedId(nodeId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, targetId) => {
    e.preventDefault();
    if (draggedId === targetId) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseY = e.clientY - rect.top;
    setDropPosition(mouseY < rect.height / 2 ? 'before' : 'after');
    setDropTargetId(targetId);
  };

  const handleDrop = (e, targetId) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDropTargetId(null);
      return;
    }

    const draggedIndex = nodes.findIndex(n => n.id === draggedId);
    let targetIndex = nodes.findIndex(n => n.id === targetId);
    
    if (dropPosition === 'after') targetIndex += 1;
    
    if (draggedIndex !== -1 && targetIndex !== -1) {
      reorderNodes(draggedIndex, targetIndex);
    }

    setDraggedId(null);
    setDropTargetId(null);
  };

  return (
    <div style={{ 
      display: "flex", 
      flexDirection: "column", 
      height: "100%", 
      overflow: "hidden",
      backgroundColor: '#252525',
      fontFamily: '"Open Sans", sans-serif'
    }}>
      {/* Header */}
      <div style={{ 
        padding: "10px 12px", 
        borderBottom: "1px solid #3a3a3a",
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ 
          fontWeight: 600, 
          fontSize: 11, 
          letterSpacing: 0.5, 
          textTransform: "uppercase", 
          color: "#9aa0a6" 
        }}>
          LAYERS
        </div>
        <span style={{
          backgroundColor: '#3a3a3a',
          padding: '2px 8px',
          borderRadius: '10px',
          fontSize: '10px',
          color: '#9aa0a6'
        }}>
          {nodes.length}
        </span>
      </div>
      
      {/* Search Bar */}
      <div style={{ 
        padding: '8px 12px', 
        borderBottom: '1px solid #3a3a3a',
        backgroundColor: '#2a2a2a'
      }}>
        <div style={{ position: 'relative' }}>
          <i className="ri-search-line" style={{ 
            position: 'absolute', 
            left: '10px', 
            top: '50%', 
            transform: 'translateY(-50%)',
            color: '#666',
            fontSize: '14px',
            pointerEvents: 'none'
          }} />
          <input 
            type="text" 
            placeholder="Search layers..." 
            value={layerSearch}
            onChange={(e) => setLayerSearch(e.target.value)}
            style={{ 
              width: '100%', 
              background: '#404040', 
              border: '1px solid #555', 
              color: '#fff', 
              padding: '6px 10px 6px 32px',
              borderRadius: '4px',
              fontSize: '12px',
              outline: 'none'
            }}
          />
          {layerSearch && (
            <i 
              className="ri-close-line" 
              onClick={() => setLayerSearch('')}
              style={{ 
                position: 'absolute', 
                right: '10px', 
                top: '50%', 
                transform: 'translateY(-50%)',
                color: '#999',
                fontSize: '16px',
                cursor: 'pointer'
              }} 
            />
          )}
        </div>
      </div>

      {/* Properties Panel for Selected Layer */}
      {selectedNode && (
        <div style={{ 
          padding: "12px", 
          borderBottom: "1px solid #3a3a3a",
          backgroundColor: '#2a2a2a'
        }}>
          {/* Opacity Slider */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              marginBottom: 6
            }}>
              <span style={{ fontSize: 11, color: '#9aa0a6' }}>Opacity</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#e8eaed' }}>
                {Math.round((selectedNode.opacity ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round((selectedNode.opacity ?? 1) * 100)}
              onChange={(e) => {
                updateNode(selectedIds[0], { opacity: parseInt(e.target.value) / 100 }, { withHistory: true });
              }}
              style={{
                width: '100%',
                height: '4px',
                borderRadius: '2px',
                outline: 'none',
                background: `linear-gradient(to right, #1a73e8 0%, #1a73e8 ${Math.round((selectedNode.opacity ?? 1) * 100)}%, #3a3a3a ${Math.round((selectedNode.opacity ?? 1) * 100)}%, #3a3a3a 100%)`,
                cursor: 'pointer',
                WebkitAppearance: 'none',
                appearance: 'none'
              }}
            />
          </div>

          {/* Blend Mode Dropdown */}
          <div>
            <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Blend Mode</div>
            <select
              value={selectedNode.blendMode || 'source-over'}
              onChange={(e) => setBlendMode(selectedIds[0], e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px',
                backgroundColor: '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              {Object.entries(BLEND_MODE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          {/* Layer Actions */}
          <div style={{ 
            display: 'flex', 
            gap: 6, 
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px solid #3a3a3a'
          }}>
            <button
              onClick={() => duplicateLayer(selectedIds[0])}
              style={{
                flex: 1,
                padding: '6px',
                backgroundColor: '#3a3a3a',
                border: 'none',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '11px',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => e.target.style.backgroundColor = '#4a4a4a'}
              onMouseLeave={(e) => e.target.style.backgroundColor = '#3a3a3a'}
            >
              Duplicate
            </button>
            <button
              onClick={() => removeNode(selectedIds[0])}
              style={{
                flex: 1,
                padding: '6px',
                backgroundColor: '#3a3a3a',
                border: 'none',
                borderRadius: '4px',
                color: '#ff6b6b',
                fontSize: '11px',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
              onMouseEnter={(e) => e.target.style.backgroundColor = '#4a4a4a'}
              onMouseLeave={(e) => e.target.style.backgroundColor = '#3a3a3a'}
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Layers List */}
      <div style={{ 
        flex: 1, 
        overflowY: "auto", 
        overflowX: "hidden"
      }}>
        {(() => {
          // Filter nodes based on search
          const filteredNodes = layerSearch 
            ? nodes.filter(n => n.name?.toLowerCase().includes(layerSearch.toLowerCase()))
            : nodes;
          
          // Show empty state if no results
          if (filteredNodes.length === 0) {
            return (
              <div style={{ 
                padding: '40px 20px', 
                textAlign: 'center', 
                color: '#666',
                fontSize: '12px'
              }}>
                {layerSearch ? (
                  <>
                    <i className="ri-search-line" style={{ fontSize: '32px', display: 'block', marginBottom: '8px', opacity: 0.3 }} />
                    No layers match "{layerSearch}"
                  </>
                ) : (
                  <>
                    <i className="ri-stack-line" style={{ fontSize: '32px', display: 'block', marginBottom: '8px', opacity: 0.3 }} />
                    No layers yet
                  </>
                )}
              </div>
            );
          }
          
          // Render filtered nodes in reverse order (top layer first)
          return filteredNodes.slice().reverse().map((node) => {
            const active = selectedIds.includes(node.id);
            const isDragging = draggedId === node.id;
            const isDropTarget = dropTargetId === node.id;
            
            // This renderLayerItem function is assumed to be defined elsewhere
            // For the purpose of this change, we'll inline the original JSX structure
            // that was present in the document for a single node.
            // If `renderLayerItem` is a separate function, it should be called here.
            // Assuming the original JSX was meant to be directly inside the map:
            return (
              <div
                key={node.id}
                draggable={!editingId}
                onDragStart={(e) => handleDragStart(e, node.id)}
                onDragOver={(e) => handleDragOver(e, node.id)}
                onDrop={(e) => handleDrop(e, node.id)}
                onDragEnd={() => { setDraggedId(null); setDropTargetId(null); }}
                style={{
                  padding: "8px 12px",
                  borderBottom: "1px solid #2a2a2a",
                  backgroundColor: active ? '#1a73e8' : '#252525',
                  cursor: editingId ? "text" : "grab",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  opacity: isDragging ? 0.5 : 1,
                  borderTop: isDropTarget && dropPosition === 'before' ? '2px solid #1a73e8' : 'none',
                  borderBottomWidth: isDropTarget && dropPosition === 'after' ? '2px' : '1px',
                  borderBottomColor: isDropTarget && dropPosition === 'after' ? '#1a73e8' : '#2a2a2a',
                  transition: 'background 0.15s ease-in-out'
                }}
                onClick={(e) => {
                  if (!editingId) {
                    toggleSelection(node.id, e.shiftKey);
                  }
                }}
              >
                {/* Visibility Toggle */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateNode(node.id, { visible: !node.visible }, { withHistory: true });
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: node.visible === false ? "#666" : (active ? "#fff" : "#9aa0a6"),
                    cursor: "pointer",
                    fontSize: "16px",
                    padding: 0,
                    width: "24px",
                    flexShrink: 0
                  }}
                >
                  {node.visible === false ? "👁️‍🗨️" : "👁️"}
                </button>

                {/* Thumbnail */}
                <div style={{
                  width: '40px',
                  height: '40px',
                  backgroundColor: '#3a3a3a',
                  borderRadius: '4px',
                  border: '1px solid #4a4a4a',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '10px',
                  overflow: 'hidden',
                  color: '#9aa0a6'
                }}>
                  {node.type === 'image' ? '🖼️' : node.type === 'text' ? 'T' : '▭'}
                </div>

                {/* Layer Name */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: '12px',
                    color: active ? '#fff' : '#e8eaed',
                    fontWeight: active ? 600 : 400,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {node.name || node.type}
                  </div>
                  <div style={{
                    fontSize: '10px',
                    color: active ? 'rgba(255,255,255,0.7)' : '#9aa0a6',
                    marginTop: '2px'
                  }}>
                    {BLEND_MODE_LABELS[node.blendMode] || 'Normal'} • {Math.round((node.opacity ?? 1) * 100)}%
                  </div>
                </div>

                {/* Export Layer as PNG */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    exportLayerAsPng(node.id, stageRef, node.name || node.type);
                  }}
                  title="Export layer as PNG"
                  style={{
                    background: "none",
                    border: "none",
                    color: "#666",
                    cursor: "pointer",
                    fontSize: "14px",
                    padding: 0,
                    flexShrink: 0,
                    marginRight: "4px"
                  }}
                >
                  <i className="ri-download-2-line" style={{ fontSize: '14px' }} />
                </button>

                {/* Lock Toggle */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    updateNode(node.id, { locked: !node.locked }, { withHistory: true });
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: node.locked ? "#ffaa00" : "#666",
                    cursor: "pointer",
                    fontSize: "14px",
                    padding: 0,
                    flexShrink: 0
                  }}
                >
                  {node.locked ? "🔒" : "🔓"}
                </button>
              </div>
            );
          });
        })()}
      </div>
    </div>
  );
}
