import React, { useMemo, useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Label } from "./ui/label";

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

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onCancel(); }}>
      <DialogContent className="max-w-[520px] bg-[#0B1220] border-border text-foreground">
        <DialogHeader>
          <DialogTitle className="font-black tracking-widest uppercase">IMPORT HTML</DialogTitle>
          <DialogDescription className="sr-only">
            Configure import size, fitting behavior, and visual options before converting HTML into canvas layers.
          </DialogDescription>
        </DialogHeader>

        <div className="text-muted-foreground text-xs mb-2">
          Detected content size: <b className="text-foreground">{detectedLabel}</b>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-xl p-3 mb-3 flex flex-col gap-2.5">
          <Label className="flex items-center gap-2 cursor-pointer font-normal text-[13px]">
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
              className="accent-primary"
            />
            <span>Use Detected Size</span>
          </Label>

          <Label className="flex items-center gap-2 cursor-pointer font-normal text-[13px]">
            <input
              type="radio"
              checked={state.sizeMode === "preset"}
              onChange={() => {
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
              className="accent-primary"
            />
            <span>Use Preset</span>
          </Label>

          {state.sizeMode === "preset" && (
            <Select
              value={state.presetKey}
              onValueChange={(key) => {
                const [w, h] = key.split('x').map(Number);
                setState((s) => ({ ...s, presetKey: key, customW: w, customH: h }));
              }}
            >
              <SelectTrigger className="bg-black/25 border-white/10 ml-6 w-auto h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {presets.map((p, i) => (
                  <SelectItem key={`${p.w}x${p.h}-${i}`} value={`${p.w}x${p.h}`}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Label className="flex items-center gap-2 cursor-pointer font-normal text-[13px]">
            <input
              type="radio"
              checked={state.sizeMode === "custom"}
              onChange={() => setState((s) => ({ ...s, sizeMode: "custom" }))}
              className="accent-primary"
            />
            <span>Custom</span>
          </Label>

          {state.sizeMode === "custom" && (
            <div className="ml-6">
              <div className="flex gap-2 items-end">
                <div className="flex-1 space-y-1">
                  <Label htmlFor="import-custom-width" className="text-[11px] text-muted-foreground font-bold">W</Label>
                  <Input
                    id="import-custom-width"
                    name="import_custom_width"
                    type="number"
                    value={state.customW}
                    onChange={(e) => setState((s) => ({ ...s, customW: +e.target.value }))}
                    className="bg-black/25 border-white/10 h-9"
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <Label htmlFor="import-custom-height" className="text-[11px] text-muted-foreground font-bold">H</Label>
                  <Input
                    id="import-custom-height"
                    name="import_custom_height"
                    type="number"
                    value={state.customH}
                    onChange={(e) => setState((s) => ({ ...s, customH: +e.target.value }))}
                    className="bg-black/25 border-white/10 h-9"
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={handleSaveCustomSize}
                  className="bg-green-500/15 border-green-500/50 text-green-500 hover:bg-green-500/30 hover:text-green-500 h-9"
                  title="Save this size for future use"
                >
                  <i className="ri-save-line mr-1" /> Save
                </Button>
              </div>

              {savedSizes.length > 0 && (
                <div className="mt-3">
                  <Label className="text-[11px] text-muted-foreground font-bold mb-1.5 block">Saved Sizes</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {savedSizes.map((size, i) => (
                      <div key={i} className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-500/15 border border-blue-500/30 rounded-lg text-blue-400 text-[11px] font-semibold">
                        <span
                          onClick={() => handleSelectSavedSize(size)}
                          className="cursor-pointer"
                        >
                          {size.label || `${size.w}×${size.h}`}
                        </span>
                        <button
                          onClick={() => handleDeleteSavedSize(i)}
                          className="bg-transparent border-0 text-muted-foreground cursor-pointer text-sm p-0 ml-0.5 leading-none hover:text-foreground"
                          title="Delete"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="bg-white/5 border border-white/10 rounded-xl p-3">
          <Label className="text-[11px] text-muted-foreground font-bold mb-1.5 block">Import Settings</Label>
          <Select
            value={state.fitMode}
            onValueChange={(val) => setState((s) => ({ ...s, fitMode: val }))}
          >
            <SelectTrigger className="bg-black/25 border-white/10 h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="fit">Fit to Artboard (Safe)</SelectItem>
              <SelectItem value="fill">Fill Artboard (Crop)</SelectItem>
              <SelectItem value="none">Original Size (May Clip)</SelectItem>
            </SelectContent>
          </Select>

          <Label className="flex items-center gap-2 mt-3 cursor-pointer text-[13px] text-gray-300 font-normal">
            <input
              type="checkbox"
              checked={state.center}
              onChange={(e) => setState((s) => ({ ...s, center: e.target.checked }))}
              className="accent-primary"
            />
            Center align content
          </Label>

          {/* Strict Contact Note */}
          <div className="mt-3 p-2.5 bg-yellow-500/10 border border-yellow-500/30 rounded-lg text-[11px] text-yellow-500 leading-tight">
            <i className="ri-alert-fill mr-1 align-middle" />
            <strong>Strict Import:</strong> Content outside artboard bounds will be clipped to prevent blank canvas issues.
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-2">
          <Button
            variant="ghost"
            onClick={onCancel}
            disabled={isImporting}
            className="font-bold border border-white/10 hover:bg-white/10"
          >
            Cancel
          </Button>
          <Button
            onClick={onImport}
            disabled={isImporting}
            className="font-black bg-blue-600 hover:bg-blue-700 text-white px-5"
          >
            {isImporting ? "Importing..." : "Import"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
