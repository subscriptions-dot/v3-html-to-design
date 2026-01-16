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

    // Get layer bounds
    const layerLeft = layer.x;
    const layerTop = layer.y;
    const layerRight = layer.x + (layer.width || 100);
    const layerBottom = layer.y + (layer.fontSize || 20);

    // Simple AABB collision detection
    return (
      x >= layerLeft &&
      x <= layerRight &&
      y >= layerTop &&
      y <= layerBottom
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
