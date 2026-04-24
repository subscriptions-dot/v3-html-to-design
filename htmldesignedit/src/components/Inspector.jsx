import React, { useEffect, useState } from "react";
import { useEditorStore } from "../store/editorStore";
import { BG_REMOVE_ENGINE_CATALOG, checkBackendHealth } from "../ai/backendClient";
import { LayoutGrid } from "lucide-react";
// Icons replaced with Remix Icons in the UI rendering

// --- Alignment Tool Block ---
const AlignStrip = ({ onAlign, onDistribute, isMulti, canDistribute }) => (
  <div className="adobe-align-strip" style={{ display: 'flex', gap: 2, padding: '4px 0' }}>
    <div className="align-group" style={{ display: 'flex', gap: 2 }}>
      <button className="align-tool-btn" onClick={() => onAlign('left')} title="Align Left"><i className="ri-align-left" style={{ fontSize: 13 }} /></button>
      <button className="align-tool-btn" onClick={() => onAlign('center-h')} title="Align Horizontal Center"><i className="ri-align-center" style={{ fontSize: 13 }} /></button>
      <button className="align-tool-btn" onClick={() => onAlign('right')} title="Align Right"><i className="ri-align-right" style={{ fontSize: 13 }} /></button>
      <div className="v-divider" style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
      <button className="align-tool-btn" onClick={() => onAlign('top')} title="Align Top"><i className="ri-align-top" style={{ fontSize: 13 }} /></button>
      <button className="align-tool-btn" onClick={() => onAlign('center-v')} title="Align Vertical Center"><i className="ri-align-vertically" style={{ fontSize: 13 }} /></button>
      <button className="align-tool-btn" onClick={() => onAlign('bottom')} title="Align Bottom"><i className="ri-align-bottom" style={{ fontSize: 13 }} /></button>
    </div>
    {isMulti && (
      <div className="distribute-group" style={{ display: 'flex', gap: 2 }}>
        <div className="v-divider" style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
        <button className="align-tool-btn" onClick={() => onDistribute('horizontal')} disabled={!canDistribute} title="Distribute Horizontal"><i className="ri-list-check" style={{ fontSize: 13 }} /></button>
        <button className="align-tool-btn" onClick={() => onDistribute('vertical')} disabled={!canDistribute} title="Distribute Vertical"><i className="ri-list-check" style={{ fontSize: 13, transform: 'rotate(90deg)' }} /></button>
      </div>
    )}
  </div>
);

// --- Adobe Style Inspector Sections ---
const Section = ({ title, children, defaultOpen = true, actions = null }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`adobe-section ${open ? 'is-open' : 'is-closed'}`} style={{ borderBottom: '1px solid rgba(0,0,0,0.2)', marginBottom: 2 }}>
      <div className="adobe-section-header" onClick={() => setOpen(!open)} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '6px 12px', background: 'rgba(0,0,0,0.1)' }}>
        <i className={`ri-arrow-${open ? 'down' : 'right'}-s-line caret`} style={{ fontSize: 14, marginRight: 6, opacity: 0.5 }} />
        <span className="title" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em', color: '#8899aa', flex: 1 }}>{title}</span>
        {actions && <div className="header-actions" onClick={e => e.stopPropagation()}>{actions}</div>}
      </div>
      {open && <div className="adobe-section-content" style={{ padding: '12px' }}>{children}</div>}
    </div>
  );
};

const PropertyRow = ({ label, children, wide = false }) => (
  <div className={`adobe-property-row ${wide ? 'is-wide' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
    {label && <span className="label-text" style={{ fontSize: 11, color: '#8899aa', width: 64, flexShrink: 0 }}>{label}</span>}
    <div className="controls" style={{ flex: 1, display: 'flex', gap: 6 }}>{children}</div>
  </div>
);

const NumberInput = ({ value, onChange, icon: Icon, unit = "px", label, step = 1 }) => (
  <div className="adobe-input-composite" title={label} style={{ display: 'flex', alignItems: 'center', background: '#2d333e', border: '1px solid #3a414e', borderRadius: 4, padding: '2px 6px', gap: 4, flex: 1 }}>
    {Icon && <Icon size={11} style={{ opacity: 0.5 }} />}
    <input 
      type="number" 
      step={step}
      value={value === undefined ? "" : Math.round(value)} 
      onChange={e => onChange(e.target.value === "" ? 0 : parseFloat(e.target.value))} 
      style={{ background: 'transparent', border: 'none', color: '#e8eaed', fontSize: 11, width: '100%', outline: 'none' }}
    />
    {unit && <span className="unit" style={{ fontSize: 9, opacity: 0.3, fontWeight: 700 }}>{unit}</span>}
  </div>
);

// --- Main Inspector Component ---
export default function Inspector() {
  const store = useEditorStore();
  const { 
    nodes, selectedIds, updateNode, alignNodes, distributeNodes, 
    removeBackground, isAIProcessing, bgRemovalModel, setBgRemovalModel,
    page
  } = store;

  const [backendOnline, setBackendOnline] = useState(null);

  useEffect(() => {
    checkBackendHealth({ force: true }).then(setBackendOnline);
  }, []);

  const n = selectedIds.length === 1 ? nodes.find(x => x.id === selectedIds[0]) : null;
  const isMulti = selectedIds.length > 1;

  // 6. Document Controls (When nothing selected)
  if (selectedIds.length === 0) {
    return (
      <div className="adobe-inspector" style={{ background: '#1c2128', height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div className="inspector-header-static" style={{ padding: '12px', borderBottom: '1px solid #2d333e', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600 }}>
          <LayoutGrid size={16} /> 
          <span>Document Settings</span>
        </div>
        <div className="inspector-scroll-area" style={{ flex: 1, overflowY: 'auto' }}>
          <Section title="Canvas Details">
            <PropertyRow label="Dimensions">
              <div style={{ display: 'flex', gap: 4, width: '100%' }}>
                <NumberInput label="Width" value={page.width} onChange={v => store.setPage({ width: v })} />
                <NumberInput label="Height" value={page.height} onChange={v => store.setPage({ height: v })} />
              </div>
            </PropertyRow>
            <PropertyRow label="Background">
              <input 
                type="color" 
                value={page.backgroundColor || '#ffffff'} 
                onChange={e => store.setPage({ backgroundColor: e.target.value })}
                style={{ width: 24, height: 24, border: 'none', background: 'none' }}
              />
            </PropertyRow>
          </Section>
          
          <Section title="Export Artboard">
             <div className="adobe-quick-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button className="adobe-q-action" onClick={() => window.dispatchEvent(new CustomEvent('export-image', { detail: { format: 'png' } }))}>Export PNG</button>
                <button className="adobe-q-action" onClick={() => window.dispatchEvent(new CustomEvent('export-image', { detail: { format: 'jpg' } }))}>Export JPG</button>
             </div>
          </Section>
        </div>
      </div>
    );
  }

  // Multi-Selection State
  if (isMulti) {
    return (
      <div className="adobe-inspector" style={{ background: '#1c2128', height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div className="inspector-header-static" style={{ padding: '12px', borderBottom: '1px solid #2d333e', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600 }}>
          <i className="ri-stack-line" style={{ fontSize: 16 }} /> 
          <span>Selection ({selectedIds.length} Layers)</span>
        </div>
        <div className="inspector-scroll-area" style={{ flex: 1, overflowY: 'auto' }}>
          <Section title="Align & Distribute">
            <AlignStrip 
              onAlign={type => alignNodes(type, false)} 
              onDistribute={type => distributeNodes(type)} 
              isMulti 
              canDistribute={selectedIds.length >= 3}
            />
          </Section>
          <Section title="Quick Actions">
             <div className="adobe-quick-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
               <button className="adobe-q-action" onClick={() => store.createGroup(selectedIds)} style={{ justifyContent: 'center' }}><i className="ri-folder-add-line" style={{ fontSize: 14, marginRight: 6 }}/> Group Selection</button>
               <button className="adobe-q-action danger" onClick={() => store.removeNodes(selectedIds)} style={{ justifyContent: 'center' }}><i className="ri-delete-bin-line" style={{ fontSize: 14, marginRight: 6 }}/> Delete Layers</button>
             </div>
          </Section>
        </div>
      </div>
    );
  }

  // --- Single Object Selection ---
  const typeIcon = n.type === 'text' ? <i className="ri-font-size" /> : n.type === 'image' ? <i className="ri-image-line" /> : <i className="ri-shapes-line" />;
  const set = (patch) => updateNode(n.id, patch);

  return (
    <div className="adobe-inspector" style={{ background: '#1c2128', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* 1. Selection Header */}
      <div className="inspector-header-selection" style={{ padding: '12px', borderBottom: '1px solid #2d333e', display: 'flex', alignItems: 'center', gap: 10 }}>
         <div className="type-icon" style={{ width: 32, height: 32, background: '#2d333e', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6' }}>{typeIcon}</div>
         <div className="name-input" style={{ flex: 1 }}>
            <input 
              value={n.name || n.type} 
              onChange={e => set({ name: e.target.value })}
              style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: 13, fontWeight: 600, outline: 'none', width: '100%' }}
            />
         </div>
         <div className="state-icons" style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => set({ locked: !n.locked })} style={{ background: 'transparent', border: 'none', color: n.locked ? '#3b82f6' : '#556677', cursor: 'pointer' }}>
               <i className={n.locked ? "ri-lock-fill" : "ri-lock-unlock-line"} style={{ fontSize: 14 }} />
            </button>
            <button onClick={() => set({ visible: n.visible === false })} style={{ background: 'transparent', border: 'none', color: n.visible === false ? '#ef4444' : '#556677', cursor: 'pointer' }}>
               <i className={n.visible === false ? "ri-eye-off-line" : "ri-eye-line"} style={{ fontSize: 14 }} />
            </button>
         </div>
      </div>

      <div className="inspector-scroll-area" style={{ flex: 1, overflowY: 'auto' }}>
        {/* 2. Transform */}
        <Section title="Transform" actions={<AlignStrip onAlign={type => alignNodes(type, true)} />}>
          <div className="transform-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <NumberInput label="X" value={n.x} onChange={v => set({ x: v })} unit="px" />
            <NumberInput label="Y" value={n.y} onChange={v => set({ y: v })} unit="px" />
            <NumberInput label="W" value={n.w || n.width} onChange={v => set(n.type === 'text' ? { width: v } : { w: v })} unit="px" />
            <NumberInput label="H" value={n.h || n.height} onChange={v => set({ h: v })} unit="px" />
            <NumberInput label="Rotation" value={n.rotation} onChange={v => set({ rotation: v })} unit="°" />
            {n.type === 'rect' && <NumberInput label="Radius" value={n.radius || 0} onChange={v => set({ radius: v })} unit="px" />}
          </div>
        </Section>

        {/* 3. Appearance */}
        <Section title="Appearance">
          {/* Fill/Color */}
          {(n.type !== 'image') && (
            <PropertyRow label="Fill">
              <div className="adobe-color-block" style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
                <input type="color" value={n.fill || '#000000'} onChange={e => set({ fill: e.target.value })} style={{ width: 24, height: 24, border: 'none', background: 'none', cursor: 'pointer' }} />
                <input type="text" value={n.fill || ''} onChange={e => set({ fill: e.target.value })} style={{ flex: 1, background: '#2d333e', border: 'none', color: '#e8eaed', fontSize: 10, padding: '4px 8px', borderRadius: 4, textAlign: 'center' }} />
              </div>
            </PropertyRow>
          )}

          {/* Stroke */}
          <PropertyRow label="Stroke">
             <div className="adobe-stroke-row" style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%' }}>
                <input type="checkbox" checked={!!n.stroke} onChange={e => set({ stroke: e.target.checked ? '#000000' : null, strokeWidth: 2 })} />
                <input type="color" value={n.stroke || '#000000'} disabled={!n.stroke} onChange={e => set({ stroke: e.target.value })} style={{ width: 14, height: 14, border: 'none', background: 'none' }}/>
                <input type="number" value={n.strokeWidth || 0} disabled={!n.stroke} onChange={e => set({ strokeWidth: parseFloat(e.target.value) })} style={{ width: 40, background: '#2d333e', border: 'none', color: '#fff', fontSize: 10, padding: '2px 4px', borderRadius: 4 }} />
             </div>
          </PropertyRow>

          {/* Opacity */}
          <PropertyRow label="Opacity">
            <div className="adobe-slider-row" style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
              <input type="range" min="0" max="1" step="0.01" value={n.opacity ?? 1} onChange={e => set({ opacity: parseFloat(e.target.value) })} style={{ flex: 1, accentColor: '#3b82f6' }} />
              <span className="value-label" style={{ fontSize: 10, fontWeight: 700, minWidth: 28 }}>{Math.round((n.opacity ?? 1) * 100)}%</span>
            </div>
          </PropertyRow>

          {/* Effects (Drop Shadow) */}
          <div className="adobe-fx-row" style={{ marginTop: 10 }}>
             <div className="fx-header" onClick={() => set({ shadowEnabled: !n.shadowEnabled })} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
                <input type="checkbox" checked={!!n.shadowEnabled} onChange={e => set({ shadowEnabled: e.target.checked })} />
                <span>Drop Shadow</span>
             </div>
             {n.shadowEnabled && (
                <div className="fx-details" style={{ marginTop: 8, paddingLeft: 20 }}>
                   <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                      <NumberInput label="Blur" value={n.shadowBlur || 10} onChange={v => set({ shadowBlur: v })} unit="" />
                      <NumberInput label="Opacity" value={(n.shadowOpacity || 0.5) * 100} onChange={v => set({ shadowOpacity: v/100 })} unit="%" />
                   </div>
                </div>
             )}
          </div>
        </Section>

        {/* 4. Content-specific Controls */}
        {n.type === 'text' && (
          <Section title="Character">
             <div style={{ fontSize: 10, color: '#6b7f96', padding: '4px 0 8px', display: 'flex', alignItems: 'center', gap: 4 }}>
               <i className="ri-information-line" /> For advanced typography, open the <strong style={{ color: '#2d8fff' }}>TEXT</strong> tab →
             </div>
             <div className="adobe-text-controls">
                <PropertyRow wide>
                   <select value={n.fontFamily || 'Inter'} onChange={e => set({ fontFamily: e.target.value })} style={{ width: '100%', background: '#2d333e', color: '#fff', border: '1px solid #3a414e', borderRadius: 4, padding: '4px', fontSize: 11 }}>
                      <option>Inter</option>
                      <option>Roboto</option>
                      <option>Open Sans</option>
                      <option>Montserrat</option>
                   </select>
                </PropertyRow>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                   <NumberInput label="Size" value={n.fontSize || 16} onChange={v => set({ fontSize: v })} unit="px" />
                   <NumberInput label="Line" value={n.lineHeight || 1.2} step={0.1} onChange={v => set({ lineHeight: v })} unit="" />
                </div>
             </div>
          </Section>
        )}

        {n.type === 'image' && (
          <Section title="Masking & AI">
             <div className="mask-controls-pro">
              <div className="adobe-ai-bar" style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                <select value={bgRemovalModel} onChange={e => setBgRemovalModel(e.target.value)} style={{ flex: 1, background: '#2d333e', color: '#fff', border: 'none', borderRadius: 4, fontSize: 10, padding: '4px' }}>
                  {BG_REMOVE_ENGINE_CATALOG.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
                <button 
                  className={`adobe-btn-primary ${isAIProcessing ? 'is-loading' : ''}`}
                  onClick={() => removeBackground(n.id)}
                  disabled={isAIProcessing || backendOnline === false}
                  style={{ background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 4, padding: '4px 10px', fontSize: 10, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <i className="ri-sparkling-2-line" style={{ fontSize: 11 }} /> {isAIProcessing ? 'AI...' : 'Remove BG'}
                </button>
              </div>

              {n.layerMask && (
                <div className="mask-details-pro">
                   <PropertyRow label="Density">
                      <input type="range" min="0" max="1" step="0.01" value={n.maskDensity ?? 1} onChange={e => set({ maskDensity: parseFloat(e.target.value) })} style={{ width: '100%', accentColor: '#3b82f6' }} />
                   </PropertyRow>
                   <PropertyRow label="Feather">
                      <input type="range" min="0" max="50" value={n.maskFeather ?? 0} onChange={e => set({ maskFeather: parseFloat(e.target.value) })} style={{ width: '100%', accentColor: '#3b82f6' }} />
                   </PropertyRow>
                   <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                      <button onClick={() => set({ maskInverted: !n.maskInverted })} style={{ background: n.maskInverted ? '#3b82f6' : '#2d333e', color: '#fff', border: 'none', borderRadius: 4, padding: '6px', fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                        <i className="ri-contrast-line" style={{ fontSize: 13 }} /> Invert Mask
                      </button>
                      <button onClick={() => store.setActiveMaskLayerId(n.id)} style={{ background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 4, padding: '8px', fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                        <i className="ri-fullscreen-line" style={{ fontSize: 13 }} /> Edit Mask Channel
                      </button>
                   </div>
                </div>
              )}
             </div>
          </Section>
        )}

        {/* 5. Quick Actions */}
        <Section title="Quick Actions">
          <div className="adobe-quick-grid" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6 }}>
              <button className="adobe-q-action" onClick={() => set({ rotation: (n.rotation || 0) + 90 })}><i className="ri-repeat-line" style={{ marginRight: 6 }}/> Rotate 90°</button>
              <button className="adobe-q-action" onClick={() => set({ x: 0, y: 0 })}><i className="ri-focus-3-line" style={{ marginRight: 6 }}/> Move to Center</button>
              {n.type === 'image' && !n.layerMask && (
                <button className="adobe-q-action highlight" onClick={() => store.addLayerMask(n.id)} style={{ background: '#3b82f6' }}><i className="ri-add-line" style={{ marginRight: 6 }}/> Add Mask</button>
              )}
              <button className="adobe-q-action danger" onClick={() => store.removeNode(n.id)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}><i className="ri-delete-bin-line" style={{ marginRight: 6 }}/> Delete Layer</button>
          </div>
        </Section>
      </div>
    </div>
  );
}
