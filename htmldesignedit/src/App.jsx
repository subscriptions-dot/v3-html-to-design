import React, { useRef, useEffect, useState } from "react";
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

  // Apply theme class to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Auto-save every 30 seconds
  useEffect(() => {
    const autoSaveInterval = setInterval(() => {
      const { autoSave, nodes } = useEditorStore.getState();
      if (nodes.length > 0) {
        autoSave();
        console.log('Auto-saved project');
      }
    }, 30000);
    return () => clearInterval(autoSaveInterval);
  }, []);

  // Load auto-saved project on startup
  useEffect(() => {
    const { loadAutoSave, nodes } = useEditorStore.getState();
    if (nodes.length === 0) {
      const hasAutoSave = localStorage.getItem('webcanvas_autosave');
      if (hasAutoSave) {
        const shouldLoad = window.confirm('An auto-saved project was found. Would you like to restore it?');
        if (shouldLoad) {
          loadAutoSave();
        }
      }
    }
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

  useEffect(() => {
    // pushHistory(); // Initial
  }, []);

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (file.type === "text/html" || file.name.endsWith(".html")) {
      const text = await file.text();
      setHtmlText(text);
      const analyzed = await analyzeHtmlForWizard(text);
      setWizDetected(analyzed.detected);
      setWizState((s) => ({ ...s, customW: analyzed.detected.width, customH: analyzed.detected.height }));
      setWizOpen(true);
      return;
    }

    if (file.name.endsWith(".psd")) {
       import('ag-psd').then(async (agPsd) => {
           try {
             const buffer = await file.arrayBuffer();
             const psd = agPsd.readPsd(buffer);
             
             clear();
             setPage({ width: psd.width, height: psd.height, background: "#ffffff" });
             
             const newNodes = [];
             const traverseInfo = (children, parentId = null) => {
                [...children].reverse().forEach((layer) => {
                    if (layer.hidden) return;

                    const id = nanoid();
                    const common = {
                        id,
                        parentId,
                        name: layer.name,
                        visible: !layer.hidden,
                        opacity: layer.opacity != null ? layer.opacity : 1,
                        x: layer.left || 0,
                        y: layer.top || 0,
                        w: layer.width,
                        h: layer.height,
                        rotation: 0,
                        locked: false,
                    };

if (layer.canvas) {
                          common.type = 'image';
                          common.src = layer.canvas.toDataURL();
                      } else if (layer.text) {
                          common.type = 'text';
                          common.text = layer.text.text;
                          common.fontSize = (layer.text.style?.fontSize) || 24;
                          common.fill = layer.text.style?.fillColor ? 
                               `rgba(${layer.text.style.fillColor.r}, ${layer.text.style.fillColor.g}, ${layer.text.style.fillColor.b}, ${layer.text.style.fillColor.a || 1})` : '#000000';
                          common.fontFamily = layer.text.style?.font?.name || 'Arial';
                          common.width = Math.max(layer.width || 200, common.text.length * common.fontSize * 0.6);
                      } else {
                         common.type = 'rect'; 
                         common.fill = 'transparent';
                    }
                    
                    if (layer.children) {
                        common.type = 'group';
                        newNodes.push(common);
                        traverseInfo(layer.children, id);
                    } else {
                        newNodes.push(common);
                    }
                });
            };
            
            if (psd.children) traverseInfo(psd.children);
            else if (psd.canvas) traverseInfo([psd]);
            
            addNodes(newNodes);
            pushHistory();
           } catch(err) {
               console.error("PSD Load Error", err);
               alert("Failed to load PSD");
           }
       });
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
          const text = await file.text();
          setHtmlText(text);
          const analyzed = await analyzeHtmlForWizard(text);
          setWizDetected(analyzed.detected);
          setWizState((s) => ({ ...s, customW: analyzed.detected.width, customH: analyzed.detected.height }));
          setWizOpen(true);
        } else if (file.name.endsWith(".psd")) {
            import('ag-psd').then(async (agPsd) => {
                const buffer = await file.arrayBuffer();
                const psd = agPsd.readPsd(buffer);
                clear();
                setPage({ width: psd.width, height: psd.height, background: "#ffffff" });
                const newNodes = [];
                const traverseInfo = (children, parentId = null) => {
                    [...children].reverse().forEach((layer) => {
                        if (layer.hidden) return;
                        const id = nanoid();
                        const common = {
                            id, parentId, name: layer.name,
                            visible: !layer.hidden, opacity: layer.opacity != null ? layer.opacity : 1,
                            x: layer.left || 0, y: layer.top || 0,
                            w: layer.width, h: layer.height, rotation: 0, locked: false,
                        };
if (layer.canvas) {
                              common.type = 'image'; common.src = layer.canvas.toDataURL();
                          } else if (layer.text) {
                              common.type = 'text'; common.text = layer.text.text;
                              common.fontSize = (layer.text.style?.fontSize) || 24;
                              common.fill = layer.text.style?.fillColor ? `rgba(${layer.text.style.fillColor.r}, ${layer.text.style.fillColor.g}, ${layer.text.style.fillColor.b}, 1)` : '#000000';
                              common.fontFamily = layer.text.style?.font?.name || 'Arial';
                              common.width = Math.max(layer.width || 200, common.text.length * common.fontSize * 0.6);
                          } else { common.type = 'rect'; common.fill = 'transparent'; }
                        
                        if (layer.children) {
                            common.type = 'group'; newNodes.push(common);
                            traverseInfo(layer.children, id);
                        } else { newNodes.push(common); }
                    });
                };
                if (psd.children) traverseInfo(psd.children);
                else if (psd.canvas) traverseInfo([psd]);
                
                addNodes(newNodes);
                pushHistory();
            });
        }
     };
     input.click();
  };
  
  const finishImport = async () => {
    setWizOpen(false);
    clear(); 
    if(wizDetected) {
        setPage({ width: wizState.customW, height: wizState.customH, background: "#ffffff" });
    }
    const { nodes } = await importHtmlToNodes(htmlText, wizState);
    addNodes(nodes);
    pushHistory();
    setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
        // Auto-select first visual layer to populate properties
        const visualNodes = nodes.filter(n => !n.locked && n.visible);
        if (visualNodes.length > 0) {
            useEditorStore.getState().setSelected(visualNodes[visualNodes.length-1].id);
        }
    }, 100);
  };

  const handleExport = async (format) => {
    const stage = stageRef.current;
    if (!stage) return;
    
    const { nodes, page } = useEditorStore.getState();
    const fileName = `design.${format}`;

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
    } catch (error) {
        console.error("Export failed:", error);
        alert("Export failed. See console for details.");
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
                  <CanvasStage stageRef={stageRef} />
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
    </div>
  );
}
