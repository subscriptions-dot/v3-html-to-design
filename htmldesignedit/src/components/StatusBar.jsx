import React from 'react';
import { useEditorStore } from '../store/editorStore';

export default function StatusBar() {
    const { page, nodes, selectedIds, activeTool, selectionMask } = useEditorStore();
    
    const selectedNode = selectedIds.length === 1 
      ? nodes.find(n => n.id === selectedIds[0]) 
      : null;
    
    const selectedCount = selectedIds.length;
    
    const toolNames = {
      select: 'Move Tool',
      marquee: 'Marquee Select',
      lasso: 'Lasso Select',
      'magic-wand': 'Magic Wand',
      'quick-select': 'Quick Selection',
      crop: 'Crop Tool',
      eyedropper: 'Eyedropper',
      'clone-stamp': 'Clone Stamp',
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
      if (activeTool === 'magic-wand') return 'Click on colors to select. Use Ctrl+D to deselect.';
      if (activeTool === 'quick-select') return 'Paint over areas to select. Use Ctrl+D to deselect.';
      if (selectionMask) return 'Selection active. Use Ctrl+D to deselect.';
      return 'Ready';
    };

  return (
    <div className="status-bar" style={{ height: '24px', minHeight: '24px' }}>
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
          <span className="status-item" style={{ color: '#8ab4f8' }}>
            <i className="ri-focus-3-line" style={{ marginRight: 4 }} />
            {selectedNode.name || selectedNode.type || 'Layer'}
          </span>
        )}
        {selectedCount > 1 && (
          <span className="status-item" style={{ color: '#8ab4f8' }}>
            <i className="ri-checkbox-multiple-line" style={{ marginRight: 4 }} />
            {selectedCount} selected
          </span>
        )}
      </div>
      
        <div className="status-group right">
          <span className="status-item">
            {toolNames[activeTool] || activeTool}
          </span>
          <span className="status-pill">{getHelpText()}</span>
        </div>
    </div>
  );
}
