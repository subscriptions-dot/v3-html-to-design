import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../store/editorStore';

const ControlGroup = ({ label, children }) => (
  <div style={{ marginBottom: 12 }}>
    <div style={{ fontSize: 9, fontWeight: 700, color: '#556677', textTransform: 'uppercase', marginBottom: 6, letterSpacing: '0.05em' }}>{label}</div>
    {children}
  </div>
);

export default function GradientEditorPanel() {
  const nodes       = useEditorStore((s) => s.nodes);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const updateNode  = useEditorStore((s) => s.updateNode);
  const setGradientMode = useEditorStore((s) => s.setGradientMode);

  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  const [gradientType, setGradientType] = useState('linear');
  const [colorStops, setColorStops] = useState([
    { position: 0,   color: '#ff0000', opacity: 100 },
    { position: 100, color: '#0000ff', opacity: 100 },
  ]);
  const [angle, setAngle] = useState(0);
  const [selectedStopIndex, setSelectedStopIndex] = useState(0);

  // Load existing gradient from selected node
  useEffect(() => {
    if (!selectedNode) return;
    if (selectedNode.fillLinearGradientColorStops) {
      setGradientType('linear');
      const raw = selectedNode.fillLinearGradientColorStops;
      const stops = [];
      for (let i = 0; i < raw.length; i += 2) stops.push({ position: raw[i] * 100, color: raw[i + 1], opacity: 100 });
      if (stops.length > 0) setColorStops(stops);
    } else if (selectedNode.fillRadialGradientColorStops) {
      setGradientType('radial');
      const raw = selectedNode.fillRadialGradientColorStops;
      const stops = [];
      for (let i = 0; i < raw.length; i += 2) stops.push({ position: raw[i] * 100, color: raw[i + 1], opacity: 100 });
      if (stops.length > 0) setColorStops(stops);
    }
  }, [selectedNode?.id]);  

  const handleTypeChange = (type) => {
    setGradientType(type);
    setGradientMode(type); // sync to store for canvas tool
  };

  if (!selectedNode || !['rect', 'circle', 'polygon', 'star', 'text'].includes(selectedNode.type)) {
    return (
      <div style={{ padding: '40px 20px', textAlign: 'center', color: '#556677', fontSize: 12 }}>
        <i className="ri-palette-line" style={{ fontSize: 32, display: 'block', marginBottom: 12, opacity: 0.3 }} />
        Select a shape to apply gradients
      </div>
    );
  }

  const buildGradientCSS = () => {
    const sorted = [...colorStops].sort((a, b) => a.position - b.position);
    const str = sorted.map(s => `${s.color} ${s.position}%`).join(', ');
    return gradientType === 'linear'
      ? `linear-gradient(${angle}deg, ${str})`
      : `radial-gradient(circle, ${str})`;
  };

  const addColorStop = (position) => {
    const sorted = [...colorStops].sort((a, b) => a.position - b.position);
    const left = sorted.find((s, i) => sorted[i + 1] && s.position <= position && sorted[i + 1].position >= position) || sorted[0];
    setColorStops(prev => [...prev, { position: Math.round(position), color: left.color, opacity: 100 }]);
    setSelectedStopIndex(colorStops.length);
  };

  const applyGradient = () => {
    const sorted = [...colorStops].sort((a, b) => a.position - b.position);
    const konvaStops = sorted.flatMap(s => [s.position / 100, s.color]);
    const w = selectedNode.w || selectedNode.width || 100;
    const h = selectedNode.h || selectedNode.height || 100;

    if (gradientType === 'linear') {
      const rad = (angle * Math.PI) / 180;
      updateNode(selectedNode.id, {
        fillPriority: 'linear-gradient',
        fillLinearGradientStartPoint: { x: w / 2 - (Math.cos(rad) * w) / 2, y: h / 2 - (Math.sin(rad) * h) / 2 },
        fillLinearGradientEndPoint:   { x: w / 2 + (Math.cos(rad) * w) / 2, y: h / 2 + (Math.sin(rad) * h) / 2 },
        fillLinearGradientColorStops: konvaStops,
        fill: undefined,
        fillRadialGradientColorStops: undefined,
      }, { withHistory: true });
    } else {
      updateNode(selectedNode.id, {
        fillPriority: 'radial-gradient',
        fillRadialGradientStartPoint: { x: w / 2, y: h / 2 },
        fillRadialGradientEndPoint:   { x: w / 2, y: h / 2 },
        fillRadialGradientStartRadius: 0,
        fillRadialGradientEndRadius: Math.max(w, h) / 2,
        fillRadialGradientColorStops: konvaStops,
        fill: undefined,
        fillLinearGradientColorStops: undefined,
      }, { withHistory: true });
    }
  };

  const selectedStop = colorStops[selectedStopIndex] || colorStops[0];

  return (
    <div style={{ background: '#1c2128', padding: 12 }}>

      {/* Type toggle */}
      <ControlGroup label="Gradient Type">
        <div style={{ display: 'flex', gap: 4, background: '#14171c', padding: 2, borderRadius: 6 }}>
          {['linear', 'radial'].map(type => (
            <button key={type} onClick={() => handleTypeChange(type)} style={{
              flex: 1, height: 28, border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 10, fontWeight: 700,
              background: gradientType === type ? '#2d333e' : 'transparent',
              color: gradientType === type ? '#3b82f6' : '#8899aa',
            }}>
              <i className={type === 'linear' ? 'ri-split-cells-vertical' : 'ri-focus-3-line'} style={{ marginRight: 4 }} />
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </button>
          ))}
        </div>
      </ControlGroup>

      {/* Gradient bar */}
      <ControlGroup label="Gradient Stops">
        <div style={{ padding: '0 8px 12px' }}>
          <div
            style={{ height: 12, borderRadius: 6, position: 'relative', background: buildGradientCSS(), border: '1px solid #333', cursor: 'copy' }}
            onClick={e => {
              const r = e.currentTarget.getBoundingClientRect();
              addColorStop(((e.clientX - r.left) / r.width) * 100);
            }}
          >
            {colorStops.map((stop, idx) => (
              <div
                key={idx}
                onMouseDown={e => {
                  e.stopPropagation();
                  setSelectedStopIndex(idx);
                  const slider = e.currentTarget.parentElement;
                  const onMove = me => {
                    const r = slider.getBoundingClientRect();
                    const pos = Math.max(0, Math.min(100, ((me.clientX - r.left) / r.width) * 100));
                    setColorStops(prev => { const n = [...prev]; n[idx] = { ...n[idx], position: Math.round(pos) }; return n; });
                  };
                  const onUp = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
                  document.addEventListener('mousemove', onMove);
                  document.addEventListener('mouseup', onUp);
                }}
                style={{ position: 'absolute', left: `${stop.position}%`, top: -4, width: 14, height: 20, transform: 'translateX(-50%)', cursor: 'ew-resize', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
              >
                <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: stop.color, border: selectedStopIndex === idx ? '2px solid #3b82f6' : '2px solid #fff', boxShadow: '0 2px 4px rgba(0,0,0,0.5)' }} />
                <div style={{ width: 1, height: 4, background: selectedStopIndex === idx ? '#3b82f6' : '#8899aa', marginTop: 2 }} />
              </div>
            ))}
          </div>
        </div>
      </ControlGroup>

      {/* Stop properties */}
      {selectedStop && (
        <div style={{ background: '#14171c', borderRadius: 6, padding: 10, border: '1px solid #2d333e', marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 9, fontWeight: 800, color: '#3b82f6' }}>STOP PROPERTIES</span>
            {colorStops.length > 2 && (
              <button onClick={() => { setColorStops(prev => prev.filter((_, i) => i !== selectedStopIndex)); setSelectedStopIndex(0); }}
                style={{ background: 'transparent', border: 'none', color: '#ff4444', fontSize: 12, cursor: 'pointer' }}>
                <i className="ri-delete-bin-7-line" />
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '50px 1fr 30px', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 10, color: '#8899aa' }}>Color</span>
            <input type="color" value={selectedStop.color}
              onChange={e => setColorStops(prev => { const n = [...prev]; n[selectedStopIndex] = { ...n[selectedStopIndex], color: e.target.value }; return n; })}
              style={{ width: '100%', height: 20, background: 'none', border: 'none', cursor: 'pointer' }} />
            <i className="ri-palette-line" style={{ color: '#556677' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '50px 1fr 30px', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 10, color: '#8899aa' }}>Pos</span>
            <input type="range" min="0" max="100" value={selectedStop.position}
              onChange={e => setColorStops(prev => { const n = [...prev]; n[selectedStopIndex] = { ...n[selectedStopIndex], position: parseInt(e.target.value) }; return n; })}
              style={{ flex: 1, accentColor: '#3b82f6' }} />
            <span style={{ fontSize: 9, fontWeight: 700, color: '#fff' }}>{selectedStop.position}%</span>
          </div>
        </div>
      )}

      {/* Angle (linear only) */}
      {gradientType === 'linear' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <i className="ri-compass-3-line" style={{ color: '#8899aa', fontSize: 14 }} />
          <span style={{ fontSize: 10, color: '#8899aa', width: 40 }}>Angle</span>
          <input type="range" min="0" max="360" value={angle} onChange={e => setAngle(parseInt(e.target.value))} style={{ flex: 1, accentColor: '#3b82f6' }} />
          <div style={{ background: '#2d333e', padding: '2px 6px', borderRadius: 4, fontSize: 9, fontWeight: 700, minWidth: 30, textAlign: 'center' }}>{angle}°</div>
        </div>
      )}

      {/* Apply button */}
      <button onClick={applyGradient} style={{
        width: '100%', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 6,
        padding: 10, fontSize: 11, fontWeight: 800, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
      }}>
        <i className="ri-magic-line" style={{ fontSize: 14 }} /> APPLY GRADIENT
      </button>
    </div>
  );
}
