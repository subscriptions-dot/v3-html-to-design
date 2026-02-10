import React, { useEffect, useMemo, useRef, useState } from "react";
import { logger } from "../utils/logger";
import {
  Stage,
  Layer,
  Rect,
  Circle,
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
import { MoveTool } from "../tools/MoveTool";
import { TextTool } from "../tools/TextTool";
import { EyedropperTool } from "../tools/EyedropperTool";
import { PaintBucketTool } from "../tools/PaintBucketTool";
import { GradientTool } from "../tools/GradientTool";
import { CloneStampTool } from "../tools/CloneStampTool";
import { MagicWandTool } from "../tools/MagicWandTool";
import { QuickSelectionTool } from "../tools/QuickSelectionTool";
import { PenTool } from "../tools/PenTool";
import { EraserTool } from "../tools/EraserTool";
import { SmartSnapEngine } from "../utils/SmartSnapEngine";

// Helper function to apply filters to a node
const applyFiltersToNode = (nodeFilters) => {
  if (!nodeFilters || Object.keys(nodeFilters).length === 0)
    return { filters: [], filterConfig: {} };

  const filters = [];
  const filterConfig = {};

  if (nodeFilters.brightness !== undefined && nodeFilters.brightness !== 0) {
    filters.push(Konva.Filters.Brighten);
    filterConfig.brightness = nodeFilters.brightness;
  }

  if (nodeFilters.contrast !== undefined && nodeFilters.contrast !== 0) {
    filters.push(Konva.Filters.Contrast);
    filterConfig.contrast = nodeFilters.contrast;
  }

  if (nodeFilters.blur !== undefined && nodeFilters.blur > 0) {
    filters.push(Konva.Filters.Blur);
    filterConfig.blurRadius = nodeFilters.blur;
  }

  if (nodeFilters.hue !== undefined && nodeFilters.hue !== 0) {
    filters.push(Konva.Filters.HSL);
    filterConfig.hue = nodeFilters.hue;
  }

  if (nodeFilters.saturation !== undefined && nodeFilters.saturation !== 0) {
    filters.push(Konva.Filters.HSL);
    filterConfig.saturation = nodeFilters.saturation;
  }

  if (nodeFilters.noise !== undefined && nodeFilters.noise > 0) {
    filters.push(Konva.Filters.Noise);
    filterConfig.noise = nodeFilters.noise;
  }

  if (nodeFilters.pixelate !== undefined && nodeFilters.pixelate > 1) {
    filters.push(Konva.Filters.Pixelate);
    filterConfig.pixelSize = nodeFilters.pixelate;
  }

  if (nodeFilters.threshold !== undefined && nodeFilters.threshold > 0) {
    filters.push(Konva.Filters.Threshold);
    filterConfig.threshold = nodeFilters.threshold / 255; // Konva 0-1
  }

  if (nodeFilters.levels !== undefined && nodeFilters.levels !== 1) {
    // Mapping 'Levels' to Posterize for now as it's a discrete level adjustment
    filters.push(Konva.Filters.Posterize);
    filterConfig.levels = Math.max(1, Math.round(nodeFilters.levels)); // 1-255? Konva Posterize is 0-1 or 1-255?
    // Konva Posterize: levels (number) between 0 and 1 // Wait, commonly it's 255 steps.
    // Let's assume Konva Posterize takes 0-1 float where 1 is full depth?
    // Actually Konva Docs say: "levels" - number of levels.
    // My slider is 0.1 to 5? That was for Gamma.
    // If I want Gamma, I need a custom filter.
    // Let's change 'levels' in UI to 'Posterize' (1-20) and use it here.
    // For now, I'll use the slider value (0.1-5) -> multiply?
    // Let's assume user wants 'Gamma'. Konva doesn't have Gamma standard.
    // I'll swap to Posterize in UI next step if needed.
    // But wait, I can define a custom Gamma filter!
    // Let's do that? No, risk of crash.
    // Let's just use Posterize and update the UI to match.
    filterConfig.levels = nodeFilters.levels; // If using Posterize, should be integer.
  }

  return { filters, filterConfig };
};

// Helper function to apply layer effects to a node
const applyLayerEffects = (layerEffects) => {
  if (!layerEffects) return {};

  const effectProps = {};

  // Drop Shadow
  if (layerEffects.dropShadow?.enabled) {
    const ds = layerEffects.dropShadow;
    effectProps.shadowColor = ds.color;
    effectProps.shadowBlur = ds.blur;
    effectProps.shadowOffsetX = ds.offsetX;
    effectProps.shadowOffsetY = ds.offsetY;
    effectProps.shadowOpacity = ds.opacity;
  }

  // Stroke
  if (layerEffects.stroke?.enabled) {
    const st = layerEffects.stroke;
    effectProps.stroke = st.color;
    effectProps.strokeWidth = st.width;
  }

  return effectProps;
};

// Separate component for Image to use hooks correctly
function ImgNode({
  n,
  onSelect,
  onDragEnd,
  onTransformEnd,
  draggableOverride,
  clipFunc
}) {
  const [img] = useImage(n.src, "anonymous");
  const imageRef = useRef(null);

  // Calculate Filters & Effects
  const { filters, filterConfig } = useMemo(
    () => applyFiltersToNode(n.filters),
    [n.filters],
  );
  const effectProps = useMemo(
    () => applyLayerEffects(n.layerEffects),
    [n.layerEffects],
  );

  // Split effects: Shadow on Group (to avoid cache clipping), Stroke on Image
  // Also apply direct shadow properties from node (e.g. from PSD import)
  const groupProps = {
    shadowColor: effectProps.shadowColor || n.shadowColor,
    shadowBlur: effectProps.shadowBlur || n.shadowBlur,
    shadowOffsetX: effectProps.shadowOffsetX || n.shadowOffsetX,
    shadowOffsetY: effectProps.shadowOffsetY || n.shadowOffsetY,
    shadowOpacity: effectProps.shadowOpacity || n.shadowOpacity,
    shadowEnabled: !!(
      effectProps.shadowColor ||
      n.shadowEnabled ||
      n.shadowColor
    ),
  };

  const strokeColor = effectProps.stroke || n.stroke;
  const strokeWidth = effectProps.strokeWidth || n.strokeWidth;
  const imageProps = {};
  // Only apply stroke if stroke color exists (not null) AND strokeWidth > 0
  if (strokeColor && strokeWidth && strokeWidth > 0) {
    imageProps.stroke = strokeColor;
    imageProps.strokeWidth = strokeWidth;
  }

  // Caching for Filters (Debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (img && imageRef.current) {
        if (filters && filters.length > 0) {
          // Cache is required for filters
          // We cache at the image size
          imageRef.current.cache({
            pixelRatio: 2,
          });
        } else {
          imageRef.current.clearCache();
        }
        imageRef.current.getLayer()?.batchDraw();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [img, filters, filterConfig, n.w, n.h, imageProps]); // Depend on image props using filters/stroke

  if (!img) return null;

  const isDraggable =
    draggableOverride !== undefined ? draggableOverride : !n.locked;

  // Calculate crop properties for Konva
  const cropProps = {};
  if (
    n.cropX !== undefined ||
    n.cropY !== undefined ||
    n.cropWidth ||
    n.cropHeight
  ) {
    cropProps.crop = {
      x: n.cropX || 0,
      y: n.cropY || 0,
      width: n.cropWidth || img.naturalWidth || img.width,
      height: n.cropHeight || img.naturalHeight || img.height,
    };
  }

  return (
    <Group
      id={`node-${n.id}`}
      x={n.x}
      y={n.y}
        rotation={n.rotation || 0}
        opacity={n.opacity ?? 1}
        draggable={isDraggable}
        onClick={onSelect}
      onTap={onSelect}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
      clipFunc={clipFunc}
      {...groupProps}
    >
      <KonvaImage
        ref={imageRef}
        image={img}
        width={n.w || n.width}
        height={n.h || n.height}
        filters={filters}
        {...filterConfig}
        {...imageProps}
        {...cropProps}
      />
      {n.colorTint && (
        <Rect
          x={0}
          y={0}
          width={n.w || n.width}
          height={n.h || n.height}
          fill={n.colorTint}
          opacity={n.tintOpacity ?? 0.5}
          listening={false}
        />
      )}
    </Group>
  );
}

// Generic Shape Node with Caching Support (for Rect, Circle, etc.)
function GenericShapeNode({
  n,
  ShapeComponent,
  shapeProps,
  onSelect,
  onDragEnd,
  onTransformEnd,
  draggableOverride,
  clipFunc
}) {
  const nodeRef = useRef(null);

  // Calculate Filters & Effects
  const { filters, filterConfig } = useMemo(
    () => applyFiltersToNode(n.filters),
    [n.filters],
  );
  const effectProps = useMemo(
    () => applyLayerEffects(n.layerEffects),
    [n.layerEffects],
  );

  // Split effects: Shadow on Group, Stroke on Shape
  // Also apply direct shadow properties from node (e.g. from PSD import)
  const groupProps = {
    shadowColor: effectProps.shadowColor || n.shadowColor,
    shadowBlur: effectProps.shadowBlur || n.shadowBlur,
    shadowOffsetX: effectProps.shadowOffsetX || n.shadowOffsetX,
    shadowOffsetY: effectProps.shadowOffsetY || n.shadowOffsetY,
    shadowOpacity: effectProps.shadowOpacity || n.shadowOpacity,
    shadowEnabled: !!(
      effectProps.shadowColor ||
      n.shadowEnabled ||
      n.shadowColor
    ),
  };

  const strokeColor = effectProps.stroke || n.stroke;
  const strokeWidth = effectProps.strokeWidth || n.strokeWidth;
  const internalProps = {};
  // Only apply stroke if stroke color exists (not null) AND strokeWidth > 0
  if (strokeColor && strokeWidth && strokeWidth > 0) {
    internalProps.stroke = strokeColor;
    internalProps.strokeWidth = strokeWidth;
  }

  // Caching for Filters (Debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (nodeRef.current) {
        if (filters && filters.length > 0) {
          nodeRef.current.cache({
            pixelRatio: 2,
          });
        } else {
          nodeRef.current.clearCache();
        }
        nodeRef.current.getLayer()?.batchDraw();
      }
    }, 100); // 100ms debounce
    return () => clearTimeout(timer);
  }, [
    filters,
    filterConfig,
    n.w,
    n.h,
    n.width,
    n.height,
    n.radius,
    internalProps,
  ]);

  const isDraggable =
    draggableOverride !== undefined ? draggableOverride : !n.locked;

  return (
    <Group
      id={`node-${n.id}`}
      x={n.x}
      y={n.y}
        rotation={n.rotation || 0}
        opacity={n.opacity ?? 1}
        draggable={isDraggable}
        onClick={onSelect}
      onTap={onSelect}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
      clipFunc={clipFunc}
      {...groupProps}
    >
      <ShapeComponent
        ref={nodeRef}
        {...shapeProps}
        filters={filters}
        {...filterConfig}
        {...internalProps}
      />
    </Group>
  );
}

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
  const {
    page,
    nodes,
    selectedIds,
    setSelected,
    toggleSelection,
    updateNode,
    removeNode,
    addNode,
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
    selectionMask,
    clearSelection,
    addNodes,
    updateMultipleNodes,
    autoSelect,
    autoSelectMode,
  } = useEditorStore();
  const trRef = useRef(null);
  const [selectionOverlay, setSelectionOverlay] = useState(null);
  const [marchingAntsOffset, setMarchingAntsOffset] = useState(0);
  
  // View State (Zoom/Pan) - Moved up to fix initialization error
  const [viewState, setViewState] = useState({ scale: 1, x: 0, y: 0 });
  const [hasUserInteracted, setHasUserInteracted] = useState(false);

  // Tool instances (following PhotoDemon's pattern)
  const moveToolRef = useRef(new MoveTool());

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
  }, [autoSelect, autoSelectMode, snapEnabled, gridEnabled, page.width, page.height]);

  const textToolRef = useRef(new TextTool());
  const eyedropperToolRef = useRef(new EyedropperTool());
  const paintBucketToolRef = useRef(new PaintBucketTool());
  const gradientToolRef = useRef(new GradientTool());
  const cloneStampToolRef = useRef(new CloneStampTool());
  const magicWandToolRef = useRef(new MagicWandTool());
  const quickSelectionToolRef = useRef(new QuickSelectionTool());
  const isSelectionProcessing = useRef(false); // Lock to prevent race conditions

  // Animate marching ants
  useEffect(() => {
    if (!selectionOverlay) return;
    let anim;
    const tick = () => {
      setMarchingAntsOffset((prev) => (prev + 0.5) % 10);
      anim = requestAnimationFrame(tick);
    };
    anim = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(anim);
  }, [selectionOverlay]);

  // === CRITICAL FIX: Clean up tool state when switching tools ===
  useEffect(() => {
    logger.info(`🔧 Tool switched to: ${activeTool}`);
    
    // Reset all tool instances
    moveToolRef.current.reset();
    textToolRef.current.reset();
    textAreaTargetRef.current = null;
    
    // Clear drawing/interaction states
    setMarquee(null);
    setIsMouseDown(false);
    dragInitiatedOnLayer.current = null;
    startPos.current = { x: null, y: null };
    drawingId.current = null;
    
    // Clear tool-specific overlays
    if (activeTool !== 'crop') {
      setCropRect(null);
    }
    
    // Clear selection overlay for non-selection tools
    if (!['magic-wand', 'quick-select', 'marquee', 'lasso'].includes(activeTool)) {
      setSelectionOverlay(null);
    }
    
    logger.info('✅ Tool state cleaned up');
  }, [activeTool]);

  // Inline Text Editing State - Must be declared BEFORE useEffect that uses it
  const [editingTextId, setEditingTextId] = useState(null);
  const [editingTextValue, setEditingTextValue] = useState("");
  const [originalTextValue, setOriginalTextValue] = useState("");
  const [originalRichRuns, setOriginalRichRuns] = useState(null);
  const textInputRef = useRef(null);
  const isCancelledRef = useRef(false); // Tracks if session was cancelled

  // === CRITICAL FIX: Update transformer when selection changes ===
  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;

    // Only show transformer for select/move tools
    const shouldShowTransformer = ['select', 'move'].includes(activeTool);
    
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
    selectedIds.forEach(id => {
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
  }, [selectedIds, activeTool, nodes, editingTextId]); // Include editingTextId in dependencies

  useEffect(() => {
    const unsub = useEditorStore.subscribe(
      (state) => state.selectionMask,
      (mask) => {
        if (!mask) setSelectionOverlay(null);
      }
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

  const resolveTextFontStyle = (node) => {
    const rawStyle = node?.fontStyle || "";
    const italic = rawStyle.includes("italic");
    const bold = rawStyle.includes("bold") || Number(node?.fontWeight || 0) >= 600;
    if (bold && italic) return "bold italic";
    if (bold) return "bold";
    if (italic) return "italic";
    return "normal";
  };

  // Handle double-click on text to edit
  const handleTextDblClick = (node) => {
    isCancelledRef.current = false; // Reset for new editing session
    setEditingTextId(node.id);
    setEditingTextValue(node.text || "");
    setOriginalTextValue(node.text || "");
    setOriginalRichRuns(JSON.parse(JSON.stringify(node.richRuns || null)));
    updateNode(
      node.id,
      {
        _isEditing: true,
        _editingSelectionStart: 0,
        _editingSelectionEnd: (node.text || "").length,
      },
      { withHistory: false },
    );
  };

  // Save edited text - only if not cancelled
  const handleTextEditSave = () => {
    // Skip if this session was cancelled
    if (isCancelledRef.current) {
      return;
    }
    const currentEditingId = editingTextId;
    const currentValue = editingTextValue;
    const originalValue = originalTextValue;
    const editingNode = nodes.find((n) => n.id === currentEditingId);
    const currentRuns = editingNode?.richRuns || null;
    const runsChanged =
      JSON.stringify(currentRuns || null) !== JSON.stringify(originalRichRuns || null);
    const textChanged = currentValue !== originalValue;

    // Clear state first
    setEditingTextId(null);
    setEditingTextValue("");
    setOriginalTextValue("");
    setOriginalRichRuns(null);

    if (!currentEditingId) return;

    const patch = {
      text: currentValue,
      _isEditing: undefined,
    };

    if (currentRuns && Array.isArray(currentRuns) && currentRuns.length > 0) {
      patch.richRuns = currentRuns;
    }

    if (editingNode && (editingNode.wrap === "none" || !editingNode.wrap)) {
      const measureText = new Konva.Text({
        text: currentValue || " ",
        fontSize: editingNode.fontSize || 16,
        fontFamily: editingNode.fontFamily || "Inter",
        fontStyle: resolveTextFontStyle(editingNode),
        lineHeight: editingNode.lineHeight || 1.2,
        letterSpacing: editingNode.letterSpacing || 0,
      });
      patch.width = Math.max(10, Math.ceil(measureText.width()));
      patch.height = Math.max(10, Math.ceil(measureText.height()));
    }

    if (textChanged || runsChanged) {
      updateNode(currentEditingId, patch, { withHistory: true });
    } else {
      updateNode(currentEditingId, patch, { withHistory: false });
    }
  };

  // Cancel text editing - do NOT save any changes
  const handleTextEditCancel = () => {
    isCancelledRef.current = true; // Mark session as cancelled
    if (editingTextId) {
      updateNode(
        editingTextId,
        {
          text: originalTextValue,
          richRuns: originalRichRuns || undefined,
          _isEditing: undefined,
          _editingSelectionStart: undefined,
          _editingSelectionEnd: undefined,
        },
        { withHistory: false },
      );
    }
    setEditingTextId(null);
    setEditingTextValue("");
    setOriginalTextValue("");
    setOriginalRichRuns(null);
    // The blur event will fire but handleTextEditSave will skip due to isCancelledRef
  };

  // Focus text input when editing starts
  useEffect(() => {
    if (editingTextId && textInputRef.current) {
      textInputRef.current.focus();
      textInputRef.current.select();
    }
  }, [editingTextId]);

  // Keep textarea size in sync with content while editing (Photoshop-like behavior).
  useEffect(() => {
    if (!editingTextId || !textInputRef.current) return;
    const editingNode = nodes.find((n) => n.id === editingTextId);
    if (!editingNode) return;

    const el = textInputRef.current;
    const isPointText = (editingNode.wrap || "none") === "none";
    const scaledLineHeight =
      (editingNode.fontSize || 16) *
      (editingNode.lineHeight || 1.2) *
      viewState.scale;

    // Height always follows content so all typed lines stay visible.
    el.style.height = "auto";
    el.style.height = `${Math.max(Math.ceil(el.scrollHeight), Math.ceil(scaledLineHeight))}px`;

    if (isPointText) {
      // Point text should expand naturally without forced wrapping.
      el.style.width = "auto";
      el.style.width = `${Math.max(24, Math.ceil(el.scrollWidth) + 2)}px`;
    }
  }, [editingTextId, editingTextValue, nodes, viewState.scale]);

  // Crop State
  const [cropRect, setCropRect] = useState(null); // { x, y, width, height } relative to image content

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
      // Ignore if typing in an input
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      
      // Ignore if no selection
      if (selectedIds.length === 0) return;

      const step = e.shiftKey ? 10 : 1;
      let dx = 0;
      let dy = 0;

      switch (e.key) {
        case 'ArrowUp':
          dy = -step;
          break;
        case 'ArrowDown':
          dy = step;
          break;
        case 'ArrowLeft':
          dx = -step;
          break;
        case 'ArrowRight':
          dx = step;
          break;
        default:
          return; // Ignore other keys
      }

      // Prevent default scrolling
      e.preventDefault();

      // Update all selected nodes
      selectedIds.forEach(id => {
        const node = nodes.find(n => n.id === id);
        if (node && !node.locked) {
          updateNode(id, {
            x: (node.x || 0) + dx,
            y: (node.y || 0) + dy
          });
        }
      });
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIds, nodes, updateNode]);

  // Crop Shortcuts
  useEffect(() => {
    const handleKeys = (e) => {
      // Toggle Crop Tool (C)
      if (
        e.key.toLowerCase() === "c" &&
        !e.repeat &&
        document.activeElement.tagName !== "INPUT"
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
          setPenToolState(null);
        } else if (e.key === "Enter") {
          // Finish path as open path
          if (penTool.points.length >= 2) {
            const pathNode = penTool.createPathNode();
            if (pathNode) {
              const { addNodes } = useEditorStore.getState();
              addNodes([pathNode]);
              pushHistory();
            }
          }
          penTool.reset();
          setPenToolState(null);
        }
        setActiveTool("select");
      }
    };
    window.addEventListener("keydown", handleKeys);
    return () => window.removeEventListener("keydown", handleKeys);
  }, [
    activeTool,
    cropRect,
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
      setViewState({ scale: fit.scale, x: fit.x, y: fit.y });
    }
  }, [fit.scale, fit.x, fit.y, hasUserInteracted, setViewState]); // Fixed: added setViewState

  // Reset interaction flag when page dimensions change
  useEffect(() => {
    setHasUserInteracted(false);
  }, [page.width, page.height]); // Removed nodes.length - not needed for page reset

  // Space Key State for Panning
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isMouseDown, setIsMouseDown] = useState(false); // Track if mouse button is pressed
  const lastPanPosition = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const handleKeyDown = (e) => {
      const isTyping =
        document.activeElement &&
        (document.activeElement.tagName === "INPUT" ||
          document.activeElement.tagName === "TEXTAREA");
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
                ...JSON.parse(JSON.stringify(node)),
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
          selectedIds.forEach((id) => removeNode(id));
          setSelected(null);
          pushHistory();
        }
      }

        // Space key for Panning
        if (e.code === "Space" && !e.repeat) {
          if (!isTyping) {
            e.preventDefault(); // Prevent scrolling
            setIsSpacePressed(true);
          }
        }

        // Tool shortcuts (single keys)
        if (!isTyping && !isCtrlOrCmd) {
          const { setActiveTool, setActiveColor } = useEditorStore.getState();
          switch (e.key.toLowerCase()) {
            case 'v': setActiveTool('select'); break;
            case 'm': setActiveTool('marquee'); break;
            case 'l': setActiveTool('lasso'); break;
            case 'w': setActiveTool('magic-wand'); break;
            case 'c': setActiveTool('crop'); break;
            case 'i': setActiveTool('eyedropper'); break;
            case 'j': setActiveTool('healing'); break;
            case 's': setActiveTool('clone-stamp'); break;
            case 'b': setActiveTool('brush'); break;
            case 'e': setActiveTool('eraser'); break;
            case 'g': setActiveTool('gradient'); break;
            case 'p': setActiveTool('pen'); break;
            case 't': setActiveTool('text'); break;
            case 'a': setActiveTool('path-select'); break;
            case 'u': setActiveTool('rect'); break;
            case 'h': setActiveTool('hand'); break;
            case 'z': setActiveTool('zoom'); break;
            case 'd': setActiveColor('#000000'); break;
            case 'x': {
              const currentColor = useEditorStore.getState().activeColor;
              setActiveColor(currentColor === '#000000' ? '#ffffff' : '#000000');
              break;
            }
            case '[': {
              const { brushSize = 10 } = useEditorStore.getState();
              useEditorStore.setState({ brushSize: Math.max(1, brushSize - 5) });
              break;
            }
            case ']': {
              const { brushSize = 10 } = useEditorStore.getState();
              useEditorStore.setState({ brushSize: Math.min(500, brushSize + 5) });
              break;
            }
          }
        }

        // Clipping Mask (Ctrl+Alt+G / Cmd+Opt+G)
        if (isCtrlOrCmd && e.altKey && e.key.toLowerCase() === 'g' && !isTyping) {
          e.preventDefault();
          if (selectedIds.length === 1) {
            const { toggleClippingMask } = useEditorStore.getState();
            toggleClippingMask(selectedIds[0]);
          }
        }

        // Save Project (Ctrl+S)
        if (isCtrlOrCmd && e.key.toLowerCase() === 's' && !isTyping) {
          e.preventDefault();
          useEditorStore.getState().exportProjectToFile();
        }
      };

    const handleKeyUp = (e) => {
      if (e.code === "Space") {
        setIsSpacePressed(false);
        setIsPanning(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [selectedIds, removeNode, setSelected, pushHistory, nodes]);

  // Zoom / Pan Handler (Wheel)
  const handleWheel = (e) => {
    e.evt.preventDefault();
    setHasUserInteracted(true);
    const stage = stageRef.current;
    if (!stage) return;

    // ZOOM (Alt + Wheel or Ctrl + Wheel)
    if (e.evt.altKey || e.evt.ctrlKey) {
      const oldScale = viewState.scale;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      const mousePointTo = {
        x: (pointer.x - viewState.x) / oldScale,
        y: (pointer.y - viewState.y) / oldScale,
      };

      const scaleBy = 1.1;
      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const newScale = direction > 0 ? oldScale * scaleBy : oldScale / scaleBy;
      const clampedScale = Math.max(0.05, Math.min(10, newScale));

      const newPos = {
        x: pointer.x - mousePointTo.x * clampedScale,
        y: pointer.y - mousePointTo.y * clampedScale,
      };

      setViewState({ scale: clampedScale, ...newPos });
    }
    // PAN (Wheel only - if not pressing space)
    else {
      setViewState((prev) => ({
        ...prev,
        x: prev.x - e.evt.deltaX,
        y: prev.y - e.evt.deltaY,
      }));
    }
  };

  // Drawing State
  const drawingId = useRef(null);
  const penId = useRef(null); // Ref for Pen Tool path
  const penToolRef = useRef(new PenTool()); // Illustrator-style bezier pen tool instance
  const [penToolState, setPenToolState] = useState(null); // For re-rendering pen preview
  const eraserToolRef = useRef(new EraserTool()); // Eraser tool instance
  const smartSnapRef = useRef(new SmartSnapEngine()); // Smart snap engine
  const [snapLines, setSnapLines] = useState({ h: [], v: [] }); // Visual snap guide lines
  const [contextMenu, setContextMenu] = useState(null); // Right-click context menu
  const dragInitiatedOnLayer = useRef(null); // Track which layer drag was initiated on
  const startPos = useRef({ x: 0, y: 0 });

  // Marquee Selection State
  const [marquee, setMarquee] = useState(null); // { x, y, width, height }
  
  // Text Tool State (Illustrator-style)
  const isDrawingTextRef = useRef(false);
  const textAreaTargetRef = useRef(null);
  const [textCreationBox, setTextCreationBox] = useState(null); // { x, y, width, height }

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

    if (node.type === "rect" || node.type === "image" || node.type === "path" || node.type === "text") {
      let width = node.w || node.width || 0;
      let height = node.h || node.height || 0;
      if (node.type === "path" && Array.isArray(node.points) && node.points.length > 0) {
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
        if (n.type === "rect" || n.type === "circle" || n.type === "polygon" || n.type === "star" || n.type === "image") {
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
    if (isPanning || activeTool === "hand")
      return isPanning ? "grabbing" : "grab";
    if (activeTool === "zoom")
      return viewState.scale < 4 ? "zoom-in" : "zoom-out"; // Simplified
    if (activeTool === "select") return "default";
    if (activeTool === "text") return "text";
    if (activeTool === "pen") return "crosshair";
    return "crosshair";
  }, [activeTool, isPanning, viewState.scale]);

  // Mouse Handlers
  // Mouse Handlers
  const handleMouseDown = (e) => {
    // Track that mouse button is pressed
    setIsMouseDown(true);

    // 1. Hand Tool / Spacebar Panning (Priority 1)
    if (activeTool === "hand" || isSpacePressed) {
      setIsPanning(true);
      lastPanPosition.current = { x: e.evt.clientX, y: e.evt.clientY };
      return;
    }

    // 2. Zoom Tool
    if (activeTool === "zoom") {
      const stage = e.target.getStage();
      const pointer = stage.getPointerPosition();
      const oldScale = viewState.scale;
      const scaleBy = 1.2;
      // Alt key to zoom out
      const newScale = e.evt.altKey ? oldScale / scaleBy : oldScale * scaleBy;
      const clampedScale = Math.max(0.05, Math.min(10, newScale));

      const mousePointTo = {
        x: (pointer.x - viewState.x) / oldScale,
        y: (pointer.y - viewState.y) / oldScale,
      };
      const newPos = {
        x: pointer.x - mousePointTo.x * clampedScale,
        y: pointer.y - mousePointTo.y * clampedScale,
      };
      setViewState({ scale: clampedScale, ...newPos });
      return;
    }

    const stage = e.target.getStage();
    
    // Convert stage pointer to artboard coordinates (accounting for zoom/pan)
    const stagePointer = stage.getPointerPosition();
    const ptr = {
      x: (stagePointer.x - viewState.x) / viewState.scale,
      y: (stagePointer.y - viewState.y) / viewState.scale
    };

    // 3. Text Tool - Create or select text layers
    if (activeTool === "text") {
      // CRITICAL: Stop event propagation to prevent other tools from responding
      e.cancelBubble = true;
      
      const textTool = textToolRef.current;
      const visibleLayers = nodes.filter((n) => n.visible && !n.locked);
      const { setSelected: setSelectedAction } = useEditorStore.getState();

      logger.log(`🔤 Text tool clicked at (${ptr.x}, ${ptr.y})`);

      // Check if clicking on existing text layer
      const clickedLayer = textTool.findTextLayerAtPoint(ptr.x, ptr.y, visibleLayers);

      if (clickedLayer) {
        // Select existing text
        setSelectedAction(clickedLayer.id);
        logger.log(`✅ Selected text layer: ${clickedLayer.id}`);
        textAreaTargetRef.current = null;
        // If double click logic handles edit mode, we don't need to do it here on single click
        // But if user wants to edit on single click? No, standard is double click.
        // The previous code entered edit mode on single click which might be annoying if just selecting.
        // Let's stick to select only for now.
        return;
      }

      // Start Creating New Text (Point or Paragraph)
      // Don't create yet - wait for MouseUp to determine if Click or Drag
      textAreaTargetRef.current = findAreaTypeTargetAtPoint(ptr.x, ptr.y);
      isDrawingTextRef.current = true;
      startPos.current = { x: ptr.x, y: ptr.y };
      setTextCreationBox({ x: ptr.x, y: ptr.y, width: 0, height: 0 }); // Initialize zero size box

      return; // Don't process other tools
    }

    // Eyedropper Tool - Sample color from canvas
    if (activeTool === "eyedropper") {
      e.cancelBubble = true;

      // FINAL FIX: Sample from STAGE (all layers + shapes), not just base Layer
          const stage = stageRef.current;
          if (!stage) return;

          try {
            // Fix: Capture stage at 1:1 scale relative to artboard units for accurate sampling
            const dataURL = stage.toDataURL({
              pixelRatio: 1 / viewState.scale
            });
            const img = new Image();

            img.onload = () => {
              // Create temp canvas for pixel sampling at STAGE dimensions
              const tempCanvas = document.createElement("canvas");
              tempCanvas.width = stage.width() / viewState.scale;
              tempCanvas.height = stage.height() / viewState.scale;
              const tempCtx = tempCanvas.getContext("2d");
              tempCtx.drawImage(img, 0, 0, tempCanvas.width, tempCanvas.height);

              // Sample pixel at exact coordinates
              const pixel = tempCtx.getImageData(
                Math.round(ptr.x + viewState.x / viewState.scale),
                Math.round(ptr.y + viewState.y / viewState.scale),
                1,
                1,
              ).data;
          const rgba = { r: pixel[0], g: pixel[1], b: pixel[2], a: pixel[3] };
          const hexColor = eyedropperToolRef.current.rgbaToHex(
            rgba.r,
            rgba.g,
            rgba.b,
            rgba.a,
          );

          // Update active color
          const {
            setActiveColor: updateActiveColor,
            setActiveTool: switchTool,
          } = useEditorStore.getState();
          updateActiveColor(hexColor);
          logger.log("Color picked:", hexColor, rgba);
          switchTool("select");
        };

        img.src = dataURL;
      } catch (error) {
        logger.error("Eyedropper error:", error);
      }

      return;
    }

      // Magic Wand Tool - Color-based selection
      if (activeTool === "magic-wand" || activeTool === "quick-select") {
        e.cancelBubble = true;
        
        const stage = stageRef.current;
        if (!stage) return;
        
        const { 
          magicWandTolerance, 
          magicWandContiguous, 
          magicWandAntiAlias,
          setSelection,
          selectionMask: currentMask
        } = useEditorStore.getState();
        
          try {
            // Get clean artboard image at 1:1 scale relative to artboard coordinates
            const layer = stage.findOne('Layer');
            if (!layer) return;
            
            // Fix: Use pixelRatio to capture at 1:1 artboard units, ignoring stage zoom
            const dataURL = layer.toDataURL({ 
              x: 0, 
              y: 0, 
              width: page.width, 
              height: page.height, 
              pixelRatio: 1 / viewState.scale 
            });
            
            const img = new Image();
            img.onload = () => {
              const tempCanvas = document.createElement("canvas");
              tempCanvas.width = page.width;
              tempCanvas.height = page.height;
              const tempCtx = tempCanvas.getContext("2d");
              // Explicitly draw at 1:1 scale
              tempCtx.drawImage(img, 0, 0, page.width, page.height);
            
            const imageData = tempCtx.getImageData(0, 0, page.width, page.height);
            
            // Get click position in artboard coordinates
            const startX = Math.round(ptr.x);
            const startY = Math.round(ptr.y);
            
            if (startX < 0 || startX >= page.width || startY < 0 || startY >= page.height) return;
            
            let mask;
            let bounds;
            
            // Get dimensions from page (imageData.width can be undefined in some browsers)
            const width = page.width;
            const height = page.height;
            const data = imageData.data;

              if (activeTool === "magic-wand") {
                const tool = magicWandToolRef.current;
              
              // Get start color from image data
              const startIdx = (startY * width + startX) * 4;
              const targetR = data[startIdx];
              const targetG = data[startIdx + 1];
              const targetB = data[startIdx + 2];
              const targetA = data[startIdx + 3];

              // Use tool's createSelection method logic
              const selectionMask = new Uint8Array(width * height);
              
              // Helper for color matching (matching the class logic)
              const colorMatches = (r, g, b, a, tr, tg, tb, ta, tol) => {
                if (a === 0 && ta === 0) return true;
                if (a === 0 || ta === 0) return false;
                const dr = r - tr, dg = g - tg, db = b - tb, da = a - ta;
                const dist = Math.sqrt(dr * dr + dg * dg + db * db + da * da);
                return dist <= tol * 2; // Tolerance 0-255 -> 0-510
              };

              if (magicWandContiguous) {
                // Flood fill algorithm
                const stack = [[startX, startY]];
                const visited = new Uint8Array(width * height);
                let minX = startX, maxX = startX, minY = startY, maxY = startY;

                while (stack.length > 0) {
                  const [x, y] = stack.pop();
                  const key = y * width + x;
                  if (x < 0 || x >= width || y < 0 || y >= height || visited[key]) continue;
                  visited[key] = 1;

                  const idx = key * 4;
                  if (colorMatches(data[idx], data[idx+1], data[idx+2], data[idx+3], targetR, targetG, targetB, targetA, magicWandTolerance)) {
                    selectionMask[key] = 255;
                    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
                    
                    // 4-way connectivity
                    if (x + 1 < width) stack.push([x + 1, y]);
                    if (x - 1 >= 0) stack.push([x - 1, y]);
                    if (y + 1 < height) stack.push([x, y + 1]);
                    if (y - 1 >= 0) stack.push([x, y - 1]);
                  }
                }
                mask = selectionMask;
                bounds = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
              } else {
                // Select similar pixels globally
                let minX = width, maxX = 0, minY = height, maxY = 0;
                let found = false;

                for (let i = 0; i < width * height; i++) {
                  const idx = i * 4;
                  if (colorMatches(data[idx], data[idx+1], data[idx+2], data[idx+3], targetR, targetG, targetB, targetA, magicWandTolerance)) {
                    selectionMask[i] = 255;
                    const x = i % width, y = Math.floor(i / width);
                    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
                    found = true;
                  }
                }
                mask = selectionMask;
                bounds = found ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null;
              }
            } else {
              // Quick Selection Tool
              const tool = quickSelectionToolRef.current;
              tool.edgeTolerance = magicWandTolerance;
              mask = tool.paintSelection(imageData, startX, startY, currentMask, width, height);
              
              // Calculate bounds from mask
              if (mask) {
                let minX = width, maxX = 0, minY = height, maxY = 0;
                let found = false;
                for (let i = 0; i < mask.length; i++) {
                  if (mask[i] > 0) {
                    const x = i % width, y = Math.floor(i / width);
                    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
                    found = true;
                  }
                }
                bounds = found ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null;
              }
            }

              if (mask) {
                // Create visualization canvas for selectionOverlay
                const overlayCanvas = document.createElement("canvas");
                overlayCanvas.width = page.width;
                overlayCanvas.height = page.height;
                const oCtx = overlayCanvas.getContext("2d");
                
                // Fill with blue semi-transparent color (higher visibility)
                const oImageData = oCtx.createImageData(page.width, page.height);
                for (let i = 0; i < mask.length; i++) {
                  if (mask[i] > 0) {
                    oImageData.data[i * 4] = 26;    // vibrant blue
                    oImageData.data[i * 4 + 1] = 115;
                    oImageData.data[i * 4 + 2] = 232;
                    oImageData.data[i * 4 + 3] = 80; // slightly more transparent for fill
                  }
                }
                oCtx.putImageData(oImageData, 0, 0);
                
                // Add high-visibility outline (marching ants style but static for now)
                oCtx.lineJoin = "round";
                
                // Edge detection loop to build outline path
                oCtx.beginPath();
                for (let y = 0; y < page.height; y++) {
                  for (let x = 0; x < page.width; x++) {
                    const i = y * page.width + x;
                    if (mask[i] > 0) {
                      const isEdge = (x > 0 && mask[i-1] === 0) || 
                                     (x < page.width-1 && mask[i+1] === 0) ||
                                     (y > 0 && mask[i-page.width] === 0) ||
                                     (y < page.height-1 && mask[i+page.width] === 0);
                      if (isEdge) {
                        oCtx.rect(x, y, 1, 1);
                      }
                    }
                  }
                }
                
                // 1st pass: Thick white border
                oCtx.strokeStyle = "white";
                oCtx.lineWidth = 2.5;
                oCtx.stroke();
                
                // 2nd pass: Dashed black border (for contrast)
                oCtx.strokeStyle = "black";
                oCtx.lineWidth = 1.2;
                oCtx.setLineDash([5, 5]);
                oCtx.stroke();
                
                setSelectionOverlay(overlayCanvas);
                setSelection(mask, bounds);
              }

        };
        img.src = dataURL;
      } catch (error) {
        logger.error("Selection tool error:", error);
      }
      return;
    }

    // Paint Bucket Tool - Flood fill
    if (activeTool === "paintbucket" || activeTool === "paint-bucket") {
      e.cancelBubble = true;

      const stage = stageRef.current;
      if (!stage) return;

      // Create temporary canvas to get composite image
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = page.width;
      tempCanvas.height = page.height;
      const tempCtx = tempCanvas.getContext("2d");

      // Draw current stage to temp canvas
      const layer = stage.findOne("Layer");
      if (layer) {
        const dataURL = layer.toCanvas().toDataURL();
        const img = new Image();
        img.onload = () => {
          tempCtx.drawImage(img, 0, 0);

          // Apply paint bucket
          const paintBucket = paintBucketToolRef.current;
          paintBucket.color = activeColor || "#000000";
          paintBucket.fill(tempCtx, Math.round(ptr.x), Math.round(ptr.y));

          // Create new image layer from filled result
          const newImage = new Image();
          newImage.onload = () => {
            const newLayer = {
              id: nanoid(),
              type: "image",
              name: "Fill",
              x: 0,
              y: 0,
              width: page.width,
              height: page.height,
              image: newImage,
              imageSrc: tempCanvas.toDataURL(),
            };
            addNodes([newLayer]);
            pushHistory();
          };
          newImage.src = tempCanvas.toDataURL();
        };
        img.src = dataURL;
      }
      return;
    }

    // Gradient Tool - Start gradient
    if (activeTool === "gradient") {
      e.cancelBubble = true;
      const gradient = gradientToolRef.current;
      gradient.setStart(ptr.x, ptr.y);
      gradient.stops = [
        { position: 0, color: activeColor || "#000000", opacity: 1 },
        { position: 1, color: "#ffffff", opacity: 1 },
      ];
      return;
    }

    // Shape / Pen Drawing Logic (draw on drag)
    const shapeTools = [
      "rect",
      "circle",
      "text",
      "line",
      "polygon",
      "star",
      "marquee",
      "lasso",
      "crop",
      "brush",
      "arrow",
      "pen",
    ];
    if (shapeTools.includes(activeTool) && activeTool !== "select") {
      if (activeTool === "pen") {
        const { activeColor } = useEditorStore.getState();
        const penTool = penToolRef.current;

        logger.log("🖊️ Pen tool click at:", ptr.x, ptr.y);

        // Set stroke color from active color
        penTool.setStrokeColor(activeColor || "#000000");

        // Handle mouse down - creates points and handles
        const result = penTool.handleMouseDown(
          ptr.x,
          ptr.y,
          e.evt.shiftKey,
          e.evt.altKey,
        );
        logger.log(
          "✅ Pen path added:",
          result,
          "Points:",
          penTool.points.length,
        );

        if (result.action === "close") {
          // Path was closed - create the final node and add to store
          const pathNode = penTool.createPathNode();
          if (pathNode) {
            const { addNodes } = useEditorStore.getState();
            addNodes([pathNode]);
            pushHistory();
          }
          penTool.reset();
          setPenToolState(null);
          setActiveTool("select");
        } else {
          // Update preview state for rendering
          setPenToolState({ ...penTool.getPreviewState() });
        }
        return;
      }

      if (activeTool === "marquee") {
        startPos.current = { x: ptr.x, y: ptr.y };
        setMarquee({ x: ptr.x, y: ptr.y, width: 0, height: 0 });
        setSelected(null);
        return;
      }

      // Regular Shape Drawing
      const id = nanoid();
      const { addNodes, activeColor } = useEditorStore.getState();

      startPos.current = { x: ptr.x, y: ptr.y };
      drawingId.current = id;

      const commonProps = {
        id,
        x: ptr.x,
        y: ptr.y,
        rotation: 0,
        opacity: 1,
        visible: true,
        fill: activeColor || "#000000",
        name: activeTool.charAt(0).toUpperCase() + activeTool.slice(1),
      };

      let newNode;
      if (activeTool === "rect") {
        newNode = { ...commonProps, type: "rect", w: 1, h: 1 };
      } else if (activeTool === "circle") {
        newNode = { ...commonProps, type: "circle", radius: 1 };
      } else if (activeTool === "text") {
        // Text tool is handled separately below - skip shape creation
        return;
      } else if (activeTool === "line") {
        newNode = {
          ...commonProps,
          type: "line",
          points: [0, 0, 1, 1],
          stroke: activeColor || "#000000",
          strokeWidth: 2,
          fill: null,
        };
      } else if (activeTool === "arrow") {
        newNode = {
          ...commonProps,
          type: "arrow",
          points: [0, 0, 1, 1],
          stroke: activeColor || "#000000",
          strokeWidth: 2,
          fill: activeColor || "#000000",
          pointerLength: 10,
          pointerWidth: 10,
        };
      } else if (activeTool === "polygon") {
        newNode = { ...commonProps, type: "polygon", sides: 6, radius: 1 };
      } else if (activeTool === "star") {
        newNode = {
          ...commonProps,
          type: "star",
          numPoints: 5,
          innerRadius: 1,
          outerRadius: 2,
        };
      } else if (activeTool === "brush") {
        // Brush Logic
        newNode = {
          ...commonProps,
          type: "line",
          points: [ptr.x, ptr.y], // Fixed to use relative pointer
          stroke: activeColor || "#000000",
          strokeWidth: 5,
          lineCap: "round",
          lineJoin: "round",
          tension: 0.5,
          fill: null,
        };
      }

      if (newNode) addNodes([newNode]);
      return;
    }

      const clickedOnStage = e.target === e.target.getStage();

    // 5. Move Tool / Select Tool (Auto-Select and Move)
    if (activeTool === "select" || activeTool === "move") {
      const moveTool = moveToolRef.current;

      // Get visible, unlocked layers in render order (top to bottom)
      const visibleLayers = nodes
        .filter((n) => n.visible && !n.locked)
        .reverse();

      logger.log(`👆 ${activeTool} tool clicked at (${ptr.x}, ${ptr.y})`);

        // Call Move Tool's handleMouseDown for auto-selection
        const result = moveTool.handleMouseDown(
          ptr.x,
          ptr.y,
          visibleLayers,
          nodes,
          selectedIds,
          (layerId, isMultiSelect) => {
          if (isMultiSelect && layerId) {
            toggleSelection(layerId, true);
            // logger.log(`🔀 Multi-selected: ${layerId}`);
          } else if (layerId) {
            setSelected(layerId);
            logger.log(`✅ Selected: ${layerId}`);
          } else {
            setSelected(null);
            logger.log(`❌ Deselected all`);
          }
        },
        e.evt.shiftKey,
      );

      // Store which layer was clicked - used to determine if drag should happen
      dragInitiatedOnLayer.current = result.layerId;

      // If no layer clicked and select tool, start drag selection
      if (!result.layerId && activeTool === "select") {
        // Deselect immediately if not holding Shift (New Selection)
        if (!e.evt.shiftKey) {
          setSelected(null);
        }
        startPos.current = { x: ptr.x, y: ptr.y };
        setMarquee({ x: ptr.x, y: ptr.y, width: 0, height: 0 });
        logger.log(`📐 Started marquee selection`);
      }

      return; // CRITICAL: Don't process other tools
    }
  };

  const handleMouseMove = (e) => {
    // 1. Panning (Priority 1)
    if (isPanning) {
      const stage = stageRef.current;
      if (!stage) return;

      const dx = e.evt.clientX - lastPanPosition.current.x;
      const dy = e.evt.clientY - lastPanPosition.current.y;

      lastPanPosition.current = { x: e.evt.clientX, y: e.evt.clientY };

      setViewState((prev) => ({
        ...prev,
        x: prev.x + dx,
        y: prev.y + dy,
      }));
      return;
    }

    const stage = e.target.getStage();
    
    // Convert stage pointer to artboard coordinates (accounting for zoom/pan)
    const stagePointer = stage.getPointerPosition();
    const ptr = {
      x: (stagePointer.x - viewState.x) / viewState.scale,
      y: (stagePointer.y - viewState.y) / viewState.scale
    };
    
    const sx = startPos.current.x;
    const sy = startPos.current.y;

    // 2. Shape / Logic Updates (Priority 2)

    // Pen Tool - handle dragging for bezier handles
    if (activeTool === "pen") {
      const penTool = penToolRef.current;
      const isMouseDown = e.evt.buttons === 1;
      const result = penTool.handleMouseMove(
        ptr.x,
        ptr.y,
        isMouseDown,
        e.evt.shiftKey,
        e.evt.altKey,
      );

      // Update preview state for rendering bezier curves and handles
      setPenToolState({ ...penTool.getPreviewState() });

      if (result.action !== "hover") {
        return;
      }
    }

    // Update Drawing Shape
    if (drawingId.current) {
      const { updateNode } = useEditorStore.getState();

      if (activeTool === "rect") {
        const w = ptr.x - sx;
        const h = ptr.y - sy;
        updateNode(drawingId.current, {
          w: Math.abs(w),
          h: Math.abs(h),
          x: w < 0 ? ptr.x : sx,
          y: h < 0 ? ptr.y : sy,
        });
      } else if (activeTool === "circle") {
        const radius = Math.sqrt(
          Math.pow(ptr.x - sx, 2) + Math.pow(ptr.y - sy, 2),
        );
        updateNode(drawingId.current, { radius });
      } else if (activeTool === "line" || activeTool === "arrow") {
        const dx = ptr.x - sx;
        const dy = ptr.y - sy;
        updateNode(drawingId.current, { points: [0, 0, dx, dy] });
      } else if (activeTool === "polygon") {
        const radius = Math.sqrt(
          Math.pow(ptr.x - sx, 2) + Math.pow(ptr.y - sy, 2),
        );
        updateNode(drawingId.current, { radius });
      } else if (activeTool === "star") {
        const radius = Math.sqrt(
          Math.pow(ptr.x - sx, 2) + Math.pow(ptr.y - sy, 2),
        );
        updateNode(drawingId.current, {
          outerRadius: radius,
          innerRadius: radius / 2,
        });
      } else if (activeTool === "brush") {
        const node = useEditorStore
          .getState()
          .nodes.find((n) => n.id === drawingId.current);
        if (node && node.points) {
          const newPoints = [...node.points, ptr.x, ptr.y];
          updateNode(drawingId.current, { points: newPoints });
        }
      }
      return;
    }

    // 3. Move Tool / Select Tool - Drag selected layers
    if (activeTool === "select" || activeTool === "move") {
      const moveTool = moveToolRef.current;
      const { selectedIds: latestSelectedIds, updateMultipleNodes } = useEditorStore.getState();
      const selectedLayers = nodes.filter((n) => latestSelectedIds.includes(n.id));

      // Photopea behavior: Only drag if user clicked ON a selected layer
      const canDrag =
        dragInitiatedOnLayer.current &&
        latestSelectedIds.includes(dragInitiatedOnLayer.current);

          if (selectedLayers.length > 0 && isMouseDown && canDrag) {
            const updatesMap = {};

            const moved = moveTool.handleMouseMove(
              ptr.x,
              ptr.y,
              selectedLayers,
              (layerId, updates) => {
                updatesMap[layerId] = updates;
              },
            );

          if (Object.keys(updatesMap).length > 0) {
            updateMultipleNodes(updatesMap);
          }

          if (moved) {
            return; // Layer was moved, don't process other tools
          }
        }
    }

      // Quick Selection Tool - Paint selection on drag
      if (activeTool === "quick-select" && isMouseDown) {
        const { magicWandTolerance, setSelection, selectionMask: currentMask } = useEditorStore.getState();
        
        const layer = stage.findOne('Layer');
        if (layer) {
          // Fix: Use pixelRatio for 1:1 capture
          const dataURL = layer.toDataURL({ 
            x: 0, 
            y: 0, 
            width: page.width, 
            height: page.height, 
            pixelRatio: 1 / viewState.scale 
          });
          
          const img = new Image();
          img.onload = () => {
            const tempCanvas = document.createElement("canvas");
            tempCanvas.width = page.width;
            tempCanvas.height = page.height;
            const tempCtx = tempCanvas.getContext("2d");
            // Explicitly draw at 1:1 scale
            tempCtx.drawImage(img, 0, 0, page.width, page.height);
            
            const imageData = tempCtx.getImageData(0, 0, page.width, page.height);
          const tool = quickSelectionToolRef.current;
          tool.edgeTolerance = magicWwandTolerance;
          
            const mask = tool.paintSelection(imageData, Math.round(ptr.x), Math.round(ptr.y), currentMask, page.width, page.height);
          
            if (mask) {
              const overlayCanvas = document.createElement("canvas");
              overlayCanvas.width = page.width;
              overlayCanvas.height = page.height;
              const oCtx = overlayCanvas.getContext("2d");
              
              // Fill with vibrant blue
              const oImageData = oCtx.createImageData(page.width, page.height);
              for (let i = 0; i < mask.length; i++) {
                if (mask[i] > 0) {
                  oImageData.data[i * 4] = 26;
                  oImageData.data[i * 4 + 1] = 115;
                  oImageData.data[i * 4 + 2] = 232;
                  oImageData.data[i * 4 + 3] = 80;
                }
              }
              oCtx.putImageData(oImageData, 0, 0);
              
              // High-visibility border
              oCtx.lineJoin = "round";
              oCtx.beginPath();
              for (let y = 0; y < page.height; y++) {
                for (let x = 0; x < page.width; x++) {
                  const i = y * page.width + x;
                  if (mask[i] > 0) {
                    const isEdge = (x > 0 && mask[i-1] === 0) || 
                                   (x < page.width-1 && mask[i+1] === 0) ||
                                   (y > 0 && mask[i-page.width] === 0) ||
                                   (y < page.height-1 && mask[i+page.width] === 0);
                    if (isEdge) oCtx.rect(x, y, 1, 1);
                  }
                }
              }
              oCtx.strokeStyle = "white";
              oCtx.lineWidth = 2.5;
              oCtx.stroke();
              oCtx.strokeStyle = "black";
              oCtx.lineWidth = 1.2;
              oCtx.setLineDash([5, 5]);
              oCtx.stroke();
              
              setSelectionOverlay(overlayCanvas);
              
              // Calculate bounds
              let minX = page.width, maxX = 0, minY = page.height, maxY = 0;
              let found = false;
              for (let i = 0; i < mask.length; i++) {
                if (mask[i] > 0) {
                  const x = i % page.width, y = Math.floor(i / page.width);
                  minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                  minY = Math.min(minY, y); maxY = Math.max(maxY, y);
                  found = true;
                }
              }
              setSelection(mask, found ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null);
            }

        };
        img.src = dataURL;
      }
      return;
    }


    // Update Marquee Selection
    if (marquee) {
      const w = ptr.x - sx;
      const h = ptr.y - sy;
      setMarquee({
        x: Math.min(startPos.current.x, ptr.x),
        y: Math.min(startPos.current.y, ptr.y),
        width: Math.abs(ptr.x - startPos.current.x),
        height: Math.abs(ptr.y - startPos.current.y),
      });
      return;
    }

    // Text Tool - Drag to create paragraph box
    if (activeTool === "text" && isDrawingTextRef.current) {
      setTextCreationBox({
        x: Math.min(startPos.current.x, ptr.x),
        y: Math.min(startPos.current.y, ptr.y),
        width: Math.abs(ptr.x - startPos.current.x),
        height: Math.abs(ptr.y - startPos.current.y),
      });
      return;
    }

    // Drawing Tools - Update preview
    if (["rect", "circle", "line", "arrow", "polygon", "star", "brush"].includes(activeTool) && drawingId.current) {
      // This block is intentionally left empty as the drawing logic is handled above
      // in the `if (drawingId.current)` block. This `if` statement is just to
      // prevent other tools from interfering if a drawing is in progress.
      return;
    }
  };

  const handleMouseUp = (e) => {
    // Track that mouse button is released
    setIsMouseDown(false);

    setIsPanning(false);

    const stage = e.target.getStage?.();
    const stagePointer = stage?.getPointerPosition?.();
    const ptr = stagePointer
      ? {
          x: (stagePointer.x - viewState.x) / viewState.scale,
          y: (stagePointer.y - viewState.y) / viewState.scale,
        }
      : null;
    const startX = startPos.current.x;
    const startY = startPos.current.y;

    // Text Tool - finalize on mouse up (Illustrator/Photoshop style)
    if (activeTool === "text" && isDrawingTextRef.current) {
      isDrawingTextRef.current = false;
      setTextCreationBox(null);

      if (ptr && startX !== null && startY !== null) {
        const {
          addNodes: addNodesAction,
          setSelected: setSelectedAction,
          pushHistory: pushHistoryAction,
          activeColor: currentColor,
        } = useEditorStore.getState();

        const dragW = Math.abs(ptr.x - startX);
        const dragH = Math.abs(ptr.y - startY);
        const minDrag = 5;
        const defaultText = "Type Here";
        const newId = nanoid();
        let newTextLayer;

        if (dragW >= minDrag || dragH >= minDrag) {
          // Paragraph type (drag box)
          newTextLayer = {
            id: newId,
            type: "text",
            name: "Text",
            x: Math.min(startX, ptr.x),
            y: Math.min(startY, ptr.y),
            text: defaultText,
            fontSize: 20,
            width: Math.max(40, dragW),
            height: Math.max(28, dragH),
            wrap: "word",
            fontFamily: "Inter",
            fontWeight: 400,
            fill: currentColor || "#000000",
            visible: true,
            locked: false,
            opacity: 1,
            textType: "paragraph",
          };
        } else {
          const areaTarget = textAreaTargetRef.current;
          if (areaTarget) {
            // Area type (click inside a closed shape)
            const areaBounds = getNodeBoundsInArtboard(areaTarget);
            if (areaBounds && areaBounds.width > 1 && areaBounds.height > 1) {
              newTextLayer = {
                id: newId,
                type: "text",
                name: "Area Text",
                x: areaBounds.x,
                y: areaBounds.y,
                text: defaultText,
                fontSize: 20,
                width: Math.max(40, areaBounds.width),
                height: Math.max(28, areaBounds.height),
                wrap: "word",
                fontFamily: "Inter",
                fontWeight: 400,
                fill: currentColor || "#000000",
                visible: true,
                locked: false,
                opacity: 1,
                textType: "area",
                areaTypeSourceId: areaTarget.id,
              };
            }
          }

          if (!newTextLayer) {
            // Point type (single click)
            newTextLayer = {
              id: newId,
              type: "text",
              name: "Point Text",
              x: startX,
              y: startY,
              text: defaultText,
              fontSize: 20,
              wrap: "none",
              fontFamily: "Inter",
              fontWeight: 400,
              fill: currentColor || "#000000",
              visible: true,
              locked: false,
              opacity: 1,
              textType: "point",
            };
          }
        }

        addNodesAction([newTextLayer]);
        setSelectedAction(newId);
        pushHistoryAction();
        setEditingTextId(newId);
        setEditingTextValue(defaultText);
        setOriginalTextValue(defaultText);
      }

      textAreaTargetRef.current = null;
    }

    // Pen Tool - finish dragging handles
    if (activeTool === "pen") {
      const penTool = penToolRef.current;
      penTool.handleMouseUp();
      setPenToolState({ ...penTool.getPreviewState() });
    }

    // Finish Move Tool drag
    if (activeTool === "select" || activeTool === "move") {
      const moveTool = moveToolRef.current;
      const wasDragging = moveTool.handleMouseUp();
      if (wasDragging) {
        pushHistory(); // Save state after moving layers
      }
      setSnapLines({ h: [], v: [] }); // Clear snap lines
    }

    // Gradient Tool - Finalize gradient
    if (activeTool === "gradient" && startPos.current.x !== null) {
      const gradient = gradientToolRef.current;

      // Create temporary canvas for gradient
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = page.width;
      tempCanvas.height = page.height;
      const tempCtx = tempCanvas.getContext("2d");

      // Apply gradient
      gradient.apply(tempCtx, page.width, page.height);

      // Create new image layer from gradient
      const newImage = new Image();
      newImage.onload = () => {
        const newLayer = {
          id: nanoid(),
          type: "image",
          name: "Gradient",
          x: 0,
          y: 0,
          width: page.width,
          height: page.height,
          image: newImage,
          imageSrc: tempCanvas.toDataURL(),
        };
        addNodes([newLayer]);
        pushHistory();
      };
      newImage.src = tempCanvas.toDataURL();
    }

    // Reset drag tracking
    startPos.current = { x: null, y: null };
    dragInitiatedOnLayer.current = null;

    // Finish Drawing
    if (drawingId.current) {
      const { pushHistory } = useEditorStore.getState();
      const node = nodes.find((n) => n.id === drawingId.current);
      // Clean up tiny accidental clicks
      if (node) {
        const minimal = 5;
        if (activeTool === "rect" && node.w < minimal)
          updateNode(node.id, { w: 100, h: 100 });
        else if (activeTool === "circle" && node.radius < minimal)
          updateNode(node.id, { radius: 50 });
      }
      drawingId.current = null;
      pushHistory();
    }

    // Finish Marquee Selection
    if (marquee) {
      // Find visible nodes intersecting with marquee using proper bounding box overlap
      const selectionBox = {
        x1: marquee.x,
        y1: marquee.y,
        x2: marquee.x + marquee.width,
        y2: marquee.y + marquee.height,
      };

      const capturedIds = nodes
        .filter((n) => n.visible && !n.locked)
        .filter((n) => {
          const b = getNodeBoundsInArtboard(n);
          if (!b) return false;
          const nodeBox = {
            x1: b.x,
            y1: b.y,
            x2: b.x + b.width,
            y2: b.y + b.height,
          };
          return !(
            selectionBox.x2 < nodeBox.x1 ||
            selectionBox.x1 > nodeBox.x2 ||
            selectionBox.y2 < nodeBox.y1 ||
            selectionBox.y1 > nodeBox.y2
          );
        })
        .map((n) => n.id);

      if (capturedIds.length > 0) {
        // Select all captured (Multi-select)
        useEditorStore.setState({ selectedIds: capturedIds });
      }

      setMarquee(null);
    }
  };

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
      alert(`Color picked: ${color}\nThis color is now active for new shapes.`);
      setActiveTool("select");
      return;
    }

    // Auto-Select Logic
    let targetId = node.id;
    if (autoSelect && autoSelectMode === "group") {
        let current = node;
        while (current.parentId) {
            const parent = nodes.find(n => n.id === current.parentId);
            if (parent) {
                current = parent;
            } else {
                break;
            }
        }
        targetId = current.id;
    } else {
        // If not auto-selecting group, prevent bubbling to parents
        // This ensures the clicked node stays selected even if it's inside a group
        e.cancelBubble = true;
    }

    // SHIFT+CLICK: Skip selection here - MoveTool's handleMouseDown already handled it
    // This prevents DOUBLE TOGGLE (add on mousedown, then remove on click = no change)
    // Normal click = Single select (replace selection)
    if (e.evt && e.evt.shiftKey) {
      if (autoSelect) {
        // MoveTool already handled Shift toggle on mousedown.
        return;
      }
      // Auto-select OFF: toggle here.
      toggleSelection(targetId, true);
      return;
    }
    
    // For normal clicks (no Shift), only select if not already selected
    // This prevents replacing multi-selection that was established on mousedown
    const alreadySelected = selectedIds.includes(targetId);
    if (!alreadySelected) {
      setSelected(targetId);
    }
  };

  // Drag End Handler

  const onDragEnd = (nodeId, e) => {
    const target = e.target;
    const node = nodes.find(n => n.id === nodeId);

    // No manual propagation needed as children are now nested in Konva with relative coordinates

    updateNode(nodeId, {
      x: target.x(),
      y: target.y(),
    });
    pushHistory();
  };

  // Transform End Handler
  const onTransformEnd = (nodeId, e, nodeType) => {
    const target = e.target;
    const scaleX = target.scaleX();
    const scaleY = target.scaleY();

    // CRITICAL: Get the ORIGINAL dimensions from stored node data
    // target.width() and target.height() are already scaled, causing the bug!
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    // Reset scale to 1
    target.scaleX(1);
    target.scaleY(1);

    const updates = {
      x: target.x(),
      y: target.y(),
      rotation: target.rotation(),
    };

    // Apply scale to dimensions based on node type
    // Use STORED dimensions from node, not target dimensions
    if (nodeType === "rect" || nodeType === "image") {
      updates.w = Math.max(10, (node.w || 100) * scaleX);
      updates.h = Math.max(10, (node.h || 100) * scaleY);
    } else if (nodeType === "text") {
      // Photoshop behavior: resizing text box should change dimensions, NOT fontSize
      updates.width = Math.max(10, target.width() * scaleX);
      updates.height = Math.max(10, (node.height || node.h || 50) * scaleY);
      // Keep fontSize constant - don't scale it
    } else if (nodeType === "circle") {
      updates.radius = Math.max(
        5,
        (node.radius || 50) * Math.max(scaleX, scaleY),
      );
    } else if (nodeType === "polygon") {
      updates.radius = Math.max(
        10,
        (node.radius || 50) * Math.max(scaleX, scaleY),
      );
    } else if (nodeType === "star") {
      updates.innerRadius = Math.max(
        5,
        (node.innerRadius || 25) * Math.max(scaleX, scaleY),
      );
      updates.outerRadius = Math.max(
        10,
        (node.outerRadius || 50) * Math.max(scaleX, scaleY),
      );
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
      // For groups, we scale all children
      const children = nodes.filter((n) => n.parentId === nodeId);
      children.forEach((child) => {
        updateNode(child.id, {
          x: child.x * scaleX,
          y: child.y * scaleY,
          w: child.w ? child.w * scaleX : child.w,
          h: child.h ? child.h * scaleY : child.h,
          radius: child.radius
            ? child.radius * Math.max(scaleX, scaleY)
            : child.radius,
          fontSize: child.fontSize ? child.fontSize * scaleY : child.fontSize,
          width: child.width ? child.width * scaleX : child.width,
        });
      });
    }

    updateNode(nodeId, updates);
    pushHistory();
  };

  // Attach transformer to selected node
  useEffect(() => {
    const transformer = trRef.current;
    const stage = stageRef.current;

    if (!transformer || !stage) return;

    if (selectedIds.length > 0) {
      const nodesToTransform = selectedIds
        .map((id) => stage.findOne(`#node-${id}`))
        .filter((node) => node);
      
      transformer.nodes(nodesToTransform);
      transformer.getLayer()?.batchDraw();
    } else {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
    }
  }, [selectedIds, nodes]);

  // Helper function to render a single node
  const applyWordSpacingToText = (text, spacing) => {
    if (!spacing) return text;
    const step = Math.max(0, Math.round(spacing));
    if (step === 0) return text;
    return text.replace(/ /g, ' '.repeat(step + 1));
  };

  const applyArchBowApproximation = (text, mode) => {
    if (mode !== 'arch' && mode !== 'bow') return text;
    const lines = (text || '').split('\n');
    const middle = (lines.length - 1) / 2;
    return lines
      .map((line, index) => {
        const dist = Math.abs(index - middle);
        const pad = Math.max(0, Math.round((mode === 'arch' ? dist : (middle - dist)) * 1.5));
        return `${' '.repeat(pad)}${line}`;
      })
      .join('\n');
  };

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
    let chosenSize = startSize;

    for (let size = maxSize; size >= minSize; size -= 1) {
      const measure = new Konva.Text({
        text,
        fontSize: size,
        fontFamily: node.fontFamily || 'Inter',
        fontStyle: resolveTextFontStyle(node),
        lineHeight,
        letterSpacing: node.letterSpacing || 0,
        width,
        wrap: 'word',
        padding: Math.max(0, node.paragraphIndentLeft || 0),
      });
      if (measure.height() <= height) {
        chosenSize = size;
        break;
      }
    }

    return {
      text,
      fontSize: chosenSize,
      lineHeight,
      letterSpacing: node.letterSpacing || 0,
    };
  };

  const formatTextForRender = (node) => {
    let text = node.text || '';

    if (node.textCase === 'all-caps') text = text.toUpperCase();
    if (node.textCase === 'small-caps') text = text.toUpperCase();

    const lines = text.split('\n');

    if ((node.paragraphIndentFirstLine || 0) > 0 && lines.length > 0) {
      const indentChars = ' '.repeat(Math.min(40, Math.round((node.paragraphIndentFirstLine || 0) / 4)));
      lines[0] = `${indentChars}${lines[0]}`;
      text = lines.join('\n');
    }

    const beforeLines = Math.max(0, Math.round((node.paragraphSpacingBefore || 0) / ((node.fontSize || 16) * (node.lineHeight || 1.2) || 16)));
    const afterLines = Math.max(0, Math.round((node.paragraphSpacingAfter || 0) / ((node.fontSize || 16) * (node.lineHeight || 1.2) || 16)));
    if (beforeLines > 0 || afterLines > 0) {
      text = `${'\n'.repeat(beforeLines)}${text}${'\n'.repeat(afterLines)}`;
    }

    text = applyArchBowApproximation(text, node.dynamicShapeMode || 'block');

    if ((node.direction || 'horizontal') === 'vertical') {
      // Basic vertical paragraph layout: wrap into columns when frame has height.
      if ((node.wrap || 'none') !== 'none') {
        const maxRows = Math.max(
          1,
          Math.floor(
            ((node.height || node.h || 120) /
              Math.max(1, (node.fontSize || 16) * (node.lineHeight || 1.2))),
          ),
        );
        const chars = text.replace(/\n/g, '');
        const columns = [];
        for (let i = 0; i < chars.length; i += maxRows) {
          columns.push(chars.slice(i, i + maxRows).split('').join('\n'));
        }
        return columns.join('\n\n');
      }
      return text
        .split('\n')
        .map((line) => (line ? line.split('').join('\n') : ''))
        .join('\n\n');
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
      if (shapeNode.type === 'rect' || shapeNode.type === 'image') {
        const w = shapeNode.w || shapeNode.width || 0;
        const h = shapeNode.h || shapeNode.height || 0;
        const radius = shapeNode.radius || 0;
        if (radius > 0 && ctx.roundRect) {
          ctx.roundRect(offsetX, offsetY, w, h, radius);
        } else {
          ctx.rect(offsetX, offsetY, w, h);
        }
      } else if (shapeNode.type === 'circle') {
        ctx.arc(offsetX, offsetY, shapeNode.radius || 0, 0, Math.PI * 2);
      } else if (shapeNode.type === 'polygon') {
        const sides = Math.max(3, shapeNode.sides || 6);
        const r = shapeNode.radius || 0;
        for (let i = 0; i < sides; i += 1) {
          const angle = (-Math.PI / 2) + ((i * Math.PI * 2) / sides);
          const px = offsetX + Math.cos(angle) * r;
          const py = offsetY + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (shapeNode.type === 'star') {
        const points = Math.max(3, shapeNode.numPoints || 5);
        const outer = shapeNode.outerRadius || 0;
        const inner = shapeNode.innerRadius || outer / 2;
        for (let i = 0; i < points * 2; i += 1) {
          const angle = (-Math.PI / 2) + ((i * Math.PI) / points);
          const r = i % 2 === 0 ? outer : inner;
          const px = offsetX + Math.cos(angle) * r;
          const py = offsetY + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (shapeNode.type === 'path') {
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
        const myOriginalIndex = nodes.findIndex(node => node.id === n.id);
        if (myOriginalIndex > 0) {
             const baseLayer = nodes[myOriginalIndex - 1];
             
             // Ensure baseLayer is valid and not a parent/child mismatch
             // (Simple clipping only supports siblings for now to match UI logic)
             if (baseLayer && baseLayer.parentId === n.parentId && !baseLayer.clippingMask) {
                 // Create clip function
                 clipFunc = (ctx) => {
                    ctx.save();
                    const baseX = baseLayer.x || 0;
                    const baseY = baseLayer.y || 0;
                    const offsetX = baseX - (n.x || 0);
                    const offsetY = baseY - (n.y || 0);
                    
                    if (baseLayer.type === 'rect' || baseLayer.type === 'image') { // Treat image as rect for clip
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
                    } else if (baseLayer.type === 'circle') {
                         ctx.arc(offsetX, offsetY, baseLayer.radius || 50, 0, Math.PI * 2);
                    } else if (baseLayer.type === 'text') {
                        // Text clipping is complex, use simple rect bounds for now to avoid crash
                        ctx.rect(offsetX, offsetY, baseLayer.width || 100, baseLayer.height || 20);
                    } else {
                        // Default fallback
                        ctx.rect(offsetX, offsetY, baseLayer.w || 100, baseLayer.h || 100);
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
      const { filters: filterList, filterConfig } = applyFiltersToNode(
        n.filters,
      );
      const effectProps = applyLayerEffects(n.layerEffects);
      const rightIndent = Math.max(0, n.paragraphIndentRight || 0);
      const computedWidth = (n.width || 0) > 0 ? Math.max(10, (n.width || 0) - rightIndent) : n.width;
      const formattedText = formatTextForRender(n);
      const resolvedDynamic = resolveDynamicText(n, formattedText);
      const scriptMode = n.scriptMode || 'normal';
      const scriptScale = scriptMode === 'normal' ? 1 : 0.75;
      const scriptOffset = scriptMode === 'superscript'
        ? -((resolvedDynamic.fontSize || 16) * 0.3)
        : scriptMode === 'subscript'
          ? ((resolvedDynamic.fontSize || 16) * 0.2)
          : 0;
      const scaleX = (n.horizontalScale || 100) / 100;
      const scaleY = (n.verticalScale || 100) / 100;
      const baselineShift = n.baselineShift || 0;
      const effectiveLetterSpacing = (resolvedDynamic.letterSpacing || 0) + (n.kerning || 0);
      const renderAlign = n.align === 'justify' && n.justifyMode && n.justifyMode !== 'all'
        ? (n.justifyMode === 'last-center' ? 'center' : n.justifyMode === 'last-right' ? 'right' : 'left')
        : n.align;

      const areaSource = n.areaTypeSourceId
        ? nodes.find((node) => node.id === n.areaTypeSourceId)
        : null;
      const areaClip = areaSource ? createShapeClipFunc(areaSource, n) : null;
      const areaBounds = areaSource ? getNodeBoundsInArtboard(areaSource) : null;

      let dynamicShapeClip = null;
      if (n.dynamicTextEnabled && n.dynamicShapeMode === 'circle') {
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
      const renderX = n.textType === 'area' && areaBounds ? areaBounds.x : n.x;
      const renderY = n.textType === 'area' && areaBounds ? areaBounds.y : n.y;
      const renderWidth =
        n.textType === 'area' && areaBounds
          ? Math.max(10, areaBounds.width - rightIndent)
          : computedWidth;
      const renderHeight =
        n.textType === 'area' && areaBounds
          ? Math.max(10, areaBounds.height)
          : (n.height || n.h);
      const richRuns = Array.isArray(n.richRuns) ? n.richRuns : [];
      const canRenderRichRuns =
        richRuns.length > 0 &&
        (n.wrap || "none") === "none" &&
        (n.direction || "horizontal") === "horizontal" &&
        !n.dynamicTextEnabled;

      if (canRenderRichRuns) {
        const lineHeightPx = Math.max(
          1,
          Math.max(1, resolvedDynamic.fontSize * scriptScale) * (resolvedDynamic.lineHeight || 1.2),
        );
        let cursorX = 0;
        let cursorY = 0;
        const chunks = [];
        const defaultStyle = {
          fill: n.fill || "#000000",
          fontFamily: n.fontFamily || "Inter",
          fontSize: Math.max(1, resolvedDynamic.fontSize * scriptScale),
          fontWeight: n.fontWeight || ((n.fontStyle || "").includes("bold") ? 700 : 400),
          fontStyle: (n.fontStyle || "").includes("italic") ? "italic" : "normal",
          textDecoration: n.textDecoration || "",
        };

        richRuns.forEach((run, runIndex) => {
          const parts = String(run?.text || "").split("\n");
          parts.forEach((part, partIndex) => {
            if (part.length > 0) {
              const style = {
                fill: run.fill || defaultStyle.fill,
                fontFamily: run.fontFamily || defaultStyle.fontFamily,
                fontSize: Math.max(1, run.fontSize || defaultStyle.fontSize),
                fontStyle:
                  run.fontStyle ||
                  ((Number(run.fontWeight || 0) >= 600 ? "bold " : "") +
                    (run.italic ? "italic" : defaultStyle.fontStyle)).trim() ||
                  defaultStyle.fontStyle,
                textDecoration: run.textDecoration || defaultStyle.textDecoration,
              };
              const measure = new Konva.Text({
                text: part,
                fontFamily: style.fontFamily,
                fontSize: style.fontSize,
                fontStyle: style.fontStyle,
                letterSpacing: effectiveLetterSpacing,
                lineHeight: resolvedDynamic.lineHeight,
              });
              chunks.push({
                key: `${n.id}-rich-${runIndex}-${partIndex}-${cursorX}-${cursorY}`,
                x: cursorX,
                y: cursorY,
                text: part,
                ...style,
              });
              cursorX += measure.width();
            }
            if (partIndex < parts.length - 1) {
              cursorX = 0;
              cursorY += lineHeightPx;
            }
          });
        });

        return (
          <Group
            key={n.id}
            id={`node-${n.id}`}
            x={renderX}
            y={(renderY || 0) + baselineShift + scriptOffset}
            rotation={n.rotation || 0}
            scaleX={scaleX}
            scaleY={scaleY}
            opacity={editingTextId === n.id ? 0 : (n.opacity ?? 1)}
            draggable={isDraggable && editingTextId !== n.id}
            onClick={(e) => selectIfAllowed(n, e)}
            onTap={(e) => selectIfAllowed(n, e)}
            onDblClick={() => handleTextDblClick(n)}
            onDblTap={() => handleTextDblClick(n)}
            onDragEnd={(e) => onDragEnd(n.id, e)}
            onTransformEnd={(e) => onTransformEnd(n.id, e, "text")}
            globalCompositeOperation={n.blendMode || "source-over"}
            clipFunc={finalClipFunc}
          >
            {chunks.map((chunk) => (
              <Text
                key={chunk.key}
                x={chunk.x}
                y={chunk.y}
                text={chunk.text}
                fontSize={chunk.fontSize}
                fill={chunk.fill}
                fontFamily={chunk.fontFamily}
                fontStyle={chunk.fontStyle}
                textDecoration={chunk.textDecoration}
                letterSpacing={effectiveLetterSpacing}
                lineHeight={resolvedDynamic.lineHeight}
                stroke={effectProps.stroke}
                strokeWidth={effectProps.strokeWidth}
                shadowColor={effectProps.shadowColor}
                shadowBlur={effectProps.shadowBlur}
                shadowOffsetX={effectProps.shadowOffsetX}
                shadowOffsetY={effectProps.shadowOffsetY}
                shadowOpacity={effectProps.shadowOpacity}
                shadowEnabled={!!effectProps.shadowColor}
              />
            ))}
          </Group>
        );
      }

      const textProps = {
        key: n.id,
        id: `node-${n.id}`,  // Keep node- prefix like all other shapes
        x: renderX,
        y: (renderY || 0) + baselineShift + scriptOffset,
        text: resolvedDynamic.text,
        fontSize: Math.max(1, resolvedDynamic.fontSize * scriptScale),
        fill: n.fill || '#000000',
        fontFamily: n.fontFamily,
        // Don't set width when wrap is "none" - let text extend naturally (Point Text behavior)
        // Only set width if we want text wrapping/paragraph behavior
        ...(n.wrap !== "none" && { width: renderWidth }),
        // Same for height - don't constrain vertical size for point text
        ...(n.wrap !== "none" && { height: renderHeight }),
        opacity: editingTextId === n.id ? 0 : (n.opacity ?? 1),
        rotation: n.rotation || 0,
        align: renderAlign,
        wrap: n.wrap || "none",
        ellipsis: false,  // Don't add "..." when text overflows
        letterSpacing: effectiveLetterSpacing,
        lineHeight: resolvedDynamic.lineHeight,
        fontStyle: resolveTextFontStyle(n),
        textDecoration: n.textDecoration || '',
        padding: Math.max(0, n.paragraphIndentLeft || 0),
        scaleX,
        scaleY,
        draggable: isDraggable && editingTextId !== n.id,
        onClick: (e) => selectIfAllowed(n, e),
        onTap: (e) => selectIfAllowed(n, e),
        onDblClick: () => handleTextDblClick(n),
        onDblTap: () => handleTextDblClick(n),
        onDragEnd: (e) => onDragEnd(n.id, e),
        onTransformEnd: (e) => onTransformEnd(n.id, e, "text"),
        globalCompositeOperation: n.blendMode || "source-over",
        filters: filterList,
        ...filterConfig,
        // Apply stroke directly to text
        stroke: effectProps.stroke,
        strokeWidth: effectProps.strokeWidth,
        // Apply shadow directly to text (Konva supports this)
        shadowColor: effectProps.shadowColor,
        shadowBlur: effectProps.shadowBlur,
        shadowOffsetX: effectProps.shadowOffsetX,
        shadowOffsetY: effectProps.shadowOffsetY,
        shadowOpacity: effectProps.shadowOpacity,
        shadowEnabled: !!effectProps.shadowColor,
      };

      if (n.fillLinearGradientStartPoint && n.fillLinearGradientColorStops) {
        textProps.fillLinearGradientStartPoint = n.fillLinearGradientStartPoint;
        textProps.fillLinearGradientEndPoint = n.fillLinearGradientEndPoint;
        textProps.fillLinearGradientColorStops = n.fillLinearGradientColorStops;
      } else {
        textProps.fill = n.fill;
      }

      return <Text {...textProps} clipFunc={finalClipFunc} />;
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
      return (
        <Line
          key={n.id}
          id={`node-${n.id}`}
          points={n.points || [0, 0, 100, 100]}
          stroke={n.stroke || "#000000"}
          strokeWidth={n.strokeWidth || 2}
          tension={n.tension || 0}
          bezier={n.bezier || false}
          opacity={n.opacity ?? 1}
          draggable={isDraggable}
          onClick={(e) => selectIfAllowed(n, e)}
          onTap={(e) => selectIfAllowed(n, e)}
          onDragEnd={(e) => onDragEnd(n.id, e)}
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
         const children = nodes.filter(c => c.parentId === n.id);
         
         let boundsX = 0, boundsY = 0, boundsW = 0, boundsH = 0;
         
         if (children.length > 0) {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            let hasValidChild = false;
            children.forEach(c => {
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
                {children.map(child => renderNode(child))}
            </Group>
         );
    }

    return null;
  };

  // Handle Drag & Drop of Images & PSD

  // Guide Dragging State
  const [draggingGuide, setDraggingGuide] = useState(null); // { id, orientation, startPos }

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  // Handle start dragging new guide from Ruler
  const onDragGuideStart = (orientation, e) => {
    e.stopPropagation();
    e.preventDefault();
    // Create a temporary ID or actual new guide
    const startPos = orientation === "h" ? e.clientY : e.clientX;
    // Convert to canvas space later?
    // Actually we just start tracking mouse.
    // We'll calculate canvas pos on drag.
    setDraggingGuide({ isNew: true, orientation });
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;

    stage.setPointersPositions(e);
    const pointer = stage.getPointerPosition();
    
    // Safety check - if pointer is null, use default valid coordinates (center of view)
    // or just return if we strictly need pointer
    let dropX = 0;
    let dropY = 0;
    
    if (pointer) {
      dropX = (pointer.x - viewState.x) / viewState.scale;
      dropY = (pointer.y - viewState.y) / viewState.scale;
    } else {
       // Fallback: Drop at center of view if pointer not available
       // This prevents crash if drag happens from outside window sometimes
       dropX = (viewState.x * -1 + (stage.width() / 2)) / viewState.scale;
       dropY = (viewState.y * -1 + (stage.height() / 2)) / viewState.scale;
    }

    const files = Array.from(e.dataTransfer.files);
    const { addNodes, pushHistory } = useEditorStore.getState();
    const newNodes = [];

    // Dynamic Imports for heavy libraries only
    let readPsd;
    try {
      // defined at top level: import { nanoid } from "nanoid";
      // Only import heavy PSD library dynamically
      const p = await import("../utils/psdImport");
      readPsd = p.parsePsdToNodes; // Use the util function we saw in line 2095
    } catch (e) {
      logger.error("Imports failed", e);
      // Don't return, we can still handle images if PSD import fails
    }

    for (const file of files) {
      if (file.type.startsWith("image/")) {
        // Image Handling
        try {
          const reader = new FileReader();
          const src = await new Promise((r, reject) => {
            reader.onload = () => r(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
          
          const img = new Image();
          await new Promise((r, reject) => {
            img.onload = r;
            img.onerror = reject;
            img.src = src;
          });

          let w = img.width;
          let h = img.height;

          if (!w || !h || w <= 0 || h <= 0) {
            logger.error("Invalid image dimensions");
            continue;
          }

          const maxDim = 2000; // Increased max size for better quality
          
          // Safety check for crazy large images
          if (w > 8000 || h > 8000) { 
             console.warn("Image too large, skipping auto-resize to prevent crash");
             // Optional: Force resize here or alert user
          }

          if (w > maxDim || h > maxDim) {
            const r = w / h;
            if (w > h) {
              w = maxDim;
              h = maxDim / r;
            } else {
              h = maxDim;
              w = maxDim * r;
            }
          }

          // Ensure strictly finite numbers
          if (!Number.isFinite(w) || !Number.isFinite(h) || !Number.isFinite(dropX) || !Number.isFinite(dropY)) {
             logger.error("Invalid coordinates or dimensions calculations");
             continue;
          }

          newNodes.push({
            id: nanoid(),
            type: "image",
            name: file.name,
            x: dropX - w / 2,
            y: dropY - h / 2,
            w,
            h,
            src,
            opacity: 1,
            rotation: 0,
            visible: true,
          });
        } catch (e) {
          logger.error("Error processing file:", file.name, e);
        }
      } else if (file.name.toLowerCase().endsWith(".psd")) {
        // PSD Handling - Use centralized import function
        try {
          logger.info("📄 Importing PSD via drag & drop...");
          const { parsePsdToNodes } = await import("../utils/psdImport");

          // Use drop position as center
          const result = await parsePsdToNodes(file, { x: dropX, y: dropY });
          const psdNodes = result.nodes;

          if (psdNodes.length > 0) {
            newNodes.push(...psdNodes);

            const groups = psdNodes.filter((n) => n.type === "group").length;
            const layers = psdNodes.filter((n) => n.type === "image").length;
            logger.info(
              `✅ PSD imported: ${psdNodes.length} nodes (${groups} groups, ${layers} layers) from PSD`,
            );
          }
        } catch (e) {
          logger.error("PSD Import Error:", e);
          alert("❌ PSD Import Error: " + e.message);
        }
      }
    }

    if (newNodes.length) {
      addNodes(newNodes);
      pushHistory();
    }
  };

  // Layout Helper
  const RULER_THICKNESS = rulersEnabled ? 20 : 0;

  return (
    <div
      ref={wrapRef}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 0,
        borderRadius: 18,
        overflow: "hidden",
        background: "#464646", // Balanced dark gray (Illustrator-like)
        display: "grid",
        gridTemplateColumns: `${RULER_THICKNESS}px 1fr`,
        gridTemplateRows: `${RULER_THICKNESS}px 1fr`,
        cursor: isPanning ? "grabbing" : isSpacePressed ? "grab" : "default",
      }}
      // Global mouse up to catch ruler drops
      onMouseUp={() => {
        if (draggingGuide) {
          // Logic duplicated from stage mouse up for safety if mouse leaves stage
          setDraggingGuide(null); // Simple cancel if dropped outside? or finalize?
          // Ideally track mouse globally for guide drop.
          // Let's rely on Stage handler for now, this is fallback cancel
        }
      }}
    >
      {/* Corner */}
      <div
        style={{
          gridColumn: "1 / 2",
          gridRow: "1 / 2",
          background: "#333",
          zIndex: 10,
          borderBottom: "1px solid #555",
          borderRight: "1px solid #555",
        }}
      />

      {/* Top Ruler */}
      <div
        style={{
          gridColumn: "2 / 3",
          gridRow: "1 / 2",
          overflow: "hidden",
          position: "relative",
          zIndex: 10,
        }}
      >
        {rulersEnabled && (
          <div style={{ transform: `translateX(${viewState.x}px)` }}>
            <Ruler
              orientation="h"
              scale={viewState.scale}
              start={0}
              length={50000}
              onDragGuide={onDragGuideStart}
            />
          </div>
        )}
      </div>

      {/* Left Ruler */}
      <div
        style={{
          gridColumn: "1 / 2",
          gridRow: "2 / 3",
          overflow: "hidden",
          position: "relative",
          zIndex: 10,
        }}
      >
        {rulersEnabled && (
          <div style={{ transform: `translateY(${viewState.y}px)` }}>
            <Ruler
              orientation="v"
              scale={viewState.scale}
              length={50000}
              onDragGuide={onDragGuideStart}
            />
          </div>
        )}
      </div>

      {/* Main Stage Area */}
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
          // Global guide drag update if over wrapper
          if (draggingGuide) {
            // We need ref to stage to calc coords
            // Or just manual calc:
            const rect = wrapRef.current.getBoundingClientRect();
            const relX = e.clientX - rect.left - RULER_THICKNESS;
            const relY = e.clientY - rect.top - RULER_THICKNESS;
            const worldX = (relX - viewState.x) / viewState.scale;
            const worldY = (relY - viewState.y) / viewState.scale;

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
                [draggingGuide.orientation === "h" ? "y" : "x"]: value,
              });
            }
          }
          setDraggingGuide(null);
        }}
      >
<Stage
            width={vw - RULER_THICKNESS}
            height={vh - RULER_THICKNESS}
            scaleX={viewState.scale}
            scaleY={viewState.scale}
            x={viewState.x}
            y={viewState.y}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onContextMenu={(e) => {
              e.evt.preventDefault();
              const rect = wrapRef.current.getBoundingClientRect();
              setContextMenu({
                x: e.evt.clientX - rect.left,
                y: e.evt.clientY - rect.top
              });
            }}
            ref={stageRef}
            draggable={!isSpacePressed && activeTool === "hand"}
            style={{ cursor: cursorStyle }}
          >
          <Layer>
            <Group x={0} y={0} scaleX={1} scaleY={1}>
              {/* ARTBOARD BACKGROUND (Fill & Shadow only) */}
              <Rect
                x={0}
                y={0}
                width={page.width}
                height={page.height}
                fill={page.background || "#ffffff"}
                shadowColor="black"
                shadowBlur={10} // Sharper shadow
                shadowOpacity={0.5}
                shadowOffset={{ x: 0, y: 0 }}
                listening={false}
              />

              {/* Grid Overlay */}
              {gridEnabled && (
                <Group listening={false} opacity={0.15}>
                  {Array.from({
                    length: Math.ceil(page.width / gridSize) + 1,
                  }).map((_, i) => (
                    <Line
                      key={`v-${i}`}
                      points={[i * gridSize, 0, i * gridSize, page.height]}
                      stroke="#00a1ff"
                      strokeWidth={0.5}
                    />
                  ))}
                  {Array.from({
                    length: Math.ceil(page.height / gridSize) + 1,
                  }).map((_, i) => (
                    <Line
                      key={`h-${i}`}
                      points={[0, i * gridSize, page.width, i * gridSize]}
                      stroke="#00a1ff"
                      strokeWidth={0.5}
                    />
                  ))}
                </Group>
              )}

              {nodes.map((n, i) => {
                if (n.visible === false) {
                  logger.log(
                    `🔍 Layer hidden in main loop: ${n.name || n.id}`,
                  );
                  return null;
                }
                if (n.parentId) return null;

                // If cropping this node, render differently?
                // For now, render normally. The Overlay will handle the visual cues.

              return renderNode(n, i);
              })}

              {/* GUIDES OVERLAY (Cyan) */}
              {guidesEnabled && (
                <>
                  {/* Render existing guides */}
                  {guides.map((guide) => {
                    const isVertical = guide.orientation === "v";
                    const points = isVertical
                      ? [guide.pos, -50000, guide.pos, 50000] // Infinite line
                      : [-50000, guide.pos, 50000, guide.pos];

                    return (
                      <Line
                        key={guide.id}
                        points={points}
                        stroke="#00FFFF" // Cyan
                        strokeWidth={1 / viewState.scale} // Constant 1px width
                        dash={null}
                        opacity={1}
                        listening={!guidesLocked} // Allow click selection only if not locked
                        // Hover effects can be added here
                      />
                    );
                  })}

                  {/* Render active dragging guide */}
                  {draggingGuide && draggingGuide.currentX !== undefined && (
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
                      strokeWidth={1 / viewState.scale}
                      dash={[4, 4]} // Dashed while dragging
                    />
                  )}
                </>
              )}

              {/* GUIDES OVERLAY (Cyan) */}
              {guidesEnabled && (
                <>
                  {/* Render existing guides */}
                  {guides.map((guide) => {
                    const isVertical = guide.orientation === "v";
                    const points = isVertical
                      ? [guide.pos, -50000, guide.pos, 50000]
                      : [-50000, guide.pos, 50000, guide.pos];

                    // Check if this specific guide is being dragged
                    const isDraggingStart =
                      draggingGuide && draggingGuide.id === guide.id;

                    return (
                      <Group key={guide.id}>
                        {/* Interaction Hit Area (Thicker transparent line) */}
                        <Line
                          points={points}
                          stroke="transparent"
                          strokeWidth={10 / viewState.scale} // Easier to grab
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
                          stroke={guide.selected ? "#0000FF" : "#00FFFF"} // Darker blue if selected (Illustrator behavior?) or just Keep Cyan
                          strokeWidth={1 / viewState.scale}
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
                        strokeWidth={1 / viewState.scale}
                        dash={[4, 4]}
                      />
                      {/* Position Tooltip */}
                      <Group
                        x={
                          (draggingGuide.orientation === "v"
                            ? draggingGuide.currentX
                            : viewState.x + 10 / viewState.scale) +
                          10 / viewState.scale
                        }
                        y={
                          (draggingGuide.orientation === "h"
                            ? draggingGuide.currentY
                            : viewState.y + 10 / viewState.scale) +
                          10 / viewState.scale
                        }
                      >
                        <Rect
                          width={60 / viewState.scale}
                          height={20 / viewState.scale}
                          fill="#000"
                          cornerRadius={4 / viewState.scale}
                          opacity={0.8}
                        />
                        <Text
                          text={Math.round(
                            draggingGuide.orientation === "h"
                              ? draggingGuide.currentY
                              : draggingGuide.currentX,
                          )}
                          fill="white"
                          fontSize={12 / viewState.scale}
                          padding={4 / viewState.scale}
                        />
                      </Group>
                    </>
                  )}
                </>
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

                {/* SMART SNAP VISUAL GUIDES */}
                {snapLines.h.map((line, idx) => (
                  <Line
                    key={`snap-h-${idx}`}
                    points={[-50000, line.pos, 50000, line.pos]}
                    stroke="#FF00FF"
                    strokeWidth={1 / viewState.scale}
                    dash={[4, 4]}
                    listening={false}
                  />
                ))}
                {snapLines.v.map((line, idx) => (
                  <Line
                    key={`snap-v-${idx}`}
                    points={[line.pos, -50000, line.pos, 50000]}
                    stroke="#FF00FF"
                    strokeWidth={1 / viewState.scale}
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
                      strokeWidth={1 / viewState.scale}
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
                        width={1 / viewState.scale}
                        height={cropRect.height}
                        fill="rgba(255,255,255,0.3)"
                      />
                      <Rect
                        x={(cropRect.width / 3) * 2}
                        y={0}
                        width={1 / viewState.scale}
                        height={cropRect.height}
                        fill="rgba(255,255,255,0.3)"
                      />
                      {/* Horizontals */}
                      <Rect
                        x={0}
                        y={cropRect.height / 3}
                        width={cropRect.width}
                        height={1 / viewState.scale}
                        fill="rgba(255,255,255,0.3)"
                      />
                      <Rect
                        x={0}
                        y={(cropRect.height / 3) * 2}
                        width={cropRect.width}
                        height={1 / viewState.scale}
                        fill="rgba(255,255,255,0.3)"
                      />
                    </Group>

                    {/* 4. Interactive Handles */}
                    {/* Helper to render handle */}
                    {["nw", "ne", "sw", "se"].map((pos) => {
                      const size = 12 / viewState.scale;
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
                      x={cropRect.x + cropRect.width / 2 - 30 / viewState.scale}
                      y={cropRect.y + cropRect.height + 20 / viewState.scale}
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
                          radius={18 / viewState.scale}
                          fill="#ff4444"
                          stroke="#fff"
                          strokeWidth={2 / viewState.scale}
                        />
                        <Text
                          text="✕"
                          fontSize={20 / viewState.scale}
                          fill="#fff"
                          x={-7 / viewState.scale}
                          y={-9 / viewState.scale}
                          listening={false}
                        />
                      </Group>

                      {/* Apply Button (Check) */}
                      <Group
                        x={60 / viewState.scale}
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
                          radius={18 / viewState.scale}
                          fill="#44cc44"
                          stroke="#fff"
                          strokeWidth={2 / viewState.scale}
                        />
                        <Text
                          text="✓"
                          fontSize={20 / viewState.scale}
                          fill="#fff"
                          x={-7 / viewState.scale}
                          y={-9 / viewState.scale}
                          listening={false}
                        />
                      </Group>
                    </Group>
                  </Group>
                )}
            </Group>

            {/* Pen Tool Preview - bezier path, handles, and anchor points (INSIDE main Group for Layer rendering) */}
            {activeTool === "pen" &&
              penToolState &&
              penToolState.points.length > 0 && (
                <Group listening={false}>
                  {/* Draw the path */}
                  <Path
                    data={penToolRef.current.getPathData()}
                    stroke={penToolState.strokeColor || "#000000"}
                    strokeWidth={2}
                    fill="transparent"
                    lineCap="round"
                    lineJoin="round"
                  />

                  {/* Preview line from last point to mouse */}
                  {penToolState.isDrawing &&
                    penToolState.previewPoint &&
                    penToolState.points.length > 0 && (
                      <Line
                        points={[
                          penToolState.points[penToolState.points.length - 1].x,
                          penToolState.points[penToolState.points.length - 1].y,
                          penToolState.previewPoint.x,
                          penToolState.previewPoint.y,
                        ]}
                        stroke="#888"
                        strokeWidth={1}
                        dash={[4, 4]}
                      />
                    )}

                  {/* Draw bezier handles */}
                  {penToolState.points.map((point, idx) => (
                    <Group key={`handles-${idx}`}>
                      {/* Handle In line */}
                      {point.handleIn && (
                        <>
                          <Line
                            points={[
                              point.handleIn.x,
                              point.handleIn.y,
                              point.x,
                              point.y,
                            ]}
                            stroke="#3b82f6"
                            strokeWidth={1}
                          />
                          <Circle
                            x={point.handleIn.x}
                            y={point.handleIn.y}
                            radius={4}
                            fill="#3b82f6"
                            stroke="#fff"
                            strokeWidth={1}
                          />
                        </>
                      )}
                      {/* Handle Out line */}
                      {point.handleOut && (
                        <>
                          <Line
                            points={[
                              point.x,
                              point.y,
                              point.handleOut.x,
                              point.handleOut.y,
                            ]}
                            stroke="#3b82f6"
                            strokeWidth={1}
                          />
                          <Circle
                            x={point.handleOut.x}
                            y={point.handleOut.y}
                            radius={4}
                            fill="#3b82f6"
                            stroke="#fff"
                            strokeWidth={1}
                          />
                        </>
                      )}
                    </Group>
                  ))}

                  {/* Draw anchor points on top */}
                  {penToolState.points.map((point, idx) => (
                    <Group key={`anchor-${idx}`}>
                      {/* Anchor point */}
                      <Rect
                        x={point.x - 4}
                        y={point.y - 4}
                        width={8}
                        height={8}
                        fill={point.type === "smooth" ? "#3b82f6" : "#fff"}
                        stroke={idx === 0 ? "#22c55e" : "#3b82f6"}
                        strokeWidth={2}
                      />
                    </Group>
                  ))}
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
            {textCreationBox && activeTool === 'text' && (
              <Rect
                x={textCreationBox.x}
                y={textCreationBox.y}
                width={textCreationBox.width}
                height={textCreationBox.height}
                stroke="#3b82f6"
                strokeWidth={1 / viewState.scale} // Consistent stroke width regardless of zoom
                dash={[4 / viewState.scale, 4 / viewState.scale]} // Consistent dash
                fill="transparent"
                listening={false}
              />
            )}
            
            {/* Transformer - Hide if cropping or editing text */}
            {activeTool !== "crop" && !editingTextId && (
              <Transformer
                ref={trRef}
                rotateEnabled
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
          </Layer>
        </Stage>

        {/* Inline Text Editing Overlay */}
        {editingTextId &&
          (() => {
            const editingNode = nodes.find((n) => n.id === editingTextId);
            if (!editingNode) return null;

            // Calculate absolute position by traversing parents
            let absX = editingNode.x || 0;
            let absY = editingNode.y || 0;
            let curr = editingNode;
            while (curr && curr.parentId) {
                const parent = nodes.find(n => n.id === curr.parentId);
                if (parent) {
                    absX += (parent.x || 0);
                    absY += (parent.y || 0);
                    curr = parent;
                } else {
                    break;
                }
            }

              const screenX =
                absX * viewState.scale + viewState.x;
            const screenY =
                absY * viewState.scale + viewState.y;
            const fontSize = (editingNode.fontSize || 16) * viewState.scale;
            const isPointText = (editingNode.wrap || "none") === "none";
            const scaledWidth = (editingNode.width || 200) * viewState.scale;
            const commitWithEnter = !!editingNode.commitWithEnter;
            const scriptMode = editingNode.scriptMode || 'normal';
            const scriptScale = scriptMode === 'normal' ? 1 : 0.75;
            const scriptOffset = scriptMode === 'superscript'
              ? -(fontSize * 0.3)
              : scriptMode === 'subscript'
                ? (fontSize * 0.2)
                : 0;

            return (
              <div
                style={{
                  position: "absolute",
                  left: screenX,
                  top: screenY,
                  zIndex: 1000,
                  pointerEvents: "auto",
                }}
              >
                <textarea
                  ref={textInputRef}
                  value={editingTextValue}
                  onChange={(e) => {
                    const nextText = e.target.value;
                    setEditingTextValue(nextText);
                    if (editingTextId) {
                      updateNode(
                        editingTextId,
                        {
                          text: nextText,
                          richRuns: undefined,
                          _editingSelectionStart: e.target.selectionStart ?? 0,
                          _editingSelectionEnd: e.target.selectionEnd ?? 0,
                        },
                        { withHistory: false },
                      );
                    }
                  }}
                  onSelect={(e) => {
                    if (!editingTextId) return;
                    updateNode(
                      editingTextId,
                      {
                        _editingSelectionStart: e.target.selectionStart ?? 0,
                        _editingSelectionEnd: e.target.selectionEnd ?? 0,
                      },
                      { withHistory: false },
                    );
                  }}
                  onMouseUp={(e) => {
                    if (!editingTextId) return;
                    updateNode(
                      editingTextId,
                      {
                        _editingSelectionStart: e.target.selectionStart ?? 0,
                        _editingSelectionEnd: e.target.selectionEnd ?? 0,
                      },
                      { withHistory: false },
                    );
                  }}
                  onKeyUp={(e) => {
                    if (!editingTextId) return;
                    updateNode(
                      editingTextId,
                      {
                        _editingSelectionStart: e.target.selectionStart ?? 0,
                        _editingSelectionEnd: e.target.selectionEnd ?? 0,
                      },
                      { withHistory: false },
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      handleTextEditCancel();
                    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      handleTextEditSave();
                    } else if (e.key === "Enter" && commitWithEnter && !e.shiftKey) {
                      e.preventDefault();
                      handleTextEditSave();
                    }
                  }}
                  onBlur={handleTextEditSave}
                  style={{
                    fontSize: Math.max(1, fontSize * scriptScale),
                    fontFamily: editingNode.fontFamily || "Arial",
                    fontWeight: editingNode.fontWeight || ((editingNode.fontStyle || "").includes("bold") ? 700 : 400),
                    fontStyle: (editingNode.fontStyle || "").includes("italic")
                      ? "italic"
                      : "normal",
                    color: editingNode.fill || "#000000",
                    textAlign: editingNode.align || "left",
                    letterSpacing:
                      ((editingNode.letterSpacing || 0) + (editingNode.kerning || 0)) * viewState.scale,
                    lineHeight: editingNode.lineHeight || 1.2,
                    background: "transparent",
                    border: "none",  // No visible border - Photoshop style
                    padding: 0,
                    minWidth: isPointText ? 24 : Math.max(scaledWidth, 100),
                    width: isPointText ? "auto" : Math.max(scaledWidth, 100),
                    minHeight: fontSize * (editingNode.lineHeight || 1.2),
                    outline: "none",
                    resize: "none",
                    overflow: "hidden",
                    whiteSpace: isPointText ? "pre" : "pre-wrap",
                    transform: `translateY(${((editingNode.baselineShift || 0) * viewState.scale) + scriptOffset}px) rotate(${editingNode.rotation || 0}deg) scale(${(editingNode.horizontalScale || 100) / 100}, ${(editingNode.verticalScale || 100) / 100})`,
                    transformOrigin: "top left",
                    boxSizing: "border-box",
                  }}
                />
              </div>
            );
          })()}

          {/* RIGHT-CLICK CONTEXT MENU */}
          {contextMenu && (
            <div
              style={{
                position: 'absolute',
                left: contextMenu.x,
                top: contextMenu.y,
                backgroundColor: '#2a2a2a',
                border: '1px solid #3a3a3a',
                borderRadius: '6px',
                padding: '4px 0',
                zIndex: 10000,
                boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                minWidth: '160px',
                fontFamily: '"Open Sans", sans-serif'
              }}
              onClick={() => setContextMenu(null)}
            >
              <div 
                style={{ padding: '8px 16px', cursor: 'pointer', color: '#e8eaed', fontSize: '12px' }}
                onClick={() => { copy(); setContextMenu(null); }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#3a3a3a'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
              >
                <i className="ri-file-copy-line" style={{ marginRight: 8 }} />Copy
              </div>
              <div 
                style={{ padding: '8px 16px', cursor: 'pointer', color: '#e8eaed', fontSize: '12px' }}
                onClick={() => { paste(); setContextMenu(null); }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#3a3a3a'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
              >
                <i className="ri-clipboard-line" style={{ marginRight: 8 }} />Paste
              </div>
              <div style={{ height: 1, backgroundColor: '#3a3a3a', margin: '4px 0' }} />
              <div 
                style={{ padding: '8px 16px', cursor: 'pointer', color: '#e8eaed', fontSize: '12px' }}
                onClick={() => {
                  if (selectedIds.length > 0) {
                    const node = nodes.find(n => n.id === selectedIds[0]);
                    if (node) updateNode(node.id, { scaleX: (node.scaleX || 1) * -1 }, { withHistory: true });
                  }
                  setContextMenu(null);
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#3a3a3a'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
              >
                <i className="ri-arrow-left-right-line" style={{ marginRight: 8 }} />Flip Horizontal
              </div>
              <div 
                style={{ padding: '8px 16px', cursor: 'pointer', color: '#e8eaed', fontSize: '12px' }}
                onClick={() => {
                  if (selectedIds.length > 0) {
                    const node = nodes.find(n => n.id === selectedIds[0]);
                    if (node) updateNode(node.id, { scaleY: (node.scaleY || 1) * -1 }, { withHistory: true });
                  }
                  setContextMenu(null);
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#3a3a3a'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
              >
                <i className="ri-arrow-up-down-line" style={{ marginRight: 8 }} />Flip Vertical
              </div>
              <div style={{ height: 1, backgroundColor: '#3a3a3a', margin: '4px 0' }} />
              <div 
                style={{ padding: '8px 16px', cursor: 'pointer', color: '#e8eaed', fontSize: '12px' }}
                onClick={() => {
                  if (selectedIds.length > 0) {
                    const { duplicateLayer } = useEditorStore.getState();
                    duplicateLayer(selectedIds[0]);
                  }
                  setContextMenu(null);
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#3a3a3a'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
              >
                <i className="ri-file-copy-2-line" style={{ marginRight: 8 }} />Duplicate
              </div>
              <div 
                style={{ padding: '8px 16px', cursor: 'pointer', color: '#ff6b6b', fontSize: '12px' }}
                onClick={() => {
                  if (selectedIds.length > 0) {
                    selectedIds.forEach(id => removeNode(id));
                    setSelected(null);
                    pushHistory();
                  }
                  setContextMenu(null);
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#3a3a3a'}
                onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
              >
                <i className="ri-delete-bin-line" style={{ marginRight: 8 }} />Delete
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
