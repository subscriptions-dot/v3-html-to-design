import React, { useRef, useEffect, useState } from "react";
import { logger } from "./utils/logger";
import UnifiedHeader from "./components/UnifiedHeader";
import Toolbar from "./components/Toolbar";
import CanvasStage from "./components/CanvasStage";
import LayerPanel from "./components/LayerPanel";
import ImportWizard from "./components/ImportWizard"; 
import ResizableLayout from "./components/ResizableLayout";
import StatusBar from "./components/StatusBar";
import ShortcutsModal from "./components/ShortcutsModal";

import AdjustmentsDialog from "./components/AdjustmentsDialog";
import QuickActionsPalette from "./components/QuickActionsPalette";
import FindReplaceDialog from "./components/FindReplaceDialog";
import NewProjectDialog from "./components/NewProjectDialog";
import ErrorBoundary from "./components/ErrorBoundary";
import RightPanel from "./components/RightPanel";
import WelcomeScreen from "./components/WelcomeScreen";
import ToastContainer from "./components/ToastContainer";
import MaskEditorModal from "./components/MaskEditorModal";
import ImageSizeDialog from "./components/ImageSizeDialog";
import CanvasSizeDialog from "./components/CanvasSizeDialog";
import ContextualTaskbar from "./components/ContextualTaskbar";
import TemplatePanel from "./components/TemplatePanel";
import { showToast } from "./components/toastService";
import LoadingOverlay from "./components/LoadingOverlay";
import { Button } from "./components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./components/ui/dialog";
import { exportStageAsBlob, exportStageAsSVG, exportStageAsIllustrator, exportStageToPDF, downloadBlob } from "./io/exporters";
import { exportStageToPSD } from "./io/psdExporter";
import { useEditorStore } from "./store/editorStore";
import { analyzeHtmlForWizard, importHtmlToNodes } from "./utils/htmlImport";
import { HTML_IMPORT_BUILD } from "./utils/importVersion";
import { nanoid } from "nanoid";
import { STORAGE_KEYS, AUTOSAVE } from "./constants";
import { db } from "./utils/db";
import "./styles.css";



export default function App() {
  const stageRef = useRef(null);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const theme = useEditorStore((s) => s.theme);
  const { addNodes, setPage, clear, isAIProcessing, activeMaskLayerId } = useEditorStore();
  const isMaskEditing = !!activeMaskLayerId;
  
  // Loading state for async operations
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Loading...');
  const [templatePanelOpen, setTemplatePanelOpen] = useState(false);

  // Apply theme class to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Auto-save every 30 seconds
  useEffect(() => {
    const autoSaveInterval = setInterval(async () => {
      const { nodes } = useEditorStore.getState();
      if (nodes.length > 0) {
        const success = await useEditorStore.getState().autoSave();
        if (success) {
          logger.info('Auto-saved project');
        } else {
          logger.warn('Auto-save failed - storage may be full');
        }
      }
    }, AUTOSAVE.INTERVAL_MS);
    
    return () => clearInterval(autoSaveInterval);
  }, []);
  
  // Auto-recovery modal state
  const [recoveryInfo, setRecoveryInfo] = useState(null);
  
  // Auto-recovery prompt on load (runs once on mount)
  useEffect(() => {
    const checkAutoSave = async () => {
      try {
        // Try IndexedDB first for the actual project data
        let lastSave = await db.get(STORAGE_KEYS.AUTOSAVE_PROJECT);
        let lastSaveTime = await db.get(STORAGE_KEYS.AUTOSAVE_TIME);
        
        // Fallback to localStorage for legacy/migration
        if (!lastSave) {
          const legacySave = localStorage.getItem(STORAGE_KEYS.AUTOSAVE_PROJECT);
          if (legacySave) {
            lastSave = JSON.parse(legacySave);
            lastSaveTime = localStorage.getItem(STORAGE_KEYS.AUTOSAVE_TIME);
          }
        }
        
        if (lastSave && lastSaveTime) {
          const timeDiff = Date.now() - parseInt(lastSaveTime, 10);
          const minutesAgo = Math.floor(timeDiff / 60000);
          
          // Only prompt if saved within last 24 hours
          if (timeDiff < AUTOSAVE.MAX_AGE_MS) {
            setRecoveryInfo({ minutesAgo, data: lastSave });
          } else {
            useEditorStore.getState().clearAutoSave();
          }
        }
      } catch (error) {
        logger.error('Auto-recovery failed:', error);
      }
    };
    
    const timer = setTimeout(checkAutoSave, 500);
    return () => clearTimeout(timer);
  }, []);
  
  const handleRecoveryRestore = () => {
    try {
      // recoveryInfo.data is already parsed if it came from IndexedDB migration or was already an object
      const data = typeof recoveryInfo.data === 'string' ? JSON.parse(recoveryInfo.data) : recoveryInfo.data;
      useEditorStore.setState({
        nodes: data.nodes || [],
        page: data.page || { width: 1080, height: 1350, background: '#F5F5EF' },
        selectedIds: [],
        history: [],
        hPtr: -1,
        isProjectLoaded: true,
      });
      useEditorStore.getState().pushHistory();
      logger.info('Restored from auto-save');
      showToast('Project restored successfully!', 'success');
    } catch (error) {
      logger.error('Restore failed:', error);
      showToast('Failed to restore project', 'error');
    }
    setRecoveryInfo(null);
  };
  
  const handleRecoveryDiscard = () => {
    useEditorStore.getState().clearAutoSave();
    setRecoveryInfo(null);
  };

  // Dialog States
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [imageSizeOpen, setImageSizeOpen] = useState(false);
  const [canvasSizeOpen, setCanvasSizeOpen] = useState(false);

  // Listen for menu events
  useEffect(() => {
    const onImageSize = () => setImageSizeOpen(true);
    const onCanvasSize = () => setCanvasSizeOpen(true);
    window.addEventListener('open-image-size-dialog', onImageSize);
    window.addEventListener('open-canvas-size-dialog', onCanvasSize);
    return () => {
      window.removeEventListener('open-image-size-dialog', onImageSize);
      window.removeEventListener('open-canvas-size-dialog', onCanvasSize);
    };
  }, []);

  // Wizard State for Drop
  const [wizOpen, setWizOpen] = useState(false);
  const [wizDetected, setWizDetected] = useState(null);
  const [htmlText, setHtmlText] = useState("");
  const [wizState, setWizState] = useState({
    sizeMode: "useDetected", presetKey: "1080x1350", customW: 1080, customH: 1350,
    fitMode: "fit", center: true, includeBg: true, inlineImages: true,
  });

  // Panel Visibility State
  const [panelVisibility, setPanelVisibility] = useState({
    toolbar: true,
    layers: true,
    properties: true,
    shortcuts: false
  });
  
  // Adjustments Dialog State
  const [activeAdjustment, setActiveAdjustment] = useState(null);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);

  const isImageFile = (file) => {
    if (!file) return false;
    if (file.type && file.type.startsWith("image/")) return true;
    const ext = (file.name || "").toLowerCase().split(".").pop();
    return [
      "png",
      "jpg",
      "jpeg",
      "webp",
      "gif",
      "bmp",
      "svg",
      "avif",
      "tif",
      "tiff",
    ].includes(ext);
  };

  const loadImageFileData = async (file) => {
    const reader = new FileReader();
    const src = await new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = src;
    });
    return { file, src, width: img.width, height: img.height };
  };

  const importImageFiles = async (files, position = null) => {
    const imageFiles = (Array.isArray(files) ? files : [files]).filter(isImageFile);
    if (imageFiles.length === 0) return 0;

    const loaded = await Promise.all(imageFiles.map((f) => loadImageFileData(f)));
    const { page } = useEditorStore.getState();
    const pad = 32;
    const gap = 18;
    const maxW = Math.max(100, page.width - pad * 2);
    const maxH = Math.max(100, page.height - pad * 2);
    const count = loaded.length;

    // Single image preserves previous behavior.
    if (count === 1) {
      const item = loaded[0];
      let w = item.width;
      let h = item.height;
      if (!w || !h) throw new Error("Invalid image dimensions");

      const fitScale = Math.min(1, maxW / w, maxH / h);
      w = Math.max(1, Math.round(w * fitScale));
      h = Math.max(1, Math.round(h * fitScale));

      const centerX = position?.x ?? page.width / 2;
      const centerY = position?.y ?? page.height / 2;

      addNodes([
        {
          id: nanoid(),
          type: "image",
          name: item.file.name || "Imported Image",
          x: centerX - w / 2,
          y: centerY - h / 2,
          w,
          h,
          src: item.src,
          opacity: 1,
          rotation: 0,
          visible: true,
        },
      ]);
      pushHistory();
      return 1;
    }

    const cols = Math.min(3, Math.max(2, Math.ceil(Math.sqrt(count))));
    const rows = Math.ceil(count / cols);
    const cellW = Math.max(80, Math.floor((maxW - gap * (cols - 1)) / cols));
    const cellH = Math.max(80, Math.floor((maxH - gap * (rows - 1)) / rows));
    const gridW = cols * cellW + (cols - 1) * gap;
    const gridH = rows * cellH + (rows - 1) * gap;
    const centerX = position?.x ?? page.width / 2;
    const centerY = position?.y ?? page.height / 2;
    const gridX = centerX - gridW / 2;
    const gridY = centerY - gridH / 2;

    const nodesToAdd = loaded.map((item, idx) => {
      let w = item.width;
      let h = item.height;
      if (!w || !h) {
        w = cellW;
        h = cellH;
      } else {
        const fitScale = Math.min(1, cellW / w, cellH / h);
        w = Math.max(1, Math.round(w * fitScale));
        h = Math.max(1, Math.round(h * fitScale));
      }

      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = gridX + col * (cellW + gap) + (cellW - w) / 2;
      const y = gridY + row * (cellH + gap) + (cellH - h) / 2;

      return {
        id: nanoid(),
        type: "image",
        name: item.file.name || "Imported Image",
        x: Math.round(x),
        y: Math.round(y),
        w,
        h,
        src: item.src,
        opacity: 1,
        rotation: 0,
        visible: true,
      };
    });

    addNodes(nodesToAdd);
    pushHistory();
    return nodesToAdd.length;
  };

  const importImageFile = async (file, position = null) => {
    const added = await importImageFiles([file], position);
          if (added <= 0) {
      throw new Error("No valid image imported");
    }
  };

  const handleTogglePanel = (panel) => {
    if (panel === 'templates') {
      setTemplatePanelOpen(prev => !prev);
      return;
    }
    setPanelVisibility((prev) => ({
      ...prev,
      [panel]: !prev[panel],
    }));
  };

  // Listen for storage quota errors
  useEffect(() => {
    const handleStorageQuota = () => {
      // With IndexedDB, this is much rarer, but if it happens, we show a non-intrusive toast
      showToast('Storage quota reached. Clearing auto-save cache to make room...', 'warning');
      useEditorStore.getState().clearAutoSave();
      logger.error('Storage quota exceeded');
    };
    
    window.addEventListener('storage-quota-exceeded', handleStorageQuota);
    return () => window.removeEventListener('storage-quota-exceeded', handleStorageQuota);
  }, []);

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  // Shared file import handler (dedup of handleDrop + doImport)
  const handleFileImport = async (files) => {
    if (!files || files.length === 0) return;
    
    const imageFiles = files.filter(isImageFile);
    if (imageFiles.length > 0 && imageFiles.length === files.length) {
      setIsLoading(true);
      setLoadingMessage(imageFiles.length > 1 ? "Importing images..." : "Importing image...");
      try {
        const added = await importImageFiles(imageFiles);
        showToast(`${added} image${added === 1 ? "" : "s"} imported successfully!`, "success");
      } catch (error) {
        showToast("Failed to import images: " + error.message, "error");
        logger.error("Image batch import error:", error);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const file = files[0];

    if (isImageFile(file)) {
      setIsLoading(true);
      setLoadingMessage("Importing image...");
      try {
        await importImageFile(file);
        showToast("Image imported successfully!", "success");
      } catch (error) {
        showToast("Failed to import image: " + error.message, "error");
        logger.error("Image import error:", error);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const lowerFileName = (file.name || "").toLowerCase();
    const isHtmlFile =
      file.type === "text/html" ||
      file.type === "application/xhtml+xml" ||
      lowerFileName.endsWith(".html") ||
      lowerFileName.endsWith(".htm");

    if (isHtmlFile) {
      setIsLoading(true);
      setLoadingMessage('Analyzing HTML file...');
      try {
        const text = await file.text();
        setHtmlText(text);
        const analyzed = await analyzeHtmlForWizard(text);
        setWizDetected(analyzed.detected);
        setWizState((s) => ({ ...s, customW: analyzed.detected.width, customH: analyzed.detected.height }));
        setWizOpen(true);
      } catch (error) {
        showToast('Failed to analyze HTML file', 'error');
        logger.error('HTML analysis error:', error);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (file.name.toLowerCase().endsWith('.psd')) {
      setIsLoading(true);
      setLoadingMessage('Importing PSD file...');
      try {
        logger.info("📄 Importing PSD...");
        const { parsePsdToNodes } = await import("./utils/psdImport");
        const result = await parsePsdToNodes(file);
        
        clear();
        setPage({ width: result.width || 1080, height: result.height || 1350, background: "#ffffff" });
        addNodes(result.nodes);
        pushHistory();
        showToast('PSD imported successfully!', 'success');
        
        setTimeout(() => {
          window.dispatchEvent(new Event('resize'));
          const visualNodes = result.nodes.filter(n => !n.locked && n.visible);
          if (visualNodes.length > 0) {
            useEditorStore.getState().setSelected(visualNodes[visualNodes.length-1].id);
          }
        }, 100);
      } catch (e) {
        logger.error("PSD Load Error", e);
        showToast('Failed to load PSD: ' + e.message, 'error');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (file.name.toLowerCase().endsWith(".json")) {
      try {
        await useEditorStore.getState().importProjectFromFile(file);
        showToast('Project imported successfully!', 'success');
      } catch (err) {
        showToast('Failed to load project: ' + err.message, 'error');
        logger.error('Project load error:', err);
      }
      return;
    }

    showToast('Unsupported file type. Use image, HTML, PSD, or JSON.', 'warning');
  };
  
  const handleDrop = async (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files || []);
    await handleFileImport(files);
  };

  const doImport = () => {
     const input = document.createElement('input');
     input.type = 'file';
     input.multiple = true;
     input.accept = 'image/*,.html,.htm,.psd,.json';
     input.onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        await handleFileImport(files);
     };
     input.click();
  };

  // Global workspace/file shortcuts (Illustrator-like, practical subset)
  useEffect(() => {
    const isEditableTarget = (target) => {
      if (!target) return false;
      const tag = target.tagName;
      return (
        target.isContentEditable ||
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT'
      );
    };

    const onKeyDown = (e) => {
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isEditableTarget(e.target)) return;

      // Show shortcuts help
      if ((e.key === '?' || (e.key === '/' && e.shiftKey)) && !isCtrlOrCmd) {
        e.preventDefault();
        handleTogglePanel('shortcuts');
        return;
      }
      if (isCtrlOrCmd && e.key === '/') {
        e.preventDefault();
        handleTogglePanel('shortcuts');
        return;
      }
      if (isCtrlOrCmd && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickActionsOpen((prev) => !prev);
        return;
      }
      // Find & Replace (Ctrl/Cmd + F)
      if (isCtrlOrCmd && e.key.toLowerCase() === 'f' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        setFindReplaceOpen((prev) => !prev);
        return;
      }

      // Workspace panel visibility (Photoshop/Illustrator Defaults)
      // F7 - Layers
      if (e.key === 'F7') {
        e.preventDefault();
        handleTogglePanel('layers');
        return;
      }
      // F6 - Appearance/Properties
      if (e.key === 'F6') {
        e.preventDefault();
        handleTogglePanel('properties');
        return;
      }
      // F5 - Toolbar
      if (e.key === 'F5') {
        e.preventDefault();
        handleTogglePanel('toolbar');
        return;
      }

      // Clipping Mask (Cmd+Alt+G)
      if (isCtrlOrCmd && e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (selectedIds.length === 1) {
          useEditorStore.getState().toggleClippingMask(selectedIds[0]);
        }
        return;
      }

      // Workspace panel visibility (backtick to toggle all)
      if (e.key === '`' && !isCtrlOrCmd) {
        e.preventDefault();
        if (e.shiftKey) {
          setPanelVisibility((prev) => {
            const nextVisible = !(prev.layers || prev.properties);
            return { ...prev, layers: nextVisible, properties: nextVisible };
          });
        } else {
          setPanelVisibility((prev) => {
            const nextVisible = !(prev.toolbar || prev.layers || prev.properties);
            return { ...prev, toolbar: nextVisible, layers: nextVisible, properties: nextVisible };
          });
        }
        return;
      }

      // Taskbar Toggle Shortcut (Alt+T)
      if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        useEditorStore.getState().setShowTaskbar(!useEditorStore.getState().showTaskbar);
        return;
      }

      // File shortcuts
      if (isCtrlOrCmd && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        doImport();
      }
      
      // Save shortcut (Ctrl/Cmd+S)
      if (isCtrlOrCmd && e.key.toLowerCase() === 's') {
        e.preventDefault();
        useEditorStore.getState().exportProjectToFile();
        showToast('Project saved!', 'success');
      }

      // Redo (Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y)
      if ((isCtrlOrCmd && e.key.toLowerCase() === 'z' && e.shiftKey) || (isCtrlOrCmd && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        useEditorStore.getState().redo();
      }

      // Mask Editing Shortcuts
      const { activeMaskLayerId, activeColor, setActiveColor, setActiveMaskLayerId, setActiveTool } = useEditorStore.getState();
      if (activeMaskLayerId) {
        // D - Default colors (White foreground)
        if (e.key.toLowerCase() === 'd' && !isCtrlOrCmd) {
          e.preventDefault();
          setActiveColor('#ffffff');
          return;
        }
        // X - Swap colors (White <-> Black)
        if (e.key.toLowerCase() === 'x' && !isCtrlOrCmd) {
          e.preventDefault();
          const newColor = activeColor === '#ffffff' ? '#000000' : '#ffffff';
          setActiveColor(newColor);
          return;
        }
        // Escape - Exit mask editing
        if (e.key === 'Escape') {
          e.preventDefault();
          window.simpleMaskPainter = null;
          setActiveMaskLayerId(null);
          setActiveTool('select');
          return;
        }
      }
    };

      // Taskbar Image Import Listener
      const onTaskbarImport = (event) => {
        if (event.detail) handleFileImport([event.detail]);
      };
      window.addEventListener('taskbar-import-image', onTaskbarImport);

      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('taskbar-import-image', onTaskbarImport);
      };
  }, [panelVisibility.toolbar, panelVisibility.layers, panelVisibility.properties, panelVisibility.shortcuts]);
  
  const finishImport = async () => {
    setWizOpen(false);
    setIsLoading(true);
    setLoadingMessage('Importing HTML design...');
    
    try {
      clear(); 
      if(wizDetected) {
          setPage({ width: wizState.customW, height: wizState.customH, background: "#ffffff" });
      }
      const { nodes } = await importHtmlToNodes(htmlText, {
        ...wizState,
        pageW: wizState.customW,
        pageH: wizState.customH,
        viewportW: wizState.customW,
        viewportH: wizState.customH,
      });
      if (!Array.isArray(nodes) || nodes.length === 0) {
        throw new Error("No layers were generated from this HTML file.");
      }
      addNodes(nodes);
      pushHistory();
      showToast('HTML imported successfully!', 'success');
      
      setTimeout(() => {
          window.dispatchEvent(new Event('resize'));
          const visualNodes = nodes.filter(n => !n.locked && n.visible);
          if (visualNodes.length > 0) {
              useEditorStore.getState().setSelected(visualNodes[visualNodes.length-1].id);
          }
      }, 100);
    } catch (error) {
      showToast('Failed to import HTML: ' + error.message, 'error');
      logger.error('HTML import error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = async (format) => {
    const stage = stageRef.current;
    if (!stage) return;
    
    const { nodes, page } = useEditorStore.getState();
    const fileName = `design.${format}`;

    setIsLoading(true);
    setLoadingMessage(`Exporting as ${format.toUpperCase()}...`);
    
    try {
        if (format === 'png' || format === 'jpg') {
            const blob = await exportStageAsBlob(stage, { format, pixelRatio: 2 });
            downloadBlob(blob, fileName);
        } else if (format === 'svg') {
            const blob = await exportStageAsSVG(nodes, page, stage);
            downloadBlob(blob, fileName);
        } else if (format === 'ai') {
            // .ai = Illustrator-compatible SVG with proper namespaces
            // True binary .ai cannot be made in browser; SVG opens perfectly in Illustrator
            const aiFileName = `design-illustrator.svg`;
            const blob = await exportStageAsIllustrator(nodes, page);
            downloadBlob(blob, aiFileName);
        } else if (format === 'pdf') {
            await exportStageToPDF(stage, { nodes, page, fileName });
        } else if (format === 'psd') {
            const blob = await exportStageToPSD(stage, nodes, page);
            downloadBlob(blob, fileName);
        }
        showToast(`Exported as ${format.toUpperCase()} successfully!`, 'success');
    } catch (error) {
        logger.error("Export failed:", error);
        showToast('Export failed: ' + error.message, 'error');
    } finally {
        setIsLoading(false);
    }
  };

  const quickActions = [
    {
      id: "import-files",
      label: "Import Files",
      description: "Open image/HTML/PSD/JSON files",
      shortcut: "Ctrl/Cmd+O",
      keywords: ["open", "import", "file", "image", "psd", "html"],
      run: () => doImport(),
    },
    {
      id: "export-png",
      label: "Export PNG",
      description: "Export current design as PNG",
      keywords: ["export", "png", "save"],
      run: () => handleExport("png"),
    },
    {
      id: "export-jpg",
      label: "Export JPG",
      description: "Export current design as JPG",
      keywords: ["export", "jpg", "jpeg", "save"],
      run: () => handleExport("jpg"),
    },
    {
      id: "export-pdf",
      label: "Export PDF",
      description: "Export current design as PDF",
      keywords: ["export", "pdf", "print"],
      run: () => handleExport("pdf"),
    },
    {
      id: "export-psd",
      label: "Export PSD",
      description: "Export current design as editable PSD",
      keywords: ["export", "psd", "photoshop"],
      run: () => handleExport("psd"),
    },
    {
      id: "export-ai",
      label: "Export for Illustrator (.ai)",
      description: "Export current design as Adobe Illustrator file",
      keywords: ["export", "ai", "illustrator", "vector"],
      run: () => handleExport("ai"),
    },
    {
      id: "remove-bg",
      label: "Remove Background",
      description: "Detect foreground and remove background",
      keywords: ["remove", "background", "cutout"],
      run: () => useEditorStore.getState().removeBackground(),
    },
    {
      id: "clear-selection",
      label: "Clear Selection",
      description: "Deselect current active selection",
      shortcut: "Ctrl/Cmd+D",
      keywords: ["selection", "deselect", "clear"],
      run: () => useEditorStore.getState().clearSelection(),
    },
    {
      id: "adjust-brightness-contrast",
      label: "Adjust: Brightness/Contrast",
      description: "Open Brightness/Contrast adjustment dialog",
      keywords: ["adjustment", "brightness", "contrast"],
      run: () => setActiveAdjustment("Brightness/Contrast"),
    },
    {
      id: "adjust-hue-saturation",
      label: "Adjust: Hue/Saturation",
      description: "Open Hue/Saturation adjustment dialog",
      keywords: ["adjustment", "hue", "saturation"],
      run: () => setActiveAdjustment("Hue/Saturation"),
    },
    {
      id: "toggle-layers-panel",
      label: `${panelVisibility.layers ? "Hide" : "Show"} Layers Panel`,
      description: "Toggle layers panel visibility",
      keywords: ["panel", "layers", "toggle"],
      run: () => handleTogglePanel("layers"),
    },
    {
      id: "toggle-properties-panel",
      label: `${panelVisibility.properties ? "Hide" : "Show"} Properties Panel`,
      description: "Toggle properties panel visibility",
      keywords: ["panel", "properties", "toggle"],
      run: () => handleTogglePanel("properties"),
    },
    {
      id: "show-shortcuts",
      label: "Keyboard Shortcuts",
      description: "Open shortcuts help",
      shortcut: "Ctrl/Cmd+/",
      keywords: ["help", "shortcuts", "keys"],
      run: () => handleTogglePanel("shortcuts"),
    },
  ];

  const handleAIHeaderCommand = (prompt) => {
    const q = String(prompt || "").trim().toLowerCase();
    if (!q) return;

    const store = useEditorStore.getState();
    const readAmount = (text, fallback = 2) => {
      const match = text.match(/(\d+)/);
      const num = Number(match?.[1]);
      return Number.isFinite(num) ? Math.max(1, Math.min(200, num)) : fallback;
    };

    if (q.includes("remove bg") || q.includes("remove background")) {
      store.runSelectionCommand("remove-background");
      showToast("Running AI: Remove Background", "info");
      return;
    }
    if (q.includes("select people") || q.includes("select person")) {
      store.runSelectionCommand("select-people");
      showToast("Running AI: Select People", "info");
      return;
    }
    if (q.includes("select subject") || q === "subject") {
      store.runSelectionCommand("select-subject");
      showToast("Running AI: Select Subject", "info");
      return;
    }
    if (q.includes("refine hair") || q.includes("hair refine")) {
      store.runSelectionCommand("refine-hair");
      showToast("Running AI: Refine Hair", "info");
      return;
    }
    if (q.includes("auto fix") || q.includes("fix selection")) {
      store.runSelectionCommand("auto-fix-selection");
      showToast("Running AI: Auto Fix Selection", "info");
      return;
    }
    if (q.includes("invert")) {
      store.runSelectionCommand("invert-selection");
      showToast("Running AI: Invert Selection", "info");
      return;
    }
    if (q.includes("expand")) {
      const amount = readAmount(q, 2);
      store.runSelectionCommand("expand-selection", { amount });
      showToast(`Running AI: Expand Selection (${amount}px)`, "info");
      return;
    }
    if (q.includes("contract")) {
      const amount = readAmount(q, 2);
      store.runSelectionCommand("contract-selection", { amount });
      showToast(`Running AI: Contract Selection (${amount}px)`, "info");
      return;
    }
    if (q.includes("feather")) {
      const amount = readAmount(q, 1);
      store.runSelectionCommand("feather-selection", { amount });
      showToast(`Running AI: Feather Selection (${amount}px)`, "info");
      return;
    }
    if (q.includes("smooth")) {
      const amount = readAmount(q, 2);
      store.runSelectionCommand("smooth-selection", { amount });
      showToast(`Running AI: Smooth Selection (${amount})`, "info");
      return;
    }
    if (q.includes("deselect") || q.includes("clear selection")) {
      store.clearSelection();
      showToast("Selection cleared", "info");
      return;
    }

    setQuickActionsOpen(true);
    showToast("Command not mapped yet. Opened Quick Actions.", "warning");
  };

  return (
    <div 
      className="app"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      <UnifiedHeader
        onImport={doImport}
        onExport={handleExport}
        onTogglePanel={handleTogglePanel}
        onOpenQuickActions={() => setQuickActionsOpen(true)}
      />
      <div className="workspace" style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {panelVisibility.toolbar && <ErrorBoundary><Toolbar onToggleTemplates={() => handleTogglePanel('templates')} /></ErrorBoundary>}
        <div className="main-content-layout" style={{ flex: 1, height: '100%', overflow: 'hidden' }}>
        <ResizableLayout
            left={panelVisibility.layers ? (
            <div className="panel" style={{ height: "100%" }}>
                <ErrorBoundary><LayerPanel stageRef={stageRef} /></ErrorBoundary>
            </div>
            ) : null}
              center={
              <div style={{ height: "100%", display: "flex", flexDirection: "column", position: 'relative' }}>
                  <ErrorBoundary>
                    <CanvasStage stageRef={stageRef} />
                  </ErrorBoundary>
                  <ContextualTaskbar />
                  <TemplatePanel 
                    isOpen={templatePanelOpen} 
                    onClose={() => setTemplatePanelOpen(false)} 
                  />
                  <StatusBar />
              </div>
              }
              right={panelVisibility.properties ? <ErrorBoundary><RightPanel onCollapse={() => handleTogglePanel('properties')} /></ErrorBoundary> : null}
        />
        </div>
      </div>

      {/* Import Wizard */}
      {wizOpen && (
        <ImportWizard
          open={wizOpen}
          detected={wizDetected}
          state={wizState}
          setState={setWizState}
          onCancel={() => setWizOpen(false)}
          onImport={finishImport}
        />
      )}

      {/* Shortcuts Modal */}
      {!isMaskEditing && panelVisibility.shortcuts && (
        <ShortcutsModal onClose={() => handleTogglePanel('shortcuts')} />
      )}

      {!isMaskEditing && (
        <QuickActionsPalette
          open={quickActionsOpen}
          actions={quickActions}
          onClose={() => setQuickActionsOpen(false)}
        />
      )}

      {!isMaskEditing && (
        <FindReplaceDialog
          open={findReplaceOpen}
          onClose={() => setFindReplaceOpen(false)}
        />
      )}

      
      {/* Adjustments Dialog (Modal) */}
      {!isMaskEditing && activeAdjustment && (
        <AdjustmentsDialog 
            type={activeAdjustment} 
            onClose={() => setActiveAdjustment(null)} 
        />
      )}
      
      {/* Toast Notifications */}
      <ToastContainer />
      
      {/* Image Size Dialog */}
      {imageSizeOpen && (
        <ImageSizeDialog onClose={() => setImageSizeOpen(false)} />
      )}

      {/* Canvas Size Dialog */}
      {canvasSizeOpen && (
        <CanvasSizeDialog onClose={() => setCanvasSizeOpen(false)} />
      )}      
      
      {/* Dedicated Mask Editor */}
      <MaskEditorModal />
      
      {/* Auto-Recovery Modal */}
      <Dialog open={!!recoveryInfo} onOpenChange={(open) => { if (!open) handleRecoveryDiscard(); }}>
        <DialogContent className="max-w-[420px] p-5">
          <DialogHeader>
            <DialogTitle className="text-sm">Unsaved Work Found</DialogTitle>
            <DialogDescription className="text-xs">
              {recoveryInfo
                ? `Found auto-saved work from ${recoveryInfo.minutesAgo} minute${recoveryInfo.minutesAgo !== 1 ? 's' : ''} ago.`
                : 'You have recoverable work.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-1">
            <Button variant="outline" size="sm" onClick={handleRecoveryDiscard}>
              Discard
            </Button>
            <Button size="sm" onClick={handleRecoveryRestore}>
              Restore Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Loading Overlay */}
      <LoadingOverlay show={isLoading || isAIProcessing} message={isAIProcessing ? "AI Background Removal..." : loadingMessage} />

      {/* Welcome Screen — rendered outside workspace so it covers full viewport including TopMenu */}
      {!isMaskEditing && (
        <WelcomeScreen 
          onNewProject={() => setNewDialogOpen(true)} 
          onOpenProject={doImport} 
        />
      )}

      {/* New Project Dialog */}
      {!isMaskEditing && newDialogOpen && (
        <NewProjectDialog onClose={() => setNewDialogOpen(false)} />
      )}
    </div>
  );
}
