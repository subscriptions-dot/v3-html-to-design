import React, { useState } from "react";
import { useEditorStore } from "../store/editorStore";
import { exportStageAsBlob, exportStageToPDF, downloadBlob } from "../io/exporters";
import { exportAsPureVectorSVG, exportAsHybridSVG } from "../io/svgExporter";
import NewProjectDialog from "./NewProjectDialog";

export default function FileMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const { nodes, page, clear, pushHistory } = useEditorStore();

  const getStage = () => {
    return window.konvaStageRef?.current;
  };

  const handleExport = async (format, scale) => {
    const stage = getStage();
    if (!stage) {
      alert('Canvas not found');
      return;
    }
    
    try {
      const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-').replace('T', '_');
      const blob = await exportStageAsBlob(stage, { format, pixelRatio: scale });
      downloadBlob(blob, `design_${timestamp}_${scale}x.${format}`);
      setIsOpen(false);
    } catch (err) {
      console.error(err);
      alert(`Export failed: ${err.message}`);
    }
  };

  const handleSVGExport = async () => {
    const stage = getStage();
    try {
      const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-').replace('T', '_');
      
      // Use hybrid SVG (background image + vector overlays)
      const blob = await exportAsHybridSVG(nodes, page, stage);
      
      downloadBlob(blob, `design_${timestamp}.svg`);
      setIsOpen(false);
      
      console.info('✅ Hybrid SVG Export:\n' +
        '📦 Background: High-res image layer\n' +
        '✏️ Text & Shapes: Editable vectors\n' +
        '💡 Open in Illustrator - fully visible!');
    } catch (err) {
      console.error(err);
      alert(`SVG Export failed: ${err.message}`);
    }
  };

  const handlePDFExport = async () => {
    const stage = getStage();
    if (!stage) {
      alert('Canvas not found');
      return;
    }
    
    try {
      const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-').replace('T', '_');
      await exportStageToPDF(stage, { 
        nodes, 
        page, 
        fileName: `design_${timestamp}.pdf` 
      });
      setIsOpen(false);
    } catch (err) {
      console.error(err);
      alert(`PDF Export failed: ${err.message}`);
    }
  };

  const handleFigmaExport = () => {
    const message = `Figma Import Guide:\n\n` +
      `1. Export as SVG (button above)\n` +
      `2. In Figma: File → Place Image → Select your SVG\n` +
      `3. Your design will import as editable vectors!\n\n` +
      `✨ Tip: SVG preserves all shapes, text, and colors perfectly.`;
    alert(message);
    setIsOpen(false);
  };

  const handleEPSExport = () => {
    const message = `EPS Export Guide:\n\n` +
      `EPS is a legacy format. For best results:\n\n` +
      `1. Export as SVG (recommended)\n` +
      `2. Open SVG in Adobe Illustrator\n` +
      `3. Save As → EPS format\n\n` +
      `✨ SVG is supported by all modern design tools and offers better compatibility.`;
    alert(message);
    setIsOpen(false);
  };


  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button 
        className="btn"
        onClick={() => setIsOpen(!isOpen)}
        style={{ fontWeight: 600 }}
      >
        File ▾
      </button>

      {isOpen && (
        <>
          {/* Backdrop */}
          <div 
            onClick={() => setIsOpen(false)}
            style={{
              position: 'fixed',
              top: 0, left: 0, right: 0, bottom: 0,
              zIndex: 999
            }}
          />

          {/* Menu */}
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: 4,
            background: '#1a1a1a',
            border: '1px solid #333',
            borderRadius: 4,
            minWidth: 200,
            zIndex: 1000,
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
          }}>
            <button
              className="menu-item"
              onClick={() => {
                setNewDialogOpen(true);
                setIsOpen(false);
              }}
              style={{
                width: '100%',
                padding: '8px 16px',
                background: 'none',
                border: 'none',
                color: 'white',
                textAlign: 'left',
                cursor: 'pointer',
                fontSize: 13
              }}
              onMouseEnter={(e) => e.target.style.background = '#333'}
              onMouseLeave={(e) => e.target.style.background = 'none'}
            >
              New...
            </button>

            <div style={{ height: 1, background: '#333', margin: '4px 0' }} />

            {/* Export Submenu */}
            <div
              style={{ position: 'relative' }}
              onMouseEnter={() => setExportOpen(true)}
              onMouseLeave={() => setExportOpen(false)}
            >
              <button
                className="menu-item"
                style={{
                  width: '100%',
                  padding: '8px 16px',
                  background: exportOpen ? '#333' : 'none',
                  border: 'none',
                  color: 'white',
                  textAlign: 'left',
                  cursor: 'pointer',
                  fontSize: 13,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span>Export</span>
                <span>▸</span>
              </button>

              {exportOpen && (
                <div style={{
                  position: 'absolute',
                  top: 0,
                  left: '100%',
                  marginLeft: 4,
                  background: '#1a1a1a',
                  border: '1px solid #333',
                  borderRadius: 4,
                  minWidth: 150,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                }}>
                  <button
                    onClick={() => handleExport('png', 1)}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    PNG (1x)
                  </button>
                  <button
                    onClick={() => handleExport('png', 2)}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    PNG (2x)
                  </button>
                  <button
                    onClick={() => handleExport('png', 3)}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    PNG (3x)
                  </button>

                  <div style={{ height: 1, background: '#333', margin: '4px 0' }} />

                  <button
                    onClick={() => handleExport('jpg', 1)}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    JPG (1x)
                  </button>
                  <button
                    onClick={() => handleExport('jpg', 2)}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    JPG (2x)
                  </button>
                  <button
                    onClick={() => handleExport('jpg', 3)}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    JPG (3x)
                  </button>

                  <div style={{ height: 1, background: '#333', margin: '4px 0' }} />

                  <button
                    onClick={handleSVGExport}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    SVG
                  </button>
                  <button
                    onClick={handlePDFExport}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    PDF
                  </button>
                  <button
                    onClick={handleEPSExport}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    EPS
                  </button>
                  <button
                    onClick={handleFigmaExport}
                    style={{
                      width: '100%',
                      padding: '8px 16px',
                      background: 'none',
                      border: 'none',
                      color: 'white',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 13
                    }}
                    onMouseEnter={(e) => e.target.style.background = '#333'}
                    onMouseLeave={(e) => e.target.style.background = 'none'}
                  >
                    Figma (JSON)
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
      
      {/* New Project Dialog */}
      {newDialogOpen && <NewProjectDialog onClose={() => setNewDialogOpen(false)} />}
    </div>
  );
}
