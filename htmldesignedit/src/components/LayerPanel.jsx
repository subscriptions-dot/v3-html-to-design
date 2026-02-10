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
    const nodeX = konvaNode.x() || 0;
    const nodeY = konvaNode.y() || 0;
    
    const clonedNode = konvaNode.clone();
    const cloneRect = clonedNode.getClientRect({ skipTransform: false, relativeTo: null });
    const width = Math.max(cloneRect.width, 10);
    const height = Math.max(cloneRect.height, 10);
    
    const tempContainer = document.createElement('div');
    tempContainer.style.position = 'absolute';
    tempContainer.style.left = '-9999px';
    tempContainer.style.top = '-9999px';
    document.body.appendChild(tempContainer);
    
    const tempStage = new Konva.Stage({
      container: tempContainer,
      width: Math.ceil(width) + 20,
      height: Math.ceil(height) + 20
    });
    
    const tempLayer = new Konva.Layer();
    tempStage.add(tempLayer);
    
    clonedNode.x(10 - cloneRect.x + nodeX);
    clonedNode.y(10 - cloneRect.y + nodeY);
    
    tempLayer.add(clonedNode);
    tempLayer.draw();
    
    const dataURL = tempStage.toDataURL({
      mimeType: 'image/png',
      quality: 1,
      pixelRatio: 2
    });
    
    tempStage.destroy();
    document.body.removeChild(tempContainer);
    
    const safeName = (nodeName || 'layer').replace(/[^a-zA-Z0-9-_]/g, '_');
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
    toggleSelection, 
    updateNode, 
    removeNode, 
    setBlendMode,
    duplicateLayer,
    reorderNodes,
    createClippingMask,
    releaseClippingMask,
    toggleClippingMask
  } = useEditorStore();
  
  const [editingId, setEditingId] = useState(null);
  const [draggedId, setDraggedId] = useState(null);
  const [dropTargetId, setDropTargetId] = useState(null);
  const [layerSearch, setLayerSearch] = useState('');
  const [dropPosition, setDropPosition] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);

  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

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

  const handleContextMenu = (e, node) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      node
    });
  };

  const handleDividerClick = (e, node) => {
    if (e.altKey) {
      e.stopPropagation();
      toggleClippingMask(node.id);
    }
  };

  useEffect(() => {
    const closeContextMenu = () => setContextMenu(null);
    window.addEventListener('click', closeContextMenu);
    return () => window.removeEventListener('click', closeContextMenu);
  }, []);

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
        <div style={{ fontWeight: 600, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase", color: "#9aa0a6" }}>
          LAYERS
        </div>
        <span style={{ backgroundColor: '#3a3a3a', padding: '2px 8px', borderRadius: '10px', fontSize: '10px', color: '#9aa0a6' }}>
          {nodes.length}
        </span>
      </div>
      
      {/* Properties Panel (Minimized) */}
      {selectedNode && (
        <div style={{ padding: "12px", borderBottom: "1px solid #3a3a3a", backgroundColor: '#2a2a2a' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 11, color: '#9aa0a6' }}>Opacity</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#e8eaed' }}>{Math.round((selectedNode.opacity ?? 1) * 100)}%</span>
          </div>
          <input
            type="range" min="0" max="100"
            value={Math.round((selectedNode.opacity ?? 1) * 100)}
            onChange={(e) => updateNode(selectedIds[0], { opacity: parseInt(e.target.value) / 100 }, { withHistory: true })}
            style={{ width: '100%', height: '4px', marginBottom: 12 }}
          />
          <select
            value={selectedNode.blendMode || 'source-over'}
            onChange={(e) => setBlendMode(selectedIds[0], e.target.value)}
            style={{ width: '100%', padding: '4px', backgroundColor: '#3a3a3a', color: '#fff', fontSize: '11px', border: '1px solid #444' }}
          >
            {Object.entries(BLEND_MODE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      )}

      {/* Layers List */}
      <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: '4px 0' }}>
        {(() => {
          const rootNodes = nodes.filter(n => !n.parentId);
          if (nodes.length === 0) return <div style={{ padding: '40px', textAlign: 'center', color: '#666', fontSize: '12px' }}>No layers yet</div>;

          const renderItem = (node, depth = 0, index = 0) => {
            const children = nodes.filter(n => n.parentId === node.id);
            const isExpanded = node.expanded !== false;
            const active = selectedIds.includes(node.id);
            const isDragging = draggedId === node.id;
            const isDropTarget = dropTargetId === node.id;
            const isClipped = node.clippingMask === true;

            return (
              <React.Fragment key={node.id}>
                {/* Divider line for Alt+Click clipping mask */}
                {index > 0 && (
                  <div
                    onClick={(e) => handleDividerClick(e, node)}
                    style={{
                      height: '1px',
                      backgroundColor: isClipped ? '#1a73e8' : '#2a2a2a',
                      cursor: 'pointer',
                      position: 'relative'
                    }}
                    title="Alt+Click to create/release clipping mask"
                  />
                )}
                <div
                  draggable={!editingId}
                  onDragStart={(e) => handleDragStart(e, node.id)}
                  onDragOver={(e) => handleDragOver(e, node.id)}
                  onDrop={(e) => handleDrop(e, node.id)}
                  onDragEnd={() => { setDraggedId(null); setDropTargetId(null); }}
                  onContextMenu={(e) => handleContextMenu(e, node)}
                  style={{
                    padding: `6px 12px 6px ${12 + (depth + (isClipped ? 1 : 0)) * 16}px`,
                    borderBottom: isClipped ? 'none' : "1px solid #2a2a2a",
                    backgroundColor: active ? '#363636' : '#252525',
                    borderLeft: active ? '2px solid #1a73e8' : '2px solid transparent',
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    opacity: isDragging ? 0.5 : 1,
                    borderTop: isDropTarget && dropPosition === 'before' ? '1px solid #1a73e8' : 'none',
                    transition: 'background 0.1s'
                  }}
                  onClick={(e) => toggleSelection(node.id, e.shiftKey)}
                >
                  {/* Clipping mask indicator */}
                  {isClipped && (
                    <i 
                      className="ri-arrow-right-down-line"
                      style={{ color: '#1a73e8', fontSize: '12px', marginRight: '-4px' }}
                      title="Clipping Mask"
                    />
                  )}

                  {node.type === 'group' ? (
                    <i 
                      className={isExpanded ? "ri-arrow-down-s-fill" : "ri-arrow-right-s-fill"}
                      onClick={(e) => {
                        e.stopPropagation();
                        updateNode(node.id, { expanded: !isExpanded });
                      }}
                      style={{ color: '#9aa0a6', cursor: 'pointer', fontSize: '14px', width: '12px' }}
                    />
                  ) : (
                    <div style={{ width: '12px' }} />
                  )}

                  <i 
                    className={node.visible !== false ? "ri-eye-line" : "ri-eye-off-line"}
                    onClick={(e) => {
                        e.stopPropagation();
                        // Toggle visibility: if currently false/hidden, make it true/visible, otherwise hide it
                        const newVisibility = !(node.visible ?? true);
                        updateNode(node.id, { visible: newVisibility }, { withHistory: true });
                    }}
                    style={{ 
                        color: node.visible === false ? '#555' : (active ? '#fff' : '#9aa0a6'),
                        fontSize: '14px',
                        cursor: 'pointer'
                    }}
                  />

                  <i className={
                    node.type === 'group' ? (isExpanded ? "ri-folder-open-fill" : "ri-folder-fill") :
                    node.type === 'text' ? "ri-text" :
                    node.type === 'image' ? "ri-image-line" : "ri-shape-line"
                  } style={{ 
                    color: node.type === 'group' ? '#dcb67a' : (active ? '#fff' : '#9aa0a6'),
                    fontSize: '16px'
                  }} />

                  <span style={{ 
                    flex: 1, 
                    fontSize: '11px', 
                    color: active ? '#fff' : '#e8eaed',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {node.name || (node.type.charAt(0).toUpperCase() + node.type.slice(1))}
                  </span>

                  <i 
                    className={node.locked ? "ri-lock-fill" : "ri-lock-unlock-line"} 
                    onClick={(e) => {
                      e.stopPropagation();
                      updateNode(node.id, { locked: !node.locked }, { withHistory: true });
                    }}
                    style={{ 
                      color: node.locked ? '#ffaa00' : '#444', 
                      fontSize: '14px',
                      cursor: 'pointer',
                      display: node.locked || active ? 'block' : 'none' // Show if locked or on hover/active
                    }} 
                    title={node.locked ? "Unlock Layer" : "Lock Layer"}
                  />
                </div>
                {node.type === 'group' && isExpanded && children.slice().reverse().map((child, idx) => renderItem(child, depth + 1, idx))}
              </React.Fragment>
            );
          };

          return rootNodes.slice().reverse().map((node, idx) => renderItem(node, 0, idx));
        })()}
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            backgroundColor: '#2a2a2a',
            border: '1px solid #444',
            borderRadius: '4px',
            padding: '4px 0',
            zIndex: 10000,
            minWidth: '180px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.5)'
          }}
        >
          {contextMenu.node.clippingMask ? (
            <div
              onClick={() => {
                releaseClippingMask(contextMenu.node.id);
                setContextMenu(null);
              }}
              style={{
                padding: '6px 12px',
                fontSize: '11px',
                color: '#e8eaed',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#363636'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
              <i className="ri-arrow-go-back-line" />
              Release Clipping Mask
            </div>
          ) : (
            <div
              onClick={() => {
                createClippingMask(contextMenu.node.id);
                setContextMenu(null);
              }}
              style={{
                padding: '6px 12px',
                fontSize: '11px',
                color: '#e8eaed',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#363636'}
              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
            >
              <i className="ri-scissors-cut-line" />
              Create Clipping Mask
            </div>
          )}
          
          <div style={{ height: '1px', backgroundColor: '#444', margin: '4px 0' }} />

          <div
            onClick={() => {
              updateNode(contextMenu.node.id, { locked: !contextMenu.node.locked }, { withHistory: true });
              setContextMenu(null);
            }}
            style={{
              padding: '6px 12px',
              fontSize: '11px',
              color: '#e8eaed',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#363636'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <i className={contextMenu.node.locked ? "ri-lock-unlock-line" : "ri-lock-line"} />
            {contextMenu.node.locked ? "Unlock Layer" : "Lock Layer"}
          </div>
          <div style={{ height: '1px', backgroundColor: '#444', margin: '4px 0' }} />
          <div
            onClick={() => {
              duplicateLayer(contextMenu.node.id);
              setContextMenu(null);
            }}
            style={{
              padding: '6px 12px',
              fontSize: '11px',
              color: '#e8eaed',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#363636'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <i className="ri-file-copy-line" />
            Duplicate Layer
          </div>
          <div
            onClick={() => {
              exportLayerAsPng(contextMenu.node.id, stageRef, contextMenu.node.name);
              setContextMenu(null);
            }}
            style={{
              padding: '6px 12px',
              fontSize: '11px',
              color: '#e8eaed',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#363636'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <i className="ri-download-line" />
            Export as PNG
          </div>
          <div style={{ height: '1px', backgroundColor: '#444', margin: '4px 0' }} />
          <div
            onClick={() => {
              removeNode(contextMenu.node.id);
              setContextMenu(null);
            }}
            style={{
              padding: '6px 12px',
              fontSize: '11px',
              color: '#ff6b6b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#363636'}
            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <i className="ri-delete-bin-line" />
            Delete Layer
          </div>
        </div>
      )}
    </div>
  );
}
