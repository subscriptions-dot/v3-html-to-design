import { useState, useRef, useEffect, useCallback } from "react";
import { logger } from "../utils/logger";
import { nanoid } from "nanoid";
import { useEditorStore } from "../store/editorStore";
import MoveTool from "../tools/MoveTool";
import { TextTool } from "../tools/TextTool";
import { EyedropperTool } from "../tools/EyedropperTool";
import { PaintBucketTool } from "../tools/PaintBucketTool";
import { GradientTool } from "../tools/GradientTool";
import { CloneStampTool } from "../tools/CloneStampTool";
import { HealingBrushTool } from "../tools/HealingBrushTool";
import { PenTool } from "../tools/PenTool";
import { EraserTool } from "../tools/EraserTool";
import { SimpleMaskPainter } from "../utils/SimpleMaskPainter";
import { checkBackendHealth, requestU2Net } from "../ai/backendClient";
import { showToast } from "../components/toastService";
import {
  getNodeRectInArtboardSpace,
  captureArtboardImageData,
} from "../utils/canvas/renderUtils";
import {
  createMaskFromLayerPixels,
  countMaskPixels,
  getMaskSideTouches,
  buildAdaptivePointMask,
  getEffectiveObjectTolerance,
  extractMaskByBounds,
  placeMaskByBounds,
  extractImageDataByBounds,
  pickBestMaskCandidateForHint,
} from "../utils/canvas/maskUtils";
import {
  getMaskBounds,
  mergeSelectionMasks,
} from "../utils/canvas/selectionUtils";

// Helper to debounce toasts
const toastdedupmap = new Map();
const showToastDedup = (key, msg, type, duration = 3000, cooldown = 2000) => {
  const now = Date.now();
  if (toastdedupmap.has(key) && now - toastdedupmap.get(key) < cooldown) return;
  toastdedupmap.set(key, now);
  showToast(msg, type, duration);
};

// Helper: Get Pointer Position relative to Artboard
export const getArtboardPointerFromStage = (stage) => {
  if (!stage) return null;
  const pointer = stage.getPointerPosition();
  if (!pointer) return null;
  const transform = stage.getAbsoluteTransform().copy();
  transform.invert();
  return transform.point(pointer);
};

export const useCanvasEvents = (stageRef, wrapRef, selectionManager) => {
  const {
    activeTool,
    setActiveTool,
    view, // Now from store
    setViewState, // Not available directly if using slice, need to check store
    activeColor,
    page,
    nodes,
    addNodes,
    updateNode,
    removeNode,
    selectedIds,
    setSelected,
    toggleSelection,
    pushHistory,
    updateMultipleNodes,
    addGuide,
    updateGuide,
    rulersEnabled,
    autoSelect,
    autoSelectMode,
    activeMaskLayerId,
  } = useEditorStore();
  const activeMaskNode = useEditorStore((s) => {
    if (!s.activeMaskLayerId) return null;
    return s.nodes.find((n) => n.id === s.activeMaskLayerId) || null;
  });

  // We need to access setViewState from store if it exists, or update store directly
  // editorStore.js usually has setViewState or setView.
  // Assuming setViewState updates the 'view' slice in store.
  const setView = useEditorStore((s) => s.setView); // Check if this exists in store
  // If not, we might need to use direct updates.
  // Re-checking store: "Lifted view state (zoom/pan) to editorStore" -> YES.

  // --- REFS (Moved from CanvasStage) ---
  const startPos = useRef({ x: null, y: null });
  const lastPanPosition = useRef({ x: null, y: null });
  const dragInitiatedOnLayer = useRef(null);
  // ── Explicit interaction state machine ──────────────────────────────────
  // mode: 'none' | 'drag-move' | 'drag-marquee'
  const interactionRef = useRef({ mode: 'none', pointerStart: null, dragTargetId: null, marqueeRect: null });
  const drawingId = useRef(null);
  const isDrawingTextRef = useRef(false);
  const textAreaTargetRef = useRef(null);
  const refineSessionOriginalMaskRef = useRef(null);
  const refineSessionLayerIdRef = useRef(null);

  // Tool Instances
  const moveToolRef = useRef(new MoveTool({ settings: { dragThreshold: 3 } }));
  const textToolRef = useRef(new TextTool());

  // Selection action dispatcher
  const applySelectionAction = (action) => {
    if (!action) return;
    switch (action.type) {
      case 'replace-selection': setSelected(action.targetId); break;
      case 'toggle-selection':  toggleSelection(action.targetId, true); break;
      case 'keep-selection':    break;
      case 'clear-selection':   setSelected(null); break;
      case 'replace-many':
        if (!action.targetIds?.length) setSelected(null);
        else setSelected(action.targetIds);
        break;
      case 'add-many':
        if (action.targetIds?.length) action.targetIds.forEach(id => toggleSelection(id, true));
        break;
      default: break;
    }
  };
  const penToolRef = useRef(new PenTool());
  const eyedropperToolRef = useRef(new EyedropperTool());
  const paintBucketToolRef = useRef(new PaintBucketTool());
  const gradientToolRef = useRef(new GradientTool());
  const simpleMaskPainterRef = useRef(new SimpleMaskPainter());
  const stampToolRef = useRef(new CloneStampTool());
  const healingToolRef = useRef(new HealingBrushTool());
  const eraserToolRef = useRef(new EraserTool());
  // lasso polygon state
  const lassoPointsRef = useRef([]);
  const polygonPointsRef = useRef([]);

  // --- STATE (Moved from CanvasStage) ---
  const [isMouseDown, setIsMouseDown] = useState(false);
  const isMouseDownRef = useRef(false); // sync ref for use in event handlers
  const [isPanning, setIsPanning] = useState(false);
  const [marquee, setMarquee] = useState(null);
  const [penToolState, setPenToolState] = useState(null);
  const [textCreationBox, setTextCreationBox] = useState(null);
  const [brushCursorPreview, setBrushCursorPreview] = useState(null);
  const [gradientPreview, setGradientPreview] = useState(null);
  const [cropRect, setCropRect] = useState(null);
  const [draggingGuide, setDraggingGuide] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [objectSelectionRegion, setObjectSelectionRegion] = useState(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const isPanningRef = useRef(false);
  const brushWorkingMaskRef = useRef(null);
  const maskBrushRef = useRef(null); // for painting on layer mask
  const maskPainterReadyRef = useRef(false);
  const maskPainterInitPromiseRef = useRef(null);
  const maskPainterLayerIdRef = useRef(null);
  const maskStrokeQueueRef = useRef([]);
  const maskRedrawRafRef = useRef(null);
  const maskStrokeRafRef = useRef(null);

  const getLayerIdFromEventTarget = (target) => {
    let current = target;
    while (current) {
      if (typeof current.id === "function") {
        const rawId = current.id();
        if (rawId && rawId.startsWith("node-")) return rawId.slice(5);
      }
      current = typeof current.getParent === "function" ? current.getParent() : null;
    }
    return null;
  };

  const applyPanDelta = useCallback((clientX, clientY) => {
    const prev = lastPanPosition.current;
    if (prev.x === null || prev.y === null) {
      lastPanPosition.current = { x: clientX, y: clientY };
      return;
    }

    const dx = clientX - prev.x;
    const dy = clientY - prev.y;
    if (dx === 0 && dy === 0) return;

    lastPanPosition.current = { x: clientX, y: clientY };
    if (!setView) return;

    const currentView = useEditorStore.getState().view || { scale: 1, x: 0, y: 0 };
    setView({ x: currentView.x + dx, y: currentView.y + dy });
  }, [setView]);

  const resetPenDraft = useCallback(() => {
    penToolRef.current.reset();
    setPenToolState(null);
  }, []);

  const discardPenDraft = useCallback(() => {
    penToolRef.current.cancel();
    resetPenDraft();
  }, [resetPenDraft]);

  const commitPenDraft = useCallback(() => {
    const penTool = penToolRef.current;
    if (!penTool || penTool.points.length < 2) {
      resetPenDraft();
      return null;
    }

    penTool.finish();
    const pathNode = penTool.createPathNode();
    if (pathNode) {
      addNodes([pathNode]);
      setSelected(pathNode.id);
    }
    resetPenDraft();
    return pathNode;
  }, [addNodes, resetPenDraft, setSelected]);

  // --- EFFECTS ---

  // Check Backend Health
  useEffect(() => {
    checkBackendHealth()
      .then((ok) => {
        if (!ok) logger.warn("AI Backend not reachable");
      })
      .catch((e) => logger.warn("AI Backend check failed", e));
  }, []);

  // Key Listeners for Spacebar Panning
  useEffect(() => {
    const handleKeyDown = (e) => {
      const activeEl = document?.activeElement;
      const tag = activeEl?.tagName || "";
      const isEditingText =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        !!activeEl?.isContentEditable;
      if (e.code === "Space" && !isSpacePressed && !isEditingText) {
        e.preventDefault();
        setIsSpacePressed(true);
      }
    };
    const handleKeyUp = (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        setIsSpacePressed(false);
        setIsPanning(false);
        isPanningRef.current = false;
        lastPanPosition.current = { x: null, y: null };
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [isSpacePressed]);

  useEffect(() => {
    isPanningRef.current = isPanning;
  }, [isPanning]);

  // Keep panning responsive even when cursor leaves the stage while dragging.
  useEffect(() => {
    const handleGlobalMouseMove = (evt) => {
      if (!isPanningRef.current) return;
      applyPanDelta(evt.clientX, evt.clientY);
    };

    window.addEventListener("mousemove", handleGlobalMouseMove);
    window.addEventListener("pointermove", handleGlobalMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("pointermove", handleGlobalMouseMove);
    };
  }, [applyPanDelta]);

  // Safety fallback: release drag/marquee when pointer is released outside stage.
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (!isMouseDown && !isPanning && !marquee) return;
      setIsMouseDown(false);
      isMouseDownRef.current = false;
      setIsPanning(false);
      isPanningRef.current = false;
      lastPanPosition.current = { x: null, y: null };
      moveToolRef.current.handleMouseUp();
      if (activeTool === "selection-brush") {
        selectionManager.flushPendingBrushMask();
        brushWorkingMaskRef.current = null;
      }
      if (marquee) setMarquee(null);
      setObjectSelectionRegion(null);
      dragInitiatedOnLayer.current = null;
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    window.addEventListener("pointerup", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mouseup", handleGlobalMouseUp);
      window.removeEventListener("pointerup", handleGlobalMouseUp);
    };
  }, [activeTool, isMouseDown, isPanning, marquee, selectionManager]);

  // Cleanup tool state when switching tools
  useEffect(() => {
    logger.info(`🔧 Tool switched to: ${activeTool}`);

    // Reset all tool instances
    moveToolRef.current.reset();
    textToolRef.current.reset();
    textAreaTargetRef.current = null;
    if (activeTool !== 'clone-stamp') { stampToolRef.current.reset(); }
    if (activeTool !== 'healing-brush') { healingToolRef.current.reset(); }
    if (activeTool !== 'lasso') { lassoPointsRef.current = []; }
    if (activeTool !== 'polygon-select') { polygonPointsRef.current = []; }

    // Clear drawing/interaction states
    setMarquee(null);
    setObjectSelectionRegion(null);
    setIsMouseDown(false);
    setIsPanning(false);
    isPanningRef.current = false;
    lastPanPosition.current = { x: null, y: null };
    dragInitiatedOnLayer.current = null;
    startPos.current = { x: null, y: null };
    drawingId.current = null;

    // Clear tool-specific overlays
    if (activeTool !== "crop") {
      setCropRect(null);
    }

    if (activeTool !== "selection-brush") {
      selectionManager.flushPendingBrushMask();
      selectionManager.resetSelectionStrokeHistory();
      brushWorkingMaskRef.current = null;
      setBrushCursorPreview(null);
    }
    // Pen tool reset
    if (activeTool !== "pen") {
      const penTool = penToolRef.current;
      if (penTool.isDrawing && penTool.points.length >= 2) {
        commitPenDraft();
      } else {
        discardPenDraft();
      }
    }

    // Mask painting cleanup
    if (activeTool !== "brush" && activeTool !== "eraser") {
      const painter = simpleMaskPainterRef.current;
      if (painter.canvas) {
        painter.destroy();
      }
      maskStrokeQueueRef.current = [];
      if (maskStrokeRafRef.current) {
        window.cancelAnimationFrame(maskStrokeRafRef.current);
        maskStrokeRafRef.current = null;
      }
    }

    logger.info("✅ Tool state cleaned up");
  }, [activeTool, commitPenDraft, discardPenDraft]);

  // Initialize/cleanup mask canvas when activeMaskLayerId changes
  useEffect(() => {
    const painter = simpleMaskPainterRef.current;
    
    maskPainterReadyRef.current = false;
    maskPainterInitPromiseRef.current = null;
    maskPainterLayerIdRef.current = activeMaskLayerId || null;

    if (activeMaskLayerId && activeMaskNode?.layerMask) {
      const w = Math.max(1, Math.round(activeMaskNode.w || activeMaskNode.width || 100));
      const h = Math.max(1, Math.round(activeMaskNode.h || activeMaskNode.height || 100));
      const initPromise = painter.init(activeMaskNode.layerMask.src, w, h).then(() => {
        if (maskPainterLayerIdRef.current === activeMaskLayerId) {
          maskPainterReadyRef.current = painter.isReady();
        }
      }).catch(err => {
        logger.error('Mask canvas init error:', err);
      });
      maskPainterInitPromiseRef.current = initPromise;
    } else {
      // Cleanup when mask is deactivated
      if (painter.canvas) {
        painter.destroy();
      }
    }
  }, [activeMaskLayerId, activeMaskNode?.layerMask?.src, activeMaskNode?.w, activeMaskNode?.h, activeMaskNode?.width, activeMaskNode?.height]);

  const waitForMaskPainter = useCallback(async () => {
    const painter = simpleMaskPainterRef.current;
    if (painter.isReady()) {
      maskPainterReadyRef.current = true;
      return true;
    }
    const pending = maskPainterInitPromiseRef.current;
    if (pending) {
      try {
        await pending;
      } catch (err) {
        logger.error('Mask painter warmup failed:', err);
      }
    }
    const ready = painter.isReady();
    maskPainterReadyRef.current = ready;
    return ready;
  }, []);

  const scheduleMaskRedraw = useCallback(() => {
    if (maskRedrawRafRef.current) return;
    maskRedrawRafRef.current = window.requestAnimationFrame(() => {
      maskRedrawRafRef.current = null;
      stageRef.current?.batchDraw?.();
    });
  }, [stageRef]);

  const flushMaskStrokeQueue = useCallback(() => {
    const painter = simpleMaskPainterRef.current;
    const queue = maskStrokeQueueRef.current;
    if (!painter.isDrawing || !painter.isReady() || queue.length === 0) {
      return;
    }

    while (queue.length > 0) {
      const item = queue.shift();
      painter.continueStroke(
        item.x,
        item.y,
        item.size,
        item.hardness,
        item.color,
        item.pressure,
      );
    }
    scheduleMaskRedraw();
  }, [scheduleMaskRedraw]);

  const scheduleMaskStrokeFlush = useCallback(() => {
    if (maskStrokeRafRef.current) return;
    maskStrokeRafRef.current = window.requestAnimationFrame(() => {
      maskStrokeRafRef.current = null;
      flushMaskStrokeQueue();
    });
  }, [flushMaskStrokeQueue]);

  const pushMaskStrokePoint = useCallback((point) => {
    maskStrokeQueueRef.current.push(point);
    scheduleMaskStrokeFlush();
  }, [scheduleMaskStrokeFlush]);

  useEffect(() => () => {
    if (maskRedrawRafRef.current) {
      window.cancelAnimationFrame(maskRedrawRafRef.current);
      maskRedrawRafRef.current = null;
    }
    if (maskStrokeRafRef.current) {
      window.cancelAnimationFrame(maskStrokeRafRef.current);
      maskStrokeRafRef.current = null;
    }
  }, []);

  // --- HANDLERS ---

  const handleWheel = (e) => {
    if (!setView) return; // Guard
    e.evt.preventDefault();

    const stage = e.target.getStage();
    const oldScale = view.scale;
    const pointer = stage.getPointerPosition();

    // Calculate new scale
    const scaleBy = 1.05;
    const newScale =
      e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
    const clampedScale = Math.max(0.05, Math.min(10, newScale));

    const mousePointTo = {
      x: (pointer.x - view.x) / oldScale,
      y: (pointer.y - view.y) / oldScale,
    };

    const newPos = {
      x: pointer.x - mousePointTo.x * clampedScale,
      y: pointer.y - mousePointTo.y * clampedScale,
    };

    // Use global setView from store
    setView({ scale: clampedScale, ...newPos });
  };

  const RULER_THICKNESS = rulersEnabled ? 20 : 0;

  const handleDragGuideStart = (orientation, e) => {
    e.cancelBubble = true;
    setDraggingGuide({ isNew: true, orientation });
  };

  const handleMouseDown = async (e) => {
    setIsMouseDown(true);
    isMouseDownRef.current = true;

    const stage = stageRef.current;
    if (!stage) return;
    const ptr = getArtboardPointerFromStage(stage);
    if (!ptr) return;

    if (activeTool === "hand" || isSpacePressed) {
      setIsPanning(true);
      isPanningRef.current = true;
      lastPanPosition.current = { x: e.evt.clientX, y: e.evt.clientY };
      return;
    }

    if (activeTool === "zoom") {
       // Zoom click logic (same as original)
       const stage = e.target.getStage();
       const pointer = stage.getPointerPosition();
       const oldScale = view.scale;
       const scaleBy = 1.2;
       const newScale = e.evt.altKey ? oldScale / scaleBy : oldScale * scaleBy;
       const clampedScale = Math.max(0.05, Math.min(10, newScale));
       const mousePointTo = {
        x: (pointer.x - view.x) / oldScale,
        y: (pointer.y - view.y) / oldScale,
       };
       const newPos = {
        x: pointer.x - mousePointTo.x * clampedScale,
        y: pointer.y - mousePointTo.y * clampedScale,
       };
       setView({ scale: clampedScale, ...newPos });
       return;
    }

    if (activeTool === 'pen') {
       const penTool = penToolRef.current;
       penTool.setStrokeColor(activeColor || "#000000");
       const result = penTool.handleMouseDown(ptr.x, ptr.y, e.evt.shiftKey, e.evt.altKey);
       // ... existing pen logic
       return;
    }

    // Text Tool
    if (activeTool === "text") {
       e.cancelBubble = true;
       const textTool = textToolRef.current;
       const visibleLayers = nodes.filter((n) => n.visible !== false && !n.locked);
       const clickedLayer = textTool.findTextLayerAtPoint(
         ptr.x,
         ptr.y,
         visibleLayers,
         (layer) => {
           const liveStage = stageRef.current;
           if (!liveStage) return null;
           const konvaNode = liveStage.findOne(`#node-${layer.id}`);
           if (!konvaNode) return layer.textBounds || null;
           return getNodeRectInArtboardSpace(konvaNode, liveStage);
         },
       );

       if (clickedLayer) {
           // Photoshop behavior: Single click with text tool = immediately start editing
           const getLiveRect = (layer) => {
             const liveStage = stageRef.current;
             if (!liveStage) return layer.textBounds || null;
             const konvaNode = liveStage.findOne(`#node-${layer.id}`);
             if (!konvaNode) return layer.textBounds || null;
             return getNodeRectInArtboardSpace(konvaNode, liveStage);
           };
           const caret = textTool.getCaretIndexAtPoint
             ? textTool.getCaretIndexAtPoint(ptr.x, ptr.y, clickedLayer, getLiveRect)
             : (clickedLayer.text || "").length;
           setSelected(clickedLayer.id);
           updateNode(clickedLayer.id, {
             _isEditing: true,
             _editingSelectionStart: caret,
             _editingSelectionEnd: caret,
           }, { withHistory: false });
           textAreaTargetRef.current = null;
           return;
       }

       // Start creating new text
       // We need `findAreaTypeTargetAtPoint` logic? 
       // It seems to be a helper in CanvasStage logic.
       // For now, simplify:
       textAreaTargetRef.current = null; // Simplified
       isDrawingTextRef.current = true;
       startPos.current = { x: ptr.x, y: ptr.y };
       setTextCreationBox({ x: ptr.x, y: ptr.y, width: 0, height: 0 });
       return;
    }

    // Eyedropper
    if (activeTool === "eyedropper") {
        e.cancelBubble = true;
        const stage = stageRef.current;
        if (!stage) return;
        try {
            const dataURL = stage.toDataURL({ pixelRatio: 1 / view.scale });
            const img = new Image();
            img.onload = () => {
                const tempCanvas = document.createElement("canvas");
                tempCanvas.width = stage.width() / view.scale;
                tempCanvas.height = stage.height() / view.scale;
                const tempCtx = tempCanvas.getContext("2d");
                tempCtx.drawImage(img, 0, 0, tempCanvas.width, tempCanvas.height);
                const pixel = tempCtx.getImageData(
                    Math.round(ptr.x + view.x / view.scale),
                    Math.round(ptr.y + view.y / view.scale),
                    1, 1
                ).data;
                const hex = eyedropperToolRef.current.rgbaToHex(pixel[0], pixel[1], pixel[2], pixel[3]);
                const { setActiveColor, setActiveTool: setTool } = useEditorStore.getState();
                setActiveColor(hex);
                setTool("select");
            };
            img.src = dataURL;
        } catch(err) { logger.error(err); }
        return;
    }

    if (["rect", "circle", "text", "line", "polygon", "star", "marquee", "lasso", "polygon-select", "brush", "eraser", "clone-stamp", "healing-brush", "arrow", "pen"].includes(activeTool) && activeTool !== 'select') {

        // ── CLONE STAMP ──────────────────────────────────────────────
        if (activeTool === 'clone-stamp') {
          if (e.evt.altKey) {
            // Alt+Click: set source point
            stampToolRef.current.setSource(ptr.x, ptr.y);
            showToast('Clone source set', 'info', 1500);
          } else {
            // Paint: get source image from selected layer
            const { selectedIds: sIds, nodes: storeNodes, brushSize, brushHardness } = useEditorStore.getState();
            const srcNode = storeNodes.find(n => sIds.includes(n.id) && n.type === 'image');
            if (!srcNode) { showToast('Select an image layer first', 'warning'); return; }
            if (!stampToolRef.current.sourceSet) { showToast('Alt+Click to set clone source first', 'warning'); return; }
            const img = new Image();
            img.onload = () => {
              const c = document.createElement('canvas');
              c.width = img.width; c.height = img.height;
              const ctx = c.getContext('2d');
              ctx.drawImage(img, 0, 0);
              stampToolRef.current.size = brushSize || 30;
              stampToolRef.current.hardness = (brushHardness || 80) / 100;
              stampToolRef.current.clone(ctx, ctx, ptr.x, ptr.y);
              const newSrc = c.toDataURL('image/png');
              updateNode(srcNode.id, { src: newSrc, imageSrc: newSrc }, { withHistory: true });
            };
            img.src = srcNode.src || srcNode.imageSrc;
          }
          return;
        }

        // ── HEALING BRUSH ─────────────────────────────────────────────
        if (activeTool === 'healing-brush') {
          if (e.evt.altKey) {
            healingToolRef.current.setSource(ptr.x, ptr.y);
            showToast('Healing source set', 'info', 1500);
          } else {
            const { selectedIds: sIds, nodes: storeNodes, brushSize, brushHardness } = useEditorStore.getState();
            const srcNode = storeNodes.find(n => sIds.includes(n.id) && n.type === 'image');
            if (!srcNode) { showToast('Select an image layer first', 'warning'); return; }
            if (!healingToolRef.current.sourceSet) { showToast('Alt+Click to set healing source first', 'warning'); return; }
            const img = new Image();
            img.onload = () => {
              const c = document.createElement('canvas');
              c.width = img.width; c.height = img.height;
              const ctx = c.getContext('2d');
              ctx.drawImage(img, 0, 0);
              healingToolRef.current.size = brushSize || 30;
              healingToolRef.current.hardness = (brushHardness || 80) / 100;
              healingToolRef.current.heal(ctx, ctx, ptr.x, ptr.y);
              const newSrc = c.toDataURL('image/png');
              updateNode(srcNode.id, { src: newSrc, imageSrc: newSrc }, { withHistory: true });
            };
            img.src = srcNode.src || srcNode.imageSrc;
          }
          return;
        }

        // ── LASSO SELECT ──────────────────────────────────────────────
        if (activeTool === 'lasso') {
          lassoPointsRef.current = [ptr.x, ptr.y];
          startPos.current = { x: ptr.x, y: ptr.y };
          setMarquee({ x: ptr.x, y: ptr.y, width: 0, height: 0, type: 'lasso', points: [ptr.x, ptr.y] });
          return;
        }

        // ── POLYGON SELECT ────────────────────────────────────────────
        if (activeTool === 'polygon-select') {
          if (polygonPointsRef.current.length === 0) {
            polygonPointsRef.current = [ptr.x, ptr.y];
            setMarquee({ x: ptr.x, y: ptr.y, width: 0, height: 0, type: 'polygon', points: [ptr.x, ptr.y] });
          } else {
            // Check if closing (click near first point)
            const [fx, fy] = polygonPointsRef.current;
            const dist = Math.sqrt((ptr.x - fx) ** 2 + (ptr.y - fy) ** 2);
            if (dist < 12 && polygonPointsRef.current.length >= 4) {
              // Close polygon — apply as marquee bounding box
              const pts = polygonPointsRef.current;
              const xs = pts.filter((_, i) => i % 2 === 0);
              const ys = pts.filter((_, i) => i % 2 === 1);
              const minX = Math.min(...xs), maxX = Math.max(...xs);
              const minY = Math.min(...ys), maxY = Math.max(...ys);
              setMarquee({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
              polygonPointsRef.current = [];
            } else {
              polygonPointsRef.current.push(ptr.x, ptr.y);
              setMarquee(prev => prev ? { ...prev, points: [...polygonPointsRef.current] } : null);
            }
          }
          return;
        }

        // Eraser tool — draw white/transparent line on canvas
        if (activeTool === 'eraser') {
          const { brushSize } = useEditorStore.getState();
          const id = nanoid();
          startPos.current = { x: ptr.x, y: ptr.y };
          drawingId.current = id;
          addNodes([{ id, type: 'line', points: [0, 0], stroke: '#ffffff', strokeWidth: brushSize || 20,
            lineCap: 'round', lineJoin: 'round', tension: 0.5, fill: null,
            globalCompositeOperation: 'destination-out', x: ptr.x, y: ptr.y,
            opacity: 1, visible: true, name: 'Eraser Stroke' }]);
          return;
        }
        // If brush tool and a mask layer is active, paint on mask instead
        if (activeTool === 'brush') {
          const { activeMaskLayerId, nodes: storeNodes, brushSize, brushHardness, activeColor, manualCutoutTool } = useEditorStore.getState();
          if (activeMaskLayerId) {
            const maskColor = manualCutoutTool === 'restore' ? '#ffffff' : '#000000';
            const maskNode = storeNodes.find(n => n.id === activeMaskLayerId);
            if (maskNode?.layerMask) {
              const painter = simpleMaskPainterRef.current;
              
              const konvaNode = stage.findOne(`#node-${maskNode.id}`);
              if (konvaNode) {
                const transform = konvaNode.getAbsoluteTransform().copy();
                transform.invert();
                const pointerPos = stage.getPointerPosition();
                const localPos = transform.point(pointerPos);

                // Initialize if needed, but prefer the existing warmup promise
                if (!painter.isReady()) {
                  const w = Math.max(1, Math.round(maskNode.w || maskNode.width || 100));
                  const h = Math.max(1, Math.round(maskNode.h || maskNode.height || 100));
                  if (!maskPainterInitPromiseRef.current) {
                    maskPainterInitPromiseRef.current = painter.init(maskNode.layerMask.src, w, h).then(() => {
                      if (maskPainterLayerIdRef.current === activeMaskLayerId) {
                        maskPainterReadyRef.current = painter.isReady();
                      }
                    }).catch((err) => {
                      logger.error('Mask canvas init error:', err);
                    });
                  }
                  await waitForMaskPainter();
                }
                if (await waitForMaskPainter()) {
                  maskStrokeQueueRef.current = [];
                  const pressure = Math.max(0.1, Number(e.evt?.pressure || 1) || 1);
                  painter.startStroke(localPos.x, localPos.y, brushSize, brushHardness, maskColor, pressure);
                  scheduleMaskRedraw();
                }
              }
              
              // Expose for Apply button
              window.simpleMaskPainter = painter;
              return;
            }
          }
        }
        if (activeTool === 'pen') {
            const penTool = penToolRef.current;
            penTool.setStrokeColor(activeColor || "#000000");
            const result = penTool.handleMouseDown(ptr.x, ptr.y, e.evt.shiftKey, e.evt.altKey);
            if (result.action === 'close') {
                commitPenDraft();
                setActiveTool('select');
            } else {
                setPenToolState({...penTool.getPreviewState()});
            }
            return;
        }

        if (activeTool === 'marquee') {
            startPos.current = {x: ptr.x, y: ptr.y};
            setMarquee({x: ptr.x, y: ptr.y, width: 0, height: 0});
            setSelected(null);
            return;
        }

        // Regular Shape
        const id = nanoid();
        startPos.current = {x: ptr.x, y: ptr.y};
        drawingId.current = id;
        
        let newNode = {
             id, x: ptr.x, y: ptr.y, rotation: 0, opacity: 1, visible: true, 
             fill: activeColor || "#000000",
             name: activeTool.charAt(0).toUpperCase() + activeTool.slice(1)
        };
        
        if (activeTool === 'rect') newNode = {...newNode, type: 'rect', w: 1, h: 1};
        else if (activeTool === 'circle') newNode = {...newNode, type: 'circle', radius: 1};
        else if (activeTool === 'line' || activeTool === 'arrow') newNode = {...newNode, type: activeTool, points: [0,0,1,1], stroke: activeColor||"#000", strokeWidth: 2, fill: activeTool==='arrow'?activeColor:null};
        else if (activeTool === 'polygon') newNode = {...newNode, type: 'polygon', sides: 6, radius: 1};
        else if (activeTool === 'star') newNode = {...newNode, type: 'star', numPoints: 5, innerRadius: 1, outerRadius: 2};
        else if (activeTool === 'brush') newNode = {...newNode, type: 'line', points: [0, 0], stroke: activeColor||"#000", strokeWidth: 5, lineCap: 'round', lineJoin: 'round', tension: 0.5, fill: null};
        
        if (newNode && !['text', 'crop', 'gradient', 'paint-bucket'].includes(activeTool)) addNodes([newNode]);
        
        if (activeTool === 'gradient') {
            startPos.current = { x: ptr.x, y: ptr.y };
            setIsMouseDown(true);
            setGradientPreview({ start: { x: ptr.x, y: ptr.y }, end: { x: ptr.x, y: ptr.y } });
        }
        
        if (activeTool === 'paint-bucket') {
            const clickedId = getLayerIdFromEventTarget(e.target);
            if (clickedId) {
                updateNode(clickedId, { fill: activeColor || "#000000" }, { withHistory: true });
            }
        }
        return;
    }

    // Select Tool (Move Tool)
    if (activeTool === 'select' || activeTool === 'move') {
        // nodes reversed = topmost first for SelectionEngine hit testing
        const allNodes = [...useEditorStore.getState().nodes].reverse();
        const latestSelectedIds = useEditorStore.getState().selectedIds;
        const { autoSelectMode } = useEditorStore.getState();

        const result = moveToolRef.current.handlePointerDown({
          x: ptr.x, y: ptr.y,
          nodes: allNodes,
          selectedIds: latestSelectedIds,
          shiftKey: !!e.evt?.shiftKey,
          autoSelectMode,
          getNodeRect: (node) => {
            const stage = stageRef.current;
            if (!stage) return null;
            const konvaNode = stage.findOne(`#node-${node.id}`);
            if (!konvaNode) return null;
            // Use the same utility that up-selection uses
            return getNodeRectInArtboardSpace(konvaNode, stage);
          },
        });

        applySelectionAction(result.selectionAction);

        if (result.type === 'object-hit' && result.targetId) {
          const freshNodes = useEditorStore.getState().nodes;
          const freshSel   = useEditorStore.getState().selectedIds;
          moveToolRef.current.primeMoveSelection({
            targetId: result.targetId,
            selectedIds: freshSel,
            nodes: freshNodes,
          });
          setMarquee(null);
          return;
        }

        if (result.type === 'empty-hit') {
          setMarquee(result.marqueeRect || null);
        }
        return;
    }
  };

  const handleMouseMove = (e) => {
    if (isPanningRef.current || isPanning) {
        applyPanDelta(e.evt.clientX, e.evt.clientY);
        return;
    }

    const stage = stageRef.current;
    if (!stage) return;
    const ptr = getArtboardPointerFromStage(stage);
    if (!ptr) return;

    if (activeTool === 'pen') {
        const penTool = penToolRef.current;
        const isMouseDown = e.evt.buttons === 1;
        const result = penTool.handleMouseMove(ptr.x, ptr.y, isMouseDown, e.evt.shiftKey, e.evt.altKey);
        setPenToolState({...penTool.getPreviewState()});
        if (result.action !== 'hover') return;
    }

    if (activeTool === 'gradient' && isMouseDownRef.current) {
        setGradientPreview(prev => prev ? { ...prev, end: { x: ptr.x, y: ptr.y } } : null);
        return;
    }

    // Lasso: track freehand points
    if (activeTool === 'lasso' && isMouseDownRef.current && lassoPointsRef.current.length > 0) {
      lassoPointsRef.current.push(ptr.x, ptr.y);
      setMarquee(prev => prev ? { ...prev, points: [...lassoPointsRef.current] } : null);
      return;
    }

    if (drawingId.current) {
        // Update shape being drawn
        const sx = startPos.current.x;
        const sy = startPos.current.y;
        if (activeTool === 'rect') {
            const w = ptr.x - sx;
            const h = ptr.y - sy;
            updateNode(drawingId.current, { w: Math.abs(w), h: Math.abs(h), x: w<0?ptr.x:sx, y: h<0?ptr.y:sy });
        } else if (activeTool === 'circle' || activeTool === 'polygon' || activeTool === 'star') {
            const r = Math.sqrt((ptr.x-sx)**2 + (ptr.y-sy)**2);
            updateNode(drawingId.current, activeTool==='star' ? {outerRadius: r, innerRadius: r/2} : {radius: r});
        } else if (activeTool === 'line' || activeTool === 'arrow') {
            updateNode(drawingId.current, {points: [0,0, ptr.x-sx, ptr.y-sy]});
        } else if (activeTool === 'brush' || activeTool === 'eraser') {
            const { activeMaskLayerId, brushSize, brushHardness, activeColor, nodes: storeNodes, manualCutoutTool } = useEditorStore.getState();
            if (activeMaskLayerId) {
              const maskColor = manualCutoutTool === 'restore' ? '#ffffff' : '#000000';
              const painter = simpleMaskPainterRef.current;
              if (painter.isDrawing && painter.canvas) {
                const maskNode = storeNodes.find(n => n.id === activeMaskLayerId);
                if (maskNode) {
                  // Transform world pointer to node-local space
                  const stage = e.target.getStage();
                  const konvaNode = stage.findOne(`#node-${maskNode.id}`);
                  if (konvaNode) {
                    const transform = konvaNode.getAbsoluteTransform().copy();
                    transform.invert();
                    const pointerPos = stage.getPointerPosition();
                    const localPos = transform.point(pointerPos);
                    const nativeEvt = e.evt || {};
                    const pressure = Math.max(0.1, Number(nativeEvt.pressure || 1) || 1);
                    const coalesced = typeof nativeEvt.getCoalescedEvents === 'function'
                      ? nativeEvt.getCoalescedEvents()
                      : null;

                    if (coalesced && coalesced.length > 0) {
                      coalesced.forEach((sample) => {
                        stage.setPointersPositions(sample);
                        const samplePointer = stage.getPointerPosition();
                        if (!samplePointer) return;
                        const sampleLocal = transform.point(samplePointer);
                        pushMaskStrokePoint({
                          x: sampleLocal.x,
                          y: sampleLocal.y,
                          size: brushSize,
                          hardness: brushHardness,
                          color: maskColor,
                          pressure: Math.max(0.1, Number(sample.pressure || pressure) || pressure),
                        });
                      });
                    } else {
                      pushMaskStrokePoint({
                        x: localPos.x,
                        y: localPos.y,
                        size: brushSize,
                        hardness: brushHardness,
                        color: maskColor,
                        pressure,
                      });
                    }
                  }
                }
                return;
              }
            }
            const node = nodes.find(n => n.id === drawingId.current);
            if (node) updateNode(drawingId.current, {points: [...node.points, ptr.x - sx, ptr.y - sy]});
        }
        return;
    }

    // MOVE TOOL STATE MACHINE — delegates to MoveTool.handlePointerMove
    if ((activeTool === 'select' || activeTool === 'move') && isMouseDownRef.current) {
        const result = moveToolRef.current.handlePointerMove({ x: ptr.x, y: ptr.y, nodes });
        if (result.type === 'move-drag' && result.updates) {
            if (Object.keys(result.updates).length) updateMultipleNodes(result.updates);
            return;
        }
        if (result.type === 'marquee-drag') {
            setMarquee(result.marqueeRect || null);
            return;
        }
    }

    // Marquee for non-select tools (marquee tool etc.)
    if (marquee && activeTool !== 'select' && activeTool !== 'move') {
        setMarquee({
            x: Math.min(startPos.current.x, ptr.x), y: Math.min(startPos.current.y, ptr.y),
            width: Math.abs(ptr.x - startPos.current.x), height: Math.abs(ptr.y - startPos.current.y)
        });
    }
    if (activeTool === 'text' && isDrawingTextRef.current) {
         setTextCreationBox({
             x: Math.min(startPos.current.x, ptr.x), y: Math.min(startPos.current.y, ptr.y), width: Math.abs(ptr.x - startPos.current.x), height: Math.abs(ptr.y - startPos.current.y)
         });
    }

    // Update brush cursor preview for mask editing
    const { activeMaskLayerId: currentMaskLayerId } = useEditorStore.getState();
    if ((activeTool === 'brush' || activeTool === 'eraser') && currentMaskLayerId) {
      if (maskPainterReadyRef.current || simpleMaskPainterRef.current.isReady()) {
        setBrushCursorPreview({ x: ptr.x, y: ptr.y });
      }
    } else if (brushCursorPreview && activeTool !== 'selection-brush') {
      setBrushCursorPreview(null);
    }
  };

  const handleMouseUp = async (e) => {
    setIsMouseDown(false);
    isMouseDownRef.current = false;
    setIsPanning(false);
    isPanningRef.current = false;
    lastPanPosition.current = { x: null, y: null };
    const stage = e.target.getStage?.();
    const ptr = getArtboardPointerFromStage(stage);

    // End mask painting stroke
    const { activeMaskLayerId, updateLayerMaskSrc } = useEditorStore.getState();
    if (activeMaskLayerId && activeTool === 'brush') {
      const painter = simpleMaskPainterRef.current;
      if (painter.isDrawing) {
        painter.endStroke();
        // Finalize state and push to history
        updateLayerMaskSrc(activeMaskLayerId, painter.getMaskDataURL());
        pushHistory();
        scheduleMaskRedraw();
      }
      maskStrokeQueueRef.current = [];
      if (maskStrokeRafRef.current) {
        window.cancelAnimationFrame(maskStrokeRafRef.current);
        maskStrokeRafRef.current = null;
      }
      return;
    }


    if (activeTool === "selection-brush") {
      selectionManager.flushPendingBrushMask();
      brushWorkingMaskRef.current = null;
      dragInitiatedOnLayer.current = null;
      return;
    }
    if (activeTool === "quick-select") {
      selectionManager.flushPendingBrushMask();
    }

    if (activeTool === 'select' || activeTool === 'move') {
      const latestNodes = useEditorStore.getState().nodes;
      const { autoSelectMode } = useEditorStore.getState();
      const result = moveToolRef.current.handlePointerUp({
        x: ptr?.x || 0, y: ptr?.y || 0,
        nodes: latestNodes,
        shiftKey: !!e?.evt?.shiftKey,
        autoSelectMode,
        getNodeRect: (node) => {
          const stage = stageRef.current;
          if (!stage) return null;
          const konvaNode = stage.findOne(`#node-${node.id}`);
          if (!konvaNode) return null;
          return getNodeRectInArtboardSpace(konvaNode, stage);
        },
      });
      if (result.type === 'move-end') {
        if (result.shouldCommitHistory) pushHistory();
        setMarquee(null);
        return;
      }
      if (result.type === 'marquee-end') {
        applySelectionAction(result.selectionAction);
        setMarquee(null);
        return;
      }
      setMarquee(null);
      return;
    }
    
    // Object selection finalization

    if (activeTool === 'gradient' && startPos.current.x !== null) {
        setGradientPreview(null);
        const dx = ptr.x - startPos.current.x;
        const dy = ptr.y - startPos.current.y;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            const targetId = selectedIds[0];
            if (targetId) {
                const { gradientMode } = useEditorStore.getState();
                const isRadial = gradientMode === 'radial';
                const radius = Math.sqrt(dx * dx + dy * dy);
                updateNode(targetId, isRadial ? {
                    fillPriority: 'radial-gradient',
                    fillRadialGradientStartPoint: { x: startPos.current.x, y: startPos.current.y },
                    fillRadialGradientEndPoint:   { x: startPos.current.x, y: startPos.current.y },
                    fillRadialGradientStartRadius: 0,
                    fillRadialGradientEndRadius: radius,
                    fillRadialGradientColorStops: [0, activeColor || '#000000', 1, 'rgba(0,0,0,0)'],
                } : {
                    fillPriority: 'linear-gradient',
                    fillLinearGradientStartPoint: { x: startPos.current.x, y: startPos.current.y },
                    fillLinearGradientEndPoint:   { x: ptr.x, y: ptr.y },
                    fillLinearGradientColorStops: [0, activeColor || '#000000', 1, '#ffffff'],
                }, { withHistory: true });
            }
        }
        startPos.current = { x: null, y: null };
        return;
    }
    
    // Lasso finalization on mouseup
    if (activeTool === 'lasso' && lassoPointsRef.current.length >= 4) {
      const pts = lassoPointsRef.current;
      const xs = pts.filter((_, i) => i % 2 === 0);
      const ys = pts.filter((_, i) => i % 2 === 1);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      if (maxX - minX > 2 && maxY - minY > 2) {
        setMarquee({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
      }
      lassoPointsRef.current = [];
    }

    // Marquee finalization (Pixel-selection tools)
    if (marquee && activeTool !== 'select' && activeTool !== 'move') {
        const { x, y, width, height } = marquee;
        if (width > 0 && height > 0) {
            const intW = Math.max(1, Math.round(width));
            const intH = Math.max(1, Math.round(height));
            const intX = Math.round(x);
            const intY = Math.round(y);
            const maskBounds = placeMaskByBounds(
              new Uint8Array(intW * intH).fill(255),
              { x: intX, y: intY, width: intW, height: intH },
              page.width,
              page.height,
            );
            if (maskBounds) selectionManager.applySelectionMask(maskBounds, null);
        } else {
            selectionManager.applySelectionMask(null, null);
        }
        setMarquee(null);
    }
    
    setMarquee(null);
    
    if (activeTool === 'text' && isDrawingTextRef.current) {
        isDrawingTextRef.current = false;
        const box = textCreationBox;
        setTextCreationBox(null);
        if (!box) {
            return;
        }
        const isAreaText = box.width > 8 || box.height > 8;
        const textWidth = Math.max(80, Math.round(box.width || 0));
        const textHeight = Math.max(34, Math.round(box.height || 0));
        const baseText = "";

        if (isAreaText) {
             // Create Area Text
             const id = nanoid();
              addNodes([{ 
                id, 
                type: 'text', 
                x: box.x, 
                y: box.y, 
                width: textWidth,
                height: textHeight,
                w: textWidth,
                h: textHeight,
                text: baseText,
                fontSize: 24, 
                fontFamily: 'Inter',
                lineHeight: 1.2,
                fill: activeColor||"#000", 
                name: "Text Layer", 
                wrap: "word",
                align: "left",
                _isEditing: true,
                _isTempTextLayer: true,
              }], { withHistory: false });
              setSelected(id);
        } else {
             // Create Point Text
             const id = nanoid();
              addNodes([{ 
                id, 
                type: 'text', 
                x: box.x, 
                y: box.y, 
                width: 160,
                height: 34,
                w: 160,
                h: 34,
                text: baseText,
                fontSize: 24, 
                fontFamily: 'Inter',
                lineHeight: 1.2,
                fill: activeColor||"#000", 
                name: "Text Layer",
                wrap: "none",
                align: "left",
                _isEditing: true,
                _isTempTextLayer: true,
              }], { withHistory: false });
              setSelected(id);
        }
        return;
    }
    
    drawingId.current = null;
    setDraggingGuide(null);
    dragInitiatedOnLayer.current = null;
    flushMaskStrokeQueue();
    if (maskStrokeRafRef.current) {
      window.cancelAnimationFrame(maskStrokeRafRef.current);
      maskStrokeRafRef.current = null;
    }
  };

  const handleStageMouseLeave = () => {
    setBrushCursorPreview(null);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    stage.setPointersPositions(e);
    const pointer = stage.getPointerPosition();
    let dropX = 0, dropY = 0;
    if (pointer) {
        dropX = (pointer.x - view.x) / view.scale;
        dropY = (pointer.y - view.y) / view.scale;
    }
    
    const files = Array.from(e.dataTransfer.files);
    const newNodes = [];
    
    // Import logic...
    // Reusing existing logic
    for (const file of files) {
        if (file.type.startsWith('image/')) {
             const reader = new FileReader();
             const src = await new Promise(r => { reader.onload = () => r(reader.result); reader.readAsDataURL(file); });
             const img = new Image();
             await new Promise(r => { img.onload = r; img.src = src; });
             newNodes.push({ id: nanoid(), type: 'image', x: dropX - img.width/2, y: dropY - img.height/2, w: img.width, h: img.height, src, visible: true, opacity: 1 });
        }
    }
    if (newNodes.length) {
        addNodes(newNodes);
        pushHistory();
    }
  };

  const handleDragOver = (e) => e.preventDefault();

  // Selection Handler
  const selectIfAllowed = (node, e) => {
    if (isSpacePressed || isPanning) {
      e.cancelBubble = true;
      return;
    }
    if (activeTool === "eyedropper") {
      e.cancelBubble = true;
      const { setActiveColor } = useEditorStore.getState();
      const color = node.fill || node.stroke || "#000000";
      setActiveColor(color);
      // alert(`Color picked: ${color}`); // Removed alert for better UX
      showToast(`Color picked: ${color}`, "success");
      setActiveTool("select");
      return;
    }
    const allowedSelectionTools = ["select", "move", "transform", "crop"];
    if (!allowedSelectionTools.includes(activeTool)) return;

    let targetId = node.id;
    if (autoSelect && autoSelectMode === "group") {
      let current = node;
      while (current.parentId) {
        const parent = nodes.find((n) => n.id === current.parentId);
        if (parent) current = parent;
        else break;
      }
      targetId = current.id;
    } else {
      e.cancelBubble = true;
    }

    if (e.evt && e.evt.shiftKey) {
      if (autoSelect) return;
      toggleSelection(targetId, true);
      return;
    }

    const alreadySelected = selectedIds.includes(targetId);
    if (!alreadySelected) {
      setSelected(targetId);
    }
    // selectIfAllowed = selection only. Drag state is set in handleMouseDown.
  };

  const onDragEnd = (nodeId, e) => {
    const target = e.target;
    const node = nodes.find((n) => n.id === nodeId);
    if (node?.type === "line" || node?.type === "arrow") {
      const points = Array.isArray(node.points) ? node.points : [];
      const hasLocalOrigin =
        points.length >= 2 &&
        Math.abs(points[0]) <= 1 &&
        Math.abs(points[1]) <= 1;

      if (hasLocalOrigin) {
        updateNode(nodeId, { x: target.x(), y: target.y() });
      } else {
        const dx = target.x();
        const dy = target.y();
        const shifted = [];
        for (let i = 0; i < points.length; i += 2) {
          shifted.push((points[i] || 0) + dx, (points[i + 1] || 0) + dy);
        }
        updateNode(nodeId, { x: 0, y: 0, points: shifted });
      }
      pushHistory();
      return;
    }
    updateNode(nodeId, { x: target.x(), y: target.y() });
    pushHistory();
  };

  const onTransformEnd = (nodeId, e, nodeType) => {
    const target = e.target;
    const scaleX = target.scaleX();
    const scaleY = target.scaleY();
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    target.scaleX(1);
    target.scaleY(1);

    const updates = { x: target.x(), y: target.y(), rotation: target.rotation() };

    if (nodeType === "rect" || nodeType === "image") {
      updates.w = Math.max(10, (node.w || 100) * scaleX);
      updates.h = Math.max(10, (node.h || 100) * scaleY);
    } else if (nodeType === "text") {
      // BUG-15 fix: properly resize text frame (paragraph) vs point text
      const isPointText = (node.wrap || 'none') === 'none';
      if (isPointText) {
        // Point text: scale font size
        const textScale = Math.max(scaleX, scaleY);
        const nextFontSize = Math.max(4, (node.fontSize || 16) * textScale);
        updates.fontSize = nextFontSize;
        if (Array.isArray(node.richRuns) && node.richRuns.length > 0) {
          updates.richRuns = node.richRuns.map((run) => ({
            ...run,
            fontSize: Math.max(4, Number(run.fontSize || node.fontSize || 16) * textScale),
          }));
        }
      } else {
        // Paragraph text: resize the frame, keep font size
        updates.width = Math.max(10, (node.width || node.w || 200) * scaleX);
        updates.height = Math.max(10, (node.height || node.h || 80) * scaleY);
        updates.w = updates.width;
        updates.h = updates.height;
      }
    } else if (nodeType === "circle") {
      updates.radius = Math.max(5, (node.radius || 50) * Math.max(scaleX, scaleY));
    } else if (nodeType === "polygon") {
      updates.radius = Math.max(10, (node.radius || 50) * Math.max(scaleX, scaleY));
    } else if (nodeType === "star") {
      updates.innerRadius = Math.max(5, (node.innerRadius || 25) * Math.max(scaleX, scaleY));
      updates.outerRadius = Math.max(10, (node.outerRadius || 50) * Math.max(scaleX, scaleY));
    } else if (nodeType === "line" || nodeType === "arrow") {
      if (node.points) {
        const newPoints = [];
        for (let i = 0; i < node.points.length; i += 2) {
          const px = node.points[i];
          const py = node.points[i + 1];
          newPoints.push(px * scaleX, py * scaleY);
        }
        updates.points = newPoints;
      }
    } else if (nodeType === "group") {
      const children = nodes.filter((n) => n.parentId === nodeId);
      children.forEach((child) => {
        updateNode(child.id, {
          x: child.x * scaleX,
          y: child.y * scaleY,
          w: child.w ? child.w * scaleX : child.w,
          h: child.h ? child.h * scaleY : child.h,
          radius: child.radius ? child.radius * Math.max(scaleX, scaleY) : child.radius,
          fontSize: child.fontSize ? child.fontSize * scaleY : child.fontSize,
          width: child.width ? child.width * scaleX : child.width,
        });
      });
    }
    updateNode(nodeId, updates);
    pushHistory();
  };

  return {
    // Handlers
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleStageMouseLeave,
    handleWheel,
    handleDrop,
    handleDragOver,
    handleDragGuideStart,
    
    // Refs
    textToolRef,
    moveToolRef,
    penToolRef,
    
    // State
    isMouseDown,
    isPanning,
    marquee,
    penToolState,
    textCreationBox,
    brushCursorPreview,
    setBrushCursorPreview,
    gradientPreview,
    cropRect,
    setCropRect,
    draggingGuide,
    setDraggingGuide,
    contextMenu,
    setContextMenu,
    isSpacePressed,
    
    // Object Selection
    objectSelectionRegion,
    setObjectSelectionRegion,
    
    // Node Handlers
    selectIfAllowed,
    onDragEnd,
    onTransformEnd
  };
};
