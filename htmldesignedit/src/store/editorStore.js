import { create } from "zustand";
import { nanoid } from "nanoid";
import { STORAGE_KEYS } from "../constants";
import { logger } from "../utils/logger";
import { db } from "../utils/db";

const TEXT_INLINE_STYLE_KEYS = new Set([
  "fill",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "textDecoration",
  "lineHeight",
  "letterSpacing",
]);

export const useEditorStore = create((set, get) => ({
  page: { width: 1080, height: 1350, background: "#F5F5EF" },
  nodes: [],
  selectedIds: [], 
  clipboard: null,
  isProjectLoaded: false,
  errorLogs: [], // Persistent error logs for debugging
  
  logError: (msg, detail = null) => {
    const log = { 
      id: nanoid(),
      time: new Date().toISOString(),
      msg: String(msg),
      detail: detail ? JSON.stringify(detail) : null
    };
    set(s => ({ errorLogs: [...s.errorLogs.slice(-50), log] }));
    console.error("[LumixAI Error]", msg, detail);
  },

  setPage: (patch) => set((s) => ({ page: { ...s.page, ...patch } })),
  setNodes: (nodes) => set({ nodes }),
  addNodes: (newNodes, opts = { withHistory: true }) => {
    set((s) => ({ 
      nodes: [...s.nodes, ...newNodes],
      selectedIds: newNodes.length === 1 ? [newNodes[0].id] : s.selectedIds 
    }));
    if (opts.withHistory) get().pushHistory();
  },

  // Centralized creation helpers
  addTextLayer: (text = 'Double-click to edit', initialProps = {}) => {
    const { page, addNodes } = get();
    const id = `text_${Date.now()}`;
    const newNode = {
      id,
      type: 'text',
      text,
      x: page.width / 2 - 100,
      y: page.height / 2 - 20,
      w: 200,
      h: 40,
      fontSize: 40,
      fill: '#000000',
      fontFamily: 'Outfit',
      align: 'center',
      visible: true,
      ...initialProps
    };
    addNodes([newNode]);
    return id;
  },

  addShapeLayer: (type = 'rect', initialProps = {}) => {
    const { page, addNodes } = get();
    const id = `${type}_${Date.now()}`;
    const newNode = {
      id,
      type: type,
      x: page.width / 2 - 50,
      y: page.height / 2 - 50,
      w: 100,
      h: 100,
      fill: '#3b82f6',
      visible: true,
      ...initialProps
    };
    addNodes([newNode]);
    return id;
  },

  /**
   * Convert one or more selected layers into a Smart Object — a non-destructive
   * linked layer that stores the original source data. Transforms, filters and
   * effects applied to the Smart Object don't modify the source, so you can
   * always "reset to source" later.
   *
   * Usage: smart-object (stores original src / points / text), appears as a
   * special layer. If multiple layers selected, they are first rasterized into
   * a single image smart object.
   */
  convertToSmartObject: async (ids = null, stage = null) => {
    const { nodes, selectedIds, updateNode } = get();
    const targetIds = ids && ids.length ? ids : selectedIds;
    if (!targetIds || !targetIds.length) return null;

    if (targetIds.length === 1) {
      const n = nodes.find(x => x.id === targetIds[0]);
      if (!n) return null;
      // Single layer — mark as smart object; store original props verbatim.
      const smartSource = structuredClone(n);
      delete smartSource.smartSource; // prevent recursive nesting
      updateNode(n.id, {
        smartObject: true,
        smartSource,
        name: (n.name || n.type) + ' (Smart)',
      });
      get().pushHistory();
      return n.id;
    }

    // Multiple layers — rasterize into one image smart object (requires stage)
    if (!stage) return null;
    try {
      const mod = await import('../utils/canvas/pathOperations');
      const result = mod.applyBooleanOperation(stage, nodes, targetIds, 'union');
      if (!result) return null;
      const { newNode, removedIds } = result;
      const smartNode = {
        ...newNode,
        smartObject: true,
        smartSource: { type: 'group', children: structuredClone(nodes.filter(n => removedIds.includes(n.id))) },
        name: 'Smart Object',
      };
      set((s) => ({
        nodes: [...s.nodes.filter(n => !removedIds.includes(n.id)), smartNode],
        selectedIds: [smartNode.id],
      }));
      get().pushHistory();
      return smartNode.id;
    } catch {
      return null;
    }
  },

  /**
   * Reset a Smart Object back to its stored source state (discarding non-destructive transforms).
   */
  resetSmartObject: (id) => {
    const { nodes, updateNode } = get();
    const n = nodes.find(x => x.id === id);
    if (!n || !n.smartObject || !n.smartSource) return false;
    updateNode(id, {
      ...n.smartSource,
      id: n.id,
      smartObject: true,
      smartSource: n.smartSource,
      name: n.name,
    });
    get().pushHistory();
    return true;
  },

  /**
   * Apply a Boolean path operation (union / subtract / intersect / exclude) to

   * 2+ selected shapes. Uses canvas rasterization under the hood so works on
   * any node type including text, shapes, and images.
   *
   * @param {'union'|'subtract'|'intersect'|'exclude'} op
   * @param {object} stage Konva stage reference (from stageRef.current)
   * @param {Array<string>} [ids] Optional node ids; defaults to current selection
   */
  applyPathOperation: async (op, stage, ids = null) => {
    const mod = await import('../utils/canvas/pathOperations');
    const { nodes, selectedIds } = get();
    const targetIds = ids && ids.length >= 2 ? ids : selectedIds;
    if (!targetIds || targetIds.length < 2) return false;
    const result = mod.applyBooleanOperation(stage, nodes, targetIds, op);
    if (!result) return false;
    const { newNode, removedIds } = result;
    set((s) => ({
      nodes: [...s.nodes.filter(n => !removedIds.includes(n.id)), newNode],
      selectedIds: [newNode.id],
    }));
    get().pushHistory();
    return true;
  },

  /**
   * Add an Adjustment Layer (non-destructive edit layer).

   * Applies to all sibling layers below it within the same group.
   * @param {string} adjustmentType - one of: 'brightness','hue-saturation','levels','curves','color-balance','invert','grayscale','threshold'
   * @param {object} params - adjustment-specific parameters
   */
  addAdjustmentLayer: (adjustmentType = 'brightness', params = {}) => {
    const { addNodes } = get();
    const id = `adj_${adjustmentType}_${Date.now()}`;
    const defaultParams = {
      brightness: { brightness: 0, contrast: 0 },
      'hue-saturation': { hue: 0, saturation: 0, lightness: 0 },
      levels: { blackPoint: 0, whitePoint: 255, gamma: 1 },
      curves: { gamma: 1 },
      'color-balance': { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
      invert: {},
      grayscale: {},
      threshold: { level: 128 },
    };
    const newNode = {
      id,
      type: 'adjustment',
      adjustmentType,
      params: { ...(defaultParams[adjustmentType] || {}), ...params },
      name: `${adjustmentType.replace('-', ' ')} Adjustment`,
      visible: true,
      opacity: 1,
      clipToLayerBelow: false, // If true, only affects one layer below (like clipping mask)
    };
    addNodes([newNode]);
    return id;
  },


  appendProjectNodes: (nodes, opts = { withHistory: true }) => {
    set((s) => ({
      nodes: [
        ...s.nodes,
        ...nodes.map((n) => ({
          ...n,
          visible: n.visible ?? true,
          opacity: n.opacity ?? 1,
          rotation: n.rotation ?? 0,
          locked: n.locked ?? false,
          lockTransparency: n.lockTransparency ?? false,
        })),
      ],
      isProjectLoaded: true,
    }));
    if (opts.withHistory) get().pushHistory();
  },
  clear: () => set({ nodes: [], selectedIds: [] }),
  
  createNewProject: (width, height, background = '#ffffff', name = 'New Project') => {
    set({ 
      nodes: [], 
      selectedIds: [],
      page: { width, height, background },
      history: [],
      hPtr: -1,
      isProjectLoaded: true
    });
    // Push initial blank state so undo can return to empty canvas
    get().pushHistory();
  },
  
  // Tools
  activeTool: 'select', // 'select', 'crop', 'text', etc.
  setActiveTool: (tool) => set({ activeTool: tool }),

  // View State (Zoom/Pan) - Lifted from CanvasStage
  view: { scale: 1, x: 0, y: 0 },
  setView: (view) => set((s) => ({ view: { ...s.view, ...view } })),
  setZoom: (scale) => set((s) => ({ view: { ...s.view, scale } })),

  // AI Processing State (to prevent duplicate requests)
  isAIProcessing: false,
  setIsAIProcessing: (isAIProcessing) => set({ isAIProcessing }),
  
  // Active Color (for Eyedropper and color picker)
  activeColor: '#000000',
  recentColors: ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff'], // Default colors
  setActiveColor: (color) => set((state) => ({ 
    activeColor: color,
    recentColors: [color, ...state.recentColors.filter(c => c !== color)].slice(0, 10)
  })),
  
  // Background Color (for tools)
  backgroundColor: '#ffffff',
  setBackgroundColor: (color) => set({ backgroundColor: color }),

  // Brush settings
  brushSize: 20,
  brushHardness: 100,
  brushOpacity: 100,
  setBrushSize: (value) => {
    const next = Number(value);
    set({ brushSize: Math.max(1, Math.min(500, Number.isFinite(next) ? next : 20)) });
  },
  setBrushHardness: (value) => {
    const next = Number(value);
    set({ brushHardness: Math.max(0, Math.min(100, Number.isFinite(next) ? next : 100)) });
  },
  setBrushOpacity: (value) => {
    const next = Number(value);
    set({ brushOpacity: Math.max(1, Math.min(100, Number.isFinite(next) ? next : 100)) });
  },

  // Clone/Healing settings
  cloneAligned: true,
  cloneSampleAllLayers: false,
  setCloneAligned: (val) => set({ cloneAligned: !!val }),
  setCloneSampleAllLayers: (val) => set({ cloneSampleAllLayers: !!val }),
  
    // Gradient tool mode
  gradientMode: 'linear', // 'linear' | 'radial'
  setGradientMode: (mode) => set({ gradientMode: mode }),

  // Move Tool Options
    autoSelect: true,
    setAutoSelect: (val) => set({ autoSelect: val }),
    autoSelectMode: 'layer', // 'layer' or 'group'
    setAutoSelectMode: (mode) => set({ autoSelectMode: mode }),
  
    // Theme (dark/light mode)
  theme: 'dark',
  toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
  setTheme: (theme) => set({ theme }),
  
  // Canvas Background Mode
  canvasBgMode: 'dark', // 'light' | 'dark' | 'grid'
  setCanvasBgMode: (mode) => set({ canvasBgMode: mode }),

  // Magic Wand / Selection Tool Options
  bgRemoveQuality: 'auto', // fast | auto | high
  showTaskbar: true,
  setShowTaskbar: (val) => set({ showTaskbar: val }),
  bgRemovalModel: 'rmbg-1.4',
  setBgRemoveQuality: (quality) => {
    const allowed = ['fast', 'auto', 'high'];
    set({ bgRemoveQuality: allowed.includes(quality) ? quality : 'auto' });
  },
  setBgRemovalModel: (model) => {
    const allowed = [
      'auto', 'rmbg-2.0', 'rmbg-1.4',
      'birefnet', 'birefnet-general', 'birefnet-general-lite', 'birefnet-portrait',
      'birefnet-dis', 'birefnet-cod', 'birefnet-hrsod', 'birefnet-massive',
      'inspyrenet', 'isnet', 'isnet-anime',
      'u2net', 'u2netp', 'u2net-human',
      'silueta', 'sam',
    ];
    set({ bgRemovalModel: allowed.includes(model) ? model : 'auto' });
  },

  // Advanced BG removal settings
  bgRemoveSensitivity: 0.45,
  bgRemoveResolution: 1024,
  bgRemoveRefineRadius: 0,
  bgRemoveMaskBlur: 0,
  bgRemoveMaskContrast: 0,
  bgRemoveMaskFeather: 0,
  bgRemoveMaskOffset: 0,
  bgRemoveRefineForeground: true,
  bgRemoveInvertOutput: false,
  
  setBgRemoveSensitivity: (v) => set({ bgRemoveSensitivity: v }),
  setBgRemoveResolution: (v) => set({ bgRemoveResolution: v }),
  setBgRemoveRefineRadius: (v) => set({ bgRemoveRefineRadius: v }),
  setBgRemoveMaskBlur: (v) => set({ bgRemoveMaskBlur: v }),
  setBgRemoveMaskContrast: (v) => set({ bgRemoveMaskContrast: v }),
  setBgRemoveMaskFeather: (v) => set({ bgRemoveMaskFeather: v }),
  setBgRemoveMaskOffset: (v) => set({ bgRemoveMaskOffset: v }),
  setBgRemoveRefineForeground: (v) => set({ bgRemoveRefineForeground: v }),
  setBgRemoveInvertOutput: (v) => set({ bgRemoveInvertOutput: v }),

  // Manual Cutout Editing
  isManualCutoutEditing: false,
  setIsManualCutoutEditing: (v) => set({ isManualCutoutEditing: v }),
  manualCutoutTool: 'erase', // erase | restore
  setManualCutoutTool: (v) => set({ manualCutoutTool: v }),

  // SAM click prompt points for interactive segmentation
  samPromptPoints: [],
  samActiveLabel: 1, // 1 = include, 0 = exclude
  setSamPromptPoints: (points) => set({ samPromptPoints: points }),
  addSamPromptPoint: (point) => set((s) => ({ samPromptPoints: [...s.samPromptPoints, point] })),
  clearSamPromptPoints: () => set({ samPromptPoints: [] }),
  setSamActiveLabel: (label) => set({ samActiveLabel: label }),

  // GroundingDINO text prompt
  groundingTextPrompt: 'person',
  groundingTextThreshold: 0.25,
  groundingBoxThreshold: 0.35,
  setGroundingTextPrompt: (text) => set({ groundingTextPrompt: text }),
  setGroundingTextThreshold: (v) => set({ groundingTextThreshold: v }),
  setGroundingBoxThreshold: (v) => set({ groundingBoxThreshold: v }),

  // Selection processing mode (Cloud Pro is the production path; Browser Lite is kept out of the UI.)
  selectionProcessingMode: 'cloud',
  setSelectionProcessingMode: (mode) => {
    const normalized = mode === 'local' ? 'local' : 'cloud';
    set({ selectionProcessingMode: normalized });
  },

  // AI Background Removal Action
  removeBackground: (id = null) => {
    const s = get();
    const targetId = id || s.selectedIds[0];
    if (!targetId) return;
    const node = s.nodes.find(n => n.id === targetId);
    if (!node || node.type !== 'image') return;
    
    s.runSelectionCommand('remove-background', { 
      layerId: targetId,
      model: s.bgRemovalModel,
      quality: s.bgRemoveQuality,
      sensitivity: s.bgRemoveSensitivity,
      resolution: s.bgRemoveResolution,
      refineRadius: s.bgRemoveRefineRadius,
      maskBlur: s.bgRemoveMaskBlur,
      maskContrast: s.bgRemoveMaskContrast,
      maskFeather: s.bgRemoveMaskFeather,
      maskOffset: s.bgRemoveMaskOffset,
      refineForeground: s.bgRemoveRefineForeground,
      invertOutput: s.bgRemoveInvertOutput
    });
  },
  selectionCommandType: null,
  selectionCommandPayload: null,
  selectionCommandNonce: 0,
  runSelectionCommand: async (type, payload = null) => {
    const state = get();
    
    // For heavy selection commands in cloud mode
    const isBackendCommand = ['select-subject', 'select-people', 'select-product', 'remove-background'].includes(type);
    const isBackendMode = state.selectionProcessingMode === 'cloud';
    
    if (isBackendCommand && isBackendMode) {
      logger.info(`[Backend] Attempting ${type} with ${state.selectionProcessingMode} mode`);
      // CanvasStage handles backend availability and fallback paths.
      set((s) => ({
        selectionCommandType: type,
        selectionCommandPayload: { ...payload, useBackend: true },
        selectionCommandNonce: s.selectionCommandNonce + 1,
      }));
      return;
    }
    
    // Standard state update for CanvasStage to handle (browser mode or fallback)
    set((s) => ({
      selectionCommandType: type,
      selectionCommandPayload: payload,
      selectionCommandNonce: s.selectionCommandNonce + 1,
    }));
  },
  
  // Current Selection (for Marquee, Lasso, etc.)
  selectionMask: null, // Uint8ClampedArray or Uint8Array of width*height
  selectionLayerId: null,
  selectionMode: 'new', // 'new', 'add', 'subtract', 'intersect'
  selectionHardEdge: true,
  selectionEdgeDecontam: false,
  objectSelectionPreset: 'auto', // 'auto', 'portrait', 'product'
  objectDetectionTolerance: 32,

  setSelectionMask: (mask) => set({ selectionMask: mask }),
  setSelectionLayerId: (id) => set({ selectionLayerId: id }),
  setSelectionMode: (mode) => set({ selectionMode: mode }),
  setObjectSelectionPreset: (preset) => set({ objectSelectionPreset: preset }),
  setObjectDetectionTolerance: (val) => set({ objectDetectionTolerance: val }),
  setSelectionHardEdge: (val) => set({ selectionHardEdge: !!val }),
  setSelectionEdgeDecontam: (val) => set({ selectionEdgeDecontam: !!val }),

  clearSelection: () => set({ 
    selectionMask: null, 
    selectionLayerId: null,
    selectionCommandType: null,
    selectionCommandPayload: null
  }),

  // Grid & Snap State
  gridEnabled: false,
  snapEnabled: false,
  gridSize: 20,
  gridStyle: 'lines', // 'lines' | 'dots'
  gridColor: '#00a1ff',
  gridInFront: false,
  toggleGrid: () => set(state => ({ gridEnabled: !state.gridEnabled })),
  toggleSnap: () => set(state => ({ snapEnabled: !state.snapEnabled })),
  setGridSize: (size) => set({ gridSize: size }),
  setGridStyle: (style) => set({ gridStyle: style === 'dots' ? 'dots' : 'lines' }),
  setGridColor: (color) => set({ gridColor: color }),
  setGridInFront: (enabled) => set({ gridInFront: !!enabled }),

  // ---- Rulers & Guides ----
  rulersEnabled: false,
  rulerMode: 'artboard', // 'artboard' | 'global'
  rulerUnit: 'px', // px | pt | mm | cm | in
  rulerOrigin: { x: 0, y: 0 },
  guidesEnabled: true,
  guidesLocked: false,
  smartGuidesEnabled: true,
  guides: [], // { id, orientation: 'h'|'v', pos: number, selected: boolean }

  toggleRulers: () => set((s) => ({ rulersEnabled: !s.rulersEnabled })),
  setRulerMode: (mode) => set({ rulerMode: mode === 'global' ? 'global' : 'artboard' }),
  setRulerUnit: (unit) => {
    const allowed = ['px', 'pt', 'mm', 'cm', 'in'];
    set({ rulerUnit: allowed.includes(unit) ? unit : 'px' });
  },
  setRulerOrigin: (x, y) => set({
    rulerOrigin: {
      x: Number.isFinite(x) ? x : 0,
      y: Number.isFinite(y) ? y : 0,
    },
  }),
  resetRulerOrigin: () => set({ rulerOrigin: { x: 0, y: 0 } }),
  toggleGuides: () => set((s) => ({ guidesEnabled: !s.guidesEnabled })),
  toggleGuidesLock: () => set((s) => ({ guidesLocked: !s.guidesLocked })),
  toggleSmartGuides: () => set((s) => ({ smartGuidesEnabled: !s.smartGuidesEnabled })),
  
  addGuide: (guide) => set((s) => ({ guides: [...s.guides, guide] })),
  
  updateGuide: (id, patch) => set((s) => ({
      guides: s.guides.map(g => g.id === id ? { ...g, ...patch } : g)
  })),
  
  removeGuide: (id) => set((s) => ({
      guides: s.guides.filter(g => g.id !== id)
  })),

  clearGuides: () => set({ guides: [] }),

  setSelected: (idOrIds) => {
    // Handle single id, array of ids, null, or undefined
    if (idOrIds === null || idOrIds === undefined) {
      set({ selectedIds: [] }); // Clear selection
    } else if (Array.isArray(idOrIds)) {
      set({ selectedIds: idOrIds }); // Multiple selection
    } else {
      set({ selectedIds: [idOrIds] }); // Single selection
    }
  },
  
  toggleSelection: (id, isShiftKey) => {
    set((s) => {
      if (isShiftKey) {
        // Multi-select: toggle in array
        const alreadySelected = s.selectedIds.includes(id);
        return {
          selectedIds: alreadySelected
            ? s.selectedIds.filter(sid => sid !== id)
            : [...s.selectedIds, id]
        };
      } else {
        // Single select
        return { selectedIds: [id] };
      }
    });
  },

  updateNode: (id, patch, opts = {}) => {
    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.id !== id) return n;
        const nextNode = { ...n, ...patch };
        const patchKeys = Object.keys(patch || {});
        const shouldPropagateTextStyles =
          n.type === "text" &&
          !n._isEditing &&
          !Object.prototype.hasOwnProperty.call(patch || {}, "richRuns") &&
          Array.isArray(n.richRuns) &&
          n.richRuns.length > 0 &&
          patchKeys.some((key) => TEXT_INLINE_STYLE_KEYS.has(key));

        if (shouldPropagateTextStyles) {
          nextNode.richRuns = n.richRuns.map((run) => ({ ...run, ...patch }));
        }

        return nextNode;
      }),
    }));
    if (opts.withHistory) get().pushHistory();
  },

  updateNodes: (ids, patch, opts = {}) => {
    set((s) => ({
      nodes: s.nodes.map((n) => (ids.includes(n.id) ? { ...n, ...patch } : n)),
    }));
    if (opts.withHistory) get().pushHistory();
  },

  toggleLockTransparency: (idsOrId) => {
    const ids = Array.isArray(idsOrId)
      ? idsOrId
      : idsOrId
        ? [idsOrId]
        : get().selectedIds;
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    const { nodes } = get();
    const targetNodes = nodes.filter((n) => idSet.has(n.id));
    if (targetNodes.length === 0) return;
    const shouldEnable = !targetNodes.every((n) => !!n.lockTransparency);
    set((s) => ({
      nodes: s.nodes.map((n) =>
        idSet.has(n.id) ? { ...n, lockTransparency: shouldEnable } : n
      ),
    }));
    get().pushHistory();
  },

  updateMultipleNodes: (updatesMap, opts = {}) => {
    // updatesMap: { id: patch }
    set((s) => ({
      nodes: s.nodes.map((n) => 
        updatesMap[n.id] ? { ...n, ...updatesMap[n.id] } : n
      ),
    }));
    if (opts.withHistory) get().pushHistory();
  },

  removeNode: (id, opts = {}) => get().removeNodes([id], opts),

  removeNodes: (ids, opts = {}) => {
    set((s) => {
      const idsToRemoveList = new Set();
      const collect = (nodeId) => {
        idsToRemoveList.add(nodeId);
        s.nodes
          .filter((n) => n.parentId === nodeId)
          .forEach((child) => collect(child.id));
      };
      ids.forEach(id => collect(id));

      return {
        nodes: s.nodes.filter((n) => !idsToRemoveList.has(n.id)),
        selectedIds: s.selectedIds.filter((sid) => !idsToRemoveList.has(sid)),
      };
    });
    if (opts.withHistory !== false) get().pushHistory();
  },

  // Set blend mode for a layer
  setBlendMode: (id, blendMode) => {
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, blendMode } : n)),
    }));
    get().pushHistory();
  },

  // Duplicate layer
  duplicateLayer: (id) => {
    const { nodes } = get();
    const source = nodes.find((n) => n.id === id);
    if (!source) return;

    const idMap = new Map();
    const nextId = (oldId) => {
      if (!idMap.has(oldId)) idMap.set(oldId, nanoid());
      return idMap.get(oldId);
    };

    const cloneSubtree = (node, parentId) => {
      const cloned = structuredClone(node);
      const oldId = cloned.id;
      cloned.id = nextId(oldId);
      cloned.parentId = parentId;
      cloned.name = `${node.name || node.type} copy`;
      if (!parentId) {
        cloned.x = (node.x || 0) + 10;
        cloned.y = (node.y || 0) + 10;
      }
      const children = nodes.filter((n) => n.parentId === oldId);
      if (cloned.type === "group") {
        cloned.children = children.map((child) => nextId(child.id));
      }
      return [cloned, ...children.flatMap((child) => cloneSubtree(child, cloned.id))];
    };

    const duplicated = cloneSubtree(source, source.parentId);
    const rootCopy = duplicated.find((n) => n.parentId === source.parentId);
    set((s) => ({
      nodes: [...s.nodes, ...duplicated],
      selectedIds: rootCopy ? [rootCopy.id] : [],
    }));
    get().pushHistory();
  },

  // ---- minimal history (safe) ----
  history: [],
  hPtr: -1,
  pushHistory: () => {
    const { page, nodes, history, hPtr } = get();
    
    // Memory-efficient snapshot: 
    // Shallow clone the array and objects, but preserve string references (src strings are immutable)
    const snap = {
      page: { ...page }, // Shallow copy page
      nodes: nodes.map(n => ({ ...n })) // Shallow copy each node
    };
    
    const cut = history.slice(0, hPtr + 1);
    cut.push(snap);
    const next = cut.slice(-100); // Increased to 100 steps now that it's efficient
    set({ history: next, hPtr: next.length - 1 });
  },
  undo: () => {
    const { history, hPtr } = get();
    if (hPtr <= 0) return;
    const prev = history[hPtr - 1];
    set({ page: prev.page, nodes: prev.nodes, hPtr: hPtr - 1, selectedIds: [] });
  },
  redo: () => {
    const { history, hPtr } = get();
    if (hPtr >= history.length - 1) return;
    const next = history[hPtr + 1];
    set({ page: next.page, nodes: next.nodes, hPtr: hPtr + 1, selectedIds: [] });
  },

  // ---- Layer Grouping ----
  createGroup: (nodeIds) => {
    const { nodes } = get();
    if (!nodeIds || nodeIds.length === 0) return null;

    const nodesById = new Map(nodes.map((n) => [n.id, n]));
    const selectedSet = new Set(nodeIds);
    const getAbsolutePos = (node) => {
      let x = node?.x || 0;
      let y = node?.y || 0;
      let curr = node;
      while (curr?.parentId) {
        const p = nodesById.get(curr.parentId);
        if (!p) break;
        x += p.x || 0;
        y += p.y || 0;
        curr = p;
      }
      return { x, y };
    };

    // Ignore selected descendants if their ancestor is also selected.
    const effectiveIds = nodeIds.filter((id) => {
      let curr = nodesById.get(id);
      while (curr?.parentId) {
        if (selectedSet.has(curr.parentId)) return false;
        curr = nodesById.get(curr.parentId);
      }
      return true;
    });

    const nodesToGroup = effectiveIds.map((id) => nodesById.get(id)).filter(Boolean);
    if (nodesToGroup.length === 0) return null;

    const parentId = nodesToGroup[0].parentId;
    if (!nodesToGroup.every((n) => n.parentId === parentId)) {
      console.warn("Cannot group layers from different parents.");
      return null;
    }

    const absPositions = new Map(
      nodesToGroup.map((n) => [n.id, getAbsolutePos(n)]),
    );
    const xs = nodesToGroup.map((n) => absPositions.get(n.id).x);
    const ys = nodesToGroup.map((n) => absPositions.get(n.id).y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);

    const parentNode = parentId ? nodesById.get(parentId) : null;
    const parentAbs = parentNode ? getAbsolutePos(parentNode) : { x: 0, y: 0 };

    const groupId = nanoid();
    const groupNode = {
      id: groupId,
      type: "group",
      name: "Group",
      x: minX - parentAbs.x,
      y: minY - parentAbs.y,
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
      parentId,
      children: nodesToGroup.map((n) => n.id),
      expanded: true,
    };

    const updatedNodes = nodes.map((n) => {
      if (nodesToGroup.some((gn) => gn.id === n.id)) {
        const abs = absPositions.get(n.id);
        return {
          ...n,
          parentId: groupId,
          x: abs.x - minX,
          y: abs.y - minY,
        };
      }
      if (parentId && n.id === parentId && n.type === "group") {
        const kept = (n.children || []).filter((childId) => !effectiveIds.includes(childId));
        return { ...n, children: [...kept, groupId] };
      }
      return n;
    });

    set({ nodes: [...updatedNodes, groupNode], selectedIds: [groupId] });
    get().pushHistory();
    return groupId;
  },

  ungroupLayers: (groupId) => {
    const { nodes } = get();
    const group = nodes.find((n) => n.id === groupId && n.type === "group");
    if (!group) return;

    const nodesById = new Map(nodes.map((n) => [n.id, n]));
    const getAbsolutePos = (node) => {
      let x = node?.x || 0;
      let y = node?.y || 0;
      let curr = node;
      while (curr?.parentId) {
        const p = nodesById.get(curr.parentId);
        if (!p) break;
        x += p.x || 0;
        y += p.y || 0;
        curr = p;
      }
      return { x, y };
    };

    const groupAbs = getAbsolutePos(group);
    const parentGroup = group.parentId
      ? nodes.find((n) => n.id === group.parentId && n.type === "group")
      : null;
    const parentAbs = parentGroup ? getAbsolutePos(parentGroup) : { x: 0, y: 0 };

    const childIds = nodes.filter((n) => n.parentId === groupId).map((n) => n.id);
    const updatedNodes = nodes
      .filter((n) => n.id !== groupId)
      .map((n) => {
        if (n.parentId === groupId) {
          const absX = (n.x || 0) + groupAbs.x;
          const absY = (n.y || 0) + groupAbs.y;
          return {
            ...n,
            parentId: group.parentId,
            x: absX - parentAbs.x,
            y: absY - parentAbs.y,
          };
        }
        if (parentGroup && n.id === parentGroup.id) {
          const baseChildren = (n.children || []).filter((id) => id !== groupId);
          return { ...n, children: [...baseChildren, ...childIds] };
        }
        return n;
      });

    set({ nodes: updatedNodes, selectedIds: childIds });
    get().pushHistory();
  },

  moveToGroup: (nodeId, groupId) => {
    const { nodes } = get();
    const group = nodes.find(n => n.id === groupId && n.type === "group");
    if (!group) return;

    const nodeToMove = nodes.find(n => n.id === nodeId);
    if (!nodeToMove) return;

    // Get positions, default to 0 if undefined
    const nodeX = nodeToMove.x ?? 0;
    const nodeY = nodeToMove.y ?? 0;
    const groupX = group.x ?? 0;
    const groupY = group.y ?? 0;

    const updatedNodes = nodes.map(n => {
      if (n.id === nodeId) {
        // Convert to relative position within the group
        return { 
          ...n, 
          parentId: groupId,
          x: nodeX - groupX,
          y: nodeY - groupY,
        };
      }
      if (n.id === groupId) {
        return { ...n, children: [...(n.children || []), nodeId] };
      }
      return n;
    });

    set({ nodes: updatedNodes });
    get().pushHistory();
  },

  removeFromGroup: (nodeId) => {
    const { nodes } = get();
    const node = nodes.find(n => n.id === nodeId);
    if (!node || !node.parentId) return;

    const parentGroup = nodes.find(n => n.id === node.parentId && n.type === "group");
    if (!parentGroup) return;

    const updatedNodes = nodes.map(n => {
      if (n.id === nodeId) {
        const { parentId, ...rest } = n;
        // Convert relative position back to absolute
        return {
          ...rest,
          x: (rest.x || 0) + (parentGroup.x || 0),
          y: (rest.y || 0) + (parentGroup.y || 0),
        };
      }
      if (n.id === node.parentId && n.type === "group") {
        return { ...n, children: (n.children || []).filter(id => id !== nodeId) };
      }
      return n;
    });

    set({ nodes: updatedNodes });
    get().pushHistory();
  },

  toggleGroupExpanded: (groupId) => {
    set((s) => ({
      nodes: s.nodes.map((n) => 
        n.id === groupId && n.type === "group" 
          ? { ...n, expanded: !n.expanded } 
          : n
      ),
    }));
  },

  // ---- Clipping Masks ----
  createClippingMask: (layerId) => {
    const { nodes } = get();
    const layer = nodes.find((n) => n.id === layerId);
    if (!layer) return;
    if (layer.clippingMask) return;

    const siblings = nodes.filter((n) => n.parentId === layer.parentId);
    const idx = siblings.findIndex((n) => n.id === layerId);
    if (idx <= 0) {
      console.warn("Cannot create clipping mask: no sibling below");
      return;
    }

    const baseLayer = siblings[idx - 1];
    if (!baseLayer || baseLayer.clippingMask) {
      console.warn("Cannot clip to clipped/invalid base layer");
      return;
    }

    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === layerId ? { ...n, clippingMask: true } : n,
      ),
    }));
    get().pushHistory();
  },

  releaseClippingMask: (layerId) => {
    const { nodes } = get();
    const layer = nodes.find((n) => n.id === layerId);
    if (!layer) return;

    const siblings = nodes.filter((n) => n.parentId === layer.parentId);
    const startIdx = siblings.findIndex((n) => n.id === layerId);
    if (startIdx === -1) return;

    const idsToRelease = new Set();
    for (let i = startIdx; i < siblings.length; i += 1) {
      if (siblings[i].clippingMask) {
        idsToRelease.add(siblings[i].id);
      } else if (i > startIdx) {
        break;
      }
    }

    if (idsToRelease.size === 0) return;
    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (!idsToRelease.has(n.id)) return n;
        const { clippingMask, ...rest } = n;
        return rest;
      }),
    }));
    get().pushHistory();
  },

  toggleClippingMask: (layerId) => {
    const { nodes } = get();
    const layer = nodes.find(n => n.id === layerId);
    
    if (!layer) return;

    if (layer.clippingMask) {
      get().releaseClippingMask(layerId);
    } else {
      get().createClippingMask(layerId);
    }
  },

  // ---- Copy/Paste/Duplicate ----
  copy: () => {
    const { nodes, selectedIds } = get();
    const selected = nodes.filter(n => selectedIds.includes(n.id));
    set({ clipboard: structuredClone(selected) });
  },

  cut: () => {
    const { nodes, selectedIds } = get();
    if (!selectedIds || selectedIds.length === 0) return;
    const selectedSet = new Set(selectedIds);
    const selected = nodes.filter((n) => selectedSet.has(n.id));
    set({ clipboard: structuredClone(selected) });
    set((s) => ({
      nodes: s.nodes.filter((n) => !selectedSet.has(n.id)),
      selectedIds: [],
    }));
    get().pushHistory();
  },

  paste: () => {
    const { clipboard } = get();
    if (!clipboard || clipboard.length === 0) return;
    
    const idMap = new Map();
    const newNodes = clipboard.map(n => {
      const newId = nanoid();
      idMap.set(n.id, newId);
      return {
        ...n,
        id: newId,
        x: (n.x || 0) + 20,
        y: (n.y || 0) + 20,
        parentId: null,
        name: n.name ? `${n.name} copy` : n.name,
      };
    });
    get().addNodes(newNodes, { withHistory: false });
    set({ selectedIds: newNodes.map(n => n.id) });
    get().pushHistory();
  },

  pasteInPlace: () => {
    const { clipboard } = get();
    if (!clipboard || clipboard.length === 0) return;

    const newNodes = clipboard.map((n) => ({
      ...n,
      id: nanoid(),
      parentId: undefined,
    }));
    get().addNodes(newNodes);
    set({ selectedIds: newNodes.map((n) => n.id) });
    get().pushHistory();
  },

  duplicate: () => {
    get().copy();
    get().paste();
  },

  toggleSoloVisibility: (id) => {
    const { nodes } = get();
    const target = nodes.find((n) => n.id === id);
    if (!target) return;

    const currentlyVisible = nodes.filter((n) => n.visible !== false);
    const isSolo = currentlyVisible.length === 1 && currentlyVisible[0].id === id;

    const nextNodes = nodes.map((n) => {
      if (isSolo) return { ...n, visible: true };
      return { ...n, visible: n.id === id };
    });

    set({ nodes: nextNodes });
    get().pushHistory();
  },

  selectAll: () => {
    const { nodes } = get();
    const allIds = nodes.filter(n => !n.parentId).map(n => n.id);
    set({ selectedIds: allIds });
  },

  // ---- Layer Ordering (Z-Index) ----
  bringToFront: (id, opts = {}) => {
    set((s) => {
      const node = s.nodes.find(n => n.id === id);
      if (!node) return s;
      const others = s.nodes.filter(n => n.id !== id);
      return { nodes: [...others, node] };
    });
    if (opts.withHistory !== false) get().pushHistory();
  },

  sendToBack: (id, opts = {}) => {
    set((s) => {
      const node = s.nodes.find(n => n.id === id);
      if (!node) return s;
      const others = s.nodes.filter(n => n.id !== id);
      return { nodes: [node, ...others] };
    });
    if (opts.withHistory !== false) get().pushHistory();
  },

  bringForward: (id, opts = {}) => {
    set((s) => {
      const idx = s.nodes.findIndex(n => n.id === id);
      if (idx === -1 || idx === s.nodes.length - 1) return s;
      const nodes = [...s.nodes];
      [nodes[idx], nodes[idx + 1]] = [nodes[idx + 1], nodes[idx]];
      return { nodes };
    });
    if (opts.withHistory !== false) get().pushHistory();
  },

  sendBackward: (id, opts = {}) => {
    set((s) => {
      const idx = s.nodes.findIndex(n => n.id === id);
      if (idx === -1 || idx === 0) return s;
      const nodes = [...s.nodes];
      [nodes[idx], nodes[idx - 1]] = [nodes[idx - 1], nodes[idx]];
      return { nodes };
    });
    if (opts.withHistory !== false) get().pushHistory();
  },

  // Reorder nodes for drag-and-drop
  reorderNodes: (fromIndex, toIndex) => {
    set((s) => {
      const nodes = [...s.nodes];
      const [removed] = nodes.splice(fromIndex, 1);
      nodes.splice(toIndex, 0, removed);
      return { nodes };
    });
    get().pushHistory();
  },

  // ---- Alignment Tools ----
  
  // Helper to compute accurate bounds for all shape types
  getNodeBounds: (n) => {
    const x = n.x || 0;
    const y = n.y || 0;
    
    // Handle different shape types
    switch (n.type) {
      case 'circle': {
        const r = n.radius || n.r || 0;
        return { x: x - r, y: y - r, w: r * 2, h: r * 2, right: x + r, bottom: y + r };
      }
      case 'star':
      case 'polygon': {
        const r = n.outerRadius || n.radius || 50;
        return { x: x - r, y: y - r, w: r * 2, h: r * 2, right: x + r, bottom: y + r };
      }
      case 'line':
      case 'arrow': {
        const pts = n.points || [];
        if (pts.length >= 4) {
          const xs = [];
          const ys = [];
          // Points are RELATIVE to the line's x/y position
          for (let i = 0; i < pts.length; i += 2) {
            xs.push(pts[i] + x); // Add node x offset
            ys.push(pts[i + 1] + y); // Add node y offset
          }
          const minPx = Math.min(...xs);
          const maxPx = Math.max(...xs);
          const minPy = Math.min(...ys);
          const maxPy = Math.max(...ys);
          return { x: minPx, y: minPy, w: maxPx - minPx, h: maxPy - minPy, right: maxPx, bottom: maxPy };
        }
        return { x, y, w: 0, h: 0, right: x, bottom: y };
      }
      case 'path': {
        const pts = n.points || [];
        if (pts.length > 0) {
          const xs = pts.map(p => (p.x || 0) + x);
          const ys = pts.map(p => (p.y || 0) + y);
          const minPx = Math.min(...xs);
          const maxPx = Math.max(...xs);
          const minPy = Math.min(...ys);
          const maxPy = Math.max(...ys);
          return { x: minPx, y: minPy, w: maxPx - minPx, h: maxPy - minPy, right: maxPx, bottom: maxPy };
        }
        return { x, y, w: n.w || 0, h: n.h || 0, right: x + (n.w || 0), bottom: y + (n.h || 0) };
      }
      default: {
        const w = n.w || n.width || 0;
        const h = n.h || n.height || 0;
        return { x, y, w, h, right: x + w, bottom: y + h };
      }
    }
  },

  alignNodes: (alignment, alignToPage = false) => {
    const { nodes, selectedIds, page, getNodeBounds } = get();
    if (selectedIds.length < 1) return;

    const selectedNodes = nodes.filter(n => selectedIds.includes(n.id));
    if (selectedNodes.length === 0) return;

    const bounds = selectedNodes.map(n => ({ ...getNodeBounds(n), id: n.id }));
    const minX = Math.min(...bounds.map(b => b.x));
    const maxX = Math.max(...bounds.map(b => b.right));
    const minY = Math.min(...bounds.map(b => b.y));
    const maxY = Math.max(...bounds.map(b => b.bottom));

    // Use page bounds if explicitly requested, otherwise use selection bounds
    const refBounds = alignToPage 
      ? { x: 0, y: 0, w: page.width, h: page.height, right: page.width, bottom: page.height }
      : { x: minX, y: minY, w: maxX - minX, h: maxY - minY, right: maxX, bottom: maxY };

    const centerX = refBounds.x + refBounds.w / 2;
    const centerY = refBounds.y + refBounds.h / 2;

    // Pre-compute bounds for each selected node with id mapping
    const boundsById = {};
    bounds.forEach(b => { boundsById[b.id] = b; });

    set((s) => ({
      nodes: s.nodes.map(n => {
        if (!selectedIds.includes(n.id)) return n;
        const b = boundsById[n.id];
        if (!b) return n;
        
        // Calculate offset between node's x,y and its bounding box
        const offsetX = (n.x || 0) - b.x;
        const offsetY = (n.y || 0) - b.y;
        
        let targetX = b.x;
        let targetY = b.y;

        switch (alignment) {
          case 'left':
            targetX = refBounds.x;
            break;
          case 'center-h':
            targetX = centerX - b.w / 2;
            break;
          case 'right':
            targetX = refBounds.right - b.w;
            break;
          case 'top':
            targetY = refBounds.y;
            break;
          case 'center-v':
            targetY = centerY - b.h / 2;
            break;
          case 'bottom':
            targetY = refBounds.bottom - b.h;
            break;
        }
        
        // Apply offset back to get actual node x,y position
        return { ...n, x: targetX + offsetX, y: targetY + offsetY };
      })
    }));
    get().pushHistory();
  },

  distributeNodes: (direction) => {
    const { nodes, selectedIds, getNodeBounds } = get();
    if (selectedIds.length < 3) return; // Need 3+ to distribute

    const selectedNodes = nodes.filter(n => selectedIds.includes(n.id));
    if (selectedNodes.length < 3) return;

    const boundsMap = {};
    selectedNodes.forEach(n => {
      const b = getNodeBounds(n);
      boundsMap[n.id] = { 
        ...b, 
        id: n.id, 
        centerX: b.x + b.w / 2, 
        centerY: b.y + b.h / 2,
        offsetX: (n.x || 0) - b.x,
        offsetY: (n.y || 0) - b.y
      };
    });

    if (direction === 'horizontal') {
      // Sort by centerX
      const sorted = [...selectedNodes].sort((a, b) => boundsMap[a.id].centerX - boundsMap[b.id].centerX);
      const first = boundsMap[sorted[0].id];
      const last = boundsMap[sorted[sorted.length - 1].id];
      const totalSpan = last.centerX - first.centerX;
      const gap = totalSpan / (sorted.length - 1);

      set((s) => ({
        nodes: s.nodes.map(n => {
          const idx = sorted.findIndex(sn => sn.id === n.id);
          if (idx === -1) return n;
          const b = boundsMap[n.id];
          const newCenterX = first.centerX + gap * idx;
          const newBoundsX = newCenterX - b.w / 2;
          return { ...n, x: newBoundsX + b.offsetX };
        })
      }));
    } else {
      // Sort by centerY
      const sorted = [...selectedNodes].sort((a, b) => boundsMap[a.id].centerY - boundsMap[b.id].centerY);
      const first = boundsMap[sorted[0].id];
      const last = boundsMap[sorted[sorted.length - 1].id];
      const totalSpan = last.centerY - first.centerY;
      const gap = totalSpan / (sorted.length - 1);

      set((s) => ({
        nodes: s.nodes.map(n => {
          const idx = sorted.findIndex(sn => sn.id === n.id);
          if (idx === -1) return n;
          const b = boundsMap[n.id];
          const newCenterY = first.centerY + gap * idx;
          const newBoundsY = newCenterY - b.h / 2;
          return { ...n, y: newBoundsY + b.offsetY };
        })
      }));
    }
    get().pushHistory();
  },

  // ---- Save/Load Project ----
  saveProject: () => {
    const { page, nodes, guides, gridEnabled, snapEnabled, gridSize } = get();
    const projectData = {
      version: '1.0',
      timestamp: Date.now(),
      page,
      nodes: structuredClone(nodes),
      guides,
      settings: { gridEnabled, snapEnabled, gridSize }
    };
    return projectData;
  },

  loadProject: (projectData) => {
    if (!projectData || !projectData.page) return false;
    set({
      page: projectData.page,
      nodes: projectData.nodes || [],
      guides: projectData.guides || [],
      selectedIds: [],
      history: [],
      hPtr: -1,
      gridEnabled: projectData.settings?.gridEnabled ?? false,
      snapEnabled: projectData.settings?.snapEnabled ?? false,
      gridSize: projectData.settings?.gridSize ?? 20,
    });
    get().pushHistory();
    return true;
  },

  exportProjectToFile: () => {
    const projectData = get().saveProject();
    const blob = new Blob([JSON.stringify(projectData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  importProjectFromFile: (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          const success = get().loadProject(data);
          resolve(success);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsText(file);
    });
  },

  // ---- Auto-save to IndexedDB (previously localStorage) ----
  autoSave: async () => {
    const projectData = get().saveProject();
    const now = Date.now().toString();
    try {
      // Primary storage in IndexedDB (much larger capacity)
      await db.set(STORAGE_KEYS.AUTOSAVE_PROJECT, projectData);
      await db.set(STORAGE_KEYS.AUTOSAVE_TIME, now);
      
      // Keep a small heartbeat in localStorage for quick detection
      localStorage.setItem(STORAGE_KEYS.AUTOSAVE_TIME, now);
      
      return true;
    } catch (e) {
      logger.error('Auto-save failed:', e);
      // Check if it's a quota error (though less likely in IndexedDB)
      if (e.name === 'QuotaExceededError') {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('storage-quota-exceeded'));
        }
      }
      return false;
    }
  },

  loadAutoSave: async () => {
    try {
      // Try IndexedDB first
      let data = await db.get(STORAGE_KEYS.AUTOSAVE_PROJECT);
      
      // Fallback to localStorage if IndexedDB is empty (migration)
      if (!data) {
        const saved = localStorage.getItem(STORAGE_KEYS.AUTOSAVE_PROJECT);
        if (saved) {
          data = JSON.parse(saved);
          // Migrate to IndexedDB for next time
          await db.set(STORAGE_KEYS.AUTOSAVE_PROJECT, data);
          await db.set(STORAGE_KEYS.AUTOSAVE_TIME, localStorage.getItem(STORAGE_KEYS.AUTOSAVE_TIME) || Date.now().toString());
        }
      }

      if (data) {
        return get().loadProject(data);
      }
    } catch (e) {
      logger.error('Load auto-save failed:', e);
    }
    return false;
  },

  clearAutoSave: async () => {
    await db.remove(STORAGE_KEYS.AUTOSAVE_PROJECT);
    await db.remove(STORAGE_KEYS.AUTOSAVE_TIME);
    localStorage.removeItem(STORAGE_KEYS.AUTOSAVE_PROJECT);
    localStorage.removeItem(STORAGE_KEYS.AUTOSAVE_TIME);
  },

  // ---- Flip Transform ----
  flipHorizontal: (id) => {
    const node = get().nodes.find(n => n.id === id);
    if (!node) return;
    set((s) => ({
      nodes: s.nodes.map(n => n.id === id ? { ...n, scaleX: (n.scaleX || 1) * -1 } : n)
    }));
    get().pushHistory();
  },

  flipVertical: (id) => {
    const node = get().nodes.find(n => n.id === id);
    if (!node) return;
    set((s) => ({
      nodes: s.nodes.map(n => n.id === id ? { ...n, scaleY: (n.scaleY || 1) * -1 } : n)
    }));
    get().pushHistory();
  },

  // ---- Smart Snap Settings ----
  smartSnapEnabled: true,
  snapThreshold: 5,
  toggleSmartSnap: () => set((s) => ({ smartSnapEnabled: !s.smartSnapEnabled })),
  setSnapThreshold: (v) => set({ snapThreshold: v }),

  // util
  uid: nanoid,

  // ---- Layer Mask System ----
  // maskMode: which layer's mask is currently being painted
  activeMaskLayerId: null,
  setActiveMaskLayerId: (id) => set({ activeMaskLayerId: id }),

  // Add a layer mask to a node (white = fully visible by default)
  addLayerMask: (layerId, initialMaskSrc = null) => {
    const { nodes } = get();
    const node = nodes.find(n => n.id === layerId);
    if (!node) return;
    // If mask already exists, do nothing
    if (node.layerMask) return;

    // Create a white (fully visible) mask canvas if no initial mask provided
    let maskSrc = initialMaskSrc;
    if (!maskSrc) {
      const w = Math.max(1, Math.round(node.w || node.width || 100));
      const h = Math.max(1, Math.round(node.h || node.height || 100));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      maskSrc = c.toDataURL('image/png');
    }

    set(s => ({
      nodes: s.nodes.map(n => n.id === layerId ? {
        ...n,
        layerMask: { src: maskSrc, enabled: true, updatedAt: Date.now() },
      } : n)
    }));
    get().pushHistory();
  },

  // Add layer mask from existing alpha/binary mask (Uint8Array)
  addLayerMaskFromAlpha: (layerId, maskArray, width, height, compositedSrc = null, previewAssets = null) => {
    if (!maskArray || !width || !height) return;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    const imgData = ctx.createImageData(width, height);
    for (let i = 0; i < maskArray.length; i++) {
      const v = maskArray[i];
      imgData.data[i * 4] = v;
      imgData.data[i * 4 + 1] = v;
      imgData.data[i * 4 + 2] = v;
      imgData.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    const maskSrc = c.toDataURL('image/png');
    set(s => ({
      nodes: s.nodes.map(n => n.id === layerId ? {
        ...n,
        layerMask: {
          ...(n.layerMask || {}),
          src: maskSrc,
          compositedSrc: compositedSrc || undefined,
          maskPreviewSrc: previewAssets?.maskSrc || maskSrc,
          overlaySrc: previewAssets?.overlaySrc || undefined,
          edgeSrc: previewAssets?.edgeSrc || undefined,
          enabled: true,
          updatedAt: Date.now(),
        },
      } : n)
    }));
  },

  // Remove/delete layer mask
  removeLayerMask: (layerId) => {
    set(s => ({
      nodes: s.nodes.map(n => n.id === layerId ? { ...n, layerMask: undefined } : n)
    }));
    get().pushHistory();
  },

  // Apply mask (flatten mask into image alpha permanently)
  applyLayerMask: (layerId) => {
    const { nodes } = get();
    const node = nodes.find(n => n.id === layerId);
    if (!node || !node.layerMask) return;
    // Flatten: apply mask to image src
    const img = new Image();
    const maskImg = new Image();
    img.crossOrigin = 'anonymous';
    maskImg.crossOrigin = 'anonymous';
    img.onload = () => {
      maskImg.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        // Apply mask as alpha
        const maskC = document.createElement('canvas');
        maskC.width = img.width;
        maskC.height = img.height;
        const maskCtx = maskC.getContext('2d');
        maskCtx.drawImage(maskImg, 0, 0, img.width, img.height);
        const maskData = maskCtx.getImageData(0, 0, img.width, img.height);
        const imgData = ctx.getImageData(0, 0, img.width, img.height);
        for (let i = 0; i < imgData.data.length / 4; i++) {
          const maskAlpha = maskData.data[i * 4]; // use R channel as mask
          imgData.data[i * 4 + 3] = Math.round(imgData.data[i * 4 + 3] * maskAlpha / 255);
        }
        ctx.putImageData(imgData, 0, 0);
        const newSrc = c.toDataURL('image/png');
        set(s => ({
          nodes: s.nodes.map(n => n.id === layerId
            ? { ...n, src: newSrc, imageSrc: newSrc, layerMask: undefined }
            : n
          )
        }));
        get().pushHistory();
      };
      maskImg.src = node.layerMask.src;
    };
    img.src = node.src || node.imageSrc;
  },

  // Toggle mask enabled/disabled
  toggleLayerMaskEnabled: (layerId) => {
    set(s => ({
      nodes: s.nodes.map(n => {
        if (n.id !== layerId || !n.layerMask) return n;
        return { ...n, layerMask: { ...n.layerMask, enabled: !n.layerMask.enabled } };
      })
    }));
    get().pushHistory();
  },

  // Update mask src (after brush painting)
  updateLayerMaskSrc: (layerId, newMaskSrc, compositedSrc = null) => {
    set(s => ({
      nodes: s.nodes.map(n => {
        if (n.id !== layerId || !n.layerMask) return n;
        return {
          ...n,
          layerMask: {
            ...n.layerMask,
            src: newMaskSrc,
            compositedSrc: compositedSrc || undefined,
            updatedAt: Date.now(),
            enabled: n.layerMask.enabled !== false,
          },
        };
      })
    }));
  },
}));
