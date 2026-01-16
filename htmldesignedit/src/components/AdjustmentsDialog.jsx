import React, { useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../store/editorStore';

const ModalOverlay = ({ children, onClose }) => (
  <div style={{
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 9999,
    display: 'flex', alignItems: 'center', justifyContent: 'center'
  }} onClick={onClose}>
    <div style={{
      backgroundColor: '#2a2a2a', minWidth: '400px', borderRadius: '6px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.6)', border: '1px solid #444',
      overflow: 'hidden'
    }} onClick={e => e.stopPropagation()}>
      {children}
    </div>
  </div>
);

const SliderRow = ({ label, value, min, max, step = 1, onChange, displayValue, unit = '' }) => (
  <div style={{ marginBottom: '16px' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '11px', color: '#ccc' }}>
      <span style={{ fontWeight: 500 }}>{label}</span>
      <span style={{ fontFamily: 'monospace', color: '#1a73e8' }}>
        {displayValue !== undefined ? displayValue : Math.round(value)}{unit}
      </span>
    </div>
    <input 
      type="range" min={min} max={max} step={step} value={value} 
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={{ 
        width: '100%', 
        accentColor: '#1a73e8',
        height: '4px',
        cursor: 'pointer'
      }} 
    />
  </div>
);

// --- Real Histogram Component ---
const Histogram = ({ imageData, channel = 'rgb' }) => {
  const canvasRef = useRef(null);
  
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageData) return;
    
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    
    // Calculate histogram
    const histogram = {
      r: new Array(256).fill(0),
      g: new Array(256).fill(0),
      b: new Array(256).fill(0)
    };
    
    for (let i = 0; i < imageData.data.length; i += 4) {
      histogram.r[imageData.data[i]]++;
      histogram.g[imageData.data[i + 1]]++;
      histogram.b[imageData.data[i + 2]]++;
    }
    
    // Find max for normalization
    const maxR = Math.max(...histogram.r);
    const maxG = Math.max(...histogram.g);
    const maxB = Math.max(...histogram.b);
    const maxVal = Math.max(maxR, maxG, maxB);
    
    // Draw
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, w, h);
    
    // Draw grid
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    
    // Draw histogram bars
    const barWidth = w / 256;
    
    const drawChannel = (data, color, alpha = 0.6) => {
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 256; i++) {
        const barHeight = (data[i] / maxVal) * h;
        ctx.fillRect(i * barWidth, h - barHeight, barWidth, barHeight);
      }
      ctx.globalAlpha = 1;
    };
    
    if (channel === 'rgb' || channel === 'r') drawChannel(histogram.r, '#ff4444');
    if (channel === 'rgb' || channel === 'g') drawChannel(histogram.g, '#44ff44');
    if (channel === 'rgb' || channel === 'b') drawChannel(histogram.b, '#4444ff');
    
  }, [imageData, channel]);

  return (
    <canvas 
      ref={canvasRef} 
      width={320} 
      height={120} 
      style={{ 
        background: '#111', 
        marginBottom: 12, 
        width: '100%', 
        borderRadius: '4px',
        border: '1px solid #333'
      }} 
    />
  );
};

// --- Curves Editor Component ---
const CurvesEditor = ({ points, onChange, channel = 'rgb' }) => {
  const canvasRef = useRef(null);
  const [dragging, setDragging] = useState(null);
  
  const drawCurve = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    
    ctx.clearRect(0, 0, w, h);
    
    // Background
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, w, h);
    
    // Grid
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const x = (w / 4) * i;
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    
    // Diagonal reference line
    ctx.strokeStyle = '#555';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // Draw curve
    ctx.strokeStyle = channel === 'r' ? '#ff4444' : channel === 'g' ? '#44ff44' : channel === 'b' ? '#4444ff' : '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    
    const sortedPoints = [...points].sort((a, b) => a.x - b.x);
    sortedPoints.forEach((pt, i) => {
      const x = (pt.x / 255) * w;
      const y = h - (pt.y / 255) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    
    // Draw control points
    sortedPoints.forEach(pt => {
      const x = (pt.x / 255) * w;
      const y = h - (pt.y / 255) * h;
      ctx.fillStyle = '#1a73e8';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  };
  
  useEffect(() => {
    drawCurve();
  }, [points, channel]);
  
  const handleMouseDown = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 255;
    const y = 255 - ((e.clientY - rect.top) / rect.height) * 255;
    
    // Find if clicking on existing point
    const clickedPoint = points.findIndex(pt => 
      Math.abs(pt.x - x) < 10 && Math.abs(pt.y - y) < 10
    );
    
    if (clickedPoint !== -1) {
      setDragging(clickedPoint);
    } else {
      // Add new point
      onChange([...points, { x: Math.round(x), y: Math.round(y) }]);
    }
  };
  
  const handleMouseMove = (e) => {
    if (dragging === null) return;
    
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(255, ((e.clientX - rect.left) / rect.width) * 255));
    const y = Math.max(0, Math.min(255, 255 - ((e.clientY - rect.top) / rect.height) * 255));
    
    const newPoints = [...points];
    newPoints[dragging] = { x: Math.round(x), y: Math.round(y) };
    onChange(newPoints);
  };
  
  const handleMouseUp = () => {
    setDragging(null);
  };
  
  return (
    <canvas 
      ref={canvasRef} 
      width={320} 
      height={320} 
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{ 
        background: '#111', 
        marginBottom: 12, 
        width: '100%', 
        borderRadius: '4px',
        border: '1px solid #333',
        cursor: dragging !== null ? 'grabbing' : 'crosshair'
      }} 
    />
  );
};

export default function AdjustmentsDialog({ type, onClose }) {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;
  
  const [values, setValues] = useState({});
  const [channel, setChannel] = useState('rgb');
  const [curvePoints, setCurvePoints] = useState([{ x: 0, y: 0 }, { x: 255, y: 255 }]);
  const initialRef = useRef({});

  // Initialize values
  useEffect(() => {
    if (!selectedNode) return;
    const filters = selectedNode.filters || {};
    
    let init = {};
    if (type === 'Brightness/Contrast') {
        init = { brightness: filters.brightness || 0, contrast: filters.contrast || 0 };
    } else if (type === 'Hue/Saturation') {
        init = { hue: filters.hue || 0, saturation: filters.saturation || 0, lightness: filters.luminance || 0 };
    } else if (type === 'Levels') {
        init = { inputMin: 0, inputMax: 255, gamma: 1.0, outputMin: 0, outputMax: 255 };
    } else if (type === 'Color Balance') {
        init = { 
          shadowsR: 0, shadowsG: 0, shadowsB: 0,
          midtonesR: 0, midtonesG: 0, midtonesB: 0,
          highlightsR: 0, highlightsG: 0, highlightsB: 0
        };
    } else if (type === 'Vibrance') {
        init = { vibrance: 0, saturation: filters.saturation || 0 };
    }

    setValues(init);
    initialRef.current = init;
  }, [type, selectedNode]);

  // Apply changes live
  const handleUpdate = (key, val) => {
    const newValues = { ...values, [key]: val };
    setValues(newValues);
    
    if (selectedNode) {
        const currentFilters = selectedNode.filters || {};
        updateNode(selectedNode.id, {
            filters: { ...currentFilters, ...newValues }
        });
    }
  };

  const handleReset = () => {
    setValues(initialRef.current);
    if (selectedNode) {
      updateNode(selectedNode.id, { filters: {} });
    }
  };

  if (!selectedNode) {
    return (
      <ModalOverlay onClose={onClose}>
        <div style={{ padding: '20px', textAlign: 'center', color: '#999' }}>
          <i className="ri-error-warning-line" style={{ fontSize: '48px', marginBottom: '12px', display: 'block' }} />
          <div>Please select a layer first</div>
        </div>
      </ModalOverlay>
    );
  }

  return (
    <ModalOverlay onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}>
        {/* Header */}
        <div style={{ 
          backgroundColor: '#333', 
          padding: '12px 16px', 
          fontSize: '13px', 
          fontWeight: 600, 
          borderBottom: '1px solid #444',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span>{type}</span>
          <button 
            onClick={onClose}
            style={{ 
              background: 'transparent', 
              border: 'none', 
              color: '#999', 
              cursor: 'pointer',
              fontSize: '20px',
              padding: '0 4px'
            }}
          >
            ×
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px', minWidth: '380px', maxHeight: '70vh', overflowY: 'auto' }}>
             
             {/* --- Brightness / Contrast --- */}
             {type === 'Brightness/Contrast' && (
               <>
                 <SliderRow 
                    label="Brightness" 
                    value={values.brightness || 0} 
                    min={-1} 
                    max={1} 
                    step={0.01} 
                    onChange={v => handleUpdate('brightness', v)} 
                    displayValue={(values.brightness * 100).toFixed(0)}
                 />
                 <SliderRow 
                    label="Contrast" 
                    value={values.contrast || 0} 
                    min={-100} 
                    max={100} 
                    onChange={v => handleUpdate('contrast', v)} 
                 />
               </>
             )}

             {/* --- Hue / Saturation --- */}
             {type === 'Hue/Saturation' && (
               <>
                 <div style={{ marginBottom: 16 }}>
                    <div style={{fontSize: 11, marginBottom: 6, color: '#999'}}>Edit</div>
                    <select style={{
                      width: '100%', 
                      background: '#404040', 
                      color: '#fff', 
                      border: '1px solid #555',
                      padding: '8px',
                      borderRadius: '4px',
                      cursor: 'pointer'
                    }}>
                        <option>Master</option>
                        <option>Reds</option>
                        <option>Yellows</option>
                        <option>Greens</option>
                        <option>Cyans</option>
                        <option>Blues</option>
                        <option>Magentas</option>
                    </select>
                 </div>

                 <SliderRow 
                    label="Hue" 
                    value={values.hue || 0} 
                    min={-180} 
                    max={180} 
                    onChange={v => handleUpdate('hue', v)} 
                    unit="°"
                 />
                 <SliderRow 
                    label="Saturation" 
                    value={values.saturation || 0} 
                    min={-2} 
                    max={10} 
                    step={0.1}
                    onChange={v => handleUpdate('saturation', v)} 
                 />
                 <SliderRow 
                    label="Lightness" 
                    value={values.lightness || 0} 
                    min={-1} 
                    max={1} 
                    step={0.05}
                    onChange={v => handleUpdate('lightness', v)} 
                 />
                 
                 <div style={{ marginTop: 12, fontSize: 11, color: '#888', display: 'flex', gap: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                      <input type="checkbox" style={{ accentColor: '#1a73e8' }} />
                      Colorize
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                      <input type="checkbox" defaultChecked style={{ accentColor: '#1a73e8' }} />
                      Preview
                    </label>
                 </div>
               </>
             )}

             {/* --- Levels --- */}
             {type === 'Levels' && (
               <>
                 <div style={{ marginBottom: 16 }}>
                    <div style={{fontSize: 11, marginBottom: 6, color: '#999'}}>Channel</div>
                    <select 
                      value={channel}
                      onChange={(e) => setChannel(e.target.value)}
                      style={{
                        width: '100%', 
                        background: '#404040', 
                        color: '#fff', 
                        border: '1px solid #555',
                        padding: '8px',
                        borderRadius: '4px',
                        cursor: 'pointer'
                      }}
                    >
                        <option value="rgb">RGB</option>
                        <option value="r">Red</option>
                        <option value="g">Green</option>
                        <option value="b">Blue</option>
                    </select>
                 </div>
                 
                 <Histogram imageData={null} channel={channel} />
                 
                 <div style={{fontSize: 11, marginBottom: 6, color: '#999'}}>Input Levels</div>
                 <div style={{display: 'flex', gap: 8, marginBottom: 16}}>
                    <input 
                      type="number" 
                      value={values.inputMin || 0} 
                      onChange={(e) => handleUpdate('inputMin', parseInt(e.target.value))}
                      style={{width: 60, background: '#404040', border: '1px solid #555', color: '#fff', padding: '6px', borderRadius: '4px'}}
                    />
                    <div style={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666'}}>
                      <SliderRow 
                        label="" 
                        value={values.gamma || 1} 
                        min={0.1} 
                        max={9.99} 
                        step={0.01}
                        onChange={v => handleUpdate('gamma', v)} 
                        displayValue={(values.gamma || 1).toFixed(2)}
                      />
                    </div>
                    <input 
                      type="number" 
                      value={values.inputMax || 255} 
                      onChange={(e) => handleUpdate('inputMax', parseInt(e.target.value))}
                      style={{width: 60, background: '#404040', border: '1px solid #555', color: '#fff', padding: '6px', borderRadius: '4px'}}
                    />
                 </div>
                 
                 <div style={{fontSize: 11, marginBottom: 6, color: '#999'}}>Output Levels</div>
                 <div style={{display: 'flex', gap: 8}}>
                    <input 
                      type="number" 
                      value={values.outputMin || 0} 
                      onChange={(e) => handleUpdate('outputMin', parseInt(e.target.value))}
                      style={{width: 60, background: '#404040', border: '1px solid #555', color: '#fff', padding: '6px', borderRadius: '4px'}}
                    />
                    <div style={{flex: 1}}></div>
                    <input 
                      type="number" 
                      value={values.outputMax || 255} 
                      onChange={(e) => handleUpdate('outputMax', parseInt(e.target.value))}
                      style={{width: 60, background: '#404040', border: '1px solid #555', color: '#fff', padding: '6px', borderRadius: '4px'}}
                    />
                 </div>
               </>
             )}
             
             {/* --- Curves --- */}
             {type === 'Curves' && (
               <>
                 <div style={{ marginBottom: 16 }}>
                    <div style={{fontSize: 11, marginBottom: 6, color: '#999'}}>Channel</div>
                    <select 
                      value={channel}
                      onChange={(e) => setChannel(e.target.value)}
                      style={{
                        width: '100%', 
                        background: '#404040', 
                        color: '#fff', 
                        border: '1px solid #555',
                        padding: '8px',
                        borderRadius: '4px',
                        cursor: 'pointer'
                      }}
                    >
                        <option value="rgb">RGB</option>
                        <option value="r">Red</option>
                        <option value="g">Green</option>
                        <option value="b">Blue</option>
                    </select>
                 </div>
                 
                 <CurvesEditor points={curvePoints} onChange={setCurvePoints} channel={channel} />
                 
                 <div style={{ fontSize: 10, color: '#666', marginTop: 8 }}>
                   Click to add points • Drag to adjust • Right-click to remove
                 </div>
               </>
             )}
             
             {/* --- Color Balance --- */}
             {type === 'Color Balance' && (
               <>
                 <div style={{ marginBottom: 20 }}>
                   <div style={{fontSize: 12, marginBottom: 12, color: '#ccc', fontWeight: 600}}>Shadows</div>
                   <SliderRow label="Cyan ← → Red" value={values.shadowsR || 0} min={-100} max={100} onChange={v => handleUpdate('shadowsR', v)} />
                   <SliderRow label="Magenta ← → Green" value={values.shadowsG || 0} min={-100} max={100} onChange={v => handleUpdate('shadowsG', v)} />
                   <SliderRow label="Yellow ← → Blue" value={values.shadowsB || 0} min={-100} max={100} onChange={v => handleUpdate('shadowsB', v)} />
                 </div>
                 
                 <div style={{ marginBottom: 20 }}>
                   <div style={{fontSize: 12, marginBottom: 12, color: '#ccc', fontWeight: 600}}>Midtones</div>
                   <SliderRow label="Cyan ← → Red" value={values.midtonesR || 0} min={-100} max={100} onChange={v => handleUpdate('midtonesR', v)} />
                   <SliderRow label="Magenta ← → Green" value={values.midtonesG || 0} min={-100} max={100} onChange={v => handleUpdate('midtonesG', v)} />
                   <SliderRow label="Yellow ← → Blue" value={values.midtonesB || 0} min={-100} max={100} onChange={v => handleUpdate('midtonesB', v)} />
                 </div>
                 
                 <div style={{ marginBottom: 20 }}>
                   <div style={{fontSize: 12, marginBottom: 12, color: '#ccc', fontWeight: 600}}>Highlights</div>
                   <SliderRow label="Cyan ← → Red" value={values.highlightsR || 0} min={-100} max={100} onChange={v => handleUpdate('highlightsR', v)} />
                   <SliderRow label="Magenta ← → Green" value={values.highlightsG || 0} min={-100} max={100} onChange={v => handleUpdate('highlightsG', v)} />
                   <SliderRow label="Yellow ← → Blue" value={values.highlightsB || 0} min={-100} max={100} onChange={v => handleUpdate('highlightsB', v)} />
                 </div>
                 
                 <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#888', cursor: 'pointer' }}>
                   <input type="checkbox" defaultChecked style={{ accentColor: '#1a73e8' }} />
                   Preserve Luminosity
                 </label>
               </>
             )}
             
             {/* --- Vibrance --- */}
             {type === 'Vibrance' && (
               <>
                 <SliderRow 
                    label="Vibrance" 
                    value={values.vibrance || 0} 
                    min={-100} 
                    max={100} 
                    onChange={v => handleUpdate('vibrance', v)} 
                 />
                 <SliderRow 
                    label="Saturation" 
                    value={values.saturation || 0} 
                    min={-100} 
                    max={100} 
                    onChange={v => handleUpdate('saturation', v)} 
                 />
                 <div style={{ fontSize: 10, color: '#666', marginTop: 12 }}>
                   Vibrance adjusts saturation while protecting skin tones
                 </div>
               </>
             )}

        </div>

        {/* Footer */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          gap: '8px', 
          padding: '12px 16px', 
          borderTop: '1px solid #333',
          backgroundColor: '#252525'
        }}>
            <button 
                onClick={handleReset}
                style={{ 
                  background: 'transparent', 
                  border: '1px solid #555', 
                  color: '#ddd', 
                  padding: '6px 16px', 
                  borderRadius: '4px', 
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 500
                }}
            >
                Reset
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button 
                  onClick={onClose}
                  style={{ 
                    background: '#404040', 
                    border: '1px solid #555', 
                    color: '#ddd', 
                    padding: '6px 20px', 
                    borderRadius: '4px', 
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 500
                  }}
              >
                  Cancel
              </button>
              <button 
                  onClick={onClose}
                  style={{ 
                    background: '#1a73e8', 
                    border: 'none', 
                    color: '#fff', 
                    padding: '6px 24px', 
                    borderRadius: '4px', 
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 600
                  }}
              >
                  OK
              </button>
            </div>
        </div>
      </div>
    </ModalOverlay>
  );
}
