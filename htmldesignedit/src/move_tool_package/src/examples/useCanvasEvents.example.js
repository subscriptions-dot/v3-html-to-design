/**
 * EXAMPLE INTEGRATION
 * Adapt these snippets into your existing useCanvasEvents.js
 */

import { useRef, useState } from "react";
import MoveTool from "../tools/MoveTool";

// refs/state
const moveToolRef = useRef(new MoveTool());
const isMouseDownRef = useRef(false);
const [marquee, setMarquee] = useState(null);

function applySelectionAction(action) {
  if (!action) return;

  switch (action.type) {
    case "replace-selection":
      setSelected(action.targetId);
      return;

    case "toggle-selection":
      toggleSelection(action.targetId, true);
      return;

    case "keep-selection":
      return;

    case "clear-selection":
      setSelected(null);
      return;

    case "replace-many":
      if (!action.targetIds?.length) {
        setSelected(null);
      } else if (typeof setSelectedIds === "function") {
        setSelectedIds(action.targetIds);
      } else {
        setSelected(action.targetIds);
      }
      return;

    case "add-many":
      if (!action.targetIds?.length) return;
      action.targetIds.forEach((id) => toggleSelection(id, true));
      return;

    default:
      return;
  }
}

const handleMouseDown = (e) => {
  const stage = stageRef.current;
  if (!stage) return;

  const ptr = getArtboardPointerFromStage(stage);
  if (!ptr) return;

  isMouseDownRef.current = true;

  if (activeTool !== "select" && activeTool !== "move") return;

  // IMPORTANT: topmost-first for point hit testing
  const allNodes = [...useEditorStore.getState().nodes].reverse();
  const selectedIds = useEditorStore.getState().selectedIds;
  const { autoSelectMode } = useEditorStore.getState();

  const result = moveToolRef.current.handlePointerDown({
    x: ptr.x,
    y: ptr.y,
    nodes: allNodes,
    selectedIds,
    shiftKey: !!e.evt.shiftKey,
    autoSelectMode,
  });

  applySelectionAction(result.selectionAction);

  if (result.type === "object-hit" && result.targetId) {
    const latestNodes = useEditorStore.getState().nodes;
    const latestSelectedIds = useEditorStore.getState().selectedIds;

    moveToolRef.current.primeMoveSelection({
      targetId: result.targetId,
      selectedIds: latestSelectedIds,
      nodes: latestNodes,
    });

    setMarquee(null);
    return;
  }

  if (result.type === "empty-hit") {
    setMarquee(result.marqueeRect || null);
  }
};

const handleMouseMove = (e) => {
  if (!isMouseDownRef.current) return;
  if (activeTool !== "select" && activeTool !== "move") return;

  const stage = stageRef.current;
  if (!stage) return;

  const ptr = getArtboardPointerFromStage(stage);
  if (!ptr) return;

  const result = moveToolRef.current.handlePointerMove({
    x: ptr.x,
    y: ptr.y,
  });

  if (result.type === "move-drag") {
    if (result.updates && Object.keys(result.updates).length) {
      updateMultipleNodes(result.updates);
    }
    return;
  }

  if (result.type === "marquee-drag") {
    setMarquee(result.marqueeRect || null);
  }
};

const handleMouseUp = (e) => {
  isMouseDownRef.current = false;

  if (activeTool !== "select" && activeTool !== "move") return;

  const stage = stageRef.current;
  if (!stage) return;

  const ptr = getArtboardPointerFromStage(stage);
  if (!ptr) return;

  const latestNodes = useEditorStore.getState().nodes;
  const { autoSelectMode } = useEditorStore.getState();

  const result = moveToolRef.current.handlePointerUp({
    x: ptr.x,
    y: ptr.y,
    nodes: latestNodes,
    shiftKey: !!e.evt.shiftKey,
    autoSelectMode,
    getNodeRect: (node) => {
      const konvaNode = stageRef.current?.findOne?.(`#node-${node.id}`);
      if (!konvaNode) return null;
      return getNodeRectInArtboardSpace(konvaNode, stageRef.current);
    },
  });

  if (result.type === "move-end") {
    if (result.shouldCommitHistory) pushHistory();
    setMarquee(null);
    return;
  }

  if (result.type === "marquee-end") {
    applySelectionAction(result.selectionAction);
    setMarquee(null);
    return;
  }

  setMarquee(null);
};
