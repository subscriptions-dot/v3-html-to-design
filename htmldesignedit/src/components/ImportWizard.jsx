import React, { useMemo, useState, useEffect } from "react";

const SAVED_SIZES_KEY = "webcanvas_custom_sizes";

const defaultPresets = [
  { label: "Instagram Portrait 1080×1350", w: 1080, h: 1350 },
  { label: "Instagram Square 1080×1080", w: 1080, h: 1080 },
  { label: "FullHD 1920×1080", w: 1920, h: 1080 },
  { label: "A4 @ 150dpi (1240×1754)", w: 1240, h: 1754 },
];

function loadSavedSizes() {
  try {
    const saved = localStorage.getItem(SAVED_SIZES_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

function saveSizes(sizes) {
  try {
    localStorage.setItem(SAVED_SIZES_KEY, JSON.stringify(sizes));
  } catch (e) {
    console.warn("Could not save sizes:", e);
  }
}

export default function ImportWizard({
  open,
  detected,
  state,
  setState,
  onCancel,
  onImport,
  isImporting,
}) {
  const [savedSizes, setSavedSizes] = useState(() => loadSavedSizes());
  
  // Reload saved sizes when dialog opens
  useEffect(() => {
    if (open) {
      setSavedSizes(loadSavedSizes());
    }
  }, [open]);
  
  const presets = useMemo(() => {
    return [...defaultPresets, ...savedSizes.map(s => ({
      label: `${s.label || 'Custom'} ${s.w}×${s.h}`,
      w: s.w,
      h: s.h,
      isCustom: true
    }))];
  }, [savedSizes]);
  
  // Validate presetKey when dialog opens - ensure it matches an available preset
  // Note: savedSizes is initialized synchronously so this won't have race conditions
  useEffect(() => {
    if (!open) return;
    
    if (state.sizeMode === 'preset') {
      const validKeys = presets.map(p => `${p.w}x${p.h}`);
      if (!validKeys.includes(state.presetKey)) {
        // Reset to first preset if current key is invalid
        const firstPreset = presets[0];
        if (firstPreset) {
          setState(s => ({
            ...s,
            presetKey: `${firstPreset.w}x${firstPreset.h}`,
            customW: firstPreset.w,
            customH: firstPreset.h
          }));
        }
      }
    }
  }, [open, presets]);

  const detectedLabel = useMemo(() => {
    if (!detected) return "—";
    return `${detected.width} × ${detected.height}`;
  }, [detected]);
  
  const handleSaveCustomSize = () => {
    const w = state.customW;
    const h = state.customH;
    if (!w || !h || w < 1 || h < 1) return;
    
    const exists = savedSizes.some(s => s.w === w && s.h === h);
    if (exists) {
      alert(`Size ${w}×${h} is already saved!`);
      return;
    }
    
    const label = prompt(`Enter a name for this size (${w}×${h}):`, `Custom ${w}×${h}`);
    if (!label) return;
    
    const newSizes = [...savedSizes, { label, w, h }];
    setSavedSizes(newSizes);
    saveSizes(newSizes);
    
    // Update preset key and switch to preset mode with the saved size
    setState(s => ({
      ...s,
      sizeMode: 'preset',
      presetKey: `${w}x${h}`,
      customW: w,
      customH: h
    }));
  };
  
  const handleDeleteSavedSize = (index) => {
    const newSizes = savedSizes.filter((_, i) => i !== index);
    setSavedSizes(newSizes);
    saveSizes(newSizes);
  };
  
  const handleSelectSavedSize = (size) => {
    setState(s => ({
      ...s,
      sizeMode: 'custom',
      customW: size.w,
      customH: size.h
    }));
  };

  if (!open) return null;

  return (
    <div style={styles.backdrop}>
      <div style={styles.modal}>
        <div style={styles.head}>
          <div style={{ fontWeight: 900, letterSpacing: 1 }}>IMPORT HTML</div>
          <button onClick={onCancel} style={styles.x}>✕</button>
        </div>

        <div style={{ color: "#9CA3AF", fontSize: 12, marginBottom: 10 }}>
          Detected content size: <b style={{ color: "white" }}>{detectedLabel}</b>
        </div>

        <div style={styles.block}>
          <div style={styles.row}>
            <label style={styles.radio}>
              <input
                type="radio"
                checked={state.sizeMode === "useDetected"}
                onChange={() => {
                  if (detected) {
                    setState((s) => ({ 
                      ...s, 
                      sizeMode: "useDetected",
                      customW: detected.width,
                      customH: detected.height
                    }));
                  } else {
                    setState((s) => ({ ...s, sizeMode: "useDetected" }));
                  }
                }}
              />
              <span>Use Detected Size</span>
            </label>
          </div>

          <div style={styles.row}>
            <label style={styles.radio}>
              <input
                type="radio"
                checked={state.sizeMode === "preset"}
                onChange={() => {
                  // Guard against undefined presetKey - default to first preset
                  const key = state.presetKey || (presets[0] ? `${presets[0].w}x${presets[0].h}` : '1080x1350');
                  const [w, h] = key.split('x').map(Number);
                  setState((s) => ({ 
                    ...s, 
                    sizeMode: "preset",
                    presetKey: key,
                    customW: w || 1080,
                    customH: h || 1350
                  }));
                }}
              />
              <span>Use Preset</span>
            </label>
          </div>

          {state.sizeMode === "preset" && (
            <select
              style={styles.input}
              value={state.presetKey}
              onChange={(e) => {
                const key = e.target.value;
                const [w, h] = key.split('x').map(Number);
                setState((s) => ({ ...s, presetKey: key, customW: w, customH: h }));
              }}
            >
              {presets.map((p, i) => (
                <option key={`${p.w}x${p.h}-${i}`} value={`${p.w}x${p.h}`}>
                  {p.label}
                </option>
              ))}
            </select>
          )}

          <div style={styles.row}>
            <label style={styles.radio}>
              <input
                type="radio"
                checked={state.sizeMode === "custom"}
                onChange={() => setState((s) => ({ ...s, sizeMode: "custom" }))}
              />
              <span>Custom</span>
            </label>
          </div>

          {state.sizeMode === "custom" && (
            <>
              <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                <div style={{ flex: 1 }}>
                  <div style={styles.small}>W</div>
                  <input
                    style={styles.input}
                    type="number"
                    value={state.customW}
                    onChange={(e) => setState((s) => ({ ...s, customW: +e.target.value }))}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={styles.small}>H</div>
                  <input
                    style={styles.input}
                    type="number"
                    value={state.customH}
                    onChange={(e) => setState((s) => ({ ...s, customH: +e.target.value }))}
                  />
                </div>
                <button
                  onClick={handleSaveCustomSize}
                  style={styles.btnSave}
                  title="Save this size for future use"
                >
                  <i className="ri-save-line" /> Save
                </button>
              </div>
              
              {savedSizes.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={styles.small}>Saved Sizes</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {savedSizes.map((size, i) => (
                      <div key={i} style={styles.savedChip}>
                        <span 
                          onClick={() => handleSelectSavedSize(size)}
                          style={{ cursor: "pointer" }}
                        >
                          {size.label || `${size.w}×${size.h}`}
                        </span>
                        <button 
                          onClick={() => handleDeleteSavedSize(i)}
                          style={styles.chipDelete}
                          title="Delete"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

          <div style={styles.block}>
          <div style={styles.small}>Import Settings</div>
          <select
            style={styles.input}
            value={state.fitMode}
            onChange={(e) => setState((s) => ({ ...s, fitMode: e.target.value }))}
          >
            <option value="fit">Fit to Artboard (Safe)</option>
            <option value="fill">Fill Artboard (Crop)</option>
            <option value="none">Original Size (May Clip)</option>
          </select>

          <label style={styles.check}>
            <input
              type="checkbox"
              checked={state.center}
              onChange={(e) => setState((s) => ({ ...s, center: e.target.checked }))}
            />
            Center align content
          </label>
          
          {/* Strict Contact Note */}
          <div style={{ marginTop: 12, padding: 8, background: 'rgba(255,200,0,0.1)', border: '1px solid rgba(255,200,0,0.3)', borderRadius: 8, fontSize: 11, color: '#FCD34D' }}>
             <i className="ri-alert-fill" style={{ marginRight: 4, verticalAlign: 'middle' }} />
             <strong>Strict Import:</strong> Content outside artboard bounds will be clipped to prevent blank canvas issues.
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 14 }}>
          <button onClick={onCancel} style={styles.btnGhost} disabled={isImporting}>Cancel</button>
          <button onClick={onImport} style={{...styles.btnPrimary, opacity: isImporting ? 0.7 : 1}} disabled={isImporting}>
            {isImporting ? "Importing..." : "Import"}
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  backdrop: {
    position: "fixed", inset: 0, background: "rgba(0,0,0,.6)",
    display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999
  },
  modal: {
    width: 520, maxWidth: "92vw",
    background: "#0B1220", border: "1px solid rgba(255,255,255,.08)",
    borderRadius: 16, padding: 14, color: "white",
    boxShadow: "0 30px 80px rgba(0,0,0,.6)"
  },
  head: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  x: { background: "transparent", border: "0", color: "#9CA3AF", fontSize: 18, cursor: "pointer" },
  block: {
    background: "rgba(255,255,255,.03)",
    border: "1px solid rgba(255,255,255,.06)",
    borderRadius: 14, padding: 12, marginTop: 10
  },
  row: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  radio: { display: "flex", gap: 10, alignItems: "center", cursor: "pointer", fontSize: 13 },
  input: {
    width: "100%", padding: "10px 10px",
    borderRadius: 12, border: "1px solid rgba(255,255,255,.08)",
    background: "rgba(0,0,0,.25)", color: "white", outline: "none"
  },
  small: { fontSize: 11, color: "#9CA3AF", marginBottom: 6, fontWeight: 700 },
  check: { display: "flex", gap: 10, alignItems: "center", marginTop: 10, fontSize: 13, color: "#D1D5DB" },
  btnPrimary: {
    padding: "10px 14px", borderRadius: 12, border: "0",
    background: "#2563EB", color: "white", fontWeight: 900, cursor: "pointer"
  },
  btnGhost: {
    padding: "10px 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,.12)",
    background: "transparent", color: "white", fontWeight: 800, cursor: "pointer"
  },
  btnSave: {
    padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(34,197,94,.5)",
    background: "rgba(34,197,94,.15)", color: "#22C55E", fontWeight: 700, 
    cursor: "pointer", fontSize: 12, display: "flex", alignItems: "center", gap: 4,
    whiteSpace: "nowrap"
  },
  savedChip: {
    display: "flex", alignItems: "center", gap: 4,
    padding: "6px 10px", borderRadius: 8,
    background: "rgba(59,130,246,.15)", border: "1px solid rgba(59,130,246,.3)",
    color: "#60A5FA", fontSize: 11, fontWeight: 600
  },
  chipDelete: {
    background: "transparent", border: "0", color: "#9CA3AF", 
    cursor: "pointer", fontSize: 14, padding: 0, marginLeft: 2,
    lineHeight: 1
  }
};
