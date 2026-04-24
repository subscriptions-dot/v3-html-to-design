/**
 * Pen Tool - Illustrator-style path drawing with bezier curves
 * Features:
 * - Click to create corner points
 * - Click + drag to create smooth points with handles
 * - Alt/Option + drag to break handle pairing (move handles independently)
 * - Double-click or Enter to close path
 * - Tap on path to add anchor point
 * - Delete anchor handles by selecting and pressing Delete
 * - Escape to cancel
 */

import { nanoid } from "nanoid";

export class PenTool {
  constructor() {
    this.points = []; // Array of { x, y, handleIn: {x, y}, handleOut: {x, y}, type: 'corner'|'smooth' }
    this.isDrawing = false;
    this.currentDragPoint = null;
    this.previewPoint = null; // For showing next segment preview
    this.isClosed = false;
    
    // Selection state for editing existing paths
    this.selectedPointIndex = null;
    this.selectedHandle = null; // 'in' | 'out' | null
    this.isEditingExistingPath = false;
    
    // Handle pairing state
    this.handlePairingBroken = false;
    
    // Settings
    this.strokeColor = '#000000';
    this.strokeWidth = 2;
    this.fill = 'rgba(0, 0, 0, 0.05)'; // Semi-transparent default for closed paths
    this.hitSettings = {
      closeDistance: 12,
      insertDistance: 10,
      anchorHitRadius: 8,
    };
  }

  setHitSettings(settings = {}) {
    const next = { ...this.hitSettings };
    if (Number.isFinite(settings.closeDistance)) {
      next.closeDistance = Math.max(2, settings.closeDistance);
    }
    if (Number.isFinite(settings.insertDistance)) {
      next.insertDistance = Math.max(2, settings.insertDistance);
    }
    if (Number.isFinite(settings.anchorHitRadius)) {
      next.anchorHitRadius = Math.max(2, settings.anchorHitRadius);
    }
    this.hitSettings = next;
  }

  /**
   * Start new path
   */
  start(x, y) {
    this.points = [];
    this.isDrawing = true;
    this.isClosed = false;
    this.isEditingExistingPath = false;
    this.selectedPointIndex = null;
    this.selectedHandle = null;
    this.addPoint(x, y, 'corner');
  }

  /**
   * Add a corner point (click without drag)
   */
  addPoint(x, y, type = 'corner') {
    const point = {
      x,
      y,
      handleIn: null,
      handleOut: null,
      type
    };
    this.points.push(point);
    return point;
  }

  /**
   * Insert anchor point on path segment at given position
   * @param {number} segmentIndex - Index of segment (0 = between point 0 and 1)
   * @param {number} t - Parameter along segment (0-1)
   * @param {number} x - X position to insert at
   * @param {number} y - Y position to insert at
   */
  insertAnchorPoint(segmentIndex, t, x, y) {
    // Allow closed paths to insert on the closing segment
    const maxSegment = this.isClosed ? this.points.length : this.points.length - 1;
    if (segmentIndex < 0 || segmentIndex >= maxSegment) return null;
    
    const p1 = this.points[segmentIndex];
    const p2 = this.points[(segmentIndex + 1) % this.points.length];
    
    // Create new point at position
    const newPoint = {
      x,
      y,
      handleIn: null,
      handleOut: null,
      type: 'corner'
    };
    
    // If segment has bezier handles, split the curve properly
    if (p1.handleOut || p2.handleIn) {
      // De Casteljau's algorithm to split bezier at t
      const h1 = p1.handleOut || { x: p1.x, y: p1.y };
      const h2 = p2.handleIn || { x: p2.x, y: p2.y };
      
      // First level interpolation
      const p01 = { x: p1.x + t * (h1.x - p1.x), y: p1.y + t * (h1.y - p1.y) };
      const p12 = { x: h1.x + t * (h2.x - h1.x), y: h1.y + t * (h2.y - h1.y) };
      const p23 = { x: h2.x + t * (p2.x - h2.x), y: h2.y + t * (p2.y - h2.y) };
      
      // Second level
      const p012 = { x: p01.x + t * (p12.x - p01.x), y: p01.y + t * (p12.y - p01.y) };
      const p123 = { x: p12.x + t * (p23.x - p12.x), y: p12.y + t * (p23.y - p12.y) };
      
      // Update handles for split
      p1.handleOut = p01;
      newPoint.handleIn = p012;
      newPoint.handleOut = p123;
      newPoint.type = 'smooth';
      p2.handleIn = p23;
    }
    
    // Insert new point
    this.points.splice(segmentIndex + 1, 0, newPoint);
    return newPoint;
  }

  /**
   * Find closest point on path to given coordinates
   * @returns {{ segmentIndex: number, t: number, distance: number, x: number, y: number } | null}
   */
  findClosestPointOnPath(px, py) {
    if (this.points.length < 2) return null;
    
    let closest = null;
    let minDist = Infinity;
    
    const numSegments = this.isClosed ? this.points.length : this.points.length - 1;
    
    for (let i = 0; i < numSegments; i++) {
      const p1 = this.points[i];
      const p2 = this.points[(i + 1) % this.points.length];
      
      // Sample points along segment
      const samples = 20;
      for (let s = 0; s <= samples; s++) {
        const t = s / samples;
        const pt = this.getPointOnSegment(i, t);
        const dist = Math.sqrt((pt.x - px) ** 2 + (pt.y - py) ** 2);
        
        if (dist < minDist) {
          minDist = dist;
          closest = { segmentIndex: i, t, distance: dist, x: pt.x, y: pt.y };
        }
      }
    }
    
    return closest;
  }

  /**
   * Get point at parameter t on segment
   */
  getPointOnSegment(segmentIndex, t) {
    const p1 = this.points[segmentIndex];
    const p2 = this.points[(segmentIndex + 1) % this.points.length];
    
    if (p1.handleOut || p2.handleIn) {
      // Cubic bezier
      const h1 = p1.handleOut || { x: p1.x, y: p1.y };
      const h2 = p2.handleIn || { x: p2.x, y: p2.y };
      
      const t2 = t * t;
      const t3 = t2 * t;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const mt3 = mt2 * mt;
      
      return {
        x: mt3 * p1.x + 3 * mt2 * t * h1.x + 3 * mt * t2 * h2.x + t3 * p2.x,
        y: mt3 * p1.y + 3 * mt2 * t * h1.y + 3 * mt * t2 * h2.y + t3 * p2.y
      };
    } else {
      // Linear
      return {
        x: p1.x + t * (p2.x - p1.x),
        y: p1.y + t * (p2.y - p1.y)
      };
    }
  }

  /**
   * Delete handle from selected point
   * @param {number} pointIndex - Index of point
   * @param {'in' | 'out'} handleType - Which handle to delete
   */
  deleteHandle(pointIndex, handleType) {
    if (pointIndex < 0 || pointIndex >= this.points.length) return false;
    
    const point = this.points[pointIndex];
    
    if (handleType === 'in') {
      point.handleIn = null;
    } else if (handleType === 'out') {
      point.handleOut = null;
    }
    
    // If both handles are gone, convert to corner
    if (!point.handleIn && !point.handleOut) {
      point.type = 'corner';
    }
    
    return true;
  }

  /**
   * Delete selected anchor point
   * @param {number} pointIndex - Index of point to delete
   */
  deleteAnchorPoint(pointIndex) {
    if (pointIndex < 0 || pointIndex >= this.points.length) return false;
    if (this.points.length <= 2) return false; // Need at least 2 points
    
    this.points.splice(pointIndex, 1);
    this.selectedPointIndex = null;
    this.selectedHandle = null;
    
    return true;
  }

  /**
   * Convert point between corner and smooth
   * @param {number} pointIndex - Index of point to convert
   */
  togglePointType(pointIndex) {
    if (pointIndex < 0 || pointIndex >= this.points.length) return;
    
    const point = this.points[pointIndex];
    
    if (point.type === 'smooth') {
      // Convert to corner - remove handles
      point.handleIn = null;
      point.handleOut = null;
      point.type = 'corner';
    } else {
      // Convert to smooth - create handles based on neighboring points
      const prevPoint = this.points[pointIndex > 0 ? pointIndex - 1 : (this.isClosed ? this.points.length - 1 : 0)];
      const nextPoint = this.points[pointIndex < this.points.length - 1 ? pointIndex + 1 : (this.isClosed ? 0 : this.points.length - 1)];
      
      const handleLen = 30;
      
      // Direction from prev to next
      const dx = nextPoint.x - prevPoint.x;
      const dy = nextPoint.y - prevPoint.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = dx / len;
      const ny = dy / len;
      
      point.handleIn = { x: point.x - nx * handleLen, y: point.y - ny * handleLen };
      point.handleOut = { x: point.x + nx * handleLen, y: point.y + ny * handleLen };
      point.type = 'smooth';
    }
  }

  /**
   * Handle mouse down - start new point
   * @param {boolean} isAltKey - Alt/Option key for breaking handle pairing
   */
  handleMouseDown(x, y, isShiftKey = false, isAltKey = false) {
    this.handlePairingBroken = isAltKey;
    const closeDistanceThreshold = this.hitSettings.closeDistance;
    const insertDistanceThreshold = this.hitSettings.insertDistance;
    
    // PRIORITY 1: Check if clicking near the first point to close path (must happen BEFORE hit test)
    if (this.points.length >= 2 && this.isDrawing) {
      const first = this.points[0];
      const dist = Math.sqrt((x - first.x) ** 2 + (y - first.y) ** 2);
      if (dist < closeDistanceThreshold) {
        this.closePath();
        return { action: 'close', path: this.getPathData() };
      }
    }
    
    // PRIORITY 2: Check if clicking on an existing anchor point (for selection)
    const hitPoint = this.hitTestAnchorPoints(x, y);
    if (hitPoint !== null) {
      this.selectedPointIndex = hitPoint.pointIndex;
      this.selectedHandle = hitPoint.handleType;
      this.currentDragPoint = this.points[hitPoint.pointIndex];
      return { action: 'select', pointIndex: hitPoint.pointIndex, handleType: hitPoint.handleType };
    }

    // Check if clicking on path to add anchor point
    if (this.points.length >= 2 && !this.isDrawing) {
      const closest = this.findClosestPointOnPath(x, y);
      if (closest && closest.distance < insertDistanceThreshold) {
        const newPoint = this.insertAnchorPoint(closest.segmentIndex, closest.t, closest.x, closest.y);
        if (newPoint) {
          this.selectedPointIndex = closest.segmentIndex + 1;
          this.currentDragPoint = newPoint;
          return { action: 'insertPoint', point: newPoint };
        }
      }
    }

    // If not drawing yet, start a new path
    if (!this.isDrawing) {
      this.start(x, y);
      this.currentDragPoint = this.points[0];
      return { action: 'start' };
    }

    // Constrain to 45/90 degrees if shift key held
    let px = x;
    let py = y;
    if (isShiftKey && this.points.length > 0) {
      const last = this.points[this.points.length - 1];
      const constrained = this.constrainAngle(last.x, last.y, x, y);
      px = constrained.x;
      py = constrained.y;
    }

    // Add new point
    const point = this.addPoint(px, py, 'corner');
    this.currentDragPoint = point;
    return { action: 'add' };
  }

  /**
   * Hit test anchor points and handles
   * @returns {{ pointIndex: number, handleType: 'point' | 'in' | 'out' | null } | null}
   */
  hitTestAnchorPoints(x, y, threshold = null) {
    const hitRadius = Number.isFinite(threshold) ? threshold : this.hitSettings.anchorHitRadius;
    for (let i = 0; i < this.points.length; i++) {
      const point = this.points[i];
      
      // Check handleIn
      if (point.handleIn) {
        const dist = Math.sqrt((x - point.handleIn.x) ** 2 + (y - point.handleIn.y) ** 2);
        if (dist < hitRadius) {
          return { pointIndex: i, handleType: 'in' };
        }
      }
      
      // Check handleOut
      if (point.handleOut) {
        const dist = Math.sqrt((x - point.handleOut.x) ** 2 + (y - point.handleOut.y) ** 2);
        if (dist < hitRadius) {
          return { pointIndex: i, handleType: 'out' };
        }
      }
      
      // Check anchor point
      const dist = Math.sqrt((x - point.x) ** 2 + (y - point.y) ** 2);
      if (dist < hitRadius) {
        return { pointIndex: i, handleType: 'point' };
      }
    }
    
    return null;
  }

  /**
   * Handle mouse move - update handles or preview
   * @param {boolean} isAltKey - Alt/Option key for breaking handle pairing
   */
  handleMouseMove(x, y, isMouseDown = false, isShiftKey = false, isAltKey = false) {
    if (!this.isDrawing && !this.currentDragPoint) {
      // Update preview for hover effects
      this.previewPoint = { x, y };
      return { action: 'hover' };
    }

    // Check if Alt/Option was pressed mid-drag to break pairing
    if (isAltKey) {
      this.handlePairingBroken = true;
    }

    if (isMouseDown && this.currentDragPoint) {
      // Check if dragging a handle
      if (this.selectedHandle === 'in' || this.selectedHandle === 'out') {
        // Dragging existing handle
        return this.dragHandle(x, y, isShiftKey);
      }
      
      // Check if dragging an anchor point (repositioning it)
      if (this.selectedHandle === 'point' && !this.isDrawing) {
        // Move the anchor point and its handles together
        let newX = x;
        let newY = y;
        
        if (isShiftKey) {
          // Constrain movement to 45/90 degrees from original position
          const constrained = this.constrainAngle(this.currentDragPoint.x, this.currentDragPoint.y, x, y);
          newX = constrained.x;
          newY = constrained.y;
        }
        
        const dx = newX - this.currentDragPoint.x;
        const dy = newY - this.currentDragPoint.y;
        
        // Move anchor point
        this.currentDragPoint.x = newX;
        this.currentDragPoint.y = newY;
        
        // Move handles with it to maintain relative positions
        if (this.currentDragPoint.handleIn) {
          this.currentDragPoint.handleIn.x += dx;
          this.currentDragPoint.handleIn.y += dy;
        }
        if (this.currentDragPoint.handleOut) {
          this.currentDragPoint.handleOut.x += dx;
          this.currentDragPoint.handleOut.y += dy;
        }
        
        return { action: 'moveAnchor', point: this.currentDragPoint };
      }
      
      // Dragging to create handles (smooth point) - while drawing new path
      let hx = x;
      let hy = y;
      
      if (isShiftKey) {
        const constrained = this.constrainAngle(this.currentDragPoint.x, this.currentDragPoint.y, x, y);
        hx = constrained.x;
        hy = constrained.y;
      }

      // Create symmetric handles (unless pairing is broken)
      const dx = hx - this.currentDragPoint.x;
      const dy = hy - this.currentDragPoint.y;
      
      this.currentDragPoint.handleOut = { x: hx, y: hy };
      
      if (!this.handlePairingBroken) {
        // Symmetric handles
        this.currentDragPoint.handleIn = { 
          x: this.currentDragPoint.x - dx, 
          y: this.currentDragPoint.y - dy 
        };
      }
      
      this.currentDragPoint.type = 'smooth';
      
      return { action: 'drag', point: this.currentDragPoint };
    }

    // Update preview point for rubber-band effect
    this.previewPoint = { x, y };
    return { action: 'preview', previewPoint: this.previewPoint };
  }

  /**
   * Drag a handle independently or with pairing
   */
  dragHandle(x, y, isShiftKey = false) {
    if (!this.currentDragPoint || !this.selectedHandle) return { action: 'none' };
    
    let hx = x;
    let hy = y;
    
    if (isShiftKey) {
      const constrained = this.constrainAngle(this.currentDragPoint.x, this.currentDragPoint.y, x, y);
      hx = constrained.x;
      hy = constrained.y;
    }
    
    const dx = hx - this.currentDragPoint.x;
    const dy = hy - this.currentDragPoint.y;
    
    if (this.selectedHandle === 'out') {
      this.currentDragPoint.handleOut = { x: hx, y: hy };
      
      // Mirror the other handle unless pairing is broken
      if (!this.handlePairingBroken && this.currentDragPoint.handleIn) {
        const len = Math.sqrt(
          (this.currentDragPoint.handleIn.x - this.currentDragPoint.x) ** 2 +
          (this.currentDragPoint.handleIn.y - this.currentDragPoint.y) ** 2
        );
        const handleLen = Math.sqrt(dx * dx + dy * dy);
        if (handleLen > 0) {
          this.currentDragPoint.handleIn = {
            x: this.currentDragPoint.x - (dx / handleLen) * len,
            y: this.currentDragPoint.y - (dy / handleLen) * len
          };
        }
      }
    } else if (this.selectedHandle === 'in') {
      this.currentDragPoint.handleIn = { x: hx, y: hy };
      
      // Mirror the other handle unless pairing is broken
      if (!this.handlePairingBroken && this.currentDragPoint.handleOut) {
        const len = Math.sqrt(
          (this.currentDragPoint.handleOut.x - this.currentDragPoint.x) ** 2 +
          (this.currentDragPoint.handleOut.y - this.currentDragPoint.y) ** 2
        );
        const handleLen = Math.sqrt(dx * dx + dy * dy);
        if (handleLen > 0) {
          this.currentDragPoint.handleOut = {
            x: this.currentDragPoint.x - (dx / handleLen) * len,
            y: this.currentDragPoint.y - (dy / handleLen) * len
          };
        }
      }
    }
    
    return { action: 'dragHandle', point: this.currentDragPoint, handle: this.selectedHandle };
  }

  /**
   * Handle mouse up - finish adding point
   */
  handleMouseUp() {
    this.currentDragPoint = null;
    this.selectedHandle = null;
    this.handlePairingBroken = false;
    return { action: 'up' };
  }

  /**
   * Close the path
   */
  closePath() {
    if (this.points.length >= 2) {
      this.isClosed = true;
      this.isDrawing = false;
    }
  }

  /**
   * Cancel path drawing
   */
  cancel() {
    this.points = [];
    this.isDrawing = false;
    this.isClosed = false;
    this.currentDragPoint = null;
    this.previewPoint = null;
    this.selectedPointIndex = null;
    this.selectedHandle = null;
    this.handlePairingBroken = false;
  }

  /**
   * Finish path as open path
   */
  finish() {
    this.isDrawing = false;
    return this.getPathData();
  }

  /**
   * Load existing path for editing
   */
  loadPath(pathNode) {
    if (!pathNode || !pathNode.points) return false;
    
    this.points = pathNode.points.map(p => ({
      x: p.x + (pathNode.x || 0),
      y: p.y + (pathNode.y || 0),
      handleIn: p.handleIn ? { x: p.handleIn.x + (pathNode.x || 0), y: p.handleIn.y + (pathNode.y || 0) } : null,
      handleOut: p.handleOut ? { x: p.handleOut.x + (pathNode.x || 0), y: p.handleOut.y + (pathNode.y || 0) } : null,
      type: p.type || 'corner'
    }));
    
    this.isClosed = pathNode.closed || false;
    this.isDrawing = false;
    this.isEditingExistingPath = true;
    this.strokeColor = pathNode.stroke || '#000000';
    this.strokeWidth = pathNode.strokeWidth || 2;
    this.fill = pathNode.fill || 'transparent';
    
    return true;
  }

  /**
   * Constrain to 45/90 degree angles
   */
  constrainAngle(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx);
    
    // Snap to nearest 45 degrees
    const snapAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    
    return {
      x: x1 + Math.cos(snapAngle) * distance,
      y: y1 + Math.sin(snapAngle) * distance
    };
  }

  /**
   * Convert points to SVG path data
   */
  getPathData() {
    return this.getPathDataFromPoints(this.points, this.isClosed);
  }

  /**
   * Build SVG path data from any point list.
   */
  getPathDataFromPoints(points, isClosed = false) {
    if (!Array.isArray(points) || points.length === 0) return '';

    let d = `M ${points[0].x} ${points[0].y}`;

    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];

      if (prev.handleOut || curr.handleIn) {
        const h1 = prev.handleOut || { x: prev.x, y: prev.y };
        const h2 = curr.handleIn || { x: curr.x, y: curr.y };
        d += ` C ${h1.x} ${h1.y}, ${h2.x} ${h2.y}, ${curr.x} ${curr.y}`;
      } else {
        d += ` L ${curr.x} ${curr.y}`;
      }
    }

    if (isClosed) {
      const first = points[0];
      const last = points[points.length - 1];

      if (last.handleOut || first.handleIn) {
        const h1 = last.handleOut || { x: last.x, y: last.y };
        const h2 = first.handleIn || { x: first.x, y: first.y };
        d += ` C ${h1.x} ${h1.y}, ${h2.x} ${h2.y}, ${first.x} ${first.y}`;
      }
      d += ' Z';
    }

    return d;
  }

  /**
   * Convert to Konva-compatible points for Line
   */
  getKonvaPoints() {
    const pts = [];
    for (const p of this.points) {
      pts.push(p.x, p.y);
    }
    return pts;
  }

  /**
   * Create a node object for the editor store
   */
  createPathNode(offsetX = 0, offsetY = 0) {
    if (this.points.length < 2) return null;
    
    // Calculate bounding box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of this.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    
    const normalizedPoints = this.points.map(p => ({
      ...p,
      x: p.x - minX,
      y: p.y - minY,
      handleIn: p.handleIn ? { x: p.handleIn.x - minX, y: p.handleIn.y - minY } : null,
      handleOut: p.handleOut ? { x: p.handleOut.x - minX, y: p.handleOut.y - minY } : null
    }));

    return {
      id: nanoid(),
      type: 'path',
      name: 'Path',
      x: minX + offsetX,
      y: minY + offsetY,
      w: maxX - minX,
      h: maxY - minY,
      pathData: this.getPathDataFromPoints(normalizedPoints, this.isClosed),
      points: normalizedPoints,
      stroke: this.strokeColor,
      strokeWidth: this.strokeWidth,
      fill: this.isClosed ? this.fill : 'transparent',
      closed: this.isClosed,
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false
    };
  }

  /**
   * Get current state for rendering preview
   */
  getPreviewState() {
    return {
      points: this.points,
      previewPoint: this.previewPoint,
      isDrawing: this.isDrawing,
      isClosed: this.isClosed,
      strokeColor: this.strokeColor,
      strokeWidth: this.strokeWidth,
      selectedPointIndex: this.selectedPointIndex,
      selectedHandle: this.selectedHandle,
      isEditingExistingPath: this.isEditingExistingPath
    };
  }

  /**
   * Reset tool state
   */
  reset() {
    this.points = [];
    this.isDrawing = false;
    this.currentDragPoint = null;
    this.previewPoint = null;
    this.isClosed = false;
    this.selectedPointIndex = null;
    this.selectedHandle = null;
    this.isEditingExistingPath = false;
    this.handlePairingBroken = false;
  }

  /**
   * Set stroke color
   */
  setStrokeColor(color) {
    this.strokeColor = color;
  }

  /**
   * Set stroke width
   */
  setStrokeWidth(width) {
    this.strokeWidth = width;
  }

  /**
   * Set fill color
   */
  setFill(color) {
    this.fill = color;
  }
}

export default PenTool;
