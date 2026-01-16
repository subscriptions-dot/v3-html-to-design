import React, { useState, useEffect, useCallback } from 'react';
import { useEditorStore } from '../store/editorStore';

export default function GradientEditorPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;
  
  const [gradientType, setGradientType] = useState('linear');
  const [colorStops, setColorStops] = useState([
    { position: 0, color: '#ff0000', opacity: 100 },
    { position: 100, color: '#0000ff', opacity: 100 }
  ]);
  const [angle, setAngle] = useState(0);
  const [selectedStopIndex, setSelectedStopIndex] = useState(0);
  const [isDraggingStop, setIsDraggingStop] = useState(false);

  // Load existing gradient from node
  useEffect(() => {
    if (selectedNode) {
      // Check for existing linear gradient
      if (selectedNode.fillLinearGradientColorStops) {
        setGradientType('linear');
        const stops = selectedNode.fillLinearGradientColorStops;
        const newStops = [];
        for (let i = 0; i < stops.length; i += 2) {
          newStops.push({
            position: stops[i] * 100,
            color: stops[i + 1],
            opacity: 100
          });
        }
        if (newStops.length > 0) setColorStops(newStops);
      }
      // Check for existing radial gradient
      else if (selectedNode.fillRadialGradientColorStops) {
        setGradientType('radial');
        const stops = selectedNode.fillRadialGradientColorStops;
        const newStops = [];
        for (let i = 0; i < stops.length; i += 2) {
          newStops.push({
            position: stops[i] * 100,
            color: stops[i + 1],
            opacity: 100
          });
        }
        if (newStops.length > 0) setColorStops(newStops);
      }
    }
  }, [selectedNode?.id]);

  if (!selectedNode || (selectedNode.type !== 'rect' && selectedNode.type !== 'circle' && selectedNode.type !== 'polygon' && selectedNode.type !== 'star')) {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        color: 'var(--text-secondary)',
        fontFamily: '"Open Sans", sans-serif',
        fontSize: '12px'
      }}>
        Select a shape to apply gradients
      </div>
    );
  }

  // Build gradient CSS for preview
  const buildGradientCSS = () => {
    const sortedStops = [...colorStops].sort((a, b) => a.position - b.position);
    const stopsStr = sortedStops.map(s => `${s.color} ${s.position}%`).join(', ');
    
    if (gradientType === 'linear') {
      return `linear-gradient(${angle}deg, ${stopsStr})`;
    } else {
      return `radial-gradient(circle, ${stopsStr})`;
    }
  };

  // Handle stop position change via drag
  const handleStopDrag = (e, index) => {
    const slider = e.currentTarget.parentElement;
    const rect = slider.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percent = Math.max(0, Math.min(100, (x / rect.width) * 100));
    
    setColorStops(prev => {
      const newStops = [...prev];
      newStops[index] = { ...newStops[index], position: Math.round(percent) };
      return newStops;
    });
  };

  // Add new color stop
  const addColorStop = (position) => {
    // Find colors to interpolate
    const sortedStops = [...colorStops].sort((a, b) => a.position - b.position);
    let leftStop = sortedStops[0];
    let rightStop = sortedStops[sortedStops.length - 1];
    
    for (let i = 0; i < sortedStops.length - 1; i++) {
      if (sortedStops[i].position <= position && sortedStops[i + 1].position >= position) {
        leftStop = sortedStops[i];
        rightStop = sortedStops[i + 1];
        break;
      }
    }
    
    // Simple interpolation - just use left color for now
    const newStop = {
      position: Math.round(position),
      color: leftStop.color,
      opacity: 100
    };
    
    setColorStops(prev => [...prev, newStop]);
    setSelectedStopIndex(colorStops.length);
  };

  // Remove selected color stop
  const removeSelectedStop = () => {
    if (colorStops.length <= 2) return; // Keep minimum 2 stops
    setColorStops(prev => prev.filter((_, i) => i !== selectedStopIndex));
    setSelectedStopIndex(Math.max(0, selectedStopIndex - 1));
  };

  // Apply gradient to shape
  const applyGradient = () => {
    const sortedStops = [...colorStops].sort((a, b) => a.position - b.position);
    const konvaStops = sortedStops.flatMap(s => [s.position / 100, s.color]);
    
    const w = selectedNode.w || selectedNode.width || selectedNode.radius * 2 || 100;
    const h = selectedNode.h || selectedNode.height || selectedNode.radius * 2 || 100;
    
    if (gradientType === 'linear') {
      const rad = (angle * Math.PI) / 180;
      const startX = w / 2 - (Math.cos(rad) * w) / 2;
      const startY = h / 2 - (Math.sin(rad) * h) / 2;
      const endX = w / 2 + (Math.cos(rad) * w) / 2;
      const endY = h / 2 + (Math.sin(rad) * h) / 2;

      updateNode(selectedNode.id, {
        fillLinearGradientStartPoint: { x: startX, y: startY },
        fillLinearGradientEndPoint: { x: endX, y: endY },
        fillLinearGradientColorStops: konvaStops,
        fill: undefined,
        fillRadialGradientStartPoint: undefined,
        fillRadialGradientEndPoint: undefined,
        fillRadialGradientStartRadius: undefined,
        fillRadialGradientEndRadius: undefined,
        fillRadialGradientColorStops: undefined
      }, { withHistory: true });
    } else {
      updateNode(selectedNode.id, {
        fillRadialGradientStartPoint: { x: w / 2, y: h / 2 },
        fillRadialGradientEndPoint: { x: w / 2, y: h / 2 },
        fillRadialGradientStartRadius: 0,
        fillRadialGradientEndRadius: Math.max(w, h) / 2,
        fillRadialGradientColorStops: konvaStops,
        fill: undefined,
        fillLinearGradientStartPoint: undefined,
        fillLinearGradientEndPoint: undefined,
        fillLinearGradientColorStops: undefined
      }, { withHistory: true });
    }
  };

  const removeGradient = () => {
    updateNode(selectedNode.id, {
      fill: '#cccccc',
      fillLinearGradientStartPoint: undefined,
      fillLinearGradientEndPoint: undefined,
      fillLinearGradientColorStops: undefined,
      fillRadialGradientStartPoint: undefined,
      fillRadialGradientEndPoint: undefined,
      fillRadialGradientStartRadius: undefined,
      fillRadialGradientEndRadius: undefined,
      fillRadialGradientColorStops: undefined
    }, { withHistory: true });
  };

  const hasGradient = selectedNode.fillLinearGradientColorStops || selectedNode.fillRadialGradientColorStops;
  const selectedStop = colorStops[selectedStopIndex];

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      backgroundColor: 'var(--bg-secondary)',
      fontFamily: '"Open Sans", sans-serif',
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div style={{
        padding: '10px 12px',
        borderBottom: '1px solid var(--border-color)',
        fontWeight: 600,
        fontSize: 11,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        color: 'var(--text-secondary)',
        display: 'flex',
        alignItems: 'center',
        gap: 8
      }}>
        <span style={{ fontSize: 14 }}>🎨</span>
        GRADIENT
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        
        {/* Gradient Type Selector (Illustrator style) */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>Type:</div>
          <div style={{ display: 'flex', gap: 4 }}>
            {['linear', 'radial'].map(type => (
              <button
                key={type}
                onClick={() => setGradientType(type)}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  backgroundColor: gradientType === type ? 'var(--accent-color)' : 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '3px',
                  color: gradientType === type ? '#fff' : 'var(--text-primary)',
                  fontSize: '11px',
                  cursor: 'pointer',
                  textTransform: 'capitalize'
                }}
              >
                {type === 'linear' ? '⬌' : '◎'} {type}
              </button>
            ))}
          </div>
        </div>

        {/* Gradient Slider with Color Stops (Illustrator style) */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>Gradient Slider:</div>
          <div 
            style={{
              position: 'relative',
              height: 24,
              background: buildGradientCSS(),
              borderRadius: 4,
              border: '1px solid var(--border-color)',
              cursor: 'crosshair'
            }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const percent = (x / rect.width) * 100;
              addColorStop(percent);
            }}
          >
            {/* Color Stop Handles */}
            {colorStops.map((stop, index) => (
              <div
                key={index}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedStopIndex(index);
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setIsDraggingStop(true);
                  setSelectedStopIndex(index);
                  
                  const slider = e.currentTarget.parentElement;
                  const handleMove = (moveE) => {
                    const rect = slider.getBoundingClientRect();
                    const x = moveE.clientX - rect.left;
                    const percent = Math.max(0, Math.min(100, (x / rect.width) * 100));
                    setColorStops(prev => {
                      const newStops = [...prev];
                      newStops[index] = { ...newStops[index], position: Math.round(percent) };
                      return newStops;
                    });
                  };
                  const handleUp = () => {
                    setIsDraggingStop(false);
                    document.removeEventListener('mousemove', handleMove);
                    document.removeEventListener('mouseup', handleUp);
                  };
                  document.addEventListener('mousemove', handleMove);
                  document.addEventListener('mouseup', handleUp);
                }}
                style={{
                  position: 'absolute',
                  left: `${stop.position}%`,
                  top: -4,
                  transform: 'translateX(-50%)',
                  width: 14,
                  height: 32,
                  cursor: 'ew-resize',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center'
                }}
              >
                {/* Diamond handle (Illustrator style) */}
                <div style={{
                  width: 10,
                  height: 10,
                  backgroundColor: stop.color,
                  border: selectedStopIndex === index ? '2px solid #fff' : '1px solid #666',
                  boxShadow: selectedStopIndex === index ? '0 0 0 1px #1a73e8' : 'none',
                  transform: 'rotate(45deg)',
                  marginTop: 2
                }} />
                {/* Pointer line */}
                <div style={{
                  width: 2,
                  height: 8,
                  backgroundColor: selectedStopIndex === index ? '#1a73e8' : '#666',
                  marginTop: 2
                }} />
              </div>
            ))}
          </div>
          
          {/* Stop position indicator */}
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            fontSize: 10, 
            color: 'var(--text-tertiary)',
            marginTop: 4 
          }}>
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </div>

        {/* Selected Stop Editor */}
        {selectedStop && (
          <div style={{ 
            marginBottom: 16, 
            padding: 10, 
            backgroundColor: 'var(--bg-tertiary)', 
            borderRadius: 4,
            border: '1px solid var(--border-color)'
          }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
              Stop: {selectedStopIndex + 1} of {colorStops.length}
            </div>
            
            {/* Color */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)', width: 50 }}>Color:</span>
              <input
                type="color"
                value={selectedStop.color}
                onChange={(e) => {
                  setColorStops(prev => {
                    const newStops = [...prev];
                    newStops[selectedStopIndex] = { ...newStops[selectedStopIndex], color: e.target.value };
                    return newStops;
                  });
                }}
                style={{
                  width: 40,
                  height: 24,
                  cursor: 'pointer',
                  border: '1px solid var(--border-color)',
                  borderRadius: 3,
                  backgroundColor: 'transparent',
                  padding: 0
                }}
              />
              <input
                type="text"
                value={selectedStop.color.toUpperCase()}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^#[0-9A-Fa-f]{0,6}$/.test(val)) {
                    setColorStops(prev => {
                      const newStops = [...prev];
                      newStops[selectedStopIndex] = { ...newStops[selectedStopIndex], color: val };
                      return newStops;
                    });
                  }
                }}
                style={{
                  flex: 1,
                  padding: '4px 6px',
                  backgroundColor: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 3,
                  color: 'var(--text-primary)',
                  fontSize: 11,
                  fontFamily: 'monospace'
                }}
              />
            </div>
            
            {/* Location */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)', width: 50 }}>Location:</span>
              <input
                type="range"
                min="0"
                max="100"
                value={selectedStop.position}
                onChange={(e) => {
                  setColorStops(prev => {
                    const newStops = [...prev];
                    newStops[selectedStopIndex] = { ...newStops[selectedStopIndex], position: parseInt(e.target.value) };
                    return newStops;
                  });
                }}
                style={{ flex: 1 }}
              />
              <span style={{ fontSize: 11, color: 'var(--accent-color)', width: 35, textAlign: 'right' }}>
                {Math.round(selectedStop.position)}%
              </span>
            </div>
            
            {/* Opacity */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)', width: 50 }}>Opacity:</span>
              <input
                type="range"
                min="0"
                max="100"
                value={selectedStop.opacity}
                onChange={(e) => {
                  setColorStops(prev => {
                    const newStops = [...prev];
                    newStops[selectedStopIndex] = { ...newStops[selectedStopIndex], opacity: parseInt(e.target.value) };
                    return newStops;
                  });
                }}
                style={{ flex: 1 }}
              />
              <span style={{ fontSize: 11, color: 'var(--accent-color)', width: 35, textAlign: 'right' }}>
                {selectedStop.opacity}%
              </span>
            </div>
            
            {/* Delete Stop Button */}
            {colorStops.length > 2 && (
              <button
                onClick={removeSelectedStop}
                style={{
                  marginTop: 8,
                  padding: '4px 8px',
                  backgroundColor: 'transparent',
                  border: '1px solid var(--border-color)',
                  borderRadius: 3,
                  color: '#ff6b6b',
                  fontSize: 10,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                🗑️ Delete Stop
              </button>
            )}
          </div>
        )}

        {/* Angle (Linear only) */}
        {gradientType === 'linear' && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Angle:</span>
              <span style={{ fontSize: 11, color: 'var(--accent-color)' }}>{angle}°</span>
            </div>
            <input
              type="range"
              min="0"
              max="360"
              value={angle}
              onChange={(e) => setAngle(parseInt(e.target.value))}
              style={{ width: '100%', cursor: 'pointer' }}
            />
          </div>
        )}

        {/* Preview */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>Preview:</div>
          <div
            style={{
              width: '100%',
              height: 60,
              borderRadius: 4,
              border: '1px solid var(--border-color)',
              background: buildGradientCSS()
            }}
          />
        </div>

        {/* Apply Button */}
        <button
          onClick={applyGradient}
          style={{
            width: '100%',
            padding: '10px',
            backgroundColor: 'var(--accent-color)',
            border: 'none',
            borderRadius: '4px',
            color: '#fff',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            marginBottom: 8
          }}
        >
          Apply Gradient
        </button>

        {/* Remove Gradient Button */}
        {hasGradient && (
          <button
            onClick={removeGradient}
            style={{
              width: '100%',
              padding: '10px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: '4px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Remove Gradient
          </button>
        )}

        {/* Tips */}
        <div style={{
          marginTop: 16,
          padding: 10,
          backgroundColor: 'var(--bg-tertiary)',
          borderRadius: 4,
          border: '1px solid var(--border-color)'
        }}>
          <div style={{ fontSize: 10, color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
            <strong style={{ color: 'var(--text-secondary)' }}>Tips:</strong><br/>
            • Click on slider to add color stops<br/>
            • Drag stops to reposition<br/>
            • Select a stop to edit its color
          </div>
        </div>
      </div>
    </div>
  );
}
