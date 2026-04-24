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

  handlePointerDown({
    x,
    y,
    nodes,
    selectedIds,
    shiftKey = false,
    autoSelectMode = this.settings.autoSelectMode,
  }) {
    const result = this.selectionEngine.resolveTargetAtPoint({
      x,
      y,
      nodes,
      autoSelectMode,
    });

    if (result.hit && result.targetId) {
      const targetId = result.targetId;

      let selectionAction = null;

      if (shiftKey) {
        selectionAction = {
          type: "toggle-selection",
          targetId,
        };
      } else if (!selectedIds.includes(targetId)) {
        selectionAction = {
          type: "replace-selection",
          targetId,
        };
      } else {
        selectionAction = {
          type: "keep-selection",
          targetId,
        };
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
    this.state.initialPositions = new Map();

    idsToTrack.forEach((id) => {
      const node = nodes.find((n) => n.id === id);
      if (node) {
        this.state.initialPositions.set(id, {
          x: node.x || 0,
          y: node.y || 0,
        });
      }
    });
  }

  handlePointerMove({ x, y }) {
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
      this.state.initialPositions.forEach((pos, id) => {
        updates[id] = {
          x: pos.x + dx,
          y: pos.y + dy,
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
