/**
 * SelectionEngine
 * Pure selection logic for canvas objects:
 * - point hit testing
 * - layer/group auto-select
 * - marquee hit testing
 * - selectable filtering
 *
 * IMPORTANT:
 * - This file should NOT mutate your store directly.
 * - It should only return decisions/results.
 */
import { measureTextBounds } from "../utils/text/textBounds";

export default class SelectionEngine {
  constructor(options = {}) {
    this.options = {
      pointHitPadding: 8,
      lineHitPadding: 12,
      pathHitPadding: 12,
      dragThreshold: 3,
      ...options,
    };
  }

  resolveTargetAtPoint({ x, y, nodes, autoSelectMode = "layer", getNodeRect = null }) {
    const hitNode = this.findTopmostNodeAtPoint(x, y, nodes, getNodeRect);

    if (!hitNode) {
      return {
        hit: false,
        targetId: null,
        hitNode: null,
        resolvedNode: null,
      };
    }

    const resolvedNode =
      autoSelectMode === "group"
        ? this.resolveTopLevelGroup(hitNode, nodes)
        : hitNode;

    return {
      hit: true,
      targetId: resolvedNode?.id || null,
      hitNode,
      resolvedNode,
    };
  }

  resolveTargetsInMarquee({
    marqueeRect,
    nodes,
    autoSelectMode = "layer",
    getNodeRect = null,
  }) {
    if (!marqueeRect || marqueeRect.width <= 0 || marqueeRect.height <= 0) {
      return [];
    }

    const hits = [];

    for (const node of nodes) {
      if (!this.isSelectable(node)) continue;
      if (node.parentId) continue;

      const bounds = getNodeRect ? getNodeRect(node) : this.getNodeBoundsFallback(node, nodes);
      if (!bounds) continue;

      if (this.rectIntersects(bounds, marqueeRect)) {
        if (autoSelectMode === "group") {
          const topGroup = this.resolveTopLevelGroup(node, nodes);
          hits.push(topGroup?.id || node.id);
        } else {
          hits.push(node.id);
        }
      }
    }

    return [...new Set(hits)];
  }

  shouldClearSelection({ shiftKey }) {
    return !shiftKey;
  }

  isSelectable(node) {
    return !!node && node.visible !== false && !node.locked;
  }

  resolveTopLevelGroup(node, allNodes) {
    if (!node) return null;

    let current = node;
    while (current?.parentId) {
      const parent = allNodes.find((n) => n.id === current.parentId);
      if (!parent) break;
      current = parent;
    }
    return current || node;
  }

  findTopmostNodeAtPoint(x, y, nodes, getNodeRect = null) {
    if (!Array.isArray(nodes)) return null;

    for (const node of nodes) {
      if (!this.isSelectable(node)) continue;
      
      if (getNodeRect) {
        const bounds = getNodeRect(node);
        if (bounds && this.rectIntersects(bounds, { x, y, width: 1, height: 1 })) {
          return node;
        }
      }

      if (this.isPointInNode(x, y, node, nodes)) return node;
    }
    return null;
  }

  rectIntersects(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  getNodeBoundsFallback(node, allNodes = []) {
    if (!node) return null;

    const x = node.x || 0;
    const y = node.y || 0;

    switch (node.type) {
      case "rect":
      case "image":
      case "group": {
        const absPos = this.getAbsolutePosition(node, allNodes || []);
        const width = (node.w || node.width || 0) * (node.scaleX || 1);
        const height = (node.h || node.height || 0) * (node.scaleY || 1);
        if (!width || !height) return null;
        return { x: absPos.x, y: absPos.y, width, height };
      }

      case "text": {
        return this.getTextNodeBounds(node, allNodes);
      }

      case "circle":
      case "ellipse": {
        const radius = node.radius || 0;
        const radiusX = node.radiusX || radius;
        const radiusY = node.radiusY || radius;
        if (!radiusX || !radiusY) return null;
        return {
          x: x - radiusX,
          y: y - radiusY,
          width: radiusX * 2,
          height: radiusY * 2,
        };
      }

      case "line":
      case "path":
      case "pen":
      case "brush": {
        const pts = node.points || [];
        if (!pts.length) return null;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (let i = 0; i < pts.length; i += 2) {
          const px = x + pts[i];
          const py = y + pts[i + 1];
          minX = Math.min(minX, px);
          minY = Math.min(minY, py);
          maxX = Math.max(maxX, px);
          maxY = Math.max(maxY, py);
        }

        if (!isFinite(minX)) return null;

        const pad = this.options.pathHitPadding;
        return {
          x: minX - pad,
          y: minY - pad,
          width: maxX - minX + pad * 2,
          height: maxY - minY + pad * 2,
        };
      }

      default: {
        const width = node.w || node.width || 0;
        const height = node.h || node.height || 0;
        if (!width || !height) return null;
        return { x, y, width, height };
      }
    }
  }

  isPointInNode(x, y, node, allNodes = []) {
    if (!node) return false;

    switch (node.type) {
      case "rect":
      case "image":
      case "group":
        return this.isPointInRectNode(x, y, node, allNodes);

      case "text":
        return this.isPointInTextNode(x, y, node, allNodes);

      case "circle":
      case "ellipse":
        return this.isPointInEllipseNode(x, y, node, allNodes);

      case "line":
        return this.isPointNearLineNode(x, y, node, allNodes);

      case "path":
      case "pen":
      case "brush":
        return this.isPointNearPathNode(x, y, node, allNodes);

      default:
        return this.isPointInRectNode(x, y, node, allNodes);
    }
  }

  // Note: isPointInRectNode is defined later with the (x, y, node, allNodes) signature
  // that properly respects parent group absolute positions.

  isPointInTextNode(x, y, node, allNodes = []) {

    const bounds = this.getTextNodeBounds(node, allNodes);
    if (!bounds) return false;
    const pad = this.options.pointHitPadding;
    return (
      x >= bounds.x - pad &&
      x <= bounds.x + bounds.width + pad &&
      y >= bounds.y - pad &&
      y <= bounds.y + bounds.height + pad
    );
  }

  getTextNodeBounds(node, allNodes = []) {
    const absPos = this.getAbsolutePosition(node, allNodes);
    const measured = node?.textBounds || measureTextBounds(node);
    if (!measured) return null;

    const width = Math.max(
      1,
      Number(measured.width || node.width || node.w || 0),
    );
    const height = Math.max(
      1,
      Number(measured.height || node.height || node.h || 0),
    );

    return this.getTransformedRectBounds({
      ...node,
      x: absPos.x + Number(measured.x || 0),
      y: absPos.y + Number(measured.y || 0),
      width,
      height,
      w: width,
      h: height,
    });
  }

  isPointInEllipseNode(x, y, node, allNodes = []) {
    const absPos = this.getAbsolutePosition(node, allNodes);
    const cx = absPos.x;
    const cy = absPos.y;
    const rx = node.radiusX || node.radius || 0;
    const ry = node.radiusY || node.radius || 0;

    if (!rx || !ry) return false;

    const dx = x - cx;
    const dy = y - cy;

    return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1.15;
  }

  isPointNearLineNode(x, y, node, allNodes = []) {
    const pts = node.points || [];
    if (pts.length < 4) return false;

    const absPos = this.getAbsolutePosition(node, allNodes);
    const ox = absPos.x;
    const oy = absPos.y;
    const pad = this.options.lineHitPadding;

    for (let i = 0; i < pts.length - 2; i += 2) {
      const x1 = ox + pts[i];
      const y1 = oy + pts[i + 1];
      const x2 = ox + pts[i + 2];
      const y2 = oy + pts[i + 3];

      if (this.distancePointToSegment(x, y, x1, y1, x2, y2) <= pad) {
        return true;
      }
    }

    return false;
  }

  isPointNearPathNode(x, y, node, allNodes = []) {
    const pts = node.points || [];
    if (pts.length < 4) return false;

    const absPos = this.getAbsolutePosition(node, allNodes);
    const ox = absPos.x;
    const oy = absPos.y;
    const pad = this.options.pathHitPadding;

    for (let i = 0; i < pts.length - 2; i += 2) {
      const x1 = ox + pts[i];
      const y1 = oy + pts[i + 1];
      const x2 = ox + pts[i + 2];
      const y2 = oy + pts[i + 3];

      if (this.distancePointToSegment(x, y, x1, y1, x2, y2) <= pad) {
        return true;
      }
    }

    return false;
  }

  distancePointToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;

    if (dx === 0 && dy === 0) {
      return Math.hypot(px - x1, py - y1);
    }

    const t = Math.max(
      0,
      Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy))
    );

    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return Math.hypot(px - cx, py - cy);
  }

  getAbsolutePosition(node, allNodes) {
    let x = node.x || 0;
    let y = node.y || 0;

    let current = node;
    while (current?.parentId) {
      const parent = allNodes.find((n) => n.id === current.parentId);
      if (!parent) break;
      
      // Basic translation. 
      // Note: Full transform matrix would be better, but this fixes the immediate issue
      x += (parent.x || 0);
      y += (parent.y || 0);
      current = parent;
    }

    return { x, y };
  }

  isPointInRectNode(x, y, node, allNodes = []) {
    const absPos = this.getAbsolutePosition(node, allNodes);
    const bounds = this.getTransformedRectBounds({ ...node, x: absPos.x, y: absPos.y });
    if (!bounds) return false;

    const pad = this.options.pointHitPadding;
    return (
      x >= bounds.x - pad &&
      x <= bounds.x + bounds.width + pad &&
      y >= bounds.y - pad &&
      y <= bounds.y + bounds.height + pad
    );
  }

  getTransformedRectBounds(node) {
    const x = node.x || 0;
    const y = node.y || 0;
    const sx = node.scaleX || 1;
    const sy = node.scaleY || 1;
    const width = (node.w || node.width || 0) * sx;
    const height = (node.h || node.height || 0) * sy;
    const rotation = node.rotation || 0;

    if (!width || !height) return null;
    if (!rotation) return { x, y, width, height };

    const rad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const cx = x + width / 2;
    const cy = y + height / 2;

    const corners = [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ].map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      return {
        x: cx + dx * cos - dy * sin,
        y: cy + dx * sin + dy * cos,
      };
    });

    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);

    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    };
  }
}
