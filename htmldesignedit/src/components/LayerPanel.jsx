import React, { useState, useEffect, useMemo } from "react";
import Konva from "konva";
import { useEditorStore } from "../store/editorStore";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";
import { ADJUSTMENT_TYPES } from "../utils/canvas/adjustmentLayers";
import "./LayerPanel.css";


const BLEND_MODES = [
  'Normal', 'Multiply', 'Screen', 'Overlay', 'Darken', 'Lighten', 
  'Color Dodge', 'Color Burn', 'Hard Light', 'Soft Light', 
  'Difference', 'Exclusion', 'Hue', 'Saturation', 'Color', 'Luminosity'
];

const LABEL_COLORS = ['#ff4d4d','#ff9f4d','#ffdf4d','#4dff4d','#4d9fff','#9f4dff','#ff4dbf','#888888'];

const FooterActionButton = ({ title, className = "", style, onClick, children }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button className={className} style={style} onClick={onClick}>
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent side="top">{title}</TooltipContent>
  </Tooltip>
);

// Export single layer as PNG
const exportLayerAsPng = (nodeId, stageRef, nodeName = 'layer') => {
  if (!stageRef?.current) return;
  const stage = stageRef.current;
  const konvaNode = stage.findOne(`#node-${nodeId}`);
  if (!konvaNode) return;
  
  try {
    const nodeX = konvaNode.x() || 0;
    const nodeY = konvaNode.y() || 0;
    const clonedNode = konvaNode.clone();
    const cloneRect = clonedNode.getClientRect({ skipTransform: false, relativeTo: null });
    const width = Math.max(cloneRect.width, 10);
    const height = Math.max(cloneRect.height, 10);
    
    const tempContainer = document.createElement('div');
    const tempStage = new Konva.Stage({ container: tempContainer, width: Math.ceil(width) + 20, height: Math.ceil(height) + 20 });
    const tempLayer = new Konva.Layer();
    tempStage.add(tempLayer);
    
    clonedNode.x(10 - cloneRect.x + nodeX);
    clonedNode.y(10 - cloneRect.y + nodeY);
    tempLayer.add(clonedNode);
    tempLayer.draw();
    
    const dataURL = tempStage.toDataURL({ mimeType: 'image/png', quality: 1, pixelRatio: 2 });
    tempStage.destroy();
    
    const link = document.createElement('a');
    link.download = `${(nodeName || 'layer').replace(/\s+/g, '_')}.png`;
    link.href = dataURL;
    link.click();
  } catch (error) {
    console.error('Export failed:', error);
  }
};

/**
 * Builds a flat list from parentId relationships for the UI, with depth.
 */
function buildRenderList(nodes, parentId = null, depth = 0, parentVisible = true) {
  const out = [];
  const children = nodes.filter(n => {
    if (parentId === null) return !n.parentId;
    return n.parentId === parentId;
  });
  
  // Sort children by their original order in nodes array (bottom of array is top of stack in Konva, 
  // but we usually want top of array to be top of list.)
  // Let's stick to the store order for now.
  for (const node of children) {
    const isVisible = parentVisible && (node.visible !== false);
    out.push({ ...node, depth, parentVisible: parentVisible });
    
    if (node.type === 'group' && node.expanded !== false) {
      out.push(...buildRenderList(nodes, node.id, depth + 1, isVisible));
    }
  }
  return out;
}

export default function LayerPanel({ stageRef }) {
  // P-08: Use individual selectors instead of full store subscription
  const nodes              = useEditorStore((s) => s.nodes);
  const selectedIds        = useEditorStore((s) => s.selectedIds);
  const activeMaskLayerId  = useEditorStore((s) => s.activeMaskLayerId);
  const updateNode         = useEditorStore((s) => s.updateNode);
  const reorderNodes       = useEditorStore((s) => s.reorderNodes);
  const toggleSelection    = useEditorStore((s) => s.toggleSelection);
  const createGroup        = useEditorStore((s) => s.createGroup);
  const removeNodes        = useEditorStore((s) => s.removeNodes);
  const addNodes           = useEditorStore((s) => s.addNodes);
  const setSelected        = useEditorStore((s) => s.setSelected);
  const setBlendMode       = useEditorStore((s) => s.setBlendMode);
  const addLayerMask       = useEditorStore((s) => s.addLayerMask);
  const toggleLayerMaskEnabled = useEditorStore((s) => s.toggleLayerMaskEnabled);
  const addTextLayer       = useEditorStore((s) => s.addTextLayer);
  const addShapeLayer      = useEditorStore((s) => s.addShapeLayer);
  const duplicateLayer     = useEditorStore((s) => s.duplicateLayer);
  const toggleClippingMask = useEditorStore((s) => s.toggleClippingMask);
  const setActiveMaskLayerId = useEditorStore((s) => s.setActiveMaskLayerId);
  const addAdjustmentLayer = useEditorStore((s) => s.addAdjustmentLayer);
  const applyPathOperation = useEditorStore((s) => s.applyPathOperation);
  const convertToSmartObject = useEditorStore((s) => s.convertToSmartObject);
  const resetSmartObject = useEditorStore((s) => s.resetSmartObject);


  // UI State
  const [activeTab, setActiveTab] = useState("Layers");
  const [showAdjustMenu, setShowAdjustMenu] = useState(false);
  const [showPathOps, setShowPathOps] = useState(false);
  const [search, setSearch] = useState("");
  const [draggedId, setDraggedId] = useState(null);
  const [dropTargetId, setDropTargetId] = useState(null);
  const [dropPosition, setDropPosition] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [renameId, setRenameId] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  // Close context menu on global click
  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  // --- Search Filtering ---
  const flatNodes = useMemo(() => {
    // Reverse nodes here so the topmost layer in Konva array (end of array) is at the top of the list
    const list = buildRenderList([...nodes].reverse(), null);
    if (!search.trim()) return list;
    const term = search.toLowerCase();
    return list.filter(n => 
      (n.name || n.type).toLowerCase().includes(term) || 
      n.id.toLowerCase().includes(term)
    );
  }, [nodes, search]);

  // --- Handlers ---
  const handleRename = (id, name) => {
    setRenameId(id);
    setRenameValue(name || '');
  };

  const saveRename = () => {
    if (renameId && renameValue.trim()) {
      updateNode(renameId, { name: renameValue.trim() });
    }
    setRenameId(null);
    setRenameValue("");
  };

  const handleDragStart = (e, id) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, id) => {
    e.preventDefault();
    if (draggedId === id) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseY = e.clientY - rect.top;
    setDropPosition(mouseY < rect.height / 2 ? 'before' : 'after');
    setDropTargetId(id);
  };

  const handleDrop = (e, id) => {
    e.preventDefault();
    if (!draggedId || draggedId === id) return;
    const draggedIdx = nodes.findIndex(n => n.id === draggedId);
    let targetIdx = nodes.findIndex(n => n.id === id);
    if (dropPosition === 'after') targetIdx += 1;
    reorderNodes(draggedIdx, targetIdx);
    setDraggedId(null);
    setDropTargetId(null);
  };

  const handleContextMenu = (e, node) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  };

  const renderLayerRow = (node) => {
    const active = selectedIds.includes(node.id);
    const isDragging = draggedId === node.id;
    const isDropTarget = dropTargetId === node.id;
    const dimmed = node.parentVisible === false;

    return (
      <div
        key={node.id}
        draggable
        onDragStart={(e) => handleDragStart(e, node.id)}
        onDragOver={(e) => handleDragOver(e, node.id)}
        onDrop={(e) => handleDrop(e, node.id)}
        onDragEnd={() => { setDraggedId(null); setDropTargetId(null); }}
        onContextMenu={(e) => handleContextMenu(e, node)}
        className={`lp-item-pro ${active ? 'active' : ''} ${dimmed ? 'dimmed' : ''}`}
        style={{ 
          paddingLeft: 8 + node.depth * 18,
          opacity: isDragging ? 0.3 : (node.visible === false ? 0.5 : 1),
          borderTop: isDropTarget && dropPosition === 'before' ? '2px solid #3b82f6' : 'none',
          borderBottom: isDropTarget && dropPosition === 'after' ? '2px solid #3b82f6' : 'none'
        }}
        onClick={(e) => toggleSelection(node.id, e.shiftKey)}
      >
        <div className="lp-expander" onClick={(e) => {
           e.stopPropagation();
           if (node.type === 'group') {
              updateNode(node.id, { expanded: node.expanded !== false ? false : true });
           }
        }}>
           {node.type === 'group' ? (
             <i className={node.expanded !== false ? "ri-arrow-down-s-fill" : "ri-arrow-right-s-fill"} />
           ) : null}
        </div>

        <div className="lp-visibility-pro" onClick={(e) => {
          e.stopPropagation();
          updateNode(node.id, { visible: !(node.visible !== false) }, { withHistory: true });
        }}>
          <i className={node.visible !== false ? "ri-eye-line" : "ri-eye-off-line"} style={{ fontSize: 13 }} />
        </div>

        <div className="lp-thumb-pro" style={{ borderColor: node.labelColor || '#333' }}>
          {node.type === 'image' && (node.src || node.imageSrc) ? (
            <img src={node.src || node.imageSrc} alt="" />
          ) : node.type === 'text' ? (
            <div className="lp-type-icon-pro" style={{ background: node.fill || '#333', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: 9, fontWeight: 700, color: '#fff', fontFamily: node.fontFamily || 'sans-serif', textShadow: '0 1px 2px rgba(0,0,0,0.8)', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 2px' }}>
                {(node.text || 'T').slice(0, 4)}
              </span>
            </div>
          ) : node.type === 'rect' ? (
            <div className="lp-type-icon-pro" style={{ background: node.fill || '#555', borderRadius: node.radius ? 3 : 0, border: node.stroke ? `1px solid ${node.stroke}` : 'none' }} />
          ) : node.type === 'circle' ? (
            <div className="lp-type-icon-pro" style={{ background: node.fill || '#555', borderRadius: '50%', border: node.stroke ? `1px solid ${node.stroke}` : 'none' }} />
          ) : node.type === 'star' || node.type === 'polygon' ? (
            <div className="lp-type-icon-pro" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className={node.type === 'star' ? 'ri-star-fill' : 'ri-hexagon-fill'} style={{ fontSize: 14, color: node.fill || '#aaa' }} />
            </div>
          ) : node.type === 'line' || node.type === 'arrow' ? (
            <div className="lp-type-icon-pro" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className={node.type === 'arrow' ? 'ri-arrow-right-line' : 'ri-subtract-line'} style={{ fontSize: 14, color: node.stroke || '#aaa' }} />
            </div>
          ) : node.type === 'group' ? (
            <div className="lp-type-icon-pro" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="ri-folder-3-line" style={{ fontSize: 13, color: '#dcb67a' }} />
            </div>
          ) : (
            <div className="lp-type-icon-pro">
              <i className="ri-shape-2-line" style={{ fontSize: 13 }} />
            </div>
          )}
          {node.layerMask && (
             <div 
               onClick={(e) => {
                 e.stopPropagation();
                 if (e.altKey) {
                   // Alt+Click: Open mask editor to view mask
                   setActiveMaskLayerId(node.id);
                 } else if (e.shiftKey) {
                   // Shift+Click: Toggle mask enable/disable
                   toggleLayerMaskEnabled(node.id);
                 } else {
                   // Normal click: Open mask editor
                   setActiveMaskLayerId(node.id);
                 }
               }}
               style={{ 
                 position: 'absolute', 
                 right: 0, 
                 bottom: 0, 
                 width: 12, 
                 height: 12, 
                 background: '#000', 
                 border: activeMaskLayerId === node.id ? '2px solid #fff' : '1px solid #444',
                 borderRadius: 2, 
                 overflow: 'hidden',
                 cursor: 'pointer',
                 opacity: node.layerMask?.enabled === false ? 0.4 : 1
               }}
               title="Click: Edit | Alt+Click: View | Shift+Click: Toggle"
             >
                <img src={node.layerMask.src || node.layerMask} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                {node.layerMask?.enabled === false && (
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <i className="ri-close-line" style={{ fontSize: 8, color: '#f00' }} />
                  </div>
                )}
             </div>
          )}
        </div>

        <div className="lp-name-pro" onDoubleClick={() => handleRename(node.id, node.name || node.type)}>
          {node.name || (node.type.charAt(0).toUpperCase() + node.type.slice(1))}
        </div>

        <div className="lp-badge-stack">
           {node.layerMask && <span className="lp-badge lp-badge-mask">Mask</span> || null}
           {node.type === 'group' && <span className="lp-badge lp-badge-group">Group</span> || null}
           {node.clippingMask && <i className="ri-scissors-cut-line" style={{ fontSize: 10, color: '#3b82f6' }} /> || null}
        </div>
        
        <div className="lp-lock-pro" style={{ opacity: node.locked ? 1 : 0 }} onClick={(e) => {
          e.stopPropagation();
          updateNode(node.id, { locked: !node.locked }, { withHistory: true });
        }}>
          <i className="ri-lock-fill" style={{ fontSize: 11, color: '#ffaa00' }} />
        </div>
      </div>
    );
  };

  return (
    <div className="premium-layer-panel">
      {/* Header with Tabs & Navigation */}
      <div className="lp-header-pro">
        <div className="lp-header-top">
           <div className="lp-title-stack">
              <i className="ri-stack-line" style={{ color: '#3b82f6', fontSize: 14 }} />
              <span style={{ fontWeight: 700, letterSpacing: '0.02em', fontSize: 12 }}>LAYOUT LAYERS</span>
           </div>
           <div className="lp-badge">PRO</div>
        </div>

        <div className="lp-tabs-minimal">
           {['Layers', 'Channels', 'Paths'].map(t => (
             <button key={t} className={`lp-tab-btn ${activeTab === t ? 'active' : ''}`} onClick={() => setActiveTab(t)}>{t}</button>
           ))}
        </div>

        <div className="lp-filter-pro">
           <i className="ri-search-line" />
           <input className="lp-filter-input" placeholder="Find layer..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>

        {/* Global Layer Controls */}
        <div className="lp-compact-controls">
           <div className="lp-control-box">
              <label>Blend Mode</label>
              <select value={selectedNode?.blendMode || 'Normal'} onChange={(e) => selectedNode && setBlendMode(selectedNode.id, e.target.value)}>
                 {BLEND_MODES.map(m => <option key={m} value={m.toLowerCase().replace(' ', '-')}>{m}</option>)}
              </select>
           </div>
           <div className="lp-control-box">
              <label>Opacity</label>
              <input type="number" min="0" max="100" value={Math.round((selectedNode?.opacity ?? 1) * 100)} onChange={(e) => selectedNode && updateNode(selectedNode.id, { opacity: parseFloat(e.target.value) / 100 })} />
           </div>
        </div>

        <div className="lp-control-box lp-fill-bar">
           <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
             <label style={{ margin: 0 }}>Fill Opacity</label>
             <span style={{ fontSize: 9, color: '#888' }}>{Math.round((selectedNode?.fillOpacity ?? 1) * 100)}%</span>
           </div>
           <input type="range" min="0" max="100" value={(selectedNode?.fillOpacity ?? 1) * 100} onChange={(e) => selectedNode && updateNode(selectedNode.id, { fillOpacity: parseFloat(e.target.value) / 100 })} />
        </div>
      </div>

      {/* Action Bar */}
      <div className="lp-action-bar-pro" style={{ position: 'relative' }}>
         <button className="lp-action-btn-small" onClick={() => addShapeLayer('rect')}><i className="ri-add-box-line" /> Layer</button>
         <button className="lp-action-btn-small" onClick={() => createGroup(selectedIds)}><i className="ri-folder-add-line" /> Group</button>
         <button className="lp-action-btn-small" onClick={() => addTextLayer()}><i className="ri-paragraph" /> Text</button>
         <button className="lp-action-btn-small" style={{ borderColor: '#00bcd444' }} onClick={() => selectedNode && addLayerMask(selectedNode.id)}><i className="ri-contrast-drop-line" style={{ color: '#00bcd4' }} /> Mask</button>
         <button
           className="lp-action-btn-small"
           style={{ borderColor: '#a855f744' }}
           onClick={(e) => { e.stopPropagation(); setShowAdjustMenu(v => !v); }}
           title="Add Adjustment Layer (non-destructive)"
         >
           <i className="ri-equalizer-line" style={{ color: '#a855f7' }} /> Adjust
         </button>
         {selectedIds.length >= 2 && (
           <button
             className="lp-action-btn-small"
             style={{ borderColor: '#22c55e44' }}
             onClick={(e) => { e.stopPropagation(); setShowPathOps(v => !v); }}
             title="Boolean path operations"
           >
             <i className="ri-shape-line" style={{ color: '#22c55e' }} /> Shape Ops
           </button>
         )}
         {showPathOps && selectedIds.length >= 2 && (
           <div
             onClick={(e) => e.stopPropagation()}
             style={{
               position: 'absolute', top: '100%', right: 4, marginTop: 4, zIndex: 999,
               background: '#1a2535', border: '1px solid #2f3f55', borderRadius: 6,
               boxShadow: '0 6px 24px rgba(0,0,0,0.5)', width: 180, padding: 4,
             }}
           >
             <div style={{ fontSize: 9, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, padding: '4px 8px' }}>
               Path Operations
             </div>
             {[
               { op: 'union',     label: 'Union (add)',      icon: 'ri-add-circle-line' },
               { op: 'subtract',  label: 'Subtract (front)', icon: 'ri-subtract-line' },
               { op: 'intersect', label: 'Intersect',        icon: 'ri-focus-3-line' },
               { op: 'exclude',   label: 'Exclude (XOR)',    icon: 'ri-close-circle-line' },
             ].map(p => (
               <button
                 key={p.op}
                 onClick={async () => {
                   const ok = await applyPathOperation(p.op, stageRef?.current);
                   setShowPathOps(false);
                   if (!ok && typeof window !== 'undefined') {
                     // Surface a toast-friendly message if possible
                     try {
                       const { showToast } = await import('./toastService');
                       showToast(`Could not apply ${p.op} — check selected shapes`, 'warning', 2500);
                     } catch { /* toast unavailable */ }

                   }
                 }}
                 style={{
                   display: 'flex', alignItems: 'center', gap: 8,
                   width: '100%', padding: '6px 8px', border: 'none',
                   background: 'transparent', color: '#e8edf5',
                   fontSize: 11, textAlign: 'left', cursor: 'pointer',
                   borderRadius: 4,
                 }}
                 onMouseEnter={(e) => (e.currentTarget.style.background = '#2a3a50')}
                 onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
               >
                 <i className={p.icon} style={{ color: '#22c55e', fontSize: 13 }} />
                 {p.label}
               </button>
             ))}
           </div>
         )}
         {showAdjustMenu && (
           <div
             onClick={(e) => e.stopPropagation()}
             style={{
               position: 'absolute', top: '100%', right: 4, marginTop: 4, zIndex: 999,
               background: '#1a2535', border: '1px solid #2f3f55', borderRadius: 6,
               boxShadow: '0 6px 24px rgba(0,0,0,0.5)', width: 180, padding: 4,
             }}
           >
             <div style={{ fontSize: 9, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, padding: '4px 8px' }}>
               Adjustment Layers
             </div>
             {ADJUSTMENT_TYPES.map(adj => (
               <button
                 key={adj.id}
                 onClick={() => { addAdjustmentLayer(adj.id); setShowAdjustMenu(false); }}
                 style={{
                   display: 'flex', alignItems: 'center', gap: 8,
                   width: '100%', padding: '6px 8px', border: 'none',
                   background: 'transparent', color: '#e8edf5',
                   fontSize: 11, textAlign: 'left', cursor: 'pointer',
                   borderRadius: 4,
                 }}
                 onMouseEnter={(e) => (e.currentTarget.style.background = '#2a3a50')}
                 onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
               >
                 <i className={adj.icon} style={{ color: '#a855f7', fontSize: 13 }} />
                 {adj.label}
               </button>
             ))}
           </div>
         )}
      </div>

      {/* Main List */}
      <div className="lp-list-pro custom-scrollbar">
        {activeTab === 'Layers' ? (
           flatNodes.length > 0 ? (
             flatNodes.map(node => renderLayerRow(node))
           ) : (
             <div style={{ textAlign: 'center', padding: '40px 20px', color: '#555', fontSize: 10 }}>No layers found</div>
           )
        ) : (
           <div style={{ textAlign: 'center', padding: '40px 20px', color: '#555', fontSize: 10 }}>{activeTab} panel placeholder</div>
        )}
      </div>

      {/* Footer Dock */}
      <TooltipProvider delayDuration={250}>
        <div className="lp-footer-pro">
          <FooterActionButton title="New Rect" className="lp-footer-btn-pro" onClick={() => addShapeLayer('rect')}>
            <i className="ri-add-line" />
          </FooterActionButton>
          <FooterActionButton title="New Group" className="lp-footer-btn-pro" onClick={() => createGroup(selectedIds)}>
            <i className="ri-folder-3-line" />
          </FooterActionButton>
          <FooterActionButton title="Duplicate" className="lp-footer-btn-pro" onClick={() => selectedNode && duplicateLayer(selectedNode.id)}>
            <i className="ri-file-copy-line" />
          </FooterActionButton>
          <FooterActionButton title="Add Mask" className="lp-footer-btn-pro" style={{ color: '#00bcd4' }} onClick={() => selectedNode && addLayerMask(selectedNode.id)}>
            <i className="ri-scan-line" />
          </FooterActionButton>
          <FooterActionButton title="Delete Selection" className="lp-footer-btn-pro danger" onClick={() => removeNodes(selectedIds)}>
            <i className="ri-delete-bin-line" />
          </FooterActionButton>
        </div>
      </TooltipProvider>

      {/* Inline Rename Modal */}
      {renameId && (
        <div className="lp-rename-overlay">
           <div className="lp-rename-card">
              <div style={{ fontWeight: 700, fontSize: 12 }}>RENAME LAYER</div>
              <input value={renameValue} onChange={e => setRenameValue(e.target.value)} autoFocus onKeyDown={e => e.key === 'Enter' && saveRename()} />
              <div className="lp-rename-actions">
                 <button className="lp-btn-minimal lp-btn-cancel" onClick={() => setRenameId(null)}>Cancel</button>
                 <button className="lp-btn-minimal lp-btn-save" onClick={saveRename}>Save</button>
              </div>
           </div>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <div className="lp-context-menu" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={e => e.stopPropagation()}>
          <div className="lp-menu-item" onClick={() => { toggleClippingMask(contextMenu.node.id); setContextMenu(null); }}>
             <i className="ri-scissors-cut-line" /> {contextMenu.node.clippingMask ? 'Release' : 'Create'} Clipping Mask
          </div>
          <div className="lp-menu-divider" />
          <div className="lp-menu-item" onClick={() => { updateNode(contextMenu.node.id, { locked: !contextMenu.node.locked }); setContextMenu(null); }}>
             <i className={contextMenu.node.locked ? "ri-lock-unlock-line" : "ri-lock-line"} /> {contextMenu.node.locked ? 'Unlock Layer' : 'Lock Layer'}
          </div>
          <div className="lp-menu-divider" />
          <div className="lp-menu-label">Label Color</div>
          <div className="lp-color-grid">
             {LABEL_COLORS.map(c => (
               <div key={c} className="lp-color-dot" style={{ background: c }} onClick={() => { updateNode(contextMenu.node.id, { labelColor: c }); setContextMenu(null); }} />
             ))}
             <div className="lp-color-dot" style={{ border: '1px solid #444' }} onClick={() => { updateNode(contextMenu.node.id, { labelColor: null }); setContextMenu(null); }} />
          </div>
          <div className="lp-menu-divider" />
          <div className="lp-menu-item" onClick={() => { duplicateLayer(contextMenu.node.id); setContextMenu(null); }}>
             <i className="ri-file-copy-line" /> Duplicate Layer
          </div>
          <div className="lp-menu-item" onClick={() => { exportLayerAsPng(contextMenu.node.id, stageRef, contextMenu.node.name); setContextMenu(null); }}>
             <i className="ri-download-2-line" /> Export as PNG
          </div>
          <div className="lp-menu-divider" />
          {!contextMenu.node.smartObject ? (
            <div className="lp-menu-item" onClick={async () => {
              await convertToSmartObject([contextMenu.node.id], stageRef?.current);
              setContextMenu(null);
            }}>
              <i className="ri-inbox-archive-line" style={{ color: '#3b82f6' }} /> Convert to Smart Object
            </div>
          ) : (
            <div className="lp-menu-item" onClick={() => {
              resetSmartObject(contextMenu.node.id);
              setContextMenu(null);
            }}>
              <i className="ri-restart-line" style={{ color: '#3b82f6' }} /> Reset Smart Object
            </div>
          )}

          {contextMenu.node.layerMask && (
            <>
              <div className="lp-menu-divider" />
              <div className="lp-menu-item" onClick={() => { 
                setActiveMaskLayerId(contextMenu.node.id); 
                setContextMenu(null); 
              }}>
                <i className="ri-edit-line" /> Edit Mask
              </div>
              <div className="lp-menu-item" onClick={() => { 
                toggleLayerMaskEnabled(contextMenu.node.id); 
                setContextMenu(null); 
              }}>
                <i className={contextMenu.node.layerMask?.enabled === false ? "ri-eye-line" : "ri-eye-off-line"} /> {contextMenu.node.layerMask?.enabled === false ? 'Enable' : 'Disable'} Mask
              </div>
            </>
          )}
          <div className="lp-menu-divider" />
          <div className="lp-menu-item danger" onClick={() => { removeNodes([contextMenu.node.id]); setContextMenu(null); }}>
             <i className="ri-delete-bin-7-line" /> Delete Layer
          </div>
        </div>
      )}
    </div>
  );
}
