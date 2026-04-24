import React from 'react';
import { useEditorStore } from '../store/editorStore';

export default function StatusBar() {
    const { page, nodes, selectedIds, activeTool, view, setZoom, isAIProcessing, history, hPtr, undo, redo } = useEditorStore();
    const canUndo = (hPtr || 0) > 0;
    const canRedo = history && (hPtr || 0) < history.length - 1;
    
    const selectedNode = selectedIds.length === 1 
      ? nodes.find(n => n.id === selectedIds[0]) 
      : null;
    
    const selectedCount = selectedIds.length;
    const zoomPercent = Math.round((view?.scale || 1) * 100);
    
    const toolNames = {
      select: 'Move Tool',
      marquee: 'Marquee Select',
      lasso: 'Lasso Select',
      'polygon-select': 'Polygon Select',
      crop: 'Crop Tool',
      eyedropper: 'Eyedropper',
      'clone-stamp': 'Clone Stamp',
      'healing-brush': 'Healing Brush',
      brush: 'Brush',
      eraser: 'Eraser',
      gradient: 'Gradient',
      'paint-bucket': 'Paint Bucket',
      pen: 'Pen Tool',
      text: 'Type Tool',
      rect: 'Rectangle',
      circle: 'Ellipse',
      arrow: 'Arrow',
      polygon: 'Polygon',
      star: 'Star',
      hand: 'Hand Tool',
      zoom: 'Zoom'
    };

    const getHelpText = () => {
      if (isAIProcessing) return 'AI processing... please wait';
      if (selectedCount > 1) return `${selectedCount} layers selected`;
      if (selectedNode) {
        const x = Math.round(selectedNode.x || 0);
        const y = Math.round(selectedNode.y || 0);
        const w = Math.round(selectedNode.w || selectedNode.width || 0);
        const h = Math.round(selectedNode.h || selectedNode.height || 0);
        return `${selectedNode.name || selectedNode.type}  X: ${x}  Y: ${y}  W: ${w}  H: ${h}`;
      }
      const toolHints = {
        select: 'Click to select · Drag to move · Shift+Click for multi-select',
        marquee: 'Drag to create rectangular selection',
        brush: 'Paint on canvas · Adjust size/hardness in toolbar',
        eraser: 'Erase pixels · Adjust size in toolbar',
        text: 'Click to place text · Drag for text box',
        crop: 'Drag to define crop area · Enter to apply',
        eyedropper: 'Click to pick color from canvas',
        gradient: 'Drag to define gradient direction',
        pen: 'Click to add points · Click first point to close path',
        zoom: 'Click to zoom in · Alt+Click to zoom out',
        hand: 'Drag to pan canvas',
      };
      return toolHints[activeTool] || 'Ready';
    };

  return (
    <div className="status-bar" role="status" aria-live="polite">
      <div className="status-group left">
        <span className="status-item" style={{ fontWeight: 500 }}>
          <i className="ri-artboard-line" style={{ marginRight: 4 }} />
          {page.width} × {page.height}
        </span>
        <span className="status-item">
          <i className="ri-stack-line" style={{ marginRight: 4 }} />
          {nodes.length} layers
        </span>
        {selectedNode && (
          <span className="status-item status-item--accent">
            <i className="ri-focus-3-line" style={{ marginRight: 4 }} />
            {selectedNode.name || selectedNode.type || 'Layer'}
          </span>
        )}
        {selectedCount > 1 && (
          <span className="status-item status-item--accent">
            <i className="ri-checkbox-multiple-line" style={{ marginRight: 4 }} />
            {selectedCount} selected
          </span>
        )}
      </div>
      
        <div className="status-group right">
          <div className="status-zoom">
            <i className="ri-zoom-in-line" />
            <input 
              id="status-canvas-zoom"
              name="status_canvas_zoom"
              className="status-zoom-range"
              type="range" 
              min="0.1" 
              max="4" 
              step="0.05" 
              value={view?.scale || 1} 
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              aria-label="Canvas zoom"
            />
            <span 
              className="status-zoom-value"
              onClick={() => setZoom(1)} 
              title="Click to reset to 100%" 
            >
              {zoomPercent}%
            </span>
          </div>

          <button
            onClick={undo}
            disabled={!canUndo}
            title={`Undo (${hPtr}/${Math.max(0, (history?.length || 1) - 1)})`}
            className="status-item"
            style={{ background: 'transparent', border: 'none', cursor: canUndo ? 'pointer' : 'not-allowed', opacity: canUndo ? 1 : 0.35, color: 'inherit' }}
          >
            <i className="ri-arrow-go-back-line" />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            title="Redo"
            className="status-item"
            style={{ background: 'transparent', border: 'none', cursor: canRedo ? 'pointer' : 'not-allowed', opacity: canRedo ? 1 : 0.35, color: 'inherit' }}
          >
            <i className="ri-arrow-go-forward-line" />
          </button>
          <span className="status-item" title="History steps">
            <i className="ri-history-line" style={{ marginRight: 4 }} />
            {(hPtr || 0)}/{Math.max(0, (history?.length || 1) - 1)}
          </span>
          <span className="status-item">
            {toolNames[activeTool] || activeTool}
          </span>
          <span className="status-pill">{getHelpText()}</span>
        </div>
    </div>
  );
}
