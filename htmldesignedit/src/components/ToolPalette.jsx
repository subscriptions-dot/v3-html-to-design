import React, { useState, useRef } from "react";
import { useEditorStore } from "../store/editorStore";

export default function ToolPalette() {
  const { activeTool, setActiveTool, activeColor } = useEditorStore();
  const [position, setPosition] = useState({ x: 16, y: 80 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [shapeMenu, setShapeMenu] = useState(false);
  const paletteRef = useRef(null);

  // Shape sub-tools
  const shapeTools = [
    { id: "rect", icon: "▢", label: "Rectangle", shortcut: "M" },
    { id: "ellipse", icon: "○", label: "Ellipse" },
    { id: "polygon", icon: "⬡", label: "Polygon" },
    { id: "star", icon: "★", label: "Star" },
  ];

  const tools = [
    { id: "select", icon: "↖️", label: "Selection Tool", shortcut: "V", color: "#fff" },
    { id: "direct-select", icon: "↗️", label: "Direct Selection", shortcut: "A", color: "#fff", disabled: true },
    { id: "pen", icon: "🖊️", label: "Pen Tool", shortcut: "P", color: "#fff", disabled: true },
    { id: "text", icon: "T", label: "Text Tool", shortcut: "T", color: "#fff" },
    { id: "line", icon: "📏", label: "Line Tool", shortcut: "L", color: "#fff" },
    { id: "shape", icon: "▢", label: "Shape Tools", shortcut: "M", color: "#fff", hasSubmenu: true },
    { id: "brush", icon: "🖌️", label: "Brush Tool", shortcut: "B", color: "#fff", disabled: true },
    { id: "eraser", icon: "🧽", label: "Eraser", shortcut: "E", color: "#fff", disabled: true },
    { id: "crop", icon: "✂️", label: "Crop Tool", shortcut: "C", color: "#4CAF50" },
    { id: "eyedropper", icon: "💧", label: "Eyedropper", shortcut: "I", color: "#fff" },
    { id: "hand", icon: "✋", label: "Hand Tool", shortcut: "Space", color: "#fff", info: "Use Space+Drag" },
    { id: "zoom", icon: "🔍", label: "Zoom", shortcut: "Z", color: "#fff", info: "Alt+Wheel" },
  ];

  const handleToolClick = (tool) => {
    if (tool.disabled) {
      alert(`${tool.label} coming soon! 🚧`);
      return;
    }
    
    if (tool.hasSubmenu) {
      setShapeMenu(!shapeMenu);
      return;
    }
    
    // Hand tool is just a mode, usually spacebar, but we can set it
    if (tool.id === 'hand') {
       alert("Pro Tip: Hold SPACE bar to pan anytime! ✋");
       return;
    }

    setShapeMenu(false);
    setActiveTool(tool.id);
  };

  const handleMouseDown = (e) => {
    if (e.target === paletteRef.current || e.target.closest('.drag-handle')) {
      setIsDragging(true);
      setDragOffset({
        x: e.clientX - position.x,
        y: e.clientY - position.y
      });
    }
  };

  const handleMouseMove = (e) => {
    if (isDragging) {
      let newX = e.clientX - dragOffset.x;
      let newY = e.clientY - dragOffset.y;
      
      // Snap to edges
      const snapThreshold = 20;
      const windowW = window.innerWidth;
      const windowH = window.innerHeight;
      const paletteW = 50;
      const paletteH = 600;
      
      if (newX < snapThreshold) newX = 16;
      if (newX > windowW - paletteW - snapThreshold) newX = windowW - paletteW - 16;
      if (newY < snapThreshold) newY = 16;
      if (newY > windowH - paletteH - snapThreshold) newY = windowH - paletteH - 16;
      
      setPosition({ x: newX, y: newY });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  React.useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, dragOffset]);

  return (
    <>
      <div 
        ref={paletteRef}
        onMouseDown={handleMouseDown}
        style={{
          position: "fixed",
          left: position.x,
          top: position.y,
          width: 50,
          background: "linear-gradient(180deg, #2d2d2d 0%, #252525 100%)",
          borderRadius: 12,
          padding: "8px 0",
          boxShadow: "0 4px 20px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
          border: "1px solid rgba(255,255,255,0.08)",
          zIndex: 10000,
          display: "flex",
          flexDirection: "column",
          gap: 2,
          cursor: isDragging ? 'grabbing' : 'grab',
          pointerEvents: 'all',
          userSelect: 'none'
        }}
      >
        {/* Drag Handle */}
        <div className="drag-handle" style={{
          height: 6,
          borderRadius: '4px 4px 0 0',
          background: 'rgba(255,255,255,0.05)',
          margin: '0 8px 4px',
          cursor: 'grab'
        }} />

        {tools.map((tool, idx) => (
          <React.Fragment key={tool.id}>
            {(idx === 6 || idx === 10) && (
              <div style={{
                height: 1,
                background: "rgba(255,255,255,0.1)",
                margin: "4px 8px"
              }} />
            )}
            
            <button
              onClick={() => handleToolClick(tool)}
              onMouseDown={(e) => e.stopPropagation()} // Prevent drag on button click
              title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''}${tool.info ? ` - ${tool.info}` : ''}`}
              style={{
                width: "100%",
                height: 42,
                border: "none",
                background: activeTool === tool.id 
                  ? "linear-gradient(90deg, rgba(76, 175, 255, 0.3) 0%, rgba(76, 175, 255, 0.15) 100%)"
                  : "transparent",
                color: tool.disabled ? "rgba(255,255,255,0.3)" : tool.color,
                fontSize: 20,
                cursor: tool.disabled ? "not-allowed" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.2s ease",
                borderRadius: 6,
                margin: "0 4px",
                position: "relative",
                opacity: tool.disabled ? 0.4 : 1,
                pointerEvents: "all"
              }}
              onMouseEnter={(e) => {
                if (!tool.disabled && activeTool !== tool.id) {
                  e.currentTarget.style.background = "rgba(255,255,255,0.08)";
                }
              }}
              onMouseLeave={(e) => {
                if (activeTool !== tool.id) {
                  e.currentTarget.style.background = "transparent";
                }
              }}
            >
              <span style={{ pointerEvents: 'none' }}>
                {tool.icon}
              </span>
              
              {tool.hasSubmenu && (
                <div style={{
                  position: "absolute",
                  right: 2,
                  bottom: 2,
                  width: 0,
                  height: 0,
                  borderLeft: '4px solid transparent',
                  borderRight: '4px solid transparent',
                  borderTop: '4px solid rgba(255,255,255,0.6)'
                }} />
              )}

              {activeTool === tool.id && (
                <div style={{
                  position: "absolute",
                  left: 2,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 3,
                  height: 20,
                  background: "#4CAF50",
                  borderRadius: "0 2px 2px 0"
                }} />
              )}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Shape Submenu */}
      {shapeMenu && (
        <div 
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            left: position.x + 60,
            top: position.y + 200,
            background: "linear-gradient(180deg, #2d2d2d 0%, #252525 100%)",
            borderRadius: 8,
            padding: "4px",
            boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
            border: "1px solid rgba(255,255,255,0.08)",
            zIndex: 10001,
            display: "flex",
            flexDirection: "column",
            gap: 2,
            pointerEvents: "all"
          }}
        >
          {shapeTools.map(shape => (
            <button
              key={shape.id}
              onClick={() => {
                setActiveTool(shape.id);
                setShapeMenu(false);
              }}
              style={{
                padding: "8px 16px",
                border: "none",
                background: "transparent",
                color: "#fff",
                fontSize: 14,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 8,
                borderRadius: 4,
                whiteSpace: "nowrap",
                pointerEvents: "all"
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.08)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              <span style={{ fontSize: 18 }}>{shape.icon}</span>
              <span>{shape.label}</span>
              {shape.shortcut && (
                <span style={{ 
                  marginLeft: 'auto', 
                  fontSize: 11, 
                  color: 'rgba(255,255,255,0.5)' 
                }}>
                  {shape.shortcut}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
