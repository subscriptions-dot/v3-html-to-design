import React, { useRef, useEffect, useState } from "react";
import { logger } from "./utils/logger";
import TopMenu from "./components/TopMenu";
import Toolbar from "./components/Toolbar";
import CanvasStage from "./components/CanvasStage";
import LayerPanel from "./components/LayerPanel";
import FilterPanel from "./components/FilterPanel";
import LayerEffectsPanel from "./components/LayerEffectsPanel";
import TextFormattingPanel from "./components/TextFormattingPanel";
import GradientEditorPanel from "./components/GradientEditorPanel";
import Inspector from "./components/Inspector";
import ImportWizard from "./components/ImportWizard"; 
import ResizableLayout from "./components/ResizableLayout";
import StatusBar from "./components/StatusBar";
import ShortcutsModal from "./components/ShortcutsModal";
import TopOptionsBar from "./components/TopOptionsBar";
import ToolOptionsBar from "./components/ToolOptionsBar";
import AdjustmentsDialog from "./components/AdjustmentsDialog";
import NewProjectDialog from "./components/NewProjectDialog";
import ErrorBoundary from "./components/ErrorBoundary";
import ToastContainer from "./components/ToastContainer";
import { showToast } from "./components/toastService";
import LoadingOverlay from "./components/LoadingOverlay";
import { exportStageAsBlob, exportStageAsSVG, exportStageToPDF, downloadBlob } from "./io/exporters";
import { useEditorStore } from "./store/editorStore";
import { analyzeHtmlForWizard, importHtmlToNodes } from "./utils/htmlImport";
import { HTML_IMPORT_BUILD } from "./utils/importVersion";
import { nanoid } from "nanoid";
import "./styles.css";

// Right Panel with Tabs
function RightPanel() {
  const [activeTab, setActiveTab] = useState('properties');
  const theme = useEditorStore((s) => s.theme);
  const isDark = theme === 'dark';

  const tabStyle = (isActive) => ({
    flex: 1,
    padding: '10px',
    backgroundColor: isActive ? (isDark ? '#252525' : '#ffffff') : 'transparent',
    border: 'none',
    borderBottom: isActive ? '2px solid #3b82f6' : '2px solid transparent',
    color: isActive ? (isDark ? '#e8eaed' : '#1a1a1a') : (isDark ? '#9aa0a6' : '#666666'),
    cursor: 'pointer',
    fontSize: '9px',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    transition: 'all 0.2s',
    fontFamily: '"Open Sans", sans-serif'
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: isDark ? '#252525' : '#ffffff' }}>
      {/* Tabs */}
      <div style={{ 
        display: 'flex', 
        borderBottom: `1px solid ${isDark ? '#3a3a3a' : '#d0d0d0'}`,
        backgroundColor: isDark ? '#2a2a2a' : '#f0f0f0'
      }}>
        <button onClick={() => setActiveTab('properties')} style={tabStyle(activeTab === 'properties')}>
          Props
        </button>
        <button onClick={() => setActiveTab('text')} style={tabStyle(activeTab === 'text')}>
          Text
        </button>
        <button onClick={() => setActiveTab('gradient')} style={tabStyle(activeTab === 'gradient')}>
          Gradient
        </button>
        <button onClick={() => setActiveTab('filters')} style={tabStyle(activeTab === 'filters')}>
          Filters
        </button>
        <button onClick={() => setActiveTab('effects')} style={tabStyle(activeTab === 'effects')}>
          Effects
        </button>
      </div>

      {/* Tab Content */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {activeTab === 'properties' && <Inspector />}
        {activeTab === 'text' && <TextFormattingPanel />}
        {activeTab === 'gradient' && <GradientEditorPanel />}
        {activeTab === 'filters' && <FilterPanel />}
        {activeTab === 'effects' && <LayerEffectsPanel />}
      </div>
    </div>
  );
}

export default function App() {
  const stageRef = useRef(null);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const theme = useEditorStore((s) => s.theme);
  const { addNodes, setPage, clear } = useEditorStore();
  
  // Loading state for async operations
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Loading...');

  // Apply theme class to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Auto-save every 30 seconds
  useEffect(() => {
    const AUTOSAVE_INTERVAL = 30000; // 30 seconds
    const AUTOSAVE_KEY = 'htmleditor_autosave_project';
    
    const autoSaveInterval = setInterval(() => {
      const { nodes } = useEditorStore.getState();
      if (nodes.length > 0) {
        const success = useEditorStore.getState().autoSave();
        if (success) {
          logger.info('Auto-saved project');
        } else {
          logger.warn('Auto-save failed - storage may be full');
        }
      }
    }, AUTOSAVE_INTERVAL);
    
    return () => clearInterval(autoSaveInterval);
  }, []);
  
  // Auto-recovery prompt on load (runs once on mount)
  useEffect(() => {
    const checkAutoSave = () => {
      try {
        const AUTOSAVE_KEY = 'htmleditor_autosave_project';
        const AUTOSAVE_TIME_KEY = 'htmleditor_autosave_time';
        const MAX_AGE = 24 * 60 * 60 * 1000; // 24 hours
        
        const lastSave = localStorage.getItem(AUTOSAVE_KEY);
        const lastSaveTime = localStorage.getItem(AUTOSAVE_TIME_KEY);
        
        if (lastSave && lastSaveTime) {
          const timeDiff = Date.now() - parseInt(lastSaveTime, 10);
          const minutesAgo = Math.floor(timeDiff / 60000);
          
          // Only prompt if saved within last 24 hours
          if (timeDiff < MAX_AGE) {
            const shouldRestore = window.confirm(
              `Found unsaved work from ${minutesAgo} minute${minutesAgo !== 1 ? 's' : ''} ago.\n\nWould you like to restore it?`
            );
            
            if (shouldRestore) {
              const data = JSON.parse(lastSave);
              useEditorStore.setState({
                nodes: data.nodes || [],
                page: data.page || { width: 1080, height: 1350, background: '#F5F5EF' }
              });
              logger.info('Restored from auto-save');
            } else {
              // Clear auto-save if user declines
              useEditorStore.getState().clearAutoSave();
            }
          } else {
            // Clear old auto-save data
            useEditorStore.getState().clearAutoSave();
          }
        }
      } catch (error) {
        logger.error('Auto-recovery failed:', error);
      }
    };
    
    // Run once on mount with slight delay
    const timer = setTimeout(checkAutoSave, 500);
    return () => clearTimeout(timer);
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

  const togglePanel = (panelId) => {
    setPanelVisibility(prev => ({
      ...prev,
      [panelId]: !prev[panelId]
    }));
  };

  // Listen for storage quota errors
  useEffect(() => {
    const handleStorageQuota = () => {
      showToast('Storage quota exceeded! Auto-save may not work. Please clear browser data.', 'error', 5000);
      logger.error('Storage quota exceeded');
    };
    
    window.addEventListener('storage-quota-exceeded', handleStorageQuota);
    return () => window.removeEventListener('storage-quota-exceeded', handleStorageQuota);
  }, []);

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (file.type === "text/html" || file.name.endsWith(".html")) {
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
           logger.info("📄 Importing PSD via drag & drop...");
           const { parsePsdToNodes } = await import("./utils/psdImport");
           const result = await parsePsdToNodes(file);
           
           clear();
           setPage({ width: result.width || 1080, height: result.height || 1350, background: "#ffffff" });
           addNodes(result.nodes);
           pushHistory();
           showToast('PSD imported successfully!', 'success');
       } catch (e) {
           logger.error("PSD Load Error", e);
           showToast('Failed to load PSD: ' + e.message, 'error');
       } finally {
           setIsLoading(false);
       }
    }
  };

  const doImport = () => {
     const input = document.createElement('input');
     input.type = 'file';
     input.accept = '.html,.psd,.json';
     input.onchange = async (e) => {
        const file = e.target.files[0];
        if(!file) return;
        
        if (file.name.endsWith(".html")) {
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
        } else if (file.name.toLowerCase().endsWith('.psd')) {
            setIsLoading(true);
            setLoadingMessage('Importing PSD file...');
            try {
                logger.info("📄 Importing PSD via menu...");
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
            } catch (err) {
                logger.error("PSD Load Error", err);
                showToast('Failed to load PSD: ' + err.message, 'error');
            } finally {
                setIsLoading(false);
            }
        }
     };
     input.click();
  };
  
  const finishImport = async () => {
    setWizOpen(false);
    setIsLoading(true);
    setLoadingMessage('Importing HTML design...');
    
    try {
      clear(); 
      if(wizDetected) {
          setPage({ width: wizState.customW, height: wizState.customH, background: "#ffffff" });
      }
      const { nodes } = await importHtmlToNodes(htmlText, wizState);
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
        } else if (format === 'pdf') {
            await exportStageToPDF(stage, { nodes, page, fileName });
        }
        showToast(`Exported as ${format.toUpperCase()} successfully!`, 'success');
    } catch (error) {
        logger.error("Export failed:", error);
        showToast('Export failed: ' + error.message, 'error');
    } finally {
        setIsLoading(false);
    }
  };

  return (
    <div 
      className="app"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      <TopMenu 
        onImport={doImport} 
        onExport={handleExport} 
        panelVisibility={panelVisibility} 
        onTogglePanel={togglePanel} 
        onOpenAdjustment={setActiveAdjustment} /* Pass Handler */
      />
      <div className="workspace" style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {panelVisibility.toolbar && <Toolbar />}
        <div className="main-content-layout" style={{ flex: 1 }}>
        <ResizableLayout
            left={panelVisibility.layers ? (
            <div className="panel" style={{ height: "100%" }}>
                <div className="panelTitle">LAYERS</div>
                <LayerPanel stageRef={stageRef} />
            </div>
            ) : null}
              center={
              <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
                  <ToolOptionsBar />
                  <ErrorBoundary>
                    <CanvasStage stageRef={stageRef} />
                  </ErrorBoundary>
                  <StatusBar />
              </div>
              }
              right={panelVisibility.properties ? <RightPanel /> : null}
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
      {panelVisibility.shortcuts && (
        <ShortcutsModal onClose={() => togglePanel('shortcuts')} />
      )}
      
      {/* Adjustments Dialog (Modal) */}
      {activeAdjustment && (
        <AdjustmentsDialog 
            type={activeAdjustment} 
            onClose={() => setActiveAdjustment(null)} 
        />
      )}
      
      {/* Toast Notifications */}
      <ToastContainer />
      
      {/* Loading Overlay */}
      <LoadingOverlay show={isLoading} message={loadingMessage} />
    </div>
  );
}
