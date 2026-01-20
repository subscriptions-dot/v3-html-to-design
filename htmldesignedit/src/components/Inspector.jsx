import React from "react";
import { useEditorStore } from "../store/editorStore";
import TextPropertiesPanel from "./TextPropertiesPanel";

// Alignment Button Component
const AlignButton = ({ icon, title, onClick, disabled }) => (
  <button
    className="align-btn"
    title={title}
    onClick={onClick}
    disabled={disabled}
    style={{
      width: 28,
      height: 28,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg-tertiary)',
      border: '1px solid var(--border)',
      borderRadius: 4,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.4 : 1,
      color: 'var(--text)',
      transition: 'all 0.15s'
    }}
  >
    <i className={`ri-${icon}`} style={{ fontSize: 14 }} />
  </button>
);

// --- Reusable UI Components ---
const Section = ({ title, children, defaultOpen = true }) => {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="inspector-section">
      <div 
        className="inspector-header" 
        onClick={() => setOpen(!open)}
        style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <span>{title}</span>
        <i className={`ri-arrow-${open ? 'down' : 'right'}-s-line`} style={{ opacity: 0.5 }} />
      </div>
      {open && <div className="inspector-body">{children}</div>}
    </div>
  );
};

const NumberInput = ({ label, value, onChange, step = 1, min, max, icon, placeholder }) => (
  <div className="field-group-vertical">
    {label && <div className="field-label-mini">{label}</div>}
    <div className="inspector-input-wrap">
      {icon && <i className={`ri-${icon} icon-prefix`} />}
      <input
        className={`inspector-input ${icon ? 'has-icon' : ''}`}
        type="number"
        step={step}
        min={min}
        max={max}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? undefined : parseFloat(e.target.value))}
        placeholder={placeholder}
      />
    </div>
  </div>
);

const ColorInput = ({ label, value, onChange }) => (
  <div className="field-group">
    {label && <div className="field-label">{label}</div>}
    <div className="inspector-input-wrap" style={{ padding: "4px", gap: 6, cursor: 'pointer' }}>
      <div className="color-preview" style={{ background: value || "transparent", width: 20, height: 20, borderRadius: 4, border: '1px solid rgba(255,255,255,0.1)' }}>
        <input
          type="color"
          className="color-input-hidden"
          value={value || "#000000"}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <input
        className="inspector-input"
        type="text"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder="None"
        style={{ fontSize: 12 }}
      />
    </div>
  </div>
);

const Row = ({ children, style }) => (
  <div style={{ display: "flex", gap: 8, marginBottom: 8, ...style }}>{children}</div>
);

export default function Inspector() {
  const { nodes, selectedIds, updateNode, alignNodes, distributeNodes } = useEditorStore();
  const n = selectedIds.length === 1 ? nodes.find((x) => x.id === selectedIds[0]) : null;
  const hasSelection = selectedIds.length >= 1;
  const hasMultiSelection = selectedIds.length >= 2;
  const canDistribute = selectedIds.length >= 3;

  // Multi-selection panel (alignment only)
  if (!n && hasMultiSelection) {
    return (
      <div className="inspector" style={{ height: "100%" }}>
        <div className="panelTitle">
          Align
          <span className="badge">{selectedIds.length} selected</span>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
          <Section title="Align Objects">
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
              <AlignButton icon="align-left" title="Align Left" onClick={() => alignNodes('left')} />
              <AlignButton icon="align-center" title="Align Center Horizontal" onClick={() => alignNodes('center-h')} />
              <AlignButton icon="align-right" title="Align Right" onClick={() => alignNodes('right')} />
              <AlignButton icon="align-top" title="Align Top" onClick={() => alignNodes('top')} />
              <AlignButton icon="align-vertically" title="Align Center Vertical" onClick={() => alignNodes('center-v')} />
              <AlignButton icon="align-bottom" title="Align Bottom" onClick={() => alignNodes('bottom')} />
            </div>
          </Section>
          
          <Section title="Distribute Objects">
            <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
              <AlignButton icon="space-horizontal" title="Distribute Horizontally" onClick={() => distributeNodes('horizontal')} disabled={!canDistribute} />
              <AlignButton icon="space-vertical" title="Distribute Vertically" onClick={() => distributeNodes('vertical')} disabled={!canDistribute} />
            </div>
            {!canDistribute && (
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                Select 3+ objects to distribute
              </div>
            )}
          </Section>
        </div>
      </div>
    );
  }

  // No selection panel
  if (!n) {
    return (
      <div className="panel" style={{ padding: 20, alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
        <div style={{ textAlign: 'center' }}>
          <i className="ri-layout-masonry-line" style={{ fontSize: 32, marginBottom: 12, opacity: 0.2, display: 'block' }} />
          <div style={{ fontSize: 13, fontWeight: 500, opacity: 0.7 }}>No Selection</div>
          <div style={{ fontSize: 11, opacity: 0.4 }}>Select a layer to edit</div>
        </div>
      </div>
    );
  }

  const set = (patch) => updateNode(n.id, patch);

  return (
    <div className="inspector" style={{ height: "100%" }}>
      <div className="panelTitle">
        Properties
        <span className="badge">{n.type}</span>
      </div>
      
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        
        {/* GROUP 0: ALIGN TO PAGE (Single Selection) */}
        <Section title="Align to Page">
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <AlignButton icon="align-left" title="Align Left" onClick={() => alignNodes('left', true)} />
            <AlignButton icon="align-center" title="Center Horizontal" onClick={() => alignNodes('center-h', true)} />
            <AlignButton icon="align-right" title="Align Right" onClick={() => alignNodes('right', true)} />
            <AlignButton icon="align-top" title="Align Top" onClick={() => alignNodes('top', true)} />
            <AlignButton icon="align-vertically" title="Center Vertical" onClick={() => alignNodes('center-v', true)} />
            <AlignButton icon="align-bottom" title="Align Bottom" onClick={() => alignNodes('bottom', true)} />
          </div>
        </Section>

        {/* GROUP 1: TRANSFORM (Geometry) */}
        <Section title="Transform">
          <Row>
            <NumberInput label="X" value={Math.round(n.x)} onChange={(v) => set({ x: v })} />
            <NumberInput label="Y" value={Math.round(n.y)} onChange={(v) => set({ y: v })} />
          </Row>
          <Row>
            <NumberInput label="W" value={Math.round(n.w || n.width || 0)} onChange={(v) => set(n.type === 'text' ? { width: v } : { w: v })} />
            <NumberInput label="H" value={Math.round(n.h || n.height || 0)} onChange={(v) => set({ h: v })} />
            <NumberInput label="Rot" icon="refresh-line" value={Math.round(n.rotation)} onChange={(v) => set({ rotation: v })} />
          </Row>
        </Section>

        {/* GROUP 2: TYPOGRAPHY (Conditional) */}
        {n.type === "text" && (
           <Section title="Typography">
              <TextPropertiesPanel node={n} updateNode={updateNode} />
           </Section>
        )}

        {/* GROUP 3: APPEARANCE (Fill, Stroke, Radius) */}
        <Section title="Appearance">
          <div className="field-col">
             <NumberInput 
                label="Opacity" 
                icon="drop-line" 
                step={0.1} min={0} max={1} 
                value={n.opacity ?? 1} 
                onChange={(v) => set({ opacity: v })} 
             />
             
             {n.type !== 'image' && n.type !== 'text' && (
                <ColorInput label="Fill" value={n.fill} onChange={(v) => set({ fill: v })} />
             )}
              
             {n.type !== 'image' && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                     <label className="checkbox-label">
                        <input 
                           type="checkbox" 
                           checked={n.strokeEnabled || !!n.stroke} 
                           onChange={(e) => set({ strokeEnabled: e.target.checked, stroke: e.target.checked ? (n.stroke || '#000000') : null })} 
                        />
                        <span>Border</span>
                     </label>
                  </div>
                  {(n.strokeEnabled || !!n.stroke) && (
                     <Row>
                        <div style={{ flex: 1 }}><ColorInput value={n.stroke} onChange={(v) => set({ stroke: v })} /></div>
                        <div style={{ width: 60 }}>
                          <NumberInput 
                            min={0} 
                            value={n.strokeWidth || 0} 
                            onChange={(v) => {
                              // When strokeWidth is set to 0, automatically set stroke to 'transparent'
                              if (v === 0 || v === undefined || v === null) {
                                set({ strokeWidth: 0, stroke: 'transparent' });
                              } else {
                                set({ strokeWidth: v });
                              }
                            }} 
                          />
                        </div>
                     </Row>
                  )}
                </div>
             )}

             {n.type !== 'image' && (
               <div style={{ marginTop: 8 }}>
                 <NumberInput label="Corner Radius" icon="corner-radius-line" value={n.radius ?? 0} onChange={(v) => set({ radius: v })} />
               </div>
             )}
          </div>
        </Section>

        {/* GROUP 4: EFFECTS (Shadow) */}
        <Section title="Effects" defaultOpen={false}>
            <div style={{ marginBottom: 4 }}>
               <label className="checkbox-label">
                  <input 
                     type="checkbox" 
                     checked={n.shadowEnabled} 
                     onChange={(e) => set({ shadowEnabled: e.target.checked, shadowColor: n.shadowColor || '#000000', shadowBlur: n.shadowBlur || 10, shadowOpacity: n.shadowOpacity || 0.5 })} 
                  />
                  <span>Drop Shadow</span>
               </label>
            </div>
            
            {n.shadowEnabled && (
              <div className="sub-panel">
                 <ColorInput label="Color" value={n.shadowColor} onChange={(v) => set({ shadowColor: v })} />
                 <Row>
                    <NumberInput label="Blur" value={n.shadowBlur} onChange={(v) => set({ shadowBlur: v })} />
                    <NumberInput label="Op" step={0.1} min={0} max={1} value={n.shadowOpacity} onChange={(v) => set({ shadowOpacity: v })} />
                 </Row>
                 <Row>
                    <NumberInput label="X" value={n.shadowOffsetX || 5} onChange={(v) => set({ shadowOffsetX: v })} />
                    <NumberInput label="Y" value={n.shadowOffsetY || 5} onChange={(v) => set({ shadowOffsetY: v })} />
                 </Row>
              </div>
            )}
        </Section>
        
        {/* GROUP 5: IMAGE SPECIFIC */}
        {n.type === 'image' && (
           <Section title="Image Settings">
              <ColorInput label="Tint" value={n.colorTint} onChange={(v) => set({ colorTint: v })} />
              <NumberInput label="Tint Opacity" step={0.1} min={0} max={1} value={n.tintOpacity ?? 0.5} onChange={(v) => set({ tintOpacity: v })} />
           </Section>
        )}
        
        {/* GROUP 6: LINE/PATH SPECIFIC */}
        {(n.type === 'line' || n.type === 'arrow') && (
           <Section title="Path Settings">
              <div className="field-col">
                  <NumberInput 
                      label="Curve Tension" 
                      placeholder="0 = Straight"
                      step={0.1} min={0} max={1} 
                      value={n.tension || 0} 
                      onChange={(v) => set({ tension: v })} 
                  />
                  <div style={{fontSize: 10, color: '#aaa', marginTop: 4}}>
                      Increase to make the line curved (0.5 is standard).
                  </div>
              </div>
           </Section>
        )}

      </div>
    </div>
  );
}
