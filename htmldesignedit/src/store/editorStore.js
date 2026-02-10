import { create } from "zustand";

const uid = () => Math.random().toString(36).slice(2, 10);

export const useEditorStore = create((set, get) => ({
  page: { width: 1080, height: 1350, background: "#F5F5EF" },
  nodes: [],
  selectedIds: [], // Changed from selectedId to support multi-select
  clipboard: null, // For copy/paste

  setPage: (patch) => set((s) => ({ page: { ...s.page, ...patch } })),
  setNodes: (nodes) => set({ nodes }),
  addNodes: (nodes) =>
    set((s) => ({
      nodes: [
        ...s.nodes,
        ...nodes.map((n) => ({
          ...n,
          visible: n.visible ?? true,
          opacity: n.opacity ?? 1,
          rotation: n.rotation ?? 0,
          locked: n.locked ?? false,
        })),
      ],
    })),
  clear: () => set({ nodes: [], selectedIds: [] }),
  
  createNewProject: (width, height, background = '#ffffff', name = 'New Project') => {
    set({ 
      nodes: [], 
      selectedIds: [],
      page: { width, height, background },
      history: [],
      hPtr: -1
    });
  },
  
  // Tools
  activeTool: 'select', // 'select', 'crop', 'text', etc.
  setActiveTool: (tool) => set({ activeTool: tool }),
  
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
  magicWandTolerance: 32,
  setMagicWandTolerance: (val) => set({ magicWandTolerance: val }),
  magicWandContiguous: true,
  setMagicWandContiguous: (val) => set({ magicWandContiguous: val }),
  magicWandAntiAlias: true,
  setMagicWandAntiAlias: (val) => set({ magicWandAntiAlias: val }),
  
  // Current Selection (for Magic Wand, Marquee, Lasso)
  selectionMask: null,
  selectionBounds: null,
  setSelection: (mask, bounds) => set({ selectionMask: mask, selectionBounds: bounds }),
  clearSelection: () => set({ selectionMask: null, selectionBounds: null }),

  // Grid & Snap State
  gridEnabled: false,
  snapEnabled: false,
  gridSize: 20,
  toggleGrid: () => set(state => ({ gridEnabled: !state.gridEnabled })),
  toggleSnap: () => set(state => ({ snapEnabled: !state.snapEnabled })),
  setGridSize: (size) => set({ gridSize: size }),

  // ---- Rulers & Guides ----
  rulersEnabled: false,
  guidesEnabled: true,
  guidesLocked: false,
  guides: [], // { id, orientation: 'h'|'v', pos: number, selected: boolean }

  toggleRulers: () => set((s) => ({ rulersEnabled: !s.rulersEnabled })),
  toggleGuides: () => set((s) => ({ guidesEnabled: !s.guidesEnabled })),
  toggleGuidesLock: () => set((s) => ({ guidesLocked: !s.guidesLocked })),
  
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
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
    if (opts.withHistory) get().pushHistory();
  },

  updateNodes: (ids, patch, opts = {}) => {
    set((s) => ({
      nodes: s.nodes.map((n) => (ids.includes(n.id) ? { ...n, ...patch } : n)),
    }));
    if (opts.withHistory) get().pushHistory();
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

  removeNode: (id) => {
    set((s) => ({
      nodes: s.nodes.filter((n) => n.id !== id),
      selectedIds: s.selectedIds.filter(sid => sid !== id),
    }));
    get().pushHistory();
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
    const node = nodes.find(n => n.id === id);
    if (!node) return;

    const newNode = {
      ...JSON.parse(JSON.stringify(node)),
      id: uid(),
      name: `${node.name || node.type} copy`,
      x: (node.x || 0) + 10,
      y: (node.y || 0) + 10,
    };

    set((s) => ({
      nodes: [...s.nodes, newNode],
      selectedIds: [newNode.id]
    }));
    get().pushHistory();
  },

  // ---- minimal history (safe) ----
  history: [],
  hPtr: -1,
  pushHistory: () => {
    const { page, nodes, history, hPtr } = get();
    // Simplified clone
    const snap = { page: JSON.parse(JSON.stringify(page)), nodes: JSON.parse(JSON.stringify(nodes)) };
    const cut = history.slice(0, hPtr + 1);
    cut.push(snap);
    const next = cut.slice(-50); // Keep last 50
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

    // Filter valid nodes
    const nodesToGroup = nodes.filter(n => nodeIds.includes(n.id));
    if (nodesToGroup.length === 0) return null;

    // Calculate bounding box for group position
    const xs = nodesToGroup.map(n => n.x || 0);
    const ys = nodesToGroup.map(n => n.y || 0);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);

    // Create group node
    const groupId = uid();
    const groupNode = {
      id: groupId,
      type: "group",
      name: "Group",
      x: minX,
      y: minY,
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
      children: nodeIds,
      expanded: true
    };

    // Update children to have parentId and convert to relative positions
    const updatedNodes = nodes.map(n => {
      if (nodeIds.includes(n.id)) {
        return {
          ...n,
          parentId: groupId,
          // Convert to relative position within the group
          x: (n.x || 0) - minX,
          y: (n.y || 0) - minY,
        };
      }
      return n;
    });

    // Add group node
    set({ nodes: [...updatedNodes, groupNode], selectedIds: [groupId] });
    get().pushHistory();
    return groupId;
  },

  ungroupLayers: (groupId) => {
    const { nodes } = get();
    const group = nodes.find(n => n.id === groupId && n.type === "group");
    if (!group) return;

    // Convert children back to absolute positions and remove parentId
    const updatedNodes = nodes
      .filter(n => n.id !== groupId) // Remove group
      .map(n => {
        if (n.parentId === groupId) {
          const { parentId, ...rest } = n;
          // Convert relative position back to absolute
          return {
            ...rest,
            x: (rest.x || 0) + (group.x || 0),
            y: (rest.y || 0) + (group.y || 0),
          };
        }
        return n;
      });

    set({ nodes: updatedNodes, selectedIds: [] });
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
    const layerIndex = nodes.findIndex(n => n.id === layerId);
    
    if (layerIndex <= 0) {
      console.warn('Cannot create clipping mask: no layer below');
      return;
    }

    // The layer below becomes the base
    const baseLayer = nodes[layerIndex - 1];
    
    // Don't allow clipping to another clipped layer
    if (baseLayer.clippingMask) {
      console.warn('Cannot clip to a clipped layer');
      return;
    }

    set((s) => ({
      nodes: s.nodes.map((n) => 
        n.id === layerId ? { ...n, clippingMask: true } : n
      ),
    }));
    get().pushHistory();
  },

  releaseClippingMask: (layerId) => {
    const { nodes } = get();
    const layerIndex = nodes.findIndex(n => n.id === layerId);
    
    if (layerIndex === -1) return;

    // Release this layer and all layers above it that are clipped
    const updatedNodes = nodes.map((n, idx) => {
      if (idx >= layerIndex && n.clippingMask) {
        const { clippingMask, ...rest } = n;
        return rest;
      }
      return n;
    });

    set({ nodes: updatedNodes });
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
    set({ clipboard: JSON.parse(JSON.stringify(selected)) });
  },

  paste: () => {
    const { clipboard } = get();
    if (!clipboard || clipboard.length === 0) return;
    
    const newNodes = clipboard.map(n => ({
      ...n,
      id: uid(),
      x: (n.x || 0) + 20, // Offset by 20px
      y: (n.y || 0) + 20,
      parentId: undefined, // Don't paste with parent reference
    }));
    get().addNodes(newNodes);
    set({ selectedIds: newNodes.map(n => n.id) });
    get().pushHistory();
  },

  duplicate: () => {
    get().copy();
    get().paste();
  },

  selectAll: () => {
    const { nodes } = get();
    const allIds = nodes.filter(n => !n.parentId).map(n => n.id);
    set({ selectedIds: allIds });
  },

  // ---- Layer Ordering (Z-Index) ----
  bringToFront: (id) => {
    set((s) => {
      const node = s.nodes.find(n => n.id === id);
      if (!node) return s;
      const others = s.nodes.filter(n => n.id !== id);
      return { nodes: [...others, node] };
    });
    get().pushHistory();
  },

  sendToBack: (id) => {
    set((s) => {
      const node = s.nodes.find(n => n.id === id);
      if (!node) return s;
      const others = s.nodes.filter(n => n.id !== id);
      return { nodes: [node, ...others] };
    });
    get().pushHistory();
  },

  bringForward: (id) => {
    set((s) => {
      const idx = s.nodes.findIndex(n => n.id === id);
      if (idx === -1 || idx === s.nodes.length - 1) return s;
      const nodes = [...s.nodes];
      [nodes[idx], nodes[idx + 1]] = [nodes[idx + 1], nodes[idx]];
      return { nodes };
    });
    get().pushHistory();
  },

  sendBackward: (id) => {
    set((s) => {
      const idx = s.nodes.findIndex(n => n.id === id);
      if (idx === -1 || idx === 0) return s;
      const nodes = [...s.nodes];
      [nodes[idx], nodes[idx - 1]] = [nodes[idx - 1], nodes[idx]];
      return { nodes };
    });
    get().pushHistory();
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
      nodes: JSON.parse(JSON.stringify(nodes)),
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

  // ---- Auto-save to localStorage ----
  autoSave: () => {
    const projectData = get().saveProject();
    try {
      // Import STORAGE_KEYS at top of file
      const AUTOSAVE_KEY = 'htmleditor_autosave_project';
      const AUTOSAVE_TIME_KEY = 'htmleditor_autosave_time';
      
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(projectData));
      localStorage.setItem(AUTOSAVE_TIME_KEY, Date.now().toString());
      return true;
    } catch (e) {
      console.error('Auto-save failed:', e);
      // Check if it's a quota error
      if (e.name === 'QuotaExceededError') {
        // Notify user through a potential callback or event
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('storage-quota-exceeded'));
        }
      }
      return false;
    }
  },

  loadAutoSave: () => {
    try {
      const AUTOSAVE_KEY = 'htmleditor_autosave_project';
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        return get().loadProject(data);
      }
    } catch (e) {
      console.error('Load auto-save failed:', e);
    }
    return false;
  },

  clearAutoSave: () => {
    const AUTOSAVE_KEY = 'htmleditor_autosave_project';
    const AUTOSAVE_TIME_KEY = 'htmleditor_autosave_time';
    localStorage.removeItem(AUTOSAVE_KEY);
    localStorage.removeItem(AUTOSAVE_TIME_KEY);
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
  uid,
}));
