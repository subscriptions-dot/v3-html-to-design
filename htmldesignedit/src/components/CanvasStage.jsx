import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { logger } from "../utils/logger";
import {
  Stage,
  Layer,
  Rect,
  Circle,
  Ellipse,
  Text,
  Line,
  Image as KonvaImage,
  Transformer,
  Group,
  Star,
  RegularPolygon,
  Arrow,
  Path,
} from "react-konva";
import Konva from "konva";
import useImage from "use-image";
import { nanoid } from "nanoid";
import { useEditorStore } from "../store/editorStore";
import Ruler from "./Ruler"; // New Import
import { useCanvasEvents } from "../hooks/useCanvasEvents";
import { useSelectionManager } from "../hooks/useSelectionManager";
// Tools moved to useCanvasEvents hook
// Utils moved to useCanvasEvents
import { CloneStampTool } from "../tools/CloneStampTool";
import CanvasContextMenu from "./canvas/CanvasContextMenu";
import CanvasRulerContainer from "./canvas/CanvasRulerContainer";
import FloatingTextToolbar from "./FloatingTextToolbar";
import ImgNode from "./canvas/ImgNode";
import TextNode from "./canvas/TextNode";
import GenericShapeNode from "./canvas/GenericShapeNode";
import { showToast } from "./toastService";
import {
  createMaskFromLayerPixels,
  maskArrayToImageData,
  countMaskPixels,
  getMaskSideTouches,
  getEffectiveObjectTolerance,
  imageDataToBinaryMask,
} from "../utils/canvas/maskUtils";
import {
  getMaskBounds,
  mergeSelectionMasks,
} from "../utils/canvas/selectionUtils";
import {
  captureArtboardImageData,
  getNodeRectInArtboardSpace,
} from "../utils/canvas/renderUtils";
import {
  buildTextBoundsPatch,
  buildRichTextLayout,
  getPointTextAlignedX,
  measureTextBounds,
} from "../utils/text/textBounds";
import {
  getCommittedTextValue,
} from "../utils/text/richTextRuns";

// ImgNode and GenericShapeNode moved to separate files in src/components/canvas/
import { requestSam2Mask } from "../ai/sam2Client";
import { requestBgRemovePro } from "../ai/backendClient";
import { captureImageLayerSourceData } from "../utils/canvas/aiUtils";

const RULER_THICKNESS = 24;
const FabricTextEditOverlay = lazy(() => import("./FabricTextEditOverlay"));

const isEditableTarget = (target) => {
  if (!target) return false;
  const tag = target.tagName;
  return (
    target.isContentEditable ||
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    !!target.closest?.("[data-text-editor-id]")
  );
};

function useSize(ref) {
  const [size, setSize] = useState({ w: 800, h: 600 });
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(([entry]) => {
      const cr = entry.contentRect;
      setSize({ w: Math.max(1, cr.width), h: Math.max(1, cr.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

export default function CanvasStage({ stageRef }) {
  const wrapRef = useRef(null);
  const { w: vw, h: vh } = useSize(wrapRef);

  // Expose stage globally for panels that need it (TextActionsPanel rasterize/convert-to-shape)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.__lumixaiStage = stageRef?.current || null;
    }
  }, [stageRef?.current]);


  const {
    page,
    nodes,
    selectedIds,
    setSelected,
    toggleSelection,
    updateNode,
    removeNode,
    removeNodes,
    pushHistory,
    undo,
    redo,
    activeTool,
    setActiveTool,
    copy,
    paste,
    gridEnabled,
    snapEnabled,
    gridSize,
    rulersEnabled,
    toggleRulers,
    guidesEnabled,
    toggleGuides,
    guidesLocked,
    toggleGuidesLock,
    guides,
    addGuide,
    updateGuide,
    removeGuide,
    clearGuides,
    activeColor,
    activeMaskLayerId,
    selectionLayerId,
    clearSelection,
    addNodes,
    updateMultipleNodes,
    autoSelect,
    autoSelectMode,
    selectionCommandType,
    selectionCommandPayload,
    selectionCommandNonce,
    view,
    setView,
    bgRemovalModel,
    bgRemoveQuality,
    selectionProcessingMode,
    selectionHardEdge,
    setIsAIProcessing,
  } = useEditorStore();

  // Refactored: Selection Manager must be called BEFORE events hook
  const selectionManager = useSelectionManager(page);
  const {
      selectionOverlay,
      setSelectionOverlay,
      requestCloudBgRemoveAssets,
      showToastDedup,
  } = selectionManager;

  const {
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleStageMouseLeave,
    handleWheel,
    handleDrop,
    handleDragOver,
    handleDragGuideStart,
    textToolRef,
    moveToolRef,
    penToolRef,
    isMouseDown,
    isPanning,
    marquee,
    penToolState,
    textCreationBox,
    objectSelectionRegion,
    setObjectSelectionRegion,
    brushCursorPreview,
    setBrushCursorPreview,
    cropRect,
    setCropRect,
    draggingGuide,
    setDraggingGuide,
    contextMenu,
    setContextMenu,
    isSpacePressed,
    selectIfAllowed,
    onDragEnd,
    onTransformEnd,
    gradientPreview,

  } = useCanvasEvents(stageRef, wrapRef, selectionManager);

  const selectionMode = useEditorStore((s) => s.selectionMode);
  const brushSize = useEditorStore((s) => s.brushSize);
  const trRef = useRef(null);
// marchingAntsOffset removed (dead code)

  // View State (Zoom/Pan) - Now managed by editorStore
  // const [view, setViewState] = useState({ scale: 1, x: 0, y: 0 });
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const [snapLines, setSnapLines] = useState({ v: [], h: [] }); // Restored for render compatibility

  // Tool instances (following PhotoDemon's pattern)


  // Sync Move Tool settings from store
  useEffect(() => {
    const moveTool = moveToolRef.current;
    moveTool.setAutoSelect(autoSelect);
    moveTool.setAutoSelectMode(autoSelectMode);
    moveTool.setSnapSettings({
      snapToGuides: !!snapEnabled,
      snapToGrid: !!snapEnabled && !!gridEnabled,
    });
    moveTool.setCanvasBounds(page.width, page.height);
  }, [
    autoSelect,
    autoSelectMode,
    snapEnabled,
    gridEnabled,
    page.width,
    page.height,
  ]);





  const cloneStampToolRef = useRef(new CloneStampTool());


  // Animate marching ants
  // marchingAntsOffset effect removed (dead code)

  // === CRITICAL FIX: Clean up tool state when switching tools ===
  // Tool cleanup moved to useCanvasEvents


  // Inline Text Editing State - Must be declared BEFORE useEffect that uses it
  const [editingTextId, setEditingTextId] = useState(null);
  const [originalTextValue, setOriginalTextValue] = useState("");
  const [originalRichRuns, setOriginalRichRuns] = useState(null);
  const [floatingToolbarPosition, setFloatingToolbarPosition] = useState(null);
  const isCancelledRef = useRef(false); // Tracks if session was cancelled
  const textEditClickRef = useRef({ id: null, time: 0 });

  // no-op stubs — space/pen state is managed inside useCanvasEvents
  const setPenToolState = () => {};
  const setIsSpacePressed = () => {};
  const isEditingText = !!editingTextId;
  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;

    // Only show transformer for select/move tools
    const shouldShowTransformer = ["select", "move"].includes(activeTool);

    // CRITICAL: Hide transformer when editing text - clear nodes completely
    if (!shouldShowTransformer || selectedIds.length === 0 || editingTextId) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }

    // Find all selected nodes in the stage
    const stage = stageRef.current;
    if (!stage) return;

    const selectedNodes = [];
    selectedIds.forEach((id) => {
      // CRITICAL FIX: All Konva shapes have "node-" prefix in their id attribute
      const node = stage.findOne(`#node-${id}`);
      if (node && node.visible() && !node.locked) {
        selectedNodes.push(node);
      }
    });

    // Update transformer nodes
    if (selectedNodes.length > 0) {
      tr.nodes(selectedNodes);
      tr.getLayer()?.batchDraw();
      logger.log(`🎯 Transformer updated for ${selectedNodes.length} node(s)`);
    } else {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
    }
  }, [selectedIds, activeTool, editingTextId, nodes.length]);

  useEffect(() => {
    const unsub = useEditorStore.subscribe(
      (state) => state.selectionMask,
      (mask) => {
        if (!mask) setSelectionOverlay(null);
      },
    );
    return unsub;
  }, []);

  const selectedNode = useMemo(
    () =>
      selectedIds.length === 1
        ? nodes.find((n) => n.id === selectedIds[0])
        : null,
    [nodes, selectedIds],
  );

  useEffect(() => {
    const corruptedPlainTextNodes = nodes.filter(
      (n) => n.type === "text" && !n.richTextEnabled && Array.isArray(n.richRuns) && n.richRuns.length > 0,
    );
    if (!corruptedPlainTextNodes.length) return;

    corruptedPlainTextNodes.forEach((n) => {
      updateNode(
        n.id,
        {
          richRuns: undefined,
          _editingTypingStyle: undefined,
        },
        { withHistory: false },
      );
    });
  }, [nodes, updateNode]);

  // P-05: Memoize grid lines to avoid recreating on every render
  const gridLines = useMemo(() => {
    if (!gridEnabled) return null;
    const vLines = Array.from({ length: Math.ceil(page.width / gridSize) + 1 }).map((_, i) => (
      <Line key={`v-${i}`} points={[i * gridSize, 0, i * gridSize, page.height]} stroke="#00a1ff" strokeWidth={0.5} />
    ));
    const hLines = Array.from({ length: Math.ceil(page.height / gridSize) + 1 }).map((_, i) => (
      <Line key={`h-${i}`} points={[0, i * gridSize, page.width, i * gridSize]} stroke="#00a1ff" strokeWidth={0.5} />
    ));
    return <Group listening={false} opacity={0.15}>{vLines}{hLines}</Group>;
  }, [gridEnabled, gridSize, page.width, page.height]);

  const resolveTextFontStyle = (node) => {
    const rawStyle = node?.fontStyle || "";
    const italic = rawStyle.includes("italic");
    const numericWeight = Number(node?.fontWeight || 0);
    const bold = rawStyle.includes("bold") || numericWeight >= 700;
    if (italic && numericWeight > 0 && numericWeight !== 400 && numericWeight !== 700) {
      return `italic ${numericWeight}`;
    }
    if (numericWeight > 0 && numericWeight !== 400 && numericWeight !== 700) {
      return String(numericWeight);
    }
    if (bold && italic) return "bold italic";
    if (bold) return "bold";
    if (italic) return "italic";
    return "normal";
  };

  // Handle double-click on text to edit
  const handleTextDblClick = (node) => {
    const currentValue = getCommittedTextValue(node);
    isCancelledRef.current = false; // Reset for new editing session
    setEditingTextId(node.id);
    setOriginalTextValue(currentValue);
    setOriginalRichRuns(structuredClone(node.richRuns || null));
    updateNode(
      node.id,
      {
        _isEditing: true,
        _editingSelectionStart: currentValue.length,
        _editingSelectionEnd: currentValue.length,
      },
      { withHistory: false },
    );
  };

  const handleTextNodeSelect = (node, e, editNow = false) => {
    const now = performance.now();
    const isMoveLikeTool = activeTool === "move" || activeTool === "select";
    const isAlreadySelected = selectedIds.includes(node.id);
    const sameRecentClick =
      textEditClickRef.current.id === node.id &&
      now - textEditClickRef.current.time < 1200;

    if (
      activeTool === "text" ||
      editNow ||
      (isMoveLikeTool && (isAlreadySelected || sameRecentClick))
    ) {
      if (e) e.cancelBubble = true;
      setSelected(node.id);
      setActiveTool("text");
      textEditClickRef.current = { id: null, time: 0 };
      handleTextDblClick(node);
      return;
    }

    textEditClickRef.current = { id: node.id, time: now };
    selectIfAllowed(node, e);
  };

  const clearTextEditSessionState = () => {
    setEditingTextId(null);
    setOriginalTextValue("");
    setOriginalRichRuns(null);
  };

  const getCurrentEditingTextState = (node) => {
    if (!node) {
      return {
        text: "",
        hasContent: false,
      };
    }

    const text = String(node.text || '');

    return {
      text,
      hasContent: text.trim().length > 0,
    };
  };

  // Save edited text - only if not cancelled
  const handleTextEditSave = () => {
    // Skip if this session was cancelled
    if (isCancelledRef.current) {
      return;
    }
    const currentEditingId = editingTextId;
    const latestNodes = useEditorStore.getState().nodes;
    const editingNode = latestNodes.find((n) => n.id === currentEditingId);
    const {
      text: currentValue,
      hasContent,
    } = getCurrentEditingTextState(editingNode);
    const textChanged = currentValue !== originalTextValue;

    if (!currentEditingId) return;

    clearTextEditSessionState();
    if (!editingNode) return;

    if (!hasContent) {
      removeNode(currentEditingId, { withHistory: !editingNode._isTempTextLayer });
      return;
    }

    const patch = {
      text: currentValue,
      richRuns: undefined,
      _isEditing: undefined,
      _editingSelectionStart: undefined,
      _editingSelectionEnd: undefined,
      _editingTypingStyle: undefined,
      _isTempTextLayer: undefined,
    };

    const boundsPatch = buildTextBoundsPatch({
      ...editingNode,
      text: currentValue,
      richRuns: undefined,
    });
    if (boundsPatch) Object.assign(patch, boundsPatch);

    if (textChanged || editingNode.richRuns) {
      updateNode(currentEditingId, patch, { withHistory: true });
    } else {
      updateNode(currentEditingId, patch, { withHistory: false });
    }
  };

  // Cancel text editing - do NOT save any changes
  const handleTextEditCancel = () => {
    isCancelledRef.current = true; // Mark session as cancelled
    if (editingTextId) {
      const latestNodes = useEditorStore.getState().nodes;
      const editingNode = latestNodes.find((n) => n.id === editingTextId);
      if (editingNode?._isTempTextLayer) {
        removeNode(editingTextId, { withHistory: false });
      } else {
        updateNode(
          editingTextId,
          {
            text: originalTextValue,
            richRuns: originalRichRuns || undefined,
            _isEditing: undefined,
            _editingSelectionStart: undefined,
            _editingSelectionEnd: undefined,
            _editingTypingStyle: undefined,
            _isTempTextLayer: undefined,
          },
          { withHistory: false },
        );
      }
    }
    clearTextEditSessionState();
    // The blur event will fire but handleTextEditSave will skip due to isCancelledRef
  };

  useEffect(() => {
    if (!editingTextId) return undefined;

    const handleGlobalPointerDown = (event) => {
      const target = event.target;
      const editor = document.querySelector(`[data-text-editor-id="${editingTextId}"]`);
      if (editor?.contains(target)) return;
      if (target?.closest?.('[data-text-edit-ui="true"]')) return;
      handleTextEditSave();
    };

    document.addEventListener("pointerdown", handleGlobalPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handleGlobalPointerDown, true);
    };
  }, [editingTextId, nodes, originalRichRuns, originalTextValue]);

  useEffect(() => {
    if (!editingTextId || activeTool === "text") return;
    handleTextEditSave();
  }, [activeTool, editingTextId]);

  useEffect(() => {
    if (!editingTextId || floatingToolbarPosition) return;
    const defaultPosition = {
      x: Math.max(24, Math.round(vw / 2 - 340)),
      y: Math.max(24, Math.round(vh - 96)),
    };
    setFloatingToolbarPosition(defaultPosition);
  }, [editingTextId, floatingToolbarPosition, vw, vh]);

  useEffect(() => {
    // Auto-trigger editing if a node has _isEditing flag
    const nodeToEdit = nodes.find(n => n._isEditing && n.type === 'text');
    if (nodeToEdit && nodeToEdit.id !== editingTextId) {
      const currentValue = getCommittedTextValue(nodeToEdit);
      isCancelledRef.current = false;
      setEditingTextId(nodeToEdit.id);
      setOriginalTextValue(currentValue);
      setOriginalRichRuns(structuredClone(nodeToEdit.richRuns || null));
      updateNode(
        nodeToEdit.id,
        {
          _editingSelectionStart: 0,
          _editingSelectionEnd: 0,
        },
        { withHistory: false },
      );
    }
  }, [nodes, editingTextId]);

  // Handle AI Commands (Remove Background, etc)
  useEffect(() => {
    if (!selectionCommandNonce) return;
    if (selectionCommandType !== 'remove-background') return;

    const runAI = async () => {
      const payload = selectionCommandPayload || {};
      const layerId = payload.layerId || selectedIds[0];
      if (!layerId) return;

      const node = nodes.find(n => n.id === layerId);
      if (!node || node.type !== 'image') {
        showToast("Please select an image layer", "error");
        return;
      }

      setIsAIProcessing(true);
      try {
        const stage = stageRef.current;
        if (!stage) throw new Error("Stage instance not found");
        
        const imageData = await captureImageLayerSourceData(node);
        
        let maskImageData = null;
        let cutoutBase64 = null;
        let bgRemoveAssetPreviews = null;
        if (selectionProcessingMode === 'cloud') {
          logger.info("[AI] Processing background removal via Cloud Pro...");
          const s = useEditorStore.getState();
          const result = await requestBgRemovePro(imageData, { 
            quality: bgRemoveQuality,
            model: bgRemovalModel,
            forceRefine: false,
            sensitivity: s.bgRemoveSensitivity,
            resolution: s.bgRemoveResolution,
            refine_radius: s.bgRemoveRefineRadius,
            mask_blur: s.bgRemoveMaskBlur,
            mask_contrast: s.bgRemoveMaskContrast,
            mask_feather: s.bgRemoveMaskFeather,
            mask_offset: s.bgRemoveMaskOffset,
            refine_foreground: s.bgRemoveRefineForeground,
            invert_output: s.bgRemoveInvertOutput,
            includeOverlay: true,
          });
          maskImageData = result?.maskImageData;
          cutoutBase64 = result?.cutoutBase64 || null;
          bgRemoveAssetPreviews = {
            maskSrc: result?.maskBase64 || null,
            overlaySrc: result?.overlayBase64 || null,
            edgeSrc: result?.edgeBase64 || null,
          };
        } else {
          logger.info("[AI] Processing background removal via Device (Local)...");
          maskImageData = await requestSam2Mask(imageData, {
            modelSize: bgRemovalModel,
            quality: bgRemoveQuality,
          });
        }

        if (!maskImageData) throw new Error("Failed to generate background removal mask");
        
        // Extract alpha as grayscale mask
        const { addLayerMaskFromAlpha } = useEditorStore.getState();
        const grayMask = new Uint8Array(maskImageData.width * maskImageData.height);
        for (let i = 0; i < grayMask.length; i++) {
          const idx = i * 4;
          const r = maskImageData.data[idx];
          const g = maskImageData.data[idx + 1];
          const b = maskImageData.data[idx + 2];
          grayMask[i] = Math.max(r, g, b);
        }
        
        addLayerMaskFromAlpha(
          layerId,
          grayMask,
          maskImageData.width,
          maskImageData.height,
          cutoutBase64,
          bgRemoveAssetPreviews,
        );
        pushHistory();
        
        showToast("AI Background Removal Successful!", "success");
      } catch (err) {
        logger.error("[AI] Background Removal Failed:", err);
        const { shouldRetryShapeMismatch } = await import("../ai/backendClient");
        if (shouldRetryShapeMismatch(err)) {
           showToast("Primary model failed. Using standard model for compatibility.", "warning");
        } else {
           showToast(err.message || "Background removal failed", "error");
        }
      } finally {
        setIsAIProcessing(false);
      }
    };

    runAI();
  }, [selectionCommandNonce]);

  // Initialize Crop Rect when tool activates
  useEffect(() => {
    if (
      activeTool === "crop" &&
      selectedNode &&
      selectedNode.type === "image"
    ) {
      // Always start with full display size for simplicity
      setCropRect({
        x: 0,
        y: 0,
        width: selectedNode.w,
        height: selectedNode.h,
      });
    } else {
      setCropRect(null);
    }
  }, [activeTool, selectedNode]);

  // Keyboard Movement (Arrow Keys)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const hasActiveTextEditor =
        !!editingTextId || !!document.querySelector("[data-text-editor-id]");
      if (
        hasActiveTextEditor ||
        isEditableTarget(e.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }

      // Ignore if no selection
      if (selectedIds.length === 0) return;

      const step = e.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;

      switch (e.key) {
        case "ArrowUp":
          dy = -step;
          break;
        case "ArrowDown":
          dy = step;
          break;
        case "ArrowLeft":
          dx = -step;
          break;
        case "ArrowRight":
          dx = step;
          break;
        default:
          return; // Ignore other keys
      }

      // Prevent default scrolling
      e.preventDefault();

      // Update all selected nodes
      selectedIds.forEach((id) => {
        const node = nodes.find((n) => n.id === id);
        if (node && !node.locked) {
          updateNode(id, {
            x: (node.x || 0) + dx,
            y: (node.y || 0) + dy,
          });
        }
      });
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedIds, nodes, updateNode, editingTextId]);

  // Crop Shortcuts
  useEffect(() => {
    const handleKeys = (e) => {
      if (editingTextId || isEditableTarget(e.target) || isEditableTarget(document.activeElement)) {
        return;
      }
      // Toggle Crop Tool (C)
      if (
        e.key.toLowerCase() === "c" &&
        !e.repeat &&
        !isEditableTarget(document.activeElement)
      ) {
        if (activeTool === "crop") setActiveTool("select");
        else if (
          selectedIds.length === 1 &&
          nodes.find((n) => n.id === selectedIds[0])?.type === "image"
        ) {
          setActiveTool("crop");
        }
      }
      // Apply Crop (Enter)
      if (
        e.key === "Enter" &&
        activeTool === "crop" &&
        cropRect &&
        selectedNode
      ) {
        const stage = stageRef.current;
        // Find the Konva Node (Group)
        const groupNode = stage?.findOne(`#node-${selectedNode.id}`);
        // Find the inner Image node
        const imageNode = groupNode?.findOne("Image");

        if (imageNode) {
          const nativeImg = imageNode.image();
          if (nativeImg) {
            // Calculate Ratios: (Source Dimension) / (Display Dimension)
            const currentDisplayWidth = selectedNode.w;
            const currentDisplayHeight = selectedNode.h;

            // Source Window Dimensions
            const sourceW = selectedNode.cropWidth || nativeImg.naturalWidth;
            const sourceH = selectedNode.cropHeight || nativeImg.naturalHeight;

            const ratioX = sourceW / currentDisplayWidth;
            const ratioY = sourceH / currentDisplayHeight;

            // Calculate New Crop relative to Source Image
            const finalCropX = (selectedNode.cropX || 0) + cropRect.x * ratioX;
            const finalCropY = (selectedNode.cropY || 0) + cropRect.y * ratioY;
            const finalCropW = cropRect.width * ratioX;
            const finalCropH = cropRect.height * ratioY;

            updateNode(
              selectedNode.id,
              {
                cropX: finalCropX,
                cropY: finalCropY,
                cropWidth: finalCropW,
                cropHeight: finalCropH,
                w: cropRect.width, // Reset display size to visual crop size
                h: cropRect.height,
              },
              { withHistory: true },
            );

            setActiveTool("select");
          }
        }
      }
      // Cancel Crop (Esc)
      if (e.key === "Escape" && activeTool === "crop") {
        setActiveTool("select");
      }

      // Finish Pen Path (Enter/Esc)
      if ((e.key === "Enter" || e.key === "Escape") && activeTool === "pen") {
        const penTool = penToolRef.current;

        if (e.key === "Escape") {
          // Cancel path
          penTool.cancel();
          penTool.reset();
          setPenToolState(null);
        } else if (e.key === "Enter") {
          // Finish path as open path
          if (penTool.points.length >= 2) {
            const pathNode = penTool.createPathNode();
            if (pathNode) {
              const { addNodes, setSelected } = useEditorStore.getState();
              addNodes([pathNode]);
              setSelected(pathNode.id); // Automatically select the new node
            }
          }
          penTool.reset();
          setPenToolState(null);
        }
        setActiveTool("select");
      }

      // Global Undo/Redo
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isCtrlOrCmd && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        useEditorStore.getState().undo();
      }
      if ((isCtrlOrCmd && e.key.toLowerCase() === "z" && e.shiftKey) || (isCtrlOrCmd && e.key.toLowerCase() === "y")) {
        e.preventDefault();
        useEditorStore.getState().redo();
      }
    };
    window.addEventListener("keydown", handleKeys);

    // apply-crop custom event (from ContextualTaskbar)
    const handleApplyCrop = () => {
      if (activeTool === 'crop' && cropRect && selectedNode) {
        handleKeys({ key: 'Enter', preventDefault: () => {} });
      }
    };
    window.addEventListener('apply-crop', handleApplyCrop);

    return () => {
      window.removeEventListener("keydown", handleKeys);
      window.removeEventListener('apply-crop', handleApplyCrop);
    };
  }, [
    activeTool,
    cropRect,
    editingTextId,
    selectedNode,
    nodes,
    selectedIds,
    setActiveTool,
    updateNode,
  ]);

  // Smart Fit Logic
  const fit = useMemo(() => {
    const pad = 40;
    const sx = (vw - pad * 2) / page.width;
    const sy = (vh - pad * 2) / page.height;
    const scale = Math.max(0.05, Math.min(4, Math.min(sx, sy, 1)));
    const x = (vw - page.width * scale) / 2;
    const y = (vh - page.height * scale) / 2;
    return { scale, x, y };
  }, [vw, vh, page.width, page.height]);

  // Auto-fit when page/nodes change (only if user hasn't interacted)
  useEffect(() => {
    if (!hasUserInteracted) {
      setView({ scale: fit.scale, x: fit.x, y: fit.y });
    }
  }, [fit.scale, fit.x, fit.y, hasUserInteracted, setView]);

  // Reset interaction flag when page dimensions change
  useEffect(() => {
    setHasUserInteracted(false);
  }, [page.width, page.height]); // Removed nodes.length - not needed for page reset

  // Space Key State for Panning

  // Selection Command Handler removed - logic moved to store/actions

  useEffect(() => {
    const handleKeyDown = (e) => {
      const isTyping =
        editingTextId ||
        isEditableTarget(e.target) ||
        isEditableTarget(document.activeElement);
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;

      // Rulers & Guides Shortcuts
      if (isCtrlOrCmd && e.key.toLowerCase() === "r") {
        e.preventDefault();
        toggleRulers();
      }
      if (isCtrlOrCmd && e.key === ";") {
        e.preventDefault();
        if (e.altKey) {
          toggleGuidesLock();
        } else {
          toggleGuides();
        }
      }


      // Duplicate (Cmd+D) or Deselect (Ctrl+D)
      if (isCtrlOrCmd && e.key === "d" && !isTyping) {
        e.preventDefault();

        // If there's a selection mask, clear it first (Deselect)
        const { selectionMask, clearSelection } = useEditorStore.getState();
        if (selectionMask || selectionOverlay) {
          clearSelection();
          setSelectionOverlay(null);
          return;
        }

        if (selectedIds.length > 0) {
          const { addNodes, setSelected } = useEditorStore.getState();
          const duplicates = selectedIds
            .map((id) => {
              const node = nodes.find((n) => n.id === id);
              if (!node) return null;
              const newId = nanoid();
              return {
                ...structuredClone(node),
                id: newId,
                x: node.x + 15,
                y: node.y + 15,
                name: node.name + " copy",
              };
            })
            .filter(Boolean);

          if (duplicates.length > 0) {
            addNodes(duplicates);
            setSelected(duplicates[0].id);
            pushHistory();
          }
        }
        return;
      }

      // Copy (Ctrl+C / Cmd+C)
      if (
        isCtrlOrCmd &&
        e.key.toLowerCase() === "c" &&
        !isTyping &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        copy();
      }

      // Paste (Ctrl+V / Cmd+V)
      if (isCtrlOrCmd && e.key.toLowerCase() === "v" && !isTyping) {
        e.preventDefault();
        paste(); // paste() already calls pushHistory() internally
      }

      // Undo (Ctrl+Z / Cmd+Z)
      if (
        isCtrlOrCmd &&
        e.key.toLowerCase() === "z" &&
        !e.shiftKey &&
        !isTyping
      ) {
        e.preventDefault();

        undo();
      }

      // Redo (Ctrl+Shift+Z / Cmd+Shift+Z or Ctrl+Y / Cmd+Y)
      if (
        (isCtrlOrCmd &&
          e.key.toLowerCase() === "z" &&
          e.shiftKey &&
          !isTyping) ||
        (isCtrlOrCmd && e.key.toLowerCase() === "y" && !isTyping)
      ) {
        e.preventDefault();

        redo();
      }

      // Delete selected layer (Delete or Backspace)
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedIds.length > 0
      ) {
        if (!isTyping) {
          e.preventDefault();
          removeNodes(selectedIds);

        }
      }


        if (e.code === "Space" && !isSpacePressed && !isEditingText) {
          e.preventDefault();
          setIsSpacePressed(true);
        }

        // Pen Tool finish/cancel handlers
        if (!isEditingText && useEditorStore.getState().activeTool === "pen") {
          if (e.code === "Enter" || e.code === "Escape") {
            e.preventDefault();
            const penTool = penToolRef.current;
            if (e.code === "Enter" && penTool.isDrawing && penTool.points.length > 1) {
              penTool.finish();
              const pathNode = penTool.createPathNode();
              if (pathNode) {
                useEditorStore.getState().addNodes([pathNode]);
                useEditorStore.getState().setSelected(pathNode.id);
              }
            } else if (e.code === "Escape") {
              penTool.cancel();
            }
            penTool.reset();
            useEditorStore.getState().setActiveTool("select");
          }
        }


      // Tool shortcuts (single keys)
      if (!isTyping && !isCtrlOrCmd) {
        const { setActiveTool, setActiveColor } = useEditorStore.getState();
        switch (e.key.toLowerCase()) {
          case "v":
            setActiveTool("select");
            break;
          case "m":
            setActiveTool("marquee");
            break;


          case "c":
            setActiveTool("crop");
            break;
          case "i":
            setActiveTool("eyedropper");
            break;
          case "j":
            setActiveTool("healing-brush");
            break;
          case "s":
            setActiveTool("clone-stamp");
            break;
          case "b":
            setActiveTool("brush");
            break;
          case "e":
            setActiveTool("eraser");
            break;
          case "g":
            setActiveTool("gradient");
            break;
          case "p":
            setActiveTool("pen");
            break;
          case "t":
            setActiveTool("text");
            break;
          case "a":
            setActiveTool("select");
            break;
          case "r":
            setActiveTool("selection-brush");
            break;
          case "u":
            setActiveTool("rect");
            break;
          case "h":
            setActiveTool("hand");
            break;
          case "z":
            setActiveTool("zoom");
            break;
          case "d":
            setActiveColor("#000000");
            break;
          case "x": {
            const _st = useEditorStore.getState();
            const _fg = _st.activeColor;
            _st.setActiveColor(_st.backgroundColor || '#ffffff');
            _st.setBackgroundColor(_fg || '#000000');
            break;
          }
          case "[": {
            const { brushSize = 10, activeTool: activeToolState } =
              useEditorStore.getState();
            const minSize = activeToolState === "selection-brush" ? 5 : 1;
            useEditorStore.setState({
              brushSize: Math.max(minSize, brushSize - 5),
            });
            break;
          }
          case "]": {
            const { brushSize = 10, activeTool: activeToolState } =
              useEditorStore.getState();
            const maxSize = activeToolState === "selection-brush" ? 100 : 500;
            useEditorStore.setState({
              brushSize: Math.min(maxSize, brushSize + 5),
            });
            break;
          }
        }
      }

      // Clipping Mask (Ctrl+Alt+G / Cmd+Opt+G)
      if (isCtrlOrCmd && e.altKey && e.key.toLowerCase() === "g" && !isTyping) {
        e.preventDefault();
        if (selectedIds.length === 1) {
          const { toggleClippingMask } = useEditorStore.getState();
          toggleClippingMask(selectedIds[0]);
        }
      }

      // Save Project (Ctrl+S)
      if (isCtrlOrCmd && e.key.toLowerCase() === "s" && !isTyping) {
        e.preventDefault();
        useEditorStore.getState().exportProjectToFile();
      }

      // CANVAS-06: Zoom shortcuts
      if (isCtrlOrCmd && !isTyping) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          const { view: v, setView: sv } = useEditorStore.getState();
          sv({ scale: Math.min(32, v.scale * 1.25), x: v.x, y: v.y });
          setHasUserInteracted(true);
        }
        if (e.key === '-') {
          e.preventDefault();
          const { view: v, setView: sv } = useEditorStore.getState();
          sv({ scale: Math.max(0.02, v.scale / 1.25), x: v.x, y: v.y });
          setHasUserInteracted(true);
        }
        if (e.key === '0') {
          e.preventDefault();
          // Fit artboard in view
          setHasUserInteracted(false);
        }
        // CANVAS-06: Zoom to selection (Ctrl+Shift+H or Ctrl+Alt+0)
        if ((e.shiftKey && e.key.toLowerCase() === 'h') || (e.altKey && e.key === '0')) {
          e.preventDefault();
          const { selectedIds: sIds, nodes: ns } = useEditorStore.getState();
          if (sIds.length > 0) {
            const sel = ns.filter(n => sIds.includes(n.id));
            const xs = sel.map(n => n.x || 0);
            const ys = sel.map(n => n.y || 0);
            const x2s = sel.map(n => (n.x || 0) + (n.w || n.width || 0));
            const y2s = sel.map(n => (n.y || 0) + (n.h || n.height || 0));
            const minX = Math.min(...xs), minY = Math.min(...ys);
            const maxX = Math.max(...x2s), maxY = Math.max(...y2s);
            const pad = 60;
            const scaleX = (vw - pad * 2) / Math.max(1, maxX - minX);
            const scaleY = (vh - pad * 2) / Math.max(1, maxY - minY);
            const scale = Math.max(0.05, Math.min(32, Math.min(scaleX, scaleY)));
            setView({
              scale,
              x: vw / 2 - ((minX + maxX) / 2) * scale,
              y: vh / 2 - ((minY + maxY) / 2) * scale,
            });
            setHasUserInteracted(true);
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    activeTool,
    editingTextId,
    selectedIds,
    removeNode,
    setSelected,
    pushHistory,
    nodes,
    selectionOverlay,
  ]);

  // Zoom / Pan Handler (Wheel)
  // handleWheel moved to useCanvasEvents

  // Drawing State
  // Refs and State moved to useCanvasEvents

  const getAbsoluteNodePosition = (node) => {
    let absX = node?.x || 0;
    let absY = node?.y || 0;
    let current = node;
    while (current?.parentId) {
      const parent = nodes.find((n) => n.id === current.parentId);
      if (!parent) break;
      absX += parent.x || 0;
      absY += parent.y || 0;
      current = parent;
    }
    return { x: absX, y: absY };
  };

  const getNodeBoundsInArtboard = (node) => {
    if (!node) return null;
    const abs = getAbsoluteNodePosition(node);

    if (
      node.type === "rect" ||
      node.type === "image" ||
      node.type === "path" ||
      node.type === "text"
    ) {
      let width = node.w || node.width || 0;
      let height = node.h || node.height || 0;
      if (
        node.type === "path" &&
        Array.isArray(node.points) &&
        node.points.length > 0
      ) {
        const xs = node.points.map((p) => p.x || 0);
        const ys = node.points.map((p) => p.y || 0);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const maxX = Math.max(...xs);
        const maxY = Math.max(...ys);
        return {
          x: abs.x + minX,
          y: abs.y + minY,
          width: Math.max(0, maxX - minX),
          height: Math.max(0, maxY - minY),
        };
      }
      return { x: abs.x, y: abs.y, width, height };
    }
    if (node.type === "line" || node.type === "arrow") {
      const points = node.points || [];
      if (points.length >= 2) {
        const xs = [];
        const ys = [];
        for (let i = 0; i < points.length; i += 2) {
          xs.push((points[i] || 0) + abs.x);
          if (i + 1 < points.length) ys.push((points[i + 1] || 0) + abs.y);
        }
        if (xs.length > 0 && ys.length > 0) {
          const minX = Math.min(...xs);
          const minY = Math.min(...ys);
          const maxX = Math.max(...xs);
          const maxY = Math.max(...ys);
          return {
            x: minX,
            y: minY,
            width: Math.max(0, maxX - minX),
            height: Math.max(0, maxY - minY),
          };
        }
      }
      return { x: abs.x, y: abs.y, width: 0, height: 0 };
    }
    if (node.type === "circle") {
      const r = node.radius || 0;
      return { x: abs.x - r, y: abs.y - r, width: r * 2, height: r * 2 };
    }
    if (node.type === "polygon") {
      const r = node.radius || 0;
      return { x: abs.x - r, y: abs.y - r, width: r * 2, height: r * 2 };
    }
    if (node.type === "star") {
      const r = node.outerRadius || node.radius || 0;
      return { x: abs.x - r, y: abs.y - r, width: r * 2, height: r * 2 };
    }

    return null;
  };

  const isPointInAreaShape = (x, y, node) => {
    const bounds = getNodeBoundsInArtboard(node);
    if (!bounds) return false;

    if (node.type === "circle") {
      const center = getAbsoluteNodePosition(node);
      const r = node.radius || 0;
      const dx = x - center.x;
      const dy = y - center.y;
      return dx * dx + dy * dy <= r * r;
    }

    return (
      x >= bounds.x &&
      x <= bounds.x + bounds.width &&
      y >= bounds.y &&
      y <= bounds.y + bounds.height
    );
  };

  const findAreaTypeTargetAtPoint = (x, y) => {
    const candidates = nodes
      .filter((n) => n.visible && !n.locked)
      .filter((n) => {
        if (
          n.type === "rect" ||
          n.type === "circle" ||
          n.type === "polygon" ||
          n.type === "star" ||
          n.type === "image"
        ) {
          return true;
        }
        if (n.type === "path") return !!n.closed;
        return false;
      })
      .reverse();

    for (const node of candidates) {
      if (isPointInAreaShape(x, y, node)) return node;
    }
    return null;
  };



  // Determine Cursor Style
  const cursorStyle = useMemo(() => {
    // Force grab when space is held or panning, overrides all tools
    if (isPanning || activeTool === "hand" || isSpacePressed) {
      return isPanning ? "grabbing" : "grab";
    }

    if (activeTool === "zoom") {
      return view.scale < 4 ? "zoom-in" : "zoom-out"; 
    }
    if (activeTool === "select") return "default";
    if (activeTool === "text") return "text";
    
    // Default system crosshair for these
    if (["rect", "marquee", "crop", "object-select", "selection-brush"].includes(activeTool)) {
      return "crosshair";
    }

    // Classic Photoshop-style Black/White Cursors matching provided Spritesheet
    if (activeTool === "pen") {
      return `url('data:image/svg+xml;utf8,<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 2 L5 11 L7 9 L15 17 L18 14 L10 6 L12 4 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><line x1="2" y1="2" x2="8" y2="8" stroke="white" stroke-width="1.5"/></svg>') 2 2, crosshair`;
    }
    if (activeTool === "eraser") {
      return `url('data:image/svg+xml;utf8,<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M5 16 L12 23 L22 13 L15 6 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><path d="M15 6 L12 3 L2 13 L5 16 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>') 5 16, cell`;
    }
    if (activeTool === "gradient") {
      return `url('data:image/svg+xml;utf8,<svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg"><path d="M8 0 V16 M0 8 H16" stroke="black" stroke-width="3"/><path d="M8 1 V15 M1 8 H15" stroke="white" stroke-width="1.5"/><rect x="12" y="12" width="12" height="12" fill="black" stroke="white" stroke-width="1.5"/><path d="M14 14 L22 22" stroke="white" stroke-width="1.5" stroke-linecap="round"/></svg>') 8 8, crosshair`;
    }
    if (activeTool === "brush") {
      return `url('data:image/svg+xml;utf8,<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4 20 C4 20 2 16 4 14 C6 12 10 12 12 14 C14 16 14 20 12 22 C10 24 4 20 4 20 Z" fill="black" stroke="white" stroke-width="1.5"/><path d="M12 14 L20 6 C21 5 21 3 20 2 C19 1 17 1 16 2 L8 10" fill="black" stroke="white" stroke-width="1.5"/></svg>') 4 20, crosshair`;
    }
    if (activeTool === "magic-wand") {
      return `url('data:image/svg+xml;utf8,<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4 20 L15 9 L18 12 L7 23 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 3 V5 M16 11 V13 M21 8 H19 M13 8 H11 M19.5 4.5 L18 6 M14 10 L12.5 11.5 M19.5 11.5 L18 10 M14 6 L12.5 4.5" stroke="black" stroke-width="4" stroke-linecap="round"/><path d="M16 3 V5 M16 11 V13 M21 8 H19 M13 8 H11 M19.5 4.5 L18 6 M14 10 L12.5 11.5 M19.5 11.5 L18 10 M14 6 L12.5 4.5" stroke="white" stroke-width="1.5" stroke-linecap="round"/><circle cx="16" cy="8" r="1.5" fill="black" stroke="white" stroke-width="1"/></svg>') 16 8, crosshair`;
    }
    if (activeTool === "clone-stamp") {
      return `url('data:image/svg+xml;utf8,<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M8 18 H16 V22 H8 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 18 V10" stroke="white" stroke-width="3"/><path d="M12 18 V10" stroke="black" stroke-width="1.5"/><path d="M6 10 C6 6 9 3 12 3 C15 3 18 6 18 10 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>') 12 22, crosshair`;
    }
    if (activeTool === "eyedropper") {
      return `url('data:image/svg+xml;utf8,<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 22 L7 17 L10 20 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><path d="M7 17 L17 7 L20 10 L10 20 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/><path d="M17 7 L19 2 L23 6 L18 11 Z" fill="black" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></svg>') 2 22, crosshair`;
    }
    if (activeTool === "paint-bucket") {
      return `url('data:image/svg+xml;utf8,<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4 8 L20 8 L22 14 L2 14 Z" fill="black" stroke="white" stroke-width="1.5"/><path d="M4 14 L20 14 L20 22 C20 23 19 24 18 24 L6 24 C5 24 4 23 4 22 Z" fill="black" stroke="white" stroke-width="1.5"/><path d="M6 10 C6 10 6 2 12 2" stroke="black" stroke-width="3" fill="none"/><path d="M6 10 C6 10 6 2 12 2" stroke="white" stroke-width="1" fill="none"/></svg>') 2 14, crosshair`;
    }

    return "crosshair";
  }, [activeTool, isPanning, isSpacePressed, view.scale]);

  // Mouse Handlers
  // Mouse Handlers

  // Transformer update handled by the primary useEffect above (selectedIds + activeTool)

  // Helper function to render a single node
  const applyWordSpacingToText = (text, spacing) => {
    if (!spacing) return text;
    const step = Math.max(0, Math.round(spacing));
    if (step === 0) return text;
    return text.replace(/ /g, " ".repeat(step + 1));
  };

  const applyArchBowApproximation = (text, mode) => {
    if (mode !== "arch" && mode !== "bow") return text;
    const lines = (text || "").split("\n");
    const middle = (lines.length - 1) / 2;
    return lines
      .map((line, index) => {
        const dist = Math.abs(index - middle);
        const pad = Math.max(
          0,
          Math.round((mode === "arch" ? dist : middle - dist) * 1.5),
        );
        return `${" ".repeat(pad)}${line}`;
      })
      .join("\n");
  };

  // Cache for dynamic text measurements — avoids new Konva.Text() on every render
  const dynamicTextCacheRef = useRef(new Map());

  const resolveDynamicText = (node, baseText) => {
    const enabled = !!node.dynamicTextEnabled;
    if (!enabled) {
      return {
        text: baseText,
        fontSize: node.fontSize || 16,
        lineHeight: node.lineHeight || 1.2,
        letterSpacing: node.letterSpacing || 0,
      };
    }

    const width = Math.max(20, node.width || node.w || 200);
    const height = Math.max(20, node.height || node.h || 80);
    const startSize = Math.max(4, node.fontSize || 16);
    const minSize = Math.max(4, node.dynamicMinFontSize || 8);
    const maxSize = Math.max(startSize, node.dynamicMaxFontSize || startSize);
    const wordSpacing = node.dynamicWordSpacing || 0;
    const text = applyWordSpacingToText(baseText, wordSpacing);
    const lineHeight = (node.lineHeight || 1.2) + (node.dynamicLineSpacing || 0) / 10;

    // Cache key — only recompute when relevant props change
    const cacheKey = `${node.id}|${text}|${width}|${height}|${maxSize}|${minSize}|${node.fontFamily}|${node.fontStyle}`;
    const cached = dynamicTextCacheRef.current.get(cacheKey);
    if (cached) return cached;

    let chosenSize = startSize;
    for (let size = maxSize; size >= minSize; size -= 1) {
      const measure = new Konva.Text({
        text, fontSize: size,
        fontFamily: node.fontFamily || 'Inter',
        fontStyle: resolveTextFontStyle(node),
        lineHeight, letterSpacing: node.letterSpacing || 0,
        width, wrap: 'word',
        padding: Math.max(0, node.paragraphIndentLeft || 0),
      });
      if (measure.height() <= height) { chosenSize = size; measure.destroy(); break; }
      measure.destroy();
    }

    const result = { text, fontSize: chosenSize, lineHeight, letterSpacing: node.letterSpacing || 0 };
    // Keep cache small
    if (dynamicTextCacheRef.current.size > 200) dynamicTextCacheRef.current.clear();
    dynamicTextCacheRef.current.set(cacheKey, result);

    return {
      text,
      fontSize: chosenSize,
      lineHeight,
      letterSpacing: node.letterSpacing || 0,
    };
  };

  const formatTextForRender = (node) => {
    let text = node.text || "";

    if (node.textCase === "all-caps") text = text.toUpperCase();
    if (node.textCase === "small-caps") text = text.toUpperCase();

    const lines = text.split("\n");

    if ((node.paragraphIndentFirstLine || 0) > 0 && lines.length > 0) {
      const indentChars = " ".repeat(
        Math.min(40, Math.round((node.paragraphIndentFirstLine || 0) / 4)),
      );
      lines[0] = `${indentChars}${lines[0]}`;
      text = lines.join("\n");
    }

    const beforeLines = Math.max(
      0,
      Math.round(
        (node.paragraphSpacingBefore || 0) /
          ((node.fontSize || 16) * (node.lineHeight || 1.2) || 16),
      ),
    );
    const afterLines = Math.max(
      0,
      Math.round(
        (node.paragraphSpacingAfter || 0) /
          ((node.fontSize || 16) * (node.lineHeight || 1.2) || 16),
      ),
    );
    if (beforeLines > 0 || afterLines > 0) {
      text = `${"\n".repeat(beforeLines)}${text}${"\n".repeat(afterLines)}`;
    }

    text = applyArchBowApproximation(text, node.dynamicShapeMode || "block");

    if ((node.direction || "horizontal") === "vertical") {
      // BUG-09: Improved vertical text — each char on its own line, columns for paragraph
      if ((node.wrap || "none") !== "none") {
        const lineHeightPx = Math.max(1, (node.fontSize || 16) * (node.lineHeight || 1.2));
        const maxRows = Math.max(1, Math.floor((node.height || node.h || 120) / lineHeightPx));
        const chars = text.replace(/\n/g, '');
        const columns = [];
        for (let i = 0; i < chars.length; i += maxRows) {
          columns.push(chars.slice(i, i + maxRows).split('').join('\n'));
        }
        return columns.join('\n\u3000'); // ideographic space as column separator
      }
      // Point vertical text: each char on its own line
      return text.split('\n').map(line => line ? line.split('').join('\n') : '').join('\n\n');
    }

    return text;
  };

  const createShapeClipFunc = (shapeNode, relativeToNode) => {
    if (!shapeNode || !relativeToNode) return null;
    const sourceAbs = getAbsoluteNodePosition(shapeNode);
    const targetAbs = getAbsoluteNodePosition(relativeToNode);
    const offsetX = sourceAbs.x - targetAbs.x;
    const offsetY = sourceAbs.y - targetAbs.y;

    return (ctx) => {
      ctx.beginPath();
      if (shapeNode.type === "rect" || shapeNode.type === "image") {
        const w = shapeNode.w || shapeNode.width || 0;
        const h = shapeNode.h || shapeNode.height || 0;
        const radius = shapeNode.radius || 0;
        if (radius > 0 && ctx.roundRect) {
          ctx.roundRect(offsetX, offsetY, w, h, radius);
        } else {
          ctx.rect(offsetX, offsetY, w, h);
        }
      } else if (shapeNode.type === "circle") {
        ctx.arc(offsetX, offsetY, shapeNode.radius || 0, 0, Math.PI * 2);
      } else if (shapeNode.type === "polygon") {
        const sides = Math.max(3, shapeNode.sides || 6);
        const r = shapeNode.radius || 0;
        for (let i = 0; i < sides; i += 1) {
          const angle = -Math.PI / 2 + (i * Math.PI * 2) / sides;
          const px = offsetX + Math.cos(angle) * r;
          const py = offsetY + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (shapeNode.type === "star") {
        const points = Math.max(3, shapeNode.numPoints || 5);
        const outer = shapeNode.outerRadius || 0;
        const inner = shapeNode.innerRadius || outer / 2;
        for (let i = 0; i < points * 2; i += 1) {
          const angle = -Math.PI / 2 + (i * Math.PI) / points;
          const r = i % 2 === 0 ? outer : inner;
          const px = offsetX + Math.cos(angle) * r;
          const py = offsetY + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (shapeNode.type === "path") {
        if (Array.isArray(shapeNode.points) && shapeNode.points.length >= 2) {
          shapeNode.points.forEach((point, index) => {
            const px = offsetX + (point.x || 0);
            const py = offsetY + (point.y || 0);
            if (index === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
        } else {
          const w = shapeNode.w || shapeNode.width || 0;
          const h = shapeNode.h || shapeNode.height || 0;
          ctx.rect(offsetX, offsetY, w, h);
        }
      } else {
        const w = shapeNode.w || shapeNode.width || 0;
        const h = shapeNode.h || shapeNode.height || 0;
        ctx.rect(offsetX, offsetY, w, h);
      }
    };
  };

  const renderNode = (n, nodeIndex = 0) => {
    if (n.visible === false) {
      logger.log(`🚫 Skipping invisible node: ${n.name || n.id}`);
      return null;
    }
    logger.log(`✅ Rendering node: ${n.name || n.id} (${n.type})`);

    // We disable Konva's built-in draggable for individual nodes
    // and let our custom MoveTool logic in handleMouseMove handle it.
    // This ensures multi-selection drag works correctly.
    const isDraggable = false;

    // Clipping Mask Logic
    let clipFunc = null;

    // Safety check: Don't crash if clipFunc is not null but invalid
    if (n.clippingMask && nodeIndex > 0) {
      // Find the layer below (base layer) in the flattened filtered list passed to renderNode
      // We rely on the caller passing the correct index for the current rendering context
      // Note: This works because we reversed the nodes array for rendering (Painter's Algorithm)
      // So index-1 is the layer rendered *before* this one (which is visibly *below* it)

      // However, we don't have access to the array here easily without passing it.
      // Let's modify renderNode to accept `baseLayer` directly if possible, or lookup from store.
      // For now, let's look it up from the full `nodes` list carefully.

      // Find index in the original `nodes` array (which is usually top-to-bottom or bottom-to-top depending on store)
      // Store `nodes` are usually: 0=Background (Bottom), N=Foreground (Top).
      // So for clipping, we want `nodes[myIndex - 1]`.

      try {
        const myOriginalIndex = nodes.findIndex((node) => node.id === n.id);
        if (myOriginalIndex > 0) {
          const baseLayer = nodes[myOriginalIndex - 1];

          // Ensure baseLayer is valid and not a parent/child mismatch
          // (Simple clipping only supports siblings for now to match UI logic)
          if (
            baseLayer &&
            baseLayer.parentId === n.parentId &&
            !baseLayer.clippingMask
          ) {
            // Create clip function
            clipFunc = (ctx) => {
              ctx.save();
              const baseX = baseLayer.x || 0;
              const baseY = baseLayer.y || 0;
              const offsetX = baseX - (n.x || 0);
              const offsetY = baseY - (n.y || 0);

              if (baseLayer.type === "rect" || baseLayer.type === "image") {
                // Treat image as rect for clip
                const w = baseLayer.w || baseLayer.width || 100;
                const h = baseLayer.h || baseLayer.height || 100;
                const radius = baseLayer.radius || 0;
                if (radius > 0) {
                  ctx.beginPath();
                  ctx.roundRect(offsetX, offsetY, w, h, radius);
                  ctx.closePath();
                } else {
                  ctx.rect(offsetX, offsetY, w, h);
                }
              } else if (baseLayer.type === "circle") {
                ctx.arc(
                  offsetX,
                  offsetY,
                  baseLayer.radius || 50,
                  0,
                  Math.PI * 2,
                );
              } else if (baseLayer.type === "text") {
                // Text clipping is complex, use simple rect bounds for now to avoid crash
                ctx.rect(
                  offsetX,
                  offsetY,
                  baseLayer.width || 100,
                  baseLayer.height || 20,
                );
              } else {
                // Default fallback
                ctx.rect(
                  offsetX,
                  offsetY,
                  baseLayer.w || 100,
                  baseLayer.h || 100,
                );
              }
              ctx.restore();
            };
          }
        }
      } catch (err) {
        console.warn("Clipping error:", err);
      }
    }

    if (n.type === "rect") {
      return (
        <GenericShapeNode
          key={n.id}
          n={n}
          ShapeComponent={Rect}
          shapeProps={{
            width: n.w,
            height: n.h,
            fill:
              n.fillRadialGradientColorStops || n.fillLinearGradientColorStops
                ? undefined
                : n.fill,
            cornerRadius: n.radius || 0,
            globalCompositeOperation: n.blendMode || "source-over",
            ...(n.fillLinearGradientStartPoint && n.fillLinearGradientColorStops
              ? {
                  fillLinearGradientStartPoint: n.fillLinearGradientStartPoint,
                  fillLinearGradientEndPoint: n.fillLinearGradientEndPoint,
                  fillLinearGradientColorStops: n.fillLinearGradientColorStops,
                }
              : {}),
            ...(n.fillRadialGradientStartPoint && n.fillRadialGradientColorStops
              ? {
                  fillRadialGradientStartPoint: n.fillRadialGradientStartPoint,
                  fillRadialGradientEndPoint: n.fillRadialGradientEndPoint,
                  fillRadialGradientStartRadius:
                    n.fillRadialGradientStartRadius || 0,
                  fillRadialGradientEndRadius: n.fillRadialGradientEndRadius,
                  fillRadialGradientColorStops: n.fillRadialGradientColorStops,
                }
              : {}),
          }}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "rect")}
          draggableOverride={isDraggable}
          clipFunc={clipFunc}
        />
      );
    }

    if (n.type === "text") {
      const formattedText = formatTextForRender(n);
      const resolvedDynamic = resolveDynamicText(n, formattedText);
      const scriptMode = n.scriptMode || "normal";
      const scriptScale = scriptMode === "normal" ? 1 : 0.75;
      const scriptOffset =
        scriptMode === "superscript"
          ? -((resolvedDynamic.fontSize || 16) * 0.3)
          : scriptMode === "subscript"
            ? (resolvedDynamic.fontSize || 16) * 0.2
            : 0;
      const scaleX = (n.horizontalScale || 100) / 100;
      const scaleY = (n.verticalScale || 100) / 100;
      const baselineShift = n.baselineShift || 0;
      const effectiveLetterSpacing =
        (resolvedDynamic.letterSpacing || 0) + (n.kerning || 0);

      const renderAlign =
        n.align === "justify" && n.justifyMode && n.justifyMode !== "all"
          ? n.justifyMode === "last-center"
            ? "center"
            : n.justifyMode === "last-right"
              ? "right"
              : "left"
          : n.align;

      const areaSource = n.areaTypeSourceId
        ? nodes.find((node) => node.id === n.areaTypeSourceId)
        : null;
      const areaClip = areaSource ? createShapeClipFunc(areaSource, n) : null;
      const areaBounds = areaSource
        ? getNodeBoundsInArtboard(areaSource)
        : null;

      const areaInset = areaSource && (areaSource.type === 'circle' || areaSource.type === 'polygon' || areaSource.type === 'star')
        ? Math.max(8, Math.min(areaBounds ? areaBounds.width * 0.12 : 0, 40))
        : 0;

      let dynamicShapeClip = null;
      if (n.dynamicTextEnabled && n.dynamicShapeMode === "circle") {
        dynamicShapeClip = (ctx) => {
          const width = Math.max(20, n.width || n.w || 200);
          const height = Math.max(20, n.height || n.h || 80);
          const cx = width / 2;
          const cy = height / 2;
          const r = Math.min(width, height) / 2;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        };
      }

      const finalClipFunc = areaClip || dynamicShapeClip || clipFunc;
      const baseRenderX = n.textType === "area" && areaBounds ? areaBounds.x + areaInset : n.x;
      const renderY = n.textType === "area" && areaBounds ? areaBounds.y + areaInset : n.y;
      const isPointText = (n.wrap || "none") === "none";
      const intrinsicTextBounds = isPointText
        ? measureTextBounds({
            ...n,
            text: resolvedDynamic.text,
          })
        : null;
      
      const rightIndent = Math.max(0, n.paragraphIndentRight || 0);
      const computedWidth = (n.width || 0) > 0 ? Math.max(10, (n.width || 0) - rightIndent) : n.width;

      const renderWidth =
        n.textType === "area" && areaBounds
          ? Math.max(10, areaBounds.width - rightIndent - areaInset * 2)
          : isPointText
            ? Math.max(
                10,
                Math.ceil(
                  intrinsicTextBounds?.width ||
                  n.textBounds?.width ||
                  computedWidth ||
                  10,
                ),
              )
            : computedWidth;
      const renderHeight =
        n.textType === "area" && areaBounds
          ? Math.max(10, areaBounds.height - areaInset * 2)
          : isPointText
            ? Math.max(
                10,
                Math.ceil(
                  intrinsicTextBounds?.height ||
                  n.textBounds?.height ||
                  n.height ||
                  n.h ||
                  10,
                ),
              )
            : n.height || n.h;
      const renderX =
        isPointText && n.textType !== "area"
          ? getPointTextAlignedX(baseRenderX, renderWidth, renderAlign)
          : baseRenderX;

      // Rich Runs preparation
      const richRuns = n.richTextEnabled && Array.isArray(n.richRuns) ? n.richRuns : [];
      const canRenderRichRuns =
        richRuns.length > 0 &&
        (n.direction || "horizontal") === "horizontal" &&
        !n.dynamicTextEnabled;

      let richRunsRender = null;
      if (canRenderRichRuns) {
        const layout = buildRichTextLayout({
          ...n,
          fontSize: Math.max(1, resolvedDynamic.fontSize * scriptScale),
          lineHeight: resolvedDynamic.lineHeight || 1.2,
          letterSpacing: resolvedDynamic.letterSpacing || 0,
        });
        richRunsRender = layout.chunks.map((chunk) => (
          <Text
            key={chunk.key}
            x={chunk.x}
            y={chunk.y}
            text={chunk.text}
            fontSize={chunk.fontSize}
            fill={chunk.fill}
            fontFamily={chunk.fontFamily}
            fontStyle={chunk.fontStyle}
            fontWeight={chunk.fontWeight || 400}
            textDecoration={chunk.textDecoration}
            letterSpacing={chunk.letterSpacing}
            /* Tight leading: baseline-aware layout positioned chunk.y at glyph top
               (baselineY - ascent). Konva otherwise adds half-leading above,
               which shifts larger chunks off the shared baseline. */
            lineHeight={1}
          />
        ));

      }

      return (
        <TextNode
          key={n.id}
          n={n}
          onSelect={(e, editNow) => handleTextNodeSelect(n, e, editNow)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "text")}
          draggableOverride={isDraggable && editingTextId !== n.id}
          clipFunc={finalClipFunc}
          formattedText={resolvedDynamic.text}
          resolvedDynamic={resolvedDynamic}
          baselineShift={baselineShift}
          scriptScale={scriptScale}
          scriptOffset={scriptOffset}
          scaleX={scaleX}
          scaleY={scaleY}
          renderWidth={renderWidth}
          renderHeight={renderHeight}
          renderAlign={renderAlign}
          renderX={renderX}
          renderY={renderY + baselineShift + scriptOffset}
          richRunsRender={richRunsRender}
          opacity={editingTextId === n.id ? 0 : undefined}
        />
      );
    }

    if (n.type === "circle") {
      return (
        <GenericShapeNode
          key={n.id}
          n={n}
          ShapeComponent={Circle}
          shapeProps={{
            radius: n.radius,
            fill:
              n.fillRadialGradientColorStops || n.fillLinearGradientColorStops
                ? undefined
                : n.fill,
            globalCompositeOperation: n.blendMode || "source-over",
            ...(n.fillLinearGradientStartPoint && n.fillLinearGradientColorStops
              ? {
                  fillLinearGradientStartPoint: n.fillLinearGradientStartPoint,
                  fillLinearGradientEndPoint: n.fillLinearGradientEndPoint,
                  fillLinearGradientColorStops: n.fillLinearGradientColorStops,
                }
              : {}),
            ...(n.fillRadialGradientStartPoint && n.fillRadialGradientColorStops
              ? {
                  fillRadialGradientStartPoint: n.fillRadialGradientStartPoint,
                  fillRadialGradientEndPoint: n.fillRadialGradientEndPoint,
                  fillRadialGradientStartRadius:
                    n.fillRadialGradientStartRadius || 0,
                  fillRadialGradientEndRadius: n.fillRadialGradientEndRadius,
                  fillRadialGradientColorStops: n.fillRadialGradientColorStops,
                }
              : {}),
          }}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "circle")}
          draggableOverride={isDraggable}
          clipFunc={clipFunc}
        />
      );
    }

    if (n.type === "line") {
      const points = n.points || [0, 0, 100, 100];
      const hasLocalOrigin =
        points.length >= 2 &&
        Math.abs(Number(points[0]) || 0) <= 1 &&
        Math.abs(Number(points[1]) || 0) <= 1;
      return (
        <Line
          key={n.id}
          id={`node-${n.id}`}
          x={hasLocalOrigin ? n.x || 0 : 0}
          y={hasLocalOrigin ? n.y || 0 : 0}
          points={points}
          stroke={n.stroke || "#000000"}
          strokeWidth={n.strokeWidth || 2}
          tension={n.tension || 0}
          bezier={n.bezier || false}
          opacity={n.opacity ?? 1}
          draggable={isDraggable}
          onClick={(e) => selectIfAllowed(n, e)}
          onTap={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "line")}
        />
      );
    }

    // SVG Path with bezier curves (created by Pen Tool)
    if (n.type === "path") {
      return (
        <Group
          key={n.id}
          x={n.x}
          y={n.y}
          draggable={isDraggable}
          onClick={(e) => selectIfAllowed(n, e)}
          onTap={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "path")}
          clipFunc={clipFunc}
        >
          <Path
            id={`node-${n.id}`}
            data={n.pathData || ""}
            stroke={n.stroke || "#000000"}
            strokeWidth={n.strokeWidth || 2}
            fill={n.closed ? n.fill || "transparent" : "transparent"}
            opacity={n.opacity ?? 1}
            lineCap="round"
            lineJoin="round"
          />
        </Group>
      );
    }

    if (n.type === "polygon") {
      return (
        <GenericShapeNode
          key={n.id}
          n={n}
          ShapeComponent={RegularPolygon}
          shapeProps={{
            sides: n.sides || 6,
            radius: n.radius || 50,
            fill: n.fill,
            ...(n.fillLinearGradientStartPoint && n.fillLinearGradientColorStops
              ? {
                  fillLinearGradientStartPoint: n.fillLinearGradientStartPoint,
                  fillLinearGradientEndPoint: n.fillLinearGradientEndPoint,
                  fillLinearGradientColorStops: n.fillLinearGradientColorStops,
                }
              : {}),
          }}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "polygon")}
          draggableOverride={isDraggable}
        />
      );
    }

    if (n.type === "star") {
      return (
        <GenericShapeNode
          key={n.id}
          n={n}
          ShapeComponent={Star}
          shapeProps={{
            numPoints: n.numPoints || 5,
            innerRadius: n.innerRadius || 25,
            outerRadius: n.outerRadius || 50,
            fill: n.fill,
            ...(n.fillLinearGradientStartPoint && n.fillLinearGradientColorStops
              ? {
                  fillLinearGradientStartPoint: n.fillLinearGradientStartPoint,
                  fillLinearGradientEndPoint: n.fillLinearGradientEndPoint,
                  fillLinearGradientColorStops: n.fillLinearGradientColorStops,
                }
              : {}),
          }}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "star")}
          draggableOverride={isDraggable}
        />
      );
    }

    if (n.type === "arrow") {
      return (
        <GenericShapeNode
          key={n.id}
          n={n}
          ShapeComponent={Arrow}
          shapeProps={{
            points: n.points || [0, 0, 100, 100],
            stroke: n.stroke || "#000000",
            strokeWidth: n.strokeWidth || 2,
            fill: n.stroke || "#000000",
            pointerLength: 10,
            pointerWidth: 10,
          }}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "arrow")}
          draggableOverride={isDraggable}
        />
      );
    }

    if (n.type === "ellipse") {
      return (
        <GenericShapeNode
          key={n.id}
          n={n}
          ShapeComponent={Ellipse}
           shapeProps={{
            width: (n.radiusX || 50) * 2,
            height: (n.radiusY || 30) * 2,
            fill: n.fill,
             ...(n.fillLinearGradientStartPoint && n.fillLinearGradientColorStops
               ? {
                   fillLinearGradientStartPoint: n.fillLinearGradientStartPoint,
                   fillLinearGradientEndPoint: n.fillLinearGradientEndPoint,
                   fillLinearGradientColorStops: n.fillLinearGradientColorStops,
                 }
               : {}),
             ...(n.stroke ? { stroke: n.stroke, strokeWidth: n.strokeWidth } : {}),
          }}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => {
             // Ellipse onTransformEnd logic: radiusX = width/2 * scaleX
             const node = stageRef.current.findOne(`#node-${n.id}`);
             if (node) {
                const scaleX = node.scaleX();
                const scaleY = node.scaleY();
                node.scaleX(1);
                node.scaleY(1);
                
                const newRadiusX = (node.width() * scaleX) / 2;
                const newRadiusY = (node.height() * scaleY) / 2;
                
                updateNode(n.id, {
                    x: node.x(),
                    y: node.y(),
                    rotation: node.rotation(),
                    radiusX: newRadiusX,
                    radiusY: newRadiusY,
                    // GenericShapeNode usually sets width/height, but for Ellipse we might prefer radius
                    // However GenericShapeNode works with W/H
                });
             }
             // Fallback to default if we use standard w/h logic in generic node
             onTransformEnd(n.id, e, "ellipse");
          }}
          draggableOverride={isDraggable}
        />
      );
    }

    if (n.type === "image") {
      return (
        <ImgNode
          key={n.id}
          n={n}
          draggableOverride={isDraggable}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "image")}
          clipFunc={clipFunc}
        />
      );
    }

    if (n.type === "icon") {
      // Render icon as an image using the full SVG or reconstructed SVG
      // Use svgFull if available (full outerHTML with all attributes), otherwise reconstruct
      let svgMarkup;
      if (n.svgFull) {
        // Use the preserved full SVG with original attributes
        svgMarkup = n.svgFull;
      } else {
        // Fallback: reconstruct with viewBox
        const viewBox = n.viewBox || "0 0 24 24";
        svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${n.w || 24}" height="${n.h || 24}" viewBox="${viewBox}">${n.svgContent || ""}</svg>`;
      }
      const dataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgMarkup)))}`;

      // Create a temporary image node for rendering
      const iconAsImage = {
        ...n,
        type: "image",
        src: dataUrl,
      };

      return (
        <ImgNode
          key={n.id}
          n={iconAsImage}
          draggableOverride={isDraggable}
          onSelect={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "icon")}
        />
      );
    }

    if (n.type === "group") {
      const children = nodes.filter((c) => c.parentId === n.id);

      let boundsX = 0,
        boundsY = 0,
        boundsW = 0,
        boundsH = 0;

      if (children.length > 0) {
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        let hasValidChild = false;
        children.forEach((c) => {
          if (c.visible === false) return;
          const cw = c.w || c.width || 0;
          const ch = c.h || c.height || 0;
          minX = Math.min(minX, c.x);
          minY = Math.min(minY, c.y);
          maxX = Math.max(maxX, c.x + cw);
          maxY = Math.max(maxY, c.y + ch);
          hasValidChild = true;
        });

        if (hasValidChild && minX !== Infinity) {
          // Bounds relative to the group itself
          boundsX = minX;
          boundsY = minY;
          boundsW = maxX - minX;
          boundsH = maxY - minY;
        }
      }

      if (boundsW <= 0) boundsW = 100;
      if (boundsH <= 0) boundsH = 100;

      return (
        <Group
          key={n.id}
          id={`node-${n.id}`}
          x={n.x}
          y={n.y}
          rotation={n.rotation || 0}
          opacity={n.opacity ?? 1}
          draggable={isDraggable}
          onClick={(e) => selectIfAllowed(n, e)}
          onTap={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
          onTransformEnd={(e) => onTransformEnd(n.id, e, "group")}
          clipFunc={clipFunc}
        >
          {/* Hit area */}
          <Rect
            x={boundsX}
            y={boundsY}
            width={boundsW}
            height={boundsH}
            fill="transparent"
          />
          {/* Recursively render children */}
          {children.map((child) => renderNode(child))}
        </Group>
      );
    }

    return null;
  };

  return (
    <div
      ref={wrapRef}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 0,
        borderRadius: 18,
        overflow: "hidden",
        background: "#464646",
        display: "grid",
        gridTemplateColumns: `${RULER_THICKNESS}px 1fr`,
        gridTemplateRows: `${RULER_THICKNESS}px 1fr`,
        cursor: cursorStyle,
      }}
      onMouseUp={() => {
        if (draggingGuide) setDraggingGuide(null);
      }}
    >
      <CanvasRulerContainer
        view={view}
        rulersEnabled={rulersEnabled}
        onDragGuideStart={handleDragGuideStart}
      />

      <div
        style={{
          gridColumn: "2 / 3",
          gridRow: "2 / 3",
          position: "relative",
          overflow: "hidden",
        }}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onMouseMove={(e) => {
          if (draggingGuide) {
            const rect = wrapRef.current.getBoundingClientRect();
            const relX = e.clientX - rect.left - RULER_THICKNESS;
            const relY = e.clientY - rect.top - RULER_THICKNESS;
            const worldX = (relX - (view?.x || 0)) / (view?.scale || 1);
            const worldY = (relY - (view?.y || 0)) / (view?.scale || 1);

            setDraggingGuide((prev) => ({
              ...prev,
              currentX: worldX,
              currentY: worldY,
            }));
          }
        }}
        onMouseUp={(e) => {
          if (draggingGuide && draggingGuide.currentX !== undefined) {
            const value =
              draggingGuide.orientation === "h"
                ? draggingGuide.currentY
                : draggingGuide.currentX;

            if (draggingGuide.isNew) {
              addGuide({
                id: nanoid(),
                orientation: draggingGuide.orientation,
                pos: Math.round(value),
                selected: false,
              });
            } else {
              updateGuide(draggingGuide.id, {
                pos: Math.round(value),
              });
            }
          }
          setDraggingGuide(null);
        }}
      >
        <Stage
          width={Math.max(1, vw - RULER_THICKNESS)}
          height={Math.max(1, vh - RULER_THICKNESS)}
          scaleX={view?.scale ?? 1}
          scaleY={view?.scale ?? 1}
          x={view?.x ?? 0}
          y={view?.y ?? 0}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleStageMouseLeave}
          onContextMenu={(e) => {
            e.evt.preventDefault();
            const rect = wrapRef.current.getBoundingClientRect();
            setContextMenu({
              x: e.evt.clientX - rect.left,
              y: e.evt.clientY - rect.top,
            });
          }}
          ref={stageRef}
          draggable={false}
          style={{ cursor: cursorStyle }}
          perfectDrawEnabled={false}
        >
          <Layer>
            <Group x={0} y={0} scaleX={1} scaleY={1}>
              {/* ARTBOARD BACKGROUND */}
              <Rect
                x={0}
                y={0}
                width={page?.width || 1080}
                height={page?.height || 1080}
                fill={page?.background || "#ffffff"}
                shadowColor="black"
                shadowBlur={10}
                shadowOpacity={0.5}
                shadowOffset={{ x: 0, y: 0 }}
                listening={false}
              />

              {gridLines}

              {nodes.map((n, i) => {
                if (n.visible === false) return null;
                if (n.parentId) return null;
                return renderNode(n, i);
              })}

              {guidesEnabled &&
                guides.map((guide) => {
                  const isVertical = guide.orientation === "v";
                  const points = isVertical
                    ? [guide.pos, -50000, guide.pos, 50000]
                    : [-50000, guide.pos, 50000, guide.pos];
                  return (
                    <Group key={guide.id}>
                      {/* Invisible Hit Area */}
                      <Rect
                        x={isVertical ? guide.pos - 5 / view.scale : -50000}
                        y={isVertical ? -50000 : guide.pos - 5 / view.scale}
                        width={isVertical ? 10 / view.scale : 100000}
                        height={isVertical ? 100000 : 10 / view.scale}
                        fill="transparent"
                        listening={!guidesLocked}
                        onMouseEnter={(e) => {
                          const container = e.target.getStage().container();
                          container.style.cursor = isVertical
                            ? "col-resize"
                            : "row-resize";
                        }}
                        onMouseLeave={(e) => {
                          if (!draggingGuide) {
                            const container = e.target.getStage().container();
                            container.style.cursor = isPanning
                              ? "grabbing"
                              : isSpacePressed
                                ? "grab"
                                : "default";
                          }
                        }}
                        onMouseDown={(e) => {
                          if (guidesLocked) return;
                          e.cancelBubble = true;
                          setDraggingGuide({
                            isNew: false,
                            id: guide.id,
                            orientation: guide.orientation,
                          });
                        }}
                      />
                      {/* Visible Line */}
                      <Line
                        points={points}
                        stroke={guide.selected ? "#0000FF" : "#00FFFF"}
                        strokeWidth={1 / view.scale}
                        dash={null}
                        opacity={1}
                        listening={false}
                      />
                    </Group>
                  );
                })}

                  {/* Render active dragging guide (Ghost or Actual?) 
                        If moving existing, we update state directly or show ghost? 
                        Illustrator moves the line. 
                        Let's just show a dashed line at current drag pos for feedback 
                        Separate from the actual guide being moved until drop? 
                        OR live update? Live update + performance might be issue. 
                        Let's use a "Ghost" line for drag feedback. 
                    */}
                  {draggingGuide && draggingGuide.currentX !== undefined && (
                    <>
                      <Line
                        points={
                          draggingGuide.orientation === "v"
                            ? [
                                draggingGuide.currentX,
                                -50000,
                                draggingGuide.currentX,
                                50000,
                              ]
                            : [
                                -50000,
                                draggingGuide.currentY,
                                50000,
                                draggingGuide.currentY,
                              ]
                        }
                        stroke="#00FFFF"
                        strokeWidth={1 / view.scale}
                        dash={[4, 4]}
                      />
                      {/* Position Tooltip */}
                      <Group
                        x={
                          (draggingGuide.orientation === "v"
                            ? draggingGuide.currentX
                            : view.x + 10 / view.scale) +
                          10 / view.scale
                        }
                        y={
                          (draggingGuide.orientation === "h"
                            ? draggingGuide.currentY
                            : view.y + 10 / view.scale) +
                          10 / view.scale
                        }
                      >
                        <Rect
                          width={60 / view.scale}
                          height={20 / view.scale}
                          fill="#000"
                          cornerRadius={4 / view.scale}
                          opacity={0.8}
                        />
                        <Text
                          text={Math.round(
                            draggingGuide.orientation === "h"
                              ? draggingGuide.currentY
                              : draggingGuide.currentX,
                          )}
                          fill="white"
                          fontSize={12 / view.scale}
                          padding={4 / view.scale}
                        />
                      </Group>
                    </>
                  )}

              {/* GRADIENT PREVIEW OVERLAY */}
              {gradientPreview && (
                <Group>
                  <Line
                    points={[
                      gradientPreview.start.x, gradientPreview.start.y,
                      gradientPreview.end.x, gradientPreview.end.y
                    ]}
                    stroke="#00a1ff"
                    strokeWidth={2 / view.scale}
                    dash={[5, 5]}
                  />
                  <Circle
                    x={gradientPreview.start.x}
                    y={gradientPreview.start.y}
                    radius={4 / view.scale}
                    fill="white"
                    stroke="#00a1ff"
                    strokeWidth={1 / view.scale}
                  />
                  <Circle
                    x={gradientPreview.end.x}
                    y={gradientPreview.end.y}
                    radius={4 / view.scale}
                    fill="#00a1ff"
                    stroke="white"
                    strokeWidth={1 / view.scale}
                  />
                </Group>
              )}

              {/* ARTBOARD BORDER OVERLAY (Always visible on top) */}
              <Rect
                x={0}
                y={0}
                width={page.width}
                height={page.height}
                fill="transparent"
                stroke="#000000"
                strokeWidth={1}
                listening={false}
              />

              {/* Marquee Selection Overlay */}
              {marquee && (
                <Rect
                  x={marquee.x}
                  y={marquee.y}
                  width={marquee.width}
                  height={marquee.height}
                  fill="rgba(0, 161, 255, 0.3)"
                  stroke="#00a1ff"
                  strokeWidth={1}
                  listening={false}
                />
              )}
              {objectSelectionRegion?.shape === "rectangle" &&
                objectSelectionRegion?.rect && (
                  <Rect
                    x={objectSelectionRegion.rect.x}
                    y={objectSelectionRegion.rect.y}
                    width={objectSelectionRegion.rect.width}
                    height={objectSelectionRegion.rect.height}
                    fill="rgba(255, 196, 0, 0.18)"
                    stroke="#ffc400"
                    strokeWidth={1}
                    dash={[6, 4]}
                    listening={false}
                  />
                )}
              {objectSelectionRegion?.shape === "lasso" &&
                Array.isArray(objectSelectionRegion?.points) &&
                objectSelectionRegion.points.length > 1 && (
                  <Line
                    points={objectSelectionRegion.points.flatMap((p) => [
                      p.x,
                      p.y,
                    ])}
                    stroke="#ffc400"
                    strokeWidth={1}
                    fill="rgba(255, 196, 0, 0.12)"
                    closed={false}
                    lineCap="round"
                    lineJoin="round"
                    dash={[6, 4]}
                    listening={false}
                  />
                )}
              {activeTool === "selection-brush" && brushCursorPreview && (
                <Group listening={false}>
                  <Circle
                    x={brushCursorPreview.x}
                    y={brushCursorPreview.y}
                    radius={Math.max(
                      2,
                      Math.max(5, Math.min(100, brushSize || 20)) / 2,
                    )}
                    stroke={
                      selectionMode === "subtract" ? "#ff6b6b" : "#00d084"
                    }
                    strokeWidth={Math.max(1 / view.scale, 0.8)}
                    dash={[6 / view.scale, 4 / view.scale]}
                    fill="rgba(255,255,255,0.03)"
                  />
                  <Circle
                    x={brushCursorPreview.x}
                    y={brushCursorPreview.y}
                    radius={1.5 / view.scale}
                    fill={selectionMode === "subtract" ? "#ff6b6b" : "#00d084"}
                  />
                </Group>
              )}

              {/* Mask Brush Cursor Preview */}
              {activeTool === "brush" && activeMaskLayerId && brushCursorPreview && (
                <Group listening={false}>
                  <Circle
                    x={brushCursorPreview.x}
                    y={brushCursorPreview.y}
                    radius={Math.max(2, brushSize / 2)}
                    stroke={activeColor === '#000000' ? '#ff6b6b' : '#00d084'}
                    strokeWidth={Math.max(1 / view.scale, 0.8)}
                    dash={[6 / view.scale, 4 / view.scale]}
                    fill="rgba(255,255,255,0.03)"
                  />
                  <Circle
                    x={brushCursorPreview.x}
                    y={brushCursorPreview.y}
                    radius={1.5 / view.scale}
                    fill={activeColor === '#000000' ? '#ff6b6b' : '#00d084'}
                  />
                </Group>
              )}

              {/* SMART SNAP VISUAL GUIDES */}
              {snapLines.h.map((line, idx) => (
                <Line
                  key={`snap-h-${idx}`}
                  points={[-50000, line.pos, 50000, line.pos]}
                  stroke="#FF00FF"
                  strokeWidth={1 / view.scale}
                  dash={[4, 4]}
                  listening={false}
                />
              ))}
              {snapLines.v.map((line, idx) => (
                <Line
                  key={`snap-v-${idx}`}
                  points={[line.pos, -50000, line.pos, 50000]}
                  stroke="#FF00FF"
                  strokeWidth={1 / view.scale}
                  dash={[4, 4]}
                  listening={false}
                />
              ))}

              {/* CROP OVERLAY SYSTEM */}
              {activeTool === "crop" &&
                selectedNode &&
                selectedNode.type === "image" &&
                cropRect && (
                  <Group x={selectedNode.x} y={selectedNode.y}>
                    {/* 1. Dimmer Background (Visual cue of what will be removed) */}
                    {/* Top */}
                    <Rect
                      x={0}
                      y={0}
                      width={selectedNode.w}
                      height={cropRect.y}
                      fill="rgba(0,0,0,0.5)"
                      listening={false}
                    />
                    {/* Bottom */}
                    <Rect
                      x={0}
                      y={cropRect.y + cropRect.height}
                      width={selectedNode.w}
                      height={selectedNode.h - (cropRect.y + cropRect.height)}
                      fill="rgba(0,0,0,0.5)"
                      listening={false}
                    />
                    {/* Left */}
                    <Rect
                      x={0}
                      y={cropRect.y}
                      width={cropRect.x}
                      height={cropRect.height}
                      fill="rgba(0,0,0,0.5)"
                      listening={false}
                    />
                    {/* Right */}
                    <Rect
                      x={cropRect.x + cropRect.width}
                      y={cropRect.y}
                      width={selectedNode.w - (cropRect.x + cropRect.width)}
                      height={cropRect.height}
                      fill="rgba(0,0,0,0.5)"
                      listening={false}
                    />

                    {/* 2. The Crop Selection Box */}
                    <Rect
                      x={cropRect.x}
                      y={cropRect.y}
                      width={cropRect.width}
                      height={cropRect.height}
                      stroke="#fff"
                      strokeWidth={1 / view.scale}
                      dash={[4, 4]}
                      strokeDashoffset={2}
                      listening={false}
                    />

                    {/* 3. Rule of Thirds Grid */}
                    <Group x={cropRect.x} y={cropRect.y} listening={false}>
                      {/* Verticals */}
                      <Rect
                        x={cropRect.width / 3}
                        y={0}
                        width={1 / view.scale}
                        height={cropRect.height}
                        fill="rgba(255,255,255,0.3)"
                      />
                      <Rect
                        x={(cropRect.width / 3) * 2}
                        y={0}
                        width={1 / view.scale}
                        height={cropRect.height}
                        fill="rgba(255,255,255,0.3)"
                      />
                      {/* Horizontals */}
                      <Rect
                        x={0}
                        y={cropRect.height / 3}
                        width={cropRect.width}
                        height={1 / view.scale}
                        fill="rgba(255,255,255,0.3)"
                      />
                      <Rect
                        x={0}
                        y={(cropRect.height / 3) * 2}
                        width={cropRect.width}
                        height={1 / view.scale}
                        fill="rgba(255,255,255,0.3)"
                      />
                    </Group>

                    {/* 4. Interactive Handles */}
                    {/* Helper to render handle */}
                    {["nw", "ne", "sw", "se"].map((pos) => {
                      const size = 12 / view.scale;
                      let hx = 0,
                        hy = 0;
                      if (pos.includes("e")) hx = cropRect.width;
                      if (pos.includes("s")) hy = cropRect.height;

                      return (
                        <Rect
                          key={pos}
                          x={cropRect.x + hx - size / 2}
                          y={cropRect.y + hy - size / 2}
                          width={size}
                          height={size}
                          fill="#fff"
                          stroke="#000"
                          strokeWidth={1}
                          draggable
                          onDragMove={(e) => {
                            // Handle Drag Logic
                            const node = e.target;
                            // local pos relative to Group (which is at selectedNode.x/y)
                            // But drag gives us new absolute position? No, usage inside Group is tricky with drag.
                            // Easier: Use absolute mouse pos or delta.
                            // KONVA TRICK: reset position and calculate delta manual or use local coordinates.

                            // Let's rely on node.x() / node.y() which are updated by drag.
                            // We need to clamp to image bounds.

                            const box = node.getClientRect({
                              relativeTo: node.getParent(),
                            });
                            const pg = e.target.getParent();
                            const pt = pg.getRelativePointerPosition();

                            // Simple logic: updating rect based on corner pulled
                            let newX = cropRect.x;
                            let newY = cropRect.y;
                            let newW = cropRect.width;
                            let newH = cropRect.height;

                            // Use pointer position for smoother drag
                            if (!pt) return;

                            if (pos === "nw") {
                              newX = Math.max(
                                0,
                                Math.min(
                                  pt.x,
                                  cropRect.x + cropRect.width - 20,
                                ),
                              );
                              newY = Math.max(
                                0,
                                Math.min(
                                  pt.y,
                                  cropRect.y + cropRect.height - 20,
                                ),
                              );
                              newW = cropRect.width + (cropRect.x - newX);
                              newH = cropRect.height + (cropRect.y - newY);
                            } else if (pos === "ne") {
                              const maxX = selectedNode.w;
                              newX = cropRect.x;
                              newY = Math.max(
                                0,
                                Math.min(
                                  pt.y,
                                  cropRect.y + cropRect.height - 20,
                                ),
                              );
                              newW = Math.max(
                                20,
                                Math.min(pt.x - cropRect.x, maxX - cropRect.x),
                              );
                              newH = cropRect.height + (cropRect.y - newY);
                            } else if (pos === "sw") {
                              const maxY = selectedNode.h;
                              newX = Math.max(
                                0,
                                Math.min(
                                  pt.x,
                                  cropRect.x + cropRect.width - 20,
                                ),
                              );
                              newY = cropRect.y;
                              newW = cropRect.width + (cropRect.x - newX);
                              newH = Math.max(
                                20,
                                Math.min(pt.y - cropRect.y, maxY - cropRect.y),
                              );
                            } else if (pos === "se") {
                              const maxX = selectedNode.w;
                              const maxY = selectedNode.h;
                              newX = cropRect.x;
                              newY = cropRect.y;
                              newW = Math.max(
                                20,
                                Math.min(pt.x - newX, maxX - newX),
                              );
                              newH = Math.max(
                                20,
                                Math.min(pt.y - newY, maxY - newY),
                              );
                            }

                            setCropRect({
                              x: newX,
                              y: newY,
                              width: newW,
                              height: newH,
                            });

                            // Reset handle position to prevent drift visually (since we re-render handles at new rect pos)
                            node.position({
                              x:
                                newX +
                                (pos.includes("e") ? newW : 0) -
                                size / 2,
                              y:
                                newY +
                                (pos.includes("s") ? newH : 0) -
                                size / 2,
                            });
                          }}
                        />
                      );
                    })}

                    {/* 5. Tool Buttons (Apply / Cancel) */}
                    <Group
                      x={cropRect.x + cropRect.width / 2 - 30 / view.scale}
                      y={cropRect.y + cropRect.height + 20 / view.scale}
                      onClick={(e) => {
                        e.cancelBubble = true;
                      }}
                    >
                      {/* Cancel Button (X) */}
                      <Group
                        x={0}
                        y={0}
                        onClick={(e) => {
                          e.cancelBubble = true;
                          setActiveTool("select");
                        }}
                        onMouseEnter={(e) => {
                          e.target.getStage().container().style.cursor =
                            "pointer";
                        }}
                        onMouseLeave={(e) => {
                          e.target.getStage().container().style.cursor =
                            "default";
                        }}
                      >
                        <Circle
                          radius={18 / view.scale}
                          fill="#ff4444"
                          stroke="#fff"
                          strokeWidth={2 / view.scale}
                        />
                        <Text
                          text="✕"
                          fontSize={20 / view.scale}
                          fill="#fff"
                          x={-7 / view.scale}
                          y={-9 / view.scale}
                          listening={false}
                        />
                      </Group>

                      {/* Apply Button (Check) */}
                      <Group
                        x={60 / view.scale}
                        y={0}
                        onClick={(e) => {
                          e.cancelBubble = true;
                          // TRIGGER APPLY LOGIC
                          const stage = stageRef.current;
                          const groupNode = stage?.findOne(
                            `#node-${selectedNode.id}`,
                          );
                          const imageNode = groupNode?.findOne("Image");
                          if (imageNode) {
                            const nativeImg = imageNode.image();
                            if (nativeImg) {
                              const currentDisplayWidth = selectedNode.w;
                              const currentDisplayHeight = selectedNode.h;
                              const sourceW =
                                selectedNode.cropWidth ||
                                nativeImg.naturalWidth;
                              const sourceH =
                                selectedNode.cropHeight ||
                                nativeImg.naturalHeight;
                              const ratioX = sourceW / currentDisplayWidth;
                              const ratioY = sourceH / currentDisplayHeight;
                              const finalCropX =
                                (selectedNode.cropX || 0) + cropRect.x * ratioX;
                              const finalCropY =
                                (selectedNode.cropY || 0) + cropRect.y * ratioY;
                              const finalCropW = cropRect.width * ratioX;
                              const finalCropH = cropRect.height * ratioY;

                              logger.log("Crop Apply:", {
                                display: {
                                  w: currentDisplayWidth,
                                  h: currentDisplayHeight,
                                },
                                source: { w: sourceW, h: sourceH },
                                ratio: { x: ratioX, y: ratioY },
                                cropRect,
                                final: {
                                  x: finalCropX,
                                  y: finalCropY,
                                  w: finalCropW,
                                  h: finalCropH,
                                },
                              });

                              updateNode(
                                selectedNode.id,
                                {
                                  cropX: finalCropX,
                                  cropY: finalCropY,
                                  cropWidth: finalCropW,
                                  cropHeight: finalCropH,
                                  w: cropRect.width,
                                  h: cropRect.height,
                                },
                                { withHistory: true },
                              );
                              setActiveTool("select");
                            }
                          }
                        }}
                        onMouseEnter={(e) => {
                          e.target.getStage().container().style.cursor =
                            "pointer";
                        }}
                        onMouseLeave={(e) => {
                          e.target.getStage().container().style.cursor =
                            "default";
                        }}
                      >
                        <Circle
                          radius={18 / view.scale}
                          fill="#44cc44"
                          stroke="#fff"
                          strokeWidth={2 / view.scale}
                        />
                        <Text
                          text="✓"
                          fontSize={20 / view.scale}
                          fill="#fff"
                          x={-7 / view.scale}
                          y={-9 / view.scale}
                          listening={false}
                        />
                      </Group>
                    </Group>
                  </Group>
                )}
            {/* Pen Tool Preview - bezier path, handles, and anchor points (INSIDE main Group for Layer rendering) */}
            {activeTool === "pen" &&
              penToolState &&
              penToolState.points.length > 0 && (
                <Group listening={false}>
                  {/* ── Path so far ──────────────────────────────── */}
                  <Path
                    data={penToolRef.current.getPathData()}
                    stroke={penToolState.strokeColor || "#000000"}
                    strokeWidth={2 / view.scale}
                    fill="transparent"
                    lineCap="round"
                    lineJoin="round"
                  />

                  {/* ── Rubber-band preview curve ─────────────────── */}
                  {penToolState.isDrawing &&
                    penToolState.previewPoint &&
                    penToolState.points.length > 0 && (() => {
                      const pts = penToolState.points;
                      const last = pts[pts.length - 1];
                      const mx = penToolState.previewPoint.x;
                      const my = penToolState.previewPoint.y;
                      let d = `M ${last.x} ${last.y}`;
                      if (last.handleOut) {
                        d += ` C ${last.handleOut.x} ${last.handleOut.y}, ${mx} ${my}, ${mx} ${my}`;
                      } else {
                        d += ` L ${mx} ${my}`;
                      }
                      return (
                        <Path
                          data={d}
                          stroke="#3b82f6"
                          strokeWidth={1 / view.scale}
                          dash={[5 / view.scale, 4 / view.scale]}
                          opacity={0.8}
                        />
                      );
                    })()}

                  {/* ── Handle stems + handle dots ────────────────── */}
                  {penToolState.points.map((point, idx) => {
                    const HR = 4.5 / view.scale; // handle dot radius
                    const isSelected = penToolState.selectedPointIndex === idx;
                    return (
                      <Group key={`handles-${idx}`}>
                        {point.handleIn && (
                          <>
                            <Line
                              points={[point.handleIn.x, point.handleIn.y, point.x, point.y]}
                              stroke="#3b82f6"
                              strokeWidth={1 / view.scale}
                              opacity={0.6}
                            />
                            <Circle
                              x={point.handleIn.x}
                              y={point.handleIn.y}
                              radius={HR}
                              fill={isSelected && penToolState.selectedHandle === 'in' ? "#1d4ed8" : "#3b82f6"}
                              stroke="#fff"
                              strokeWidth={1.5 / view.scale}
                            />
                          </>
                        )}
                        {point.handleOut && (
                          <>
                            <Line
                              points={[point.x, point.y, point.handleOut.x, point.handleOut.y]}
                              stroke="#3b82f6"
                              strokeWidth={1 / view.scale}
                              opacity={0.6}
                            />
                            <Circle
                              x={point.handleOut.x}
                              y={point.handleOut.y}
                              radius={HR}
                              fill={isSelected && penToolState.selectedHandle === 'out' ? "#1d4ed8" : "#3b82f6"}
                              stroke="#fff"
                              strokeWidth={1.5 / view.scale}
                            />
                          </>
                        )}
                      </Group>
                    );
                  })}

                  {/* ── Anchor points ─────────────────────────────── */}
                  {penToolState.points.map((point, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === penToolState.points.length - 1;
                    const isSelected = penToolState.selectedPointIndex === idx;
                    const isSmooth = point.type === 'smooth';
                    const AR = 5 / view.scale;  // anchor radius/half-size
                    const SW = 2 / view.scale;

                    // Hover-close indicator: green circle on first anchor when drawing
                    if (isFirst && penToolState.isDrawing && penToolState.points.length >= 3) {
                      const mx = penToolState.previewPoint?.x ?? null;
                      const my = penToolState.previewPoint?.y ?? null;
                      const nearClose = mx !== null && Math.sqrt((mx - point.x)**2 + (my - point.y)**2) < 12 / view.scale;
                      return (
                        <Group key={`anchor-${idx}`}>
                          {nearClose && (
                            <Circle
                              x={point.x}
                              y={point.y}
                              radius={AR * 2}
                              fill="transparent"
                              stroke="#22c55e"
                              strokeWidth={SW * 1.5}
                              opacity={0.7}
                            />
                          )}
                          {/* Corner = square, Smooth = circle */}
                          {isSmooth ? (
                            <Circle
                              x={point.x}
                              y={point.y}
                              radius={AR}
                              fill={isSelected ? "#1d4ed8" : "#fff"}
                              stroke="#22c55e"
                              strokeWidth={SW}
                            />
                          ) : (
                            <Rect
                              x={point.x - AR}
                              y={point.y - AR}
                              width={AR * 2}
                              height={AR * 2}
                              rotation={45}
                              offsetX={0}
                              offsetY={0}
                              fill={isSelected ? "#1d4ed8" : "#fff"}
                              stroke="#22c55e"
                              strokeWidth={SW}
                            />
                          )}
                        </Group>
                      );
                    }

                    // Regular anchor
                    const anchorStroke = isSelected ? "#1d4ed8" : isLast ? "#f97316" : "#3b82f6";
                    return (
                      <Group key={`anchor-${idx}`}>
                        {isSmooth ? (
                          <Circle
                            x={point.x}
                            y={point.y}
                            radius={AR}
                            fill={isSelected ? "#1d4ed8" : "#fff"}
                            stroke={anchorStroke}
                            strokeWidth={SW}
                          />
                        ) : (
                          <Rect
                            x={point.x - AR}
                            y={point.y - AR}
                            width={AR * 2}
                            height={AR * 2}
                            fill={isSelected ? "#1d4ed8" : "#fff"}
                            stroke={anchorStroke}
                            strokeWidth={SW}
                          />
                        )}
                      </Group>
                    );
                  })}
                </Group>
              )}

            {/* Selection Overlay (Magic Wand etc) */}
            {selectionOverlay && (
              <KonvaImage
                image={selectionOverlay}
                x={0}
                y={0}
                opacity={0.6}
                listening={false}
                shadowColor="black"
                shadowBlur={2}
              />
            )}

            {/* Text Creation Box Preview */}
            {textCreationBox && activeTool === "text" && (
              <Rect
                x={textCreationBox.x}
                y={textCreationBox.y}
                width={textCreationBox.width}
                height={textCreationBox.height}
                stroke="#3b82f6"
                strokeWidth={1 / view.scale} // Consistent stroke width regardless of zoom
                dash={[4 / view.scale, 4 / view.scale]} // Consistent dash
                fill="transparent"
                listening={false}
              />
            )}

            {/* Transformer - Hide if cropping or editing text */}
	            {activeTool !== "crop" && !editingTextId && (
	              <Transformer
                ref={trRef}
                rotateEnabled
                borderStroke="#2d8fff"
                borderStrokeWidth={1}
                anchorStroke="#2d8fff"
                anchorFill="#ffffff"
                anchorSize={8}
                anchorCornerRadius={0}
                enabledAnchors={[
                  "top-left",
                  "top-center",
                  "top-right",
                  "middle-left",
                  "middle-right",
                  "bottom-left",
                  "bottom-center",
                  "bottom-right",
                ]}
                boundBoxFunc={(oldBox, newBox) => {
                  if (newBox.width < 10 || newBox.height < 10) return oldBox;
                  return newBox;
	                }}
	              />
	            )}
	          </Group>
	          </Layer>
	        </Stage>

        {/* Inline Text Editing Overlay - Fabric.js IText Style */}
        {editingTextId &&
          (() => {
            const editingNode = nodes.find((n) => n.id === editingTextId);
            if (!editingNode) return null;

            const konvaNode = stageRef.current?.findOne(`#node-${editingNode.id}`);
            if (!konvaNode) {
              console.warn(`[CanvasStage] Could not find Konva node for editing: #node-${editingNode.id}`);
              return null;
            }

            // Get the precise visual bounds in artboard space
            const visualRect = getNodeRectInArtboardSpace(konvaNode, stageRef.current);
            if (!visualRect) {
               console.warn(`[CanvasStage] Could not get visual rect for node: ${editingNode.id}`);
               return null;
            }
            const localRect = konvaNode.getClientRect({
              skipTransform: true,
              skipShadow: true,
            }) || { x: 0, y: 0, width: visualRect.width, height: visualRect.height };

            const scale = view?.scale ?? 1;
            const vx = view?.x ?? 0;
            const vy = view?.y ?? 0;

            const editScreenX = (editingNode.x || 0) * scale + vx;
            const editScreenY = (editingNode.y || 0) * scale + vy;
            
            // For editing, we often want the toolbar and overlay to match the scaled dimensions
            const overlayWidth = Math.max(visualRect.width, localRect.width || 0) * scale;
            const overlayHeight = Math.max(visualRect.height, localRect.height || 0) * scale;

            console.debug("[TextEditOverlay] canvas bounds", {
              nodeId: editingNode.id,
              canvasBounds: visualRect,
              localBounds: localRect,
              deltaX: localRect.x || 0,
              deltaY: localRect.y || 0,
            });
            
            return (
              <React.Fragment key="text-edit-overlay-group">
                <Suspense fallback={null}>
                  <FabricTextEditOverlay
                    node={editingNode}
                    screenX={editScreenX}
                    screenY={editScreenY}
                    screenWidth={overlayWidth}
                    screenHeight={overlayHeight}
                    viewScale={scale}
                    onCommit={handleTextEditSave}
                    onCancel={handleTextEditCancel}
                  />
                </Suspense>
                
                {/* Floating Text Toolbar - Photoshop Style */}
                <FloatingTextToolbar 
                  nodeId={editingTextId}
                  position={floatingToolbarPosition || {
                    x: Math.max(24, Math.round(vw / 2 - 340)),
                    y: Math.max(24, Math.round(vh - 96)),
                  }}
                  onPositionChange={setFloatingToolbarPosition}
                  onCommit={handleTextEditSave}
                  onCancel={handleTextEditCancel}
                />
              </React.Fragment>
            );
          })()}

        {/* RIGHT-CLICK CONTEXT MENU */}
        {/* RIGHT-CLICK CONTEXT MENU */}
        <CanvasContextMenu
          contextMenu={contextMenu}
          onClose={() => setContextMenu(null)}
          selectedIds={selectedIds}
          nodes={nodes}
          onUpdateNode={updateNode}
          onRemoveNode={(id) => {
            removeNode(id);
            setSelected(null);
          }}
          onCopy={copy}
          onPaste={paste}
          onPushHistory={pushHistory}
          onDuplicateLayer={(id) => {
            const { duplicateLayer } = useEditorStore.getState();
            duplicateLayer(id);
          }}
        />
      </div>
    </div>
  );
}
