export class MoveTool {
  constructor() {
    // Settings (matching Photoshop UI)
    this.autoSelect = true; // Auto-Select checkbox (top toolbar)
    this.autoSelectMode = 'layer'; // 'layer' or 'group' (dropdown in toolbar)
    this.showTransformControls = true; // Show Transform Controls checkbox
    this.snapToGrid = false;
    this.snapToGuides = true;
    this.snapDistance = 8; // pixels
    
    // State
    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.initialPositions = new Map(); // Store initial positions of selected layers
    this.hoveredLayerId = null; // For showing which layer will be selected
  }

  /**
   * Toggle Auto-Select (Photoshop style)
   */
  setAutoSelect(enabled) {
    this.autoSelect = enabled;
  }

  /**
   * Set Auto-Select mode: 'layer' or 'group'
   */
  setAutoSelectMode(mode) {
    if (mode === 'layer' || mode === 'group') {
      this.autoSelectMode = mode;
    }
  }

  /**
   * Toggle Show Transform Controls
   */
  setShowTransformControls(enabled) {
    this.showTransformControls = enabled;
  }

  /**
   * Handle mouse down - auto-select layer under cursor (Photoshop behavior)
   * @param {number} x - Mouse X in canvas coordinates
   * @param {number} y - Mouse Y in canvas coordinates
   * @param {Array} layers - All layers (top to bottom)
   * @param {Array} selectedIds - Currently selected layer IDs
   * @param {Function} selectLayer - Callback to select layer
   * @param {boolean} shiftKey - Is Shift key pressed (for multi-select)
   * @returns {Object} - { shouldSelect: boolean, layerId: string|null, isMultiSelect: boolean }
   */
  handleMouseDown(x, y, layers, selectedIds, selectLayer, shiftKey = false) {
    this.isDragging = false;
    this.dragStartX = x;
    this.dragStartY = y;
    this.initialPositions.clear();

    if (this.autoSelect) {
      // Find topmost layer or group under cursor
      const hitTarget = this.autoSelectMode === 'group' 
        ? this.findGroupAtPoint(x, y, layers)
        : this.findLayerAtPoint(x, y, layers);

      if (hitTarget) {
        // Check if clicked layer/group is already selected
        const isAlreadySelected = selectedIds.includes(hitTarget.id);

        if (shiftKey) {
          // Shift+Click = Toggle selection (multi-select)
          selectLayer(hitTarget.id, true); // true = multi-select toggle
          return { shouldSelect: true, layerId: hitTarget.id, isMultiSelect: true };
        } else {
          // Normal click
          if (!isAlreadySelected) {
            // Auto-select this layer/group
            selectLayer(hitTarget.id, false); // false = replace selection
            return { shouldSelect: true, layerId: hitTarget.id, isMultiSelect: false };
          }
        }

        // Layer already selected, prepare for drag
        return { shouldSelect: false, layerId: hitTarget.id, isMultiSelect: false };
      }

      // Clicked on empty area
      if (!shiftKey) {
        // Deselect all (unless Shift is held)
        return { shouldSelect: true, layerId: null, isMultiSelect: false };
      }
    }

    return { shouldSelect: false, layerId: null, isMultiSelect: false };
  }

  /**
   * Handle mouse move for hover preview (show which layer will be selected)
   * @param {number} x - Mouse X
   * @param {number} y - Mouse Y  
   * @param {Array} layers - All layers
   * @returns {string|null} - Hovered layer ID
   */
  handleMouseHover(x, y, layers) {
    if (!this.autoSelect || this.isDragging) {
      this.hoveredLayerId = null;
      return null;
    }

    const hitTarget = this.autoSelectMode === 'group'
      ? this.findGroupAtPoint(x, y, layers)
      : this.findLayerAtPoint(x, y, layers);

    this.hoveredLayerId = hitTarget ? hitTarget.id : null;
    return this.hoveredLayerId;
  }

  /**
   * Handle mouse move - move selected layers
   * @param {number} x - Current mouse X
   * @param {number} y - Current mouse Y
   * @param {Array} selectedLayers - Currently selected layers
   * @param {Function} updateLayer - Callback to update layer position
   * @returns {boolean} - Whether layers were moved
   */
  handleMouseMove(x, y, selectedLayers, updateLayer) {
    if (!this.isDragging && selectedLayers.length > 0) {
      // Check if mouse moved enough to start dragging
      const dx = x - this.dragStartX;
      const dy = y - this.dragStartY;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance > 3) {
        this.isDragging = true;
        
        // Store initial positions
        selectedLayers.forEach(layer => {
          this.initialPositions.set(layer.id, {
            x: layer.x || 0,
            y: layer.y || 0
          });
        });
      }
    }

    if (this.isDragging && selectedLayers.length > 0) {
      // Calculate delta
      let deltaX = x - this.dragStartX;
      let deltaY = y - this.dragStartY;

      // Apply snapping
      if (this.snapToGrid || this.snapToGuides) {
        const snapped = this.applySnapping(
          this.dragStartX + deltaX,
          this.dragStartY + deltaY,
          selectedLayers[0] // Use first selected layer for snapping
        );
        deltaX = snapped.x - this.dragStartX;
        deltaY = snapped.y - this.dragStartY;
      }

      // Move all selected layers
      selectedLayers.forEach(layer => {
        const initial = this.initialPositions.get(layer.id);
        if (initial) {
          updateLayer(layer.id, {
            x: initial.x + deltaX,
            y: initial.y + deltaY
          });
        }
      });

      return true;
    }

    return false;
  }

  /**
   * Handle mouse up - finish move
   */
  handleMouseUp() {
    const wasDragging = this.isDragging;
    this.isDragging = false;
    this.initialPositions.clear();
    return wasDragging;
  }

  /**
   * Find topmost layer at point
   * @param {number} x - Point X
   * @param {number} y - Point Y
   * @param {Array} layers - All layers (should be in render order, top to bottom)
   * @returns {Object|null} - Layer object or null
   */
  findLayerAtPoint(x, y, layers) {
    // Iterate from top to bottom (last element in nodes array is topmost in standard Konva/React)
    // CanvasStage.jsx passes visibleLayers which are already reversed to be top-to-bottom.
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];

      // Skip invisible or locked layers
      if (layer.visible === false || layer.locked) {
        continue;
      }

      // If it's a group, we need to check its children first (top-to-bottom)
      if (layer.type === 'group') {
        // We need all nodes to find children. Since we only have 'layers' (top-level visible nodes),
        // we might need to passed the full flat nodes array or the tool needs to handle it.
        // For now, let's assume 'layers' is a flat list of all visible nodes or handled by caller.
      }

      // Check if point is inside layer bounds
      if (this.isPointInLayer(x, y, layer)) {
        return layer;
      }
    }

    return null;
  }

  /**
   * Check if point is inside layer bounds
   * @param {number} x - Point X
   * @param {number} y - Point Y
   * @param {Object} layer - Layer object
   * @returns {boolean}
   */
  isPointInLayer(x, y, layer) {
    const layerX = layer.x || 0;
    const layerY = layer.y || 0;
    
    // Handle different shape types based on their properties
    let layerWidth, layerHeight;
    
    // Circle, Polygon, Star - use radius-based hit detection
    if (layer.type === 'circle' || layer.type === 'polygon') {
      const radius = layer.radius || 0;
      const dx = x - layerX;
      const dy = y - layerY;
      return (dx * dx + dy * dy) <= (radius * radius);
    }
    
    if (layer.type === 'star') {
      // Star uses outerRadius for hit detection
      const radius = layer.outerRadius || layer.radius || 0;
      const dx = x - layerX;
      const dy = y - layerY;
      return (dx * dx + dy * dy) <= (radius * radius);
    }
    
    // Line and Arrow - check if point is near any line segment
    if (layer.type === 'line' || layer.type === 'arrow') {
      if (!layer.points || layer.points.length < 4) return false;
      
      const threshold = (layer.strokeWidth || 2) + 5; // Add some tolerance
      const points = layer.points;
      
      // Check each line segment
      for (let i = 0; i < points.length - 2; i += 2) {
        const x1 = points[i];
        const y1 = points[i + 1];
        const x2 = points[i + 2];
        const y2 = points[i + 3];
        
        // Calculate distance from point to line segment
        const distToSegment = this.pointToSegmentDistance(x, y, x1, y1, x2, y2);
        if (distToSegment <= threshold) {
          return true;
        }
      }
      return false;
    }
    
    // Rectangle (w/h), Text/Image (width/height) - use bounding box
    layerWidth = layer.width || layer.w || 0;
    layerHeight = layer.height || layer.h || 0;
    
    // For text nodes, if height is missing, estimate it from fontSize
    if (layer.type === 'text' && !layerHeight) {
      layerHeight = (layer.fontSize || 16) * (layer.lineHeight || 1.2);
    }

    // Handle rotation if present
    if (layer.rotation && layer.rotation !== 0) {
      // Transform point to layer's local space
      const centerX = layerX + layerWidth / 2;
      const centerY = layerY + layerHeight / 2;
      
      const dx = x - centerX;
      const dy = y - centerY;
      
      const angle = -layer.rotation * Math.PI / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      
      const localX = dx * cos - dy * sin + centerX;
      const localY = dx * sin + dy * cos + centerY;
      
      return localX >= layerX && localX <= layerX + layerWidth &&
             localY >= layerY && localY <= layerY + layerHeight;
    }

    // Simple AABB check for rectangles, text, and images
    const hit = x >= layerX && x <= layerX + layerWidth &&
               y >= layerY && y <= layerY + layerHeight;
               
    // If it's a group and no direct hit on bounds, we could check children,
    // but visibleLayers usually contains children anyway.
    return hit;
  }

  /**
   * Calculate distance from point to line segment
   */
  pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSquared = dx * dx + dy * dy;
    
    if (lengthSquared === 0) {
      // Point and segment start are the same
      const dpx = px - x1;
      const dpy = py - y1;
      return Math.sqrt(dpx * dpx + dpy * dpy);
    }
    
    // Project point onto line segment
    let t = ((px - x1) * dx + (py - y1) * dy) / lengthSquared;
    t = Math.max(0, Math.min(1, t)); // Clamp to segment
    
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    
    const dpx = px - projX;
    const dpy = py - projY;
    return Math.sqrt(dpx * dpx + dpy * dpy);
  }

  /**
   * Find topmost group at point
   * @param {number} x - Point X
   * @param {number} y - Point Y
   * @param {Array} layers - All layers
   * @returns {Object|null} - Group object or null
   */
  findGroupAtPoint(x, y, layers) {
    // First find the layer at this point
    const layer = this.findLayerAtPoint(x, y, layers);
    
    if (!layer) return null;

    // If layer has a parent group, return the group
    if (layer.parentId) {
      const group = layers.find(l => l.id === layer.parentId && l.type === 'group');
      if (group) return group;
    }

    // If layer itself is a group, return it
    if (layer.type === 'group') {
      return layer;
    }

    // Otherwise return the layer (fallback to layer selection)
    return layer;
  }


  /**
   * Apply snapping to grid/guides
   * @param {number} x - Target X
   * @param {number} y - Target Y
   * @param {Object} layer - Layer being moved
   * @returns {Object} - { x, y } snapped coordinates
   */
  applySnapping(x, y, layer) {
    let snappedX = x;
    let snappedY = y;

    if (this.snapToGrid) {
      // Snap to grid (assuming 10px grid)
      const gridSize = 10;
      snappedX = Math.round(x / gridSize) * gridSize;
      snappedY = Math.round(y / gridSize) * gridSize;
    }

    if (this.snapToGuides) {
      // Snap to guides (would need guide positions from store)
      // For now, snap to canvas edges
      const canvasWidth = 800; // Get from actual canvas
      const canvasHeight = 600;

      // Snap to left edge
      if (Math.abs(x) < this.snapDistance) {
        snappedX = 0;
      }

      // Snap to right edge
      const lWidth = layer.w || layer.width || 0;
      const lHeight = layer.h || layer.height || 0;
      
      if (Math.abs(x + lWidth - canvasWidth) < this.snapDistance) {
        snappedX = canvasWidth - lWidth;
      }

      // Snap to top edge
      if (Math.abs(y) < this.snapDistance) {
        snappedY = 0;
      }

      // Snap to bottom edge
      if (Math.abs(y + lHeight - canvasHeight) < this.snapDistance) {
        snappedY = canvasHeight - lHeight;
      }

      // Snap to center
      if (Math.abs(x + lWidth / 2 - canvasWidth / 2) < this.snapDistance) {
        snappedX = canvasWidth / 2 - lWidth / 2;
      }

      if (Math.abs(y + lHeight / 2 - canvasHeight / 2) < this.snapDistance) {
        snappedY = canvasHeight / 2 - lHeight / 2;
      }
    }

    return { x: snappedX, y: snappedY };
  }

  /**
   * Get cursor style for move tool
   * @param {boolean} isOverLayer - Whether cursor is over a layer
   * @param {boolean} isDragging - Whether currently dragging
   * @returns {string} - CSS cursor value
   */
  getCursor(isOverLayer, isDragging) {
    if (isDragging) {
      return 'grabbing';
    }
    if (isOverLayer) {
      return 'grab';
    }
    return 'default';
  }

  /**
   * Check if currently dragging
   */
  getIsDragging() {
    return this.isDragging;
  }

  /**
   * Reset tool state
   */
  reset() {
    this.isDragging = false;
    this.initialPositions.clear();
  }
}

export default MoveTool;
