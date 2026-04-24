import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';

// Reuse Section component logic for consistency
const Section = ({ title, children, defaultOpen = true }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`adobe-section ${open ? 'is-open' : 'is-closed'}`} style={{ borderBottom: '1px solid rgba(0,0,0,0.2)' }}>
      <div 
        onClick={() => setOpen(!open)}
        style={{ 
          padding: '8px 12px', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          cursor: 'pointer',
          background: '#24292e'
        }}
      >
        <span style={{ fontSize: 10, fontWeight: 800, color: '#8899aa', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{title}</span>
        <i className={open ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} style={{ color: '#556677', fontSize: 14 }} />
      </div>
      {open && <div style={{ padding: '8px 12px' }}>{children}</div>}
    </div>
  );
};

const PropertyRow = ({ label, children, wide = false }) => (
  <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8, gap: 12 }}>
    {!wide && <span style={{ fontSize: 10, color: '#8899aa', width: 60, fontWeight: 500 }}>{label}</span>}
    <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>{children}</div>
  </div>
);

const NumberInput = ({ label, value, onChange, unit = '', step = 1 }) => (
  <div className="adobe-number-input" style={{ display: 'flex', background: '#2d333e', borderRadius: 4, overflow: 'hidden', border: '1px solid #3a414e' }}>
    <div style={{ padding: '2px 6px', fontSize: 9, color: '#3b82f6', fontWeight: 700, background: 'rgba(59, 130, 246, 0.05)', borderRight: '1px solid #3a414e', display: 'flex', alignItems: 'center' }}>{label}</div>
    <input 
      type="number" 
      value={value} 
      step={step}
      onChange={e => onChange(parseFloat(e.target.value))} 
      style={{ background: 'transparent', border: 'none', color: '#e8eaed', fontSize: 10, width: '100%', padding: '4px 6px', outline: 'none' }} 
    />
    {unit && <div style={{ padding: '2px 4px', fontSize: 9, color: '#556677' }}>{unit}</div>}
  </div>
);

export default function LayerEffectsPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  if (!selectedNode) {
    return (
      <div style={{ padding: '40px 20px', textAlign: 'center', color: '#556677', fontSize: 12 }}>
        <i className="ri-prohibited-line" style={{ fontSize: 32, display: 'block', marginBottom: 12, opacity: 0.3 }} />
        Select a layer to apply effects
      </div>
    );
  }

  const effects = selectedNode.layerEffects || {};

  const updateEffect = (effectName, properties) => {
    const updatedEffects = {
      ...effects,
      [effectName]: {
        ...effects[effectName],
        ...properties
      }
    };
    updateNode(selectedNode.id, { layerEffects: updatedEffects }, { withHistory: true });
  };

  const toggleEffect = (effectName) => {
    const currentEffect = effects[effectName] || {};
    updateEffect(effectName, { enabled: !currentEffect.enabled });
  };

  // Default values
  const dropShadow = effects.dropShadow || { enabled: false, offsetX: 5, offsetY: 5, blur: 10, color: '#000000', opacity: 0.75 };
  const stroke = effects.stroke || { enabled: false, width: 2, color: '#000000' };
  const innerShadow = effects.innerShadow || { enabled: false, offsetX: 0, offsetY: 5, blur: 10, color: '#000000', opacity: 0.5 };
  const outerGlow = effects.outerGlow || { enabled: false, blur: 15, color: '#ffffff', opacity: 0.75 };
  const innerGlow = effects.innerGlow || { enabled: false, blur: 10, color: '#ffffff', opacity: 0.6 };
  const colorOverlay = effects.colorOverlay || { enabled: false, color: '#ff0000', opacity: 0.5 };
  const gradientOverlay = effects.gradientOverlay || { enabled: false, from: '#000000', to: '#ffffff', angle: 0, opacity: 1 };
  const bevel = effects.bevel || { enabled: false, depth: 4, size: 5, highlight: '#ffffff', shadow: '#000000' };


  return (
    <div className="adobe-layer-effects" style={{ background: '#1c2128' }}>
      
      {/* Drop Shadow Section */}
      <Section title="Drop Shadow">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
             <button 
                onClick={() => toggleEffect('dropShadow')}
                style={{ 
                  background: dropShadow.enabled ? '#3b82f6' : '#2d333e', 
                  border: 'none', 
                  borderRadius: 4, 
                  width: 24, 
                  height: 24, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#fff'
                }}
             >
                <i className={dropShadow.enabled ? "ri-check-line" : "ri-add-line"} />
             </button>
             <span style={{ fontSize: 12, fontWeight: 600, color: dropShadow.enabled ? '#fff' : '#8899aa' }}>Enable Shadow</span>
          </div>

          {dropShadow.enabled && (
             <div className="effect-controls" style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <NumberInput label="X" value={dropShadow.offsetX} onChange={v => updateEffect('dropShadow', { offsetX: v })} unit="px" />
                  <NumberInput label="Y" value={dropShadow.offsetY} onChange={v => updateEffect('dropShadow', { offsetY: v })} unit="px" />
                </div>
                <PropertyRow label="Blur">
                  <input 
                    type="range" min="0" max="100" value={dropShadow.blur} 
                    onChange={e => updateEffect('dropShadow', { blur: parseInt(e.target.value) })}
                    style={{ flex: 1, accentColor: '#3b82f6' }} 
                  />
                  <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{dropShadow.blur}</span>
                </PropertyRow>
                <PropertyRow label="Opacity">
                  <input 
                    type="range" min="0" max="100" value={Math.round(dropShadow.opacity * 100)} 
                    onChange={e => updateEffect('dropShadow', { opacity: parseInt(e.target.value) / 100 })}
                    style={{ flex: 1, accentColor: '#3b82f6' }} 
                  />
                  <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{Math.round(dropShadow.opacity * 100)}%</span>
                </PropertyRow>
                <PropertyRow label="Color">
                  <input 
                    type="color" value={dropShadow.color} 
                    onChange={e => updateEffect('dropShadow', { color: e.target.value })}
                    style={{ width: '100%', height: 24, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} 
                  />
                </PropertyRow>
             </div>
          )}
        </div>
      </Section>

      {/* Inner Shadow Section */}
      <Section title="Inner Shadow">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
             <button 
                onClick={() => toggleEffect('innerShadow')}
                style={{ 
                  background: innerShadow.enabled ? '#3b82f6' : '#2d333e', 
                  border: 'none', 
                  borderRadius: 4, 
                  width: 24, 
                  height: 24, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#fff'
                }}
             >
                <i className={innerShadow.enabled ? "ri-check-line" : "ri-add-line"} />
             </button>
             <span style={{ fontSize: 12, fontWeight: 600, color: innerShadow.enabled ? '#fff' : '#8899aa' }}>Enable Inner</span>
          </div>

          {innerShadow.enabled && (
             <div className="effect-controls" style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <NumberInput label="X" value={innerShadow.offsetX} onChange={v => updateEffect('innerShadow', { offsetX: v })} unit="px" />
                  <NumberInput label="Y" value={innerShadow.offsetY} onChange={v => updateEffect('innerShadow', { offsetY: v })} unit="px" />
                </div>
                <PropertyRow label="Blur">
                  <input 
                    type="range" min="0" max="100" value={innerShadow.blur} 
                    onChange={e => updateEffect('innerShadow', { blur: parseInt(e.target.value) })}
                    style={{ flex: 1, accentColor: '#3b82f6' }} 
                  />
                  <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{innerShadow.blur}</span>
                </PropertyRow>
                <PropertyRow label="Color">
                  <input 
                    type="color" value={innerShadow.color} 
                    onChange={e => updateEffect('innerShadow', { color: e.target.value })}
                    style={{ width: '100%', height: 24, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} 
                  />
                </PropertyRow>
             </div>
          )}
        </div>
      </Section>

      {/* Outer Glow */}
      <Section title="Outer Glow" defaultOpen={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => toggleEffect('outerGlow')} style={{ background: outerGlow.enabled ? '#3b82f6' : '#2d333e', border: 'none', borderRadius: 4, width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#fff' }}>
              <i className={outerGlow.enabled ? "ri-check-line" : "ri-add-line"} />
            </button>
            <span style={{ fontSize: 12, fontWeight: 600, color: outerGlow.enabled ? '#fff' : '#8899aa' }}>Enable Outer Glow</span>
          </div>
          {outerGlow.enabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
              <PropertyRow label="Size">
                <input type="range" min="0" max="100" value={outerGlow.blur} onChange={e => updateEffect('outerGlow', { blur: parseInt(e.target.value) })} style={{ flex: 1, accentColor: '#3b82f6' }} />
                <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{outerGlow.blur}</span>
              </PropertyRow>
              <PropertyRow label="Opacity">
                <input type="range" min="0" max="100" value={Math.round(outerGlow.opacity * 100)} onChange={e => updateEffect('outerGlow', { opacity: parseInt(e.target.value) / 100 })} style={{ flex: 1, accentColor: '#3b82f6' }} />
                <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{Math.round(outerGlow.opacity * 100)}%</span>
              </PropertyRow>
              <PropertyRow label="Color">
                <input type="color" value={outerGlow.color} onChange={e => updateEffect('outerGlow', { color: e.target.value })} style={{ width: '100%', height: 24, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} />
              </PropertyRow>
            </div>
          )}
        </div>
      </Section>

      {/* Inner Glow */}
      <Section title="Inner Glow" defaultOpen={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => toggleEffect('innerGlow')} style={{ background: innerGlow.enabled ? '#3b82f6' : '#2d333e', border: 'none', borderRadius: 4, width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#fff' }}>
              <i className={innerGlow.enabled ? "ri-check-line" : "ri-add-line"} />
            </button>
            <span style={{ fontSize: 12, fontWeight: 600, color: innerGlow.enabled ? '#fff' : '#8899aa' }}>Enable Inner Glow</span>
          </div>
          {innerGlow.enabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
              <PropertyRow label="Size">
                <input type="range" min="0" max="100" value={innerGlow.blur} onChange={e => updateEffect('innerGlow', { blur: parseInt(e.target.value) })} style={{ flex: 1, accentColor: '#3b82f6' }} />
                <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{innerGlow.blur}</span>
              </PropertyRow>
              <PropertyRow label="Opacity">
                <input type="range" min="0" max="100" value={Math.round(innerGlow.opacity * 100)} onChange={e => updateEffect('innerGlow', { opacity: parseInt(e.target.value) / 100 })} style={{ flex: 1, accentColor: '#3b82f6' }} />
                <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{Math.round(innerGlow.opacity * 100)}%</span>
              </PropertyRow>
              <PropertyRow label="Color">
                <input type="color" value={innerGlow.color} onChange={e => updateEffect('innerGlow', { color: e.target.value })} style={{ width: '100%', height: 24, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} />
              </PropertyRow>
            </div>
          )}
        </div>
      </Section>

      {/* Color Overlay */}
      <Section title="Color Overlay" defaultOpen={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => toggleEffect('colorOverlay')} style={{ background: colorOverlay.enabled ? '#3b82f6' : '#2d333e', border: 'none', borderRadius: 4, width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#fff' }}>
              <i className={colorOverlay.enabled ? "ri-check-line" : "ri-add-line"} />
            </button>
            <span style={{ fontSize: 12, fontWeight: 600, color: colorOverlay.enabled ? '#fff' : '#8899aa' }}>Enable Color Overlay</span>
          </div>
          {colorOverlay.enabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
              <PropertyRow label="Color">
                <input type="color" value={colorOverlay.color} onChange={e => updateEffect('colorOverlay', { color: e.target.value })} style={{ width: '100%', height: 24, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} />
              </PropertyRow>
              <PropertyRow label="Opacity">
                <input type="range" min="0" max="100" value={Math.round(colorOverlay.opacity * 100)} onChange={e => updateEffect('colorOverlay', { opacity: parseInt(e.target.value) / 100 })} style={{ flex: 1, accentColor: '#3b82f6' }} />
                <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{Math.round(colorOverlay.opacity * 100)}%</span>
              </PropertyRow>
            </div>
          )}
        </div>
      </Section>

      {/* Gradient Overlay */}
      <Section title="Gradient Overlay" defaultOpen={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => toggleEffect('gradientOverlay')} style={{ background: gradientOverlay.enabled ? '#3b82f6' : '#2d333e', border: 'none', borderRadius: 4, width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#fff' }}>
              <i className={gradientOverlay.enabled ? "ri-check-line" : "ri-add-line"} />
            </button>
            <span style={{ fontSize: 12, fontWeight: 600, color: gradientOverlay.enabled ? '#fff' : '#8899aa' }}>Enable Gradient Overlay</span>
          </div>
          {gradientOverlay.enabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
              <PropertyRow label="From">
                <input type="color" value={gradientOverlay.from} onChange={e => updateEffect('gradientOverlay', { from: e.target.value })} style={{ width: '100%', height: 22, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} />
              </PropertyRow>
              <PropertyRow label="To">
                <input type="color" value={gradientOverlay.to} onChange={e => updateEffect('gradientOverlay', { to: e.target.value })} style={{ width: '100%', height: 22, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} />
              </PropertyRow>
              <PropertyRow label="Angle">
                <input type="range" min="0" max="360" value={gradientOverlay.angle} onChange={e => updateEffect('gradientOverlay', { angle: parseInt(e.target.value) })} style={{ flex: 1, accentColor: '#3b82f6' }} />
                <span style={{ fontSize: 10, minWidth: 28, textAlign: 'right', fontWeight: 700 }}>{gradientOverlay.angle}°</span>
              </PropertyRow>
              <PropertyRow label="Opacity">
                <input type="range" min="0" max="100" value={Math.round(gradientOverlay.opacity * 100)} onChange={e => updateEffect('gradientOverlay', { opacity: parseInt(e.target.value) / 100 })} style={{ flex: 1, accentColor: '#3b82f6' }} />
                <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{Math.round(gradientOverlay.opacity * 100)}%</span>
              </PropertyRow>
            </div>
          )}
        </div>
      </Section>

      {/* Bevel & Emboss */}
      <Section title="Bevel & Emboss" defaultOpen={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => toggleEffect('bevel')} style={{ background: bevel.enabled ? '#3b82f6' : '#2d333e', border: 'none', borderRadius: 4, width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#fff' }}>
              <i className={bevel.enabled ? "ri-check-line" : "ri-add-line"} />
            </button>
            <span style={{ fontSize: 12, fontWeight: 600, color: bevel.enabled ? '#fff' : '#8899aa' }}>Enable Bevel</span>
          </div>
          {bevel.enabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <NumberInput label="Depth" value={bevel.depth} onChange={v => updateEffect('bevel', { depth: v })} unit="" />
                <NumberInput label="Size" value={bevel.size} onChange={v => updateEffect('bevel', { size: v })} unit="px" />
              </div>
              <PropertyRow label="Highlight">
                <input type="color" value={bevel.highlight} onChange={e => updateEffect('bevel', { highlight: e.target.value })} style={{ width: '100%', height: 22, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} />
              </PropertyRow>
              <PropertyRow label="Shadow">
                <input type="color" value={bevel.shadow} onChange={e => updateEffect('bevel', { shadow: e.target.value })} style={{ width: '100%', height: 22, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} />
              </PropertyRow>
            </div>
          )}
        </div>
      </Section>

      {/* Layer Stroke Section */}
      <Section title="Layer Stroke">

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
             <button 
                onClick={() => toggleEffect('stroke')}
                style={{ 
                  background: stroke.enabled ? '#3b82f6' : '#2d333e', 
                  border: 'none', 
                  borderRadius: 4, 
                  width: 24, 
                  height: 24, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#fff'
                }}
             >
                <i className={stroke.enabled ? "ri-check-line" : "ri-add-line"} />
             </button>
             <span style={{ fontSize: 12, fontWeight: 600, color: stroke.enabled ? '#fff' : '#8899aa' }}>Enable Stroke</span>
          </div>

          {stroke.enabled && (
             <div className="effect-controls" style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 34 }}>
                <PropertyRow label="Width">
                  <input 
                    type="range" min="1" max="50" value={stroke.width} 
                    onChange={e => updateEffect('stroke', { width: parseInt(e.target.value) })}
                    style={{ flex: 1, accentColor: '#3b82f6' }} 
                  />
                  <span style={{ fontSize: 10, minWidth: 24, textAlign: 'right', fontWeight: 700 }}>{stroke.width}px</span>
                </PropertyRow>
                <PropertyRow label="Color">
                  <input 
                    type="color" value={stroke.color} 
                    onChange={e => updateEffect('stroke', { color: e.target.value })}
                    style={{ width: '100%', height: 24, background: 'none', border: '1px solid #3a414e', borderRadius: 4, cursor: 'pointer' }} 
                  />
                </PropertyRow>
             </div>
          )}
        </div>
      </Section>
    </div>
  );
}
