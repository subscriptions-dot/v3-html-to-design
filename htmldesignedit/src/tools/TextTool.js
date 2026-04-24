import { measureTextBounds } from "../utils/text/textBounds";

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
      if (!newLayer) {
        return { action: 'failed', reason: 'createTextLayer returned null/undefined' };
      }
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
  findTextLayerAtPoint(x, y, layers, getNodeRect = null) {
    // Search from top to bottom (reverse order)
    const visibleTextLayers = layers
      .filter(l => l.type === 'text' && l.visible !== false && !l.locked)
      .reverse();

    for (const layer of visibleTextLayers) {
      if (this.isPointInLayer(x, y, layer, getNodeRect)) {
        return layer;
      }
    }

    return null;
  }

  getCaretIndexAtPoint(x, y, layer, getNodeRect = null) {
    if (!layer || layer.type !== 'text') return 0;
    const text = String(layer.text || '');
    if (!text.length) return 0;

    const bounds = typeof getNodeRect === 'function'
      ? getNodeRect(layer)
      : (layer.textBounds || measureTextBounds(layer));
    const fontSize = Math.max(1, Number(layer.fontSize || 16));
    const lineHeightPx = Math.max(1, fontSize * Number(layer.lineHeight || 1.2));
    const letterSpacing = Number(layer.letterSpacing || 0) + Number(layer.kerning || 0);
    const lines = text.split('\n');
    const localY = Math.max(0, y - (bounds?.y ?? layer.y ?? 0));
    const lineIndex = Math.max(0, Math.min(lines.length - 1, Math.floor(localY / lineHeightPx)));
    const line = lines[lineIndex] || '';
    const previousLength = lines
      .slice(0, lineIndex)
      .reduce((sum, current) => sum + current.length + 1, 0);

    const measure = (value) => {
      if (typeof document === 'undefined') {
        return value.length * fontSize * 0.6 + Math.max(0, value.length - 1) * letterSpacing;
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext?.('2d');
      if (!ctx) return value.length * fontSize * 0.6;
      const rawStyle = String(layer.fontStyle || '');
      const tokens = [];
      if (rawStyle.includes('italic')) tokens.push('italic');
      if (rawStyle.includes('bold') || Number(layer.fontWeight || 0) >= 700) {
        tokens.push('bold');
      } else if (Number(layer.fontWeight || 0) > 0 && Number(layer.fontWeight || 0) !== 400) {
        tokens.push(String(layer.fontWeight));
      }
      tokens.push(`${fontSize}px`);
      tokens.push(layer.fontFamily || 'Inter');
      ctx.font = tokens.join(' ');
      return ctx.measureText(value).width + Math.max(0, value.length - 1) * letterSpacing;
    };

    const containerWidth = Number(layer.width || layer.w || bounds?.width || 0);
    const lineWidth = measure(line);
    let lineLeft = bounds?.x ?? layer.x ?? 0;
    if (layer.align === 'center') lineLeft += Math.max(0, (containerWidth - lineWidth) / 2);
    if (layer.align === 'right') lineLeft += Math.max(0, containerWidth - lineWidth);

    const localX = x - lineLeft;
    if (localX <= 0) return previousLength;

    for (let i = 0; i < line.length; i += 1) {
      const mid = measure(line.slice(0, i)) + measure(line[i]) / 2;
      if (localX < mid) return previousLength + i;
    }
    return previousLength + line.length;
  }

  /**
   * Check if a point is inside a layer's bounds
   * @param {number} x - Point X coordinate
   * @param {number} y - Point Y coordinate
   * @param {Object} layer - Layer to test
   * @returns {boolean} True if point is inside layer
   */
  isPointInLayer(x, y, layer, getNodeRect = null) {
    if (layer.type !== 'text') return false;

    const liveBounds = typeof getNodeRect === 'function' ? getNodeRect(layer) : null;
    const measuredBounds = liveBounds || layer.textBounds || measureTextBounds(layer);
    if (measuredBounds) {
      const padding = 8;
      return (
        x >= (measuredBounds.x - padding) &&
        x <= (measuredBounds.x + measuredBounds.width + padding) &&
        y >= (measuredBounds.y - padding) &&
        y <= (measuredBounds.y + measuredBounds.height + padding)
      );
    }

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
    
    // CRITICAL: Support both 'width' and 'w' properties
    const layerWidth = layer.width || layer.w || 200;
    
    // CRITICAL: For multi-line text, always use calculated height for hit detection
    // The stored height from import might be wrong (too small)
    let layerHeight = layer.height || layer.h || calculatedHeight;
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
