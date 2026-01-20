export class SmartSnapEngine {
  constructor() {
    this.threshold = 5;
    this.snapToCanvas = true;
    this.snapToLayers = true;
    this.snapToGuides = true;
    this.showGuides = true;
  }

  setThreshold(value) {
    this.threshold = Math.max(1, Math.min(50, value));
  }

  calculateSnapTargets(page, nodes, guides, excludeIds = []) {
    const targets = { h: [], v: [] };

    if (this.snapToCanvas) {
      targets.h.push({ pos: 0, type: 'canvas', label: 'Top' });
      targets.h.push({ pos: page.height / 2, type: 'canvas-center', label: 'Center H' });
      targets.h.push({ pos: page.height, type: 'canvas', label: 'Bottom' });
      targets.v.push({ pos: 0, type: 'canvas', label: 'Left' });
      targets.v.push({ pos: page.width / 2, type: 'canvas-center', label: 'Center V' });
      targets.v.push({ pos: page.width, type: 'canvas', label: 'Right' });
    }

    if (this.snapToGuides && guides) {
      guides.forEach(g => {
        if (g.orientation === 'h') {
          targets.h.push({ pos: g.pos, type: 'guide', label: `Guide ${g.pos}` });
        } else {
          targets.v.push({ pos: g.pos, type: 'guide', label: `Guide ${g.pos}` });
        }
      });
    }

    if (this.snapToLayers) {
      nodes.forEach(n => {
        if (excludeIds.includes(n.id) || !n.visible || n.locked) return;
        
        const bounds = this.getNodeBounds(n);
        targets.h.push({ pos: bounds.top, type: 'layer', label: n.name || n.id, nodeId: n.id });
        targets.h.push({ pos: bounds.centerY, type: 'layer-center', label: n.name || n.id, nodeId: n.id });
        targets.h.push({ pos: bounds.bottom, type: 'layer', label: n.name || n.id, nodeId: n.id });
        targets.v.push({ pos: bounds.left, type: 'layer', label: n.name || n.id, nodeId: n.id });
        targets.v.push({ pos: bounds.centerX, type: 'layer-center', label: n.name || n.id, nodeId: n.id });
        targets.v.push({ pos: bounds.right, type: 'layer', label: n.name || n.id, nodeId: n.id });
      });
    }

    return targets;
  }

  getNodeBounds(n) {
    const x = n.x || 0;
    const y = n.y || 0;
    let w = n.w || n.width || 0;
    let h = n.h || n.height || 0;

    if (n.type === 'circle') {
      const r = n.radius || 0;
      return {
        left: x - r,
        right: x + r,
        top: y - r,
        bottom: y + r,
        centerX: x,
        centerY: y,
        width: r * 2,
        height: r * 2
      };
    }

    if (n.type === 'star' || n.type === 'polygon') {
      const r = n.outerRadius || n.radius || 50;
      return {
        left: x - r,
        right: x + r,
        top: y - r,
        bottom: y + r,
        centerX: x,
        centerY: y,
        width: r * 2,
        height: r * 2
      };
    }

    return {
      left: x,
      right: x + w,
      top: y,
      bottom: y + h,
      centerX: x + w / 2,
      centerY: y + h / 2,
      width: w,
      height: h
    };
  }

  snap(movingBounds, targets) {
    const result = {
      x: null,
      y: null,
      snapLinesH: [],
      snapLinesV: [],
      snapped: false
    };

    const edges = {
      h: [
        { edge: 'top', pos: movingBounds.top },
        { edge: 'centerY', pos: movingBounds.centerY },
        { edge: 'bottom', pos: movingBounds.bottom }
      ],
      v: [
        { edge: 'left', pos: movingBounds.left },
        { edge: 'centerX', pos: movingBounds.centerX },
        { edge: 'right', pos: movingBounds.right }
      ]
    };

    let bestH = { dist: Infinity, snap: null, line: null };
    let bestV = { dist: Infinity, snap: null, line: null };

    edges.h.forEach(edge => {
      targets.h.forEach(target => {
        const dist = Math.abs(edge.pos - target.pos);
        if (dist < this.threshold && dist < bestH.dist) {
          const offset = target.pos - edge.pos;
          bestH = {
            dist,
            snap: movingBounds.top + offset,
            line: { pos: target.pos, type: target.type }
          };
        }
      });
    });

    edges.v.forEach(edge => {
      targets.v.forEach(target => {
        const dist = Math.abs(edge.pos - target.pos);
        if (dist < this.threshold && dist < bestV.dist) {
          const offset = target.pos - edge.pos;
          bestV = {
            dist,
            snap: movingBounds.left + offset,
            line: { pos: target.pos, type: target.type }
          };
        }
      });
    });

    if (bestH.snap !== null) {
      result.y = bestH.snap;
      result.snapLinesH.push(bestH.line);
      result.snapped = true;
    }

    if (bestV.snap !== null) {
      result.x = bestV.snap;
      result.snapLinesV.push(bestV.line);
      result.snapped = true;
    }

    return result;
  }

  snapAngle(angle, snapAngles = [0, 15, 30, 45, 60, 90, 120, 135, 150, 180, -15, -30, -45, -60, -90, -120, -135, -150, -180]) {
    const threshold = 3;
    for (const snapAngle of snapAngles) {
      if (Math.abs(angle - snapAngle) < threshold) {
        return snapAngle;
      }
    }
    return angle;
  }
}
