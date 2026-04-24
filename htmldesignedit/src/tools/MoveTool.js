/**
 * MoveTool
 * Interaction state machine for:
 * - click to select
 * - shift multi-select
 * - drag selected nodes to move
 * - empty-area drag marquee
 *
 * IMPORTANT:
 * - This class manages interaction state only.
 * - Store mutations are done via callbacks passed from outside.
 */

import SelectionEngine from "./SelectionEngine";

export default class MoveTool {
  constructor(options = {}) {
    this.selectionEngine =
      options.selectionEngine || new SelectionEngine(options.selectionOptions);

    this.settings = {
      autoSelect: true,
      autoSelectMode: "layer",
      showTransformControls: true,
      dragThreshold: 3,
      ...options.settings,
    };

    this.state = this.getInitialState();
  }

  getInitialState() {
    return {
      mode: "none", // 'none' | 'drag-move' | 'drag-marquee'
      pointerStart: null,
      pointerCurrent: null,
      dragTargetId: null,
      moved: false,
      marqueeRect: null,
      initialPositions: new Map(),
    };
  }

  reset() {
    this.state = this.getInitialState();
  }

  setAutoSelect(value) {
    this.settings.autoSelect = value;
  }

  setAutoSelectMode(value) {
    this.settings.autoSelectMode = value;
  }

  setSnapSettings(settings) {
    this.settings.snap = { ...this.settings.snap, ...settings };
  }

  setCanvasBounds(width, height) {
    this.settings.canvasBounds = { width, height };
  }

  handlePointerDown({
    x,
    y,
    nodes,
    selectedIds,
    shiftKey = false,
    autoSelectMode = this.settings.autoSelectMode,
    getNodeRect = null,
  }) {
    // If auto-select is OFF, we only care about already selected items
    const canPickNew = this.settings.autoSelect !== false;

    const result = this.selectionEngine.resolveTargetAtPoint({
      x,
      y,
      nodes,
      autoSelectMode,
      getNodeRect,
    });

    // If we hit something
    if (result.hit && result.targetId) {
      const targetId = result.targetId;
      const isAlreadySelected = selectedIds.includes(targetId);

      // If we are NOT allowed to pick new and this isn't selected, treat as empty-hit
      if (!canPickNew && !isAlreadySelected && !shiftKey) {
         // Fall through to marquee logic below
      } else {
        let selectionAction = null;
        if (shiftKey) {
          selectionAction = { type: "toggle-selection", targetId };
        } else if (!isAlreadySelected) {
          selectionAction = { type: "replace-selection", targetId };
        } else {
          selectionAction = { type: "keep-selection", targetId };
        }

        this.state = {
          ...this.getInitialState(),
          mode: "drag-move",
          pointerStart: { x, y },
          pointerCurrent: { x, y },
          dragTargetId: targetId,
        };

        return {
          type: "object-hit",
          targetId,
          selectionAction,
          interaction: this.state,
        };
      }
    }

    this.state = {
      ...this.getInitialState(),
      mode: "drag-marquee",
      pointerStart: { x, y },
      pointerCurrent: { x, y },
      dragTargetId: null,
      marqueeRect: { x, y, width: 0, height: 0 },
    };

    return {
      type: "empty-hit",
      selectionAction: shiftKey
        ? { type: "keep-selection" }
        : { type: "clear-selection" },
      interaction: this.state,
      marqueeRect: this.state.marqueeRect,
    };
  }

  primeMoveSelection({ targetId, selectedIds, nodes }) {
    const idsToTrack = selectedIds.includes(targetId) ? selectedIds : [targetId];
    
    // Filter to only move the top-most selected items in any hierarchy
    // (Prevents double-movement when both group and child are selected)
    const topLevelIds = idsToTrack.filter(id => {
      const node = nodes.find(n => n.id === id);
      if (!node || !node.parentId) return true;
      // If any ancestor is also in the selection, skip this node
      let curr = node;
      while (curr.parentId) {
        if (idsToTrack.includes(curr.parentId)) return false;
        const parent = nodes.find(n => n.id === curr.parentId);
        if (!parent) break;
        curr = parent;
      }
      return true;
    });

    this.state.initialPositions = new Map();
    topLevelIds.forEach((id) => {
      const node = nodes.find((n) => n.id === id);
      if (node) {
        this.state.initialPositions.set(id, {
          x: node.x || 0,
          y: node.y || 0,
        });
      }
    });
  }

  handlePointerMove({ x, y, nodes = [] }) {
    if (!this.state.pointerStart || this.state.mode === "none") {
      return { type: "noop" };
    }

    this.state.pointerCurrent = { x, y };

    if (this.state.mode === "drag-move") {
      const dx = x - this.state.pointerStart.x;
      const dy = y - this.state.pointerStart.y;
      const distance = Math.hypot(dx, dy);

      if (distance < this.settings.dragThreshold) {
        return { type: "move-pending", dx: 0, dy: 0 };
      }

      this.state.moved = true;

      const updates = {};
      this.state.initialPositions.forEach((initial, id) => {
        const node = nodes.find((n) => n.id === id);
        if (!node) return;

        let deltaX = dx;
        let deltaY = dy;

        // If the node has a parent, we must transform the artboard delta into parent space
        if (node.parentId) {
          const parent = nodes.find((n) => n.id === node.parentId);
          if (parent) {
            const rad = ((-parent.rotation || 0) * Math.PI) / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const sx = parent.scaleX || 1;
            const sy = parent.scaleY || 1;

            // Rotate and scale the delta
            deltaX = (dx * cos - dy * sin) / sx;
            deltaY = (dx * sin + dy * cos) / sy;
          }
        }

        updates[id] = {
          x: initial.x + deltaX,
          y: initial.y + deltaY,
        };
      });

      return {
        type: "move-drag",
        dx,
        dy,
        moved: true,
        updates,
      };
    }

    if (this.state.mode === "drag-marquee") {
      const marqueeRect = {
        x: Math.min(this.state.pointerStart.x, x),
        y: Math.min(this.state.pointerStart.y, y),
        width: Math.abs(x - this.state.pointerStart.x),
        height: Math.abs(y - this.state.pointerStart.y),
      };

      this.state.marqueeRect = marqueeRect;
      this.state.moved =
        marqueeRect.width >= this.settings.dragThreshold ||
        marqueeRect.height >= this.settings.dragThreshold;

      return {
        type: "marquee-drag",
        marqueeRect,
        moved: this.state.moved,
      };
    }

    return { type: "noop" };
  }

  handlePointerUp({
    x,
    y,
    nodes,
    shiftKey = false,
    autoSelectMode = this.settings.autoSelectMode,
    getNodeRect = null,
  }) {
    const currentState = this.state;

    if (currentState.mode === "drag-move") {
      const wasMoved = currentState.moved;
      const targetId = currentState.dragTargetId;

      this.reset();

      return {
        type: "move-end",
        wasMoved,
        targetId,
        shouldCommitHistory: wasMoved,
      };
    }

    if (currentState.mode === "drag-marquee") {
      const marqueeRect = currentState.marqueeRect;
      const isBigEnough =
        marqueeRect &&
        marqueeRect.width >= this.settings.dragThreshold &&
        marqueeRect.height >= this.settings.dragThreshold;

      let hitIds = [];
      if (isBigEnough) {
        hitIds = this.selectionEngine.resolveTargetsInMarquee({
          marqueeRect,
          nodes,
          autoSelectMode,
          getNodeRect,
        });
      }

      this.reset();

      return {
        type: "marquee-end",
        marqueeRect,
        hitIds,
        isBigEnough,
        selectionAction: shiftKey
          ? { type: "add-many", targetIds: hitIds }
          : { type: "replace-many", targetIds: hitIds },
      };
    }

    this.reset();
    return { type: "noop" };
  }
}
