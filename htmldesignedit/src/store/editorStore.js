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
  
  // Tools
  activeTool: 'select', // 'select', 'crop', 'text', etc.
  setActiveTool: (tool) => set({ activeTool: tool }),
  
  // Active Color (for Eyedropper and color picker)
  activeColor: '#000000',
  setActiveColor: (color) => set({ activeColor: color }),

  // Theme (dark/light mode)
  theme: 'dark',
  toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
  setTheme: (theme) => set({ theme }),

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

  // util
  uid,
}));
