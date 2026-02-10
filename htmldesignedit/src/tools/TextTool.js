/**
 * TextTool - Handles text layer creation and selection
 * Based on PhotoDemon's text tool architecture
 */

export class TextTool {
  constructor() {
    this.isDragging = false;
    this.settings = {
      autoSelect: true, // Click selects/creates text layers
    };
  }

  /**
   * Handle mouse down on canvas with text tool active
   * @param {number} x - Mouse X position in canvas coordinates
   * @param {number} y - Mouse Y position in canvas coordinates
   * @param {Array} layers - All layers in the document
   * @param {Function} createTextLayer - Callback to create new text layer
   * @param {Function} selectLayer - Callback to select a layer
   * @returns {Object} Result indicating what happened
   */
  handleMouseDown(x, y, layers, createTextLayer, selectLayer) {
    // Check if click is on an existing text layer
    const clickedTextLayer = this.findTextLayerAtPoint(x, y, layers);

    if (clickedTextLayer) {
      // User clicked on existing text layer - select it
      selectLayer(clickedTextLayer.id);
      return {
        action: 'selected',
        layerId: clickedTextLayer.id
      };
    } else {
      // User clicked on empty space - create new text layer
      const newLayer = createTextLayer(x, y);
      return {
        action: 'created',
        layerId: newLayer.id
      };
    }
  }

  /**
   * Find a text layer at the given point
   * @param {number} x - Point X coordinate
   * @param {number} y - Point Y coordinate
   * @param {Array} layers - All layers to search
   * @returns {Object|null} The text layer at this point, or null
   */
  findTextLayerAtPoint(x, y, layers) {
    // Search from top to bottom (reverse order)
    const visibleTextLayers = layers
      .filter(l => l.type === 'text' && l.visible && !l.locked)
      .reverse();

    for (const layer of visibleTextLayers) {
      if (this.isPointInLayer(x, y, layer)) {
        return layer;
      }
    }

    return null;
  }

  /**
   * Check if a point is inside a layer's bounds
   * @param {number} x - Point X coordinate
   * @param {number} y - Point Y coordinate
   * @param {Object} layer - Layer to test
   * @returns {boolean} True if point is inside layer
   */
  isPointInLayer(x, y, layer) {
    if (layer.type !== 'text') return false;

    // Get layer bounds with better calculation
    const layerX = layer.x || 0;
    const layerY = layer.y || 0;
    
    // Calculate bounds with padding for better clickability
    const fontSize = layer.fontSize || 16;
    const lineHeight = layer.lineHeight || 1.2;
    const text = layer.text || '';
    
    // Count actual number of lines
    const lineCount = text.split('\n').length;
    
    // Calculate height based on line count
    const calculatedHeight = fontSize * lineHeight * lineCount;
    
    const layerWidth = layer.width || 200;
    
    // CRITICAL: For multi-line text, always use calculated height for hit detection
    // The stored height from import might be wrong (too small)
    let layerHeight = layer.height || calculatedHeight;
    if (lineCount > 1) {
      layerHeight = Math.max(layerHeight, calculatedHeight);
    }
    
    const padding = 8; // Clickability padding
    
    // Handle rotation if present
    if (layer.rotation && layer.rotation !== 0) {
      const centerX = layerX + layerWidth / 2;
      const centerY = layerY + layerHeight / 2;
      const dx = x - centerX;
      const dy = y - centerY;
      
      // Rotate point back to unrotated coordinate space
      const angle = -layer.rotation * Math.PI / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const localX = dx * cos - dy * sin + centerX;
      const localY = dx * sin + dy * cos + centerY;
      
      return localX >= (layerX - padding) && 
             localX <= (layerX + layerWidth + padding) &&
             localY >= (layerY - padding) && 
             localY <= (layerY + layerHeight + padding);
    }

    // Simple AABB collision detection with padding
    return (
      x >= (layerX - padding) &&
      x <= (layerX + layerWidth + padding) &&
      y >= (layerY - padding) &&
      y <= (layerY + layerHeight + padding)
    );
  }

  /**
   * Reset tool state
   */
  reset() {
    this.isDragging = false;
  }
}

export default TextTool;
