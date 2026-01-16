/**
 * Pen Tool - Illustrator-style path drawing with bezier curves
 * Features:
 * - Click to create corner points
 * - Click + drag to create smooth points with handles
 * - Double-click or Enter to close path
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
    
    // Settings
    this.strokeColor = '#000000';
    this.strokeWidth = 2;
    this.fill = 'transparent';
  }

  /**
   * Start new path
   */
  start(x, y) {
    this.points = [];
    this.isDrawing = true;
    this.isClosed = false;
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
   * Handle mouse down - start new point
   */
  handleMouseDown(x, y, isShiftKey = false) {
    // Check if clicking near the first point to close path
    if (this.points.length >= 3) {
      const first = this.points[0];
      const dist = Math.sqrt((x - first.x) ** 2 + (y - first.y) ** 2);
      if (dist < 10) {
        this.closePath();
        return { action: 'close', path: this.getPathData() };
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
   * Handle mouse move - update handles or preview
   */
  handleMouseMove(x, y, isMouseDown = false, isShiftKey = false) {
    if (!this.isDrawing) return null;

    if (isMouseDown && this.currentDragPoint) {
      // Dragging to create handles (smooth point)
      let hx = x;
      let hy = y;
      
      if (isShiftKey) {
        const constrained = this.constrainAngle(this.currentDragPoint.x, this.currentDragPoint.y, x, y);
        hx = constrained.x;
        hy = constrained.y;
      }

      // Create symmetric handles
      const dx = hx - this.currentDragPoint.x;
      const dy = hy - this.currentDragPoint.y;
      
      this.currentDragPoint.handleOut = { x: hx, y: hy };
      this.currentDragPoint.handleIn = { 
        x: this.currentDragPoint.x - dx, 
        y: this.currentDragPoint.y - dy 
      };
      this.currentDragPoint.type = 'smooth';
      
      return { action: 'drag', point: this.currentDragPoint };
    }

    // Update preview point for rubber-band effect
    this.previewPoint = { x, y };
    return { action: 'preview', previewPoint: this.previewPoint };
  }

  /**
   * Handle mouse up - finish adding point
   */
  handleMouseUp() {
    this.currentDragPoint = null;
    return { action: 'up' };
  }

  /**
   * Close the path
   */
  closePath() {
    if (this.points.length >= 3) {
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
  }

  /**
   * Finish path as open path
   */
  finish() {
    this.isDrawing = false;
    return this.getPathData();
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
    if (this.points.length === 0) return '';
    
    let d = `M ${this.points[0].x} ${this.points[0].y}`;
    
    for (let i = 1; i < this.points.length; i++) {
      const prev = this.points[i - 1];
      const curr = this.points[i];
      
      if (prev.handleOut || curr.handleIn) {
        // Bezier curve
        const h1 = prev.handleOut || { x: prev.x, y: prev.y };
        const h2 = curr.handleIn || { x: curr.x, y: curr.y };
        d += ` C ${h1.x} ${h1.y}, ${h2.x} ${h2.y}, ${curr.x} ${curr.y}`;
      } else {
        // Straight line
        d += ` L ${curr.x} ${curr.y}`;
      }
    }
    
    if (this.isClosed) {
      const first = this.points[0];
      const last = this.points[this.points.length - 1];
      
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
    
    return {
      id: nanoid(),
      type: 'path',
      name: 'Path',
      x: minX + offsetX,
      y: minY + offsetY,
      w: maxX - minX,
      h: maxY - minY,
      pathData: this.getPathData(),
      points: this.points.map(p => ({
        ...p,
        x: p.x - minX,
        y: p.y - minY,
        handleIn: p.handleIn ? { x: p.handleIn.x - minX, y: p.handleIn.y - minY } : null,
        handleOut: p.handleOut ? { x: p.handleOut.x - minX, y: p.handleOut.y - minY } : null
      })),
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
      strokeWidth: this.strokeWidth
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
