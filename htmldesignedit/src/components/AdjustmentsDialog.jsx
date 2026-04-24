import React, { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { useEditorStore } from "../store/editorStore";

const DIALOG_WIDTH = 430;
const DIALOG_MARGIN = 12;

const UI = {
  panel: "#2a2a2a",
  panelAlt: "#252525",
  header: "#333",
  border: "#444",
  text: "#e8eaed",
  muted: "#9aa0a6",
  accent: "#1a73e8",
  inputBg: "#404040",
};

const EPSILON = 1e-6;
const ADJUSTMENT_CLIPBOARD_KEY = "webcanvas_adjustment_clipboard_v1";

const ADJUSTMENT_PRESETS = {
  "Brightness/Contrast": [
    { key: "soft-pop", label: "Soft Pop", values: { brightness: 0.06, contrast: 18 } },
    { key: "high-contrast", label: "High Contrast", values: { brightness: 0, contrast: 45 } },
    { key: "lifted", label: "Lifted Shadows", values: { brightness: 0.14, contrast: 10 } },
  ],
  "Hue/Saturation": [
    { key: "vivid", label: "Vivid", values: { hue: 0, saturation: 1.8, luminance: 0.04 } },
    { key: "muted", label: "Muted", values: { hue: 0, saturation: -0.6, luminance: 0.02 } },
    { key: "warm", label: "Warm", values: { hue: 8, saturation: 0.7, luminance: 0.03 } },
  ],
  Levels: [
    { key: "mild", label: "Mild Posterize", values: { levels: 220 } },
    { key: "punch", label: "Punchy", values: { levels: 128 } },
    { key: "poster", label: "Poster", values: { levels: 40 } },
  ],
  Vibrance: [
    { key: "portrait", label: "Portrait Pop", values: { vibrance: 22, saturation: 0.2 } },
    { key: "product", label: "Product Boost", values: { vibrance: 45, saturation: 0.8 } },
    { key: "flat", label: "Flat/Desat", values: { vibrance: -25, saturation: -0.8 } },
  ],
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const isEqualish = (a, b) => Math.abs(Number(a || 0) - Number(b || 0)) <= EPSILON;

const Histogram = ({ imageData }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, w, h);

    if (!imageData?.data) return;

    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);
    const src = imageData.data;
    for (let i = 0; i < src.length; i += 4) {
      histR[src[i]] += 1;
      histG[src[i + 1]] += 1;
      histB[src[i + 2]] += 1;
    }

    const maxValue = Math.max(
      1,
      ...histR,
      ...histG,
      ...histB,
    );

    const barW = w / 256;
    const draw = (hist, color) => {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 256; i += 1) {
        const bh = (hist[i] / maxValue) * h;
        ctx.fillRect(i * barW, h - bh, barW, bh);
      }
      ctx.globalAlpha = 1;
    };

    draw(histR, "#ff5a5a");
    draw(histG, "#51db73");
    draw(histB, "#5a83ff");
  }, [imageData]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={120}
      style={{
        width: "100%",
        borderRadius: 4,
        border: `1px solid ${UI.border}`,
        background: "#111",
      }}
    />
  );
};

const SliderRow = ({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  onReset,
  displayValue,
  unit = "",
  isDirty = false,
  resetDisabled = false,
}) => {
  const shown =
    displayValue !== undefined ? displayValue : `${Math.round(Number(value) || 0)}`;
  return (
    <div style={{ marginBottom: 14 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 6,
          fontSize: 11,
          color: isDirty ? UI.accent : UI.text,
        }}
      >
        <span>{label}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontFamily: "monospace", color: UI.accent }}>
            {shown}
            {unit}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-5 px-1.5 text-[10px] bg-transparent border-[#444] text-muted-foreground disabled:opacity-60 disabled:cursor-not-allowed"
            onClick={onReset}
            title={`Reset ${label}`}
            disabled={resetDisabled}
          >
            Reset
          </Button>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onDoubleClick={onReset}
          style={{ width: "100%", accentColor: UI.accent, cursor: "pointer" }}
        />
        <Input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isFinite(parsed)) return;
            onChange(clamp(parsed, min, max));
          }}
          onDoubleClick={onReset}
          className="w-[72px] h-6 px-1.5 py-1 text-[11px] bg-[#404040] border-[#444] text-[#e8eaed]"
        />
      </div>
    </div>
  );
};

const getDefinition = (type, filters = {}) => {
  switch (type) {
    case "Brightness/Contrast":
      return {
        supported: true,
        title: type,
        defaults: { brightness: 0, contrast: 0 },
        initial: {
          brightness: Number(filters.brightness) || 0,
          contrast: Number(filters.contrast) || 0,
        },
        rows: [
          {
            key: "brightness",
            label: "Brightness",
            min: -1,
            max: 1,
            step: 0.01,
            displayValue: (v) => `${Math.round((Number(v) || 0) * 100)}`,
          },
          {
            key: "contrast",
            label: "Contrast",
            min: -100,
            max: 100,
            step: 1,
          },
        ],
      };
    case "Hue/Saturation":
      return {
        supported: true,
        title: type,
        defaults: { hue: 0, saturation: 0, luminance: 0 },
        initial: {
          hue: Number(filters.hue) || 0,
          saturation: Number(filters.saturation) || 0,
          luminance:
            Number(filters.luminance ?? filters.lightness ?? filters.lightnessValue) || 0,
        },
        rows: [
          { key: "hue", label: "Hue", min: -180, max: 180, step: 1, unit: "deg" },
          { key: "saturation", label: "Saturation", min: -2, max: 10, step: 0.1 },
          { key: "luminance", label: "Lightness", min: -1, max: 1, step: 0.01 },
        ],
      };
    case "Levels":
      return {
        supported: true,
        title: "Levels (Posterize)",
        defaults: { levels: 255 },
        initial: {
          levels: Number(filters.levels) > 1 ? Number(filters.levels) : 255,
        },
        rows: [
          { key: "levels", label: "Levels", min: 2, max: 255, step: 1, unit: " lv" },
        ],
      };
    case "Vibrance":
      return {
        supported: true,
        title: type,
        defaults: { vibrance: 0, saturation: 0 },
        initial: {
          vibrance: Number(filters.vibrance) || 0,
          saturation: Number(filters.saturation) || 0,
        },
        rows: [
          { key: "vibrance", label: "Vibrance", min: -100, max: 100, step: 1 },
          { key: "saturation", label: "Saturation", min: -2, max: 10, step: 0.1 },
        ],
      };
    case "Curves":
      return {
        supported: true,
        title: "Curves",
        defaults: { curvesInput: 0, curvesOutput: 0, curvesGamma: 1 },
        initial: {
          curvesInput:  Number(filters.curvesInput)  || 0,
          curvesOutput: Number(filters.curvesOutput) || 0,
          curvesGamma:  Number(filters.curvesGamma)  || 1,
        },
        rows: [
          { key: "curvesGamma",  label: "Gamma (Midtones)", min: 0.1, max: 4, step: 0.05 },
          { key: "curvesInput",  label: "Input Black Point", min: 0, max: 255, step: 1 },
          { key: "curvesOutput", label: "Output White Point", min: 0, max: 255, step: 1 },
        ],
      };
    case "Color Balance":
      return {
        supported: true,
        title: "Color Balance",
        defaults: { colorBalanceR: 0, colorBalanceG: 0, colorBalanceB: 0 },
        initial: {
          colorBalanceR: Number(filters.colorBalanceR) || 0,
          colorBalanceG: Number(filters.colorBalanceG) || 0,
          colorBalanceB: Number(filters.colorBalanceB) || 0,
        },
        rows: [
          { key: "colorBalanceR", label: "Cyan ↔ Red",    min: -100, max: 100, step: 1 },
          { key: "colorBalanceG", label: "Magenta ↔ Green", min: -100, max: 100, step: 1 },
          { key: "colorBalanceB", label: "Yellow ↔ Blue",  min: -100, max: 100, step: 1 },
        ],
      };
    case "Gaussian Blur":
      return {
        supported: true,
        title: "Gaussian Blur",
        defaults: { blurRadius: 0 },
        initial: { blurRadius: Number(filters.blurRadius) || 0 },
        rows: [{ key: "blurRadius", label: "Radius", min: 0, max: 40, step: 0.5, unit: "px" }],
      };
    case "Add Noise":
      return {
        supported: true,
        title: "Add Noise",
        defaults: { noise: 0 },
        initial: { noise: Number(filters.noise) || 0 },
        rows: [{ key: "noise", label: "Amount", min: 0, max: 1, step: 0.01 }],
      };
    default:
      return {
        supported: false,
        title: type,
        defaults: {},
        initial: {},
        rows: [],
      };
  }
};

const readNodeImageData = async (node) => {
  if (!node || node.type !== "image") return null;
  const src = node.src || node.imageSrc;
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const maxSide = 512;
      const scale = Math.min(1, maxSide / Math.max(1, img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(ctx.getImageData(0, 0, w, h));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
};

export default function AdjustmentsDialog({ type, onClose }) {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const selectedNode =
    selectedIds.length === 1 ? nodes.find((n) => n.id === selectedIds[0]) : null;

  const definition = getDefinition(type, selectedNode?.filters || {});

  const [values, setValues] = useState(definition.initial);
  const [baselineValues, setBaselineValues] = useState(definition.initial);
  const [selectedPreset, setSelectedPreset] = useState("");
  const [previewEnabled, setPreviewEnabled] = useState(true);
  const [histogramData, setHistogramData] = useState(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isComparing, setIsComparing] = useState(false);

  const originalFiltersRef = useRef({});
  const dragRef = useRef({ startX: 0, startY: 0, originX: 0, originY: 0 });
  const dialogRef = useRef(null);
  const previewTimerRef = useRef(0);
  const pendingPreviewValuesRef = useRef(null);
  const presetOptions = ADJUSTMENT_PRESETS[type] || [];

  const getDragLimits = useCallback(() => {
    const dialogRect = dialogRef.current?.getBoundingClientRect();
    const dialogW = dialogRect?.width || DIALOG_WIDTH;
    const dialogH = dialogRect?.height || Math.min(window.innerHeight * 0.88, 620);
    return {
      maxX: Math.max(0, (window.innerWidth - dialogW) / 2 - DIALOG_MARGIN),
      maxY: Math.max(0, (window.innerHeight - dialogH) / 2 - DIALOG_MARGIN),
    };
  }, []);

  const clampOffsetToViewport = useCallback(
    (nextOffset) => {
      const { maxX, maxY } = getDragLimits();
      return {
        x: clamp(nextOffset.x, -maxX, maxX),
        y: clamp(nextOffset.y, -maxY, maxY),
      };
    },
    [getDragLimits],
  );

  useEffect(() => {
    if (!selectedNode) return;
    const next = getDefinition(type, selectedNode.filters || {});
    setValues(next.initial);
    setBaselineValues(next.initial);
    setSelectedPreset("");
    originalFiltersRef.current = { ...(selectedNode.filters || {}) };
    setPreviewEnabled(true);
    setOffset({ x: 0, y: 0 });
  }, [type, selectedNode?.id]);

  useEffect(() => {
    let active = true;
    (async () => {
      const imgData = await readNodeImageData(selectedNode);
      if (active) setHistogramData(imgData);
    })();
    return () => {
      active = false;
    };
  }, [selectedNode?.id, selectedNode?.src, selectedNode?.imageSrc]);

  useEffect(() => {
    if (!isDragging) return undefined;
    const onMove = (e) => {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setOffset(
        clampOffsetToViewport({
          x: dragRef.current.originX + dx,
          y: dragRef.current.originY + dy,
        }),
      );
    };
    const onUp = () => setIsDragging(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [clampOffsetToViewport, isDragging]);

  useEffect(() => {
    const onResize = () => {
      setOffset((prev) => clampOffsetToViewport(prev));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clampOffsetToViewport]);

  useEffect(
    () => () => {
      if (previewTimerRef.current) {
        window.clearTimeout(previewTimerRef.current);
      }
    },
    [],
  );

  const applyValuesToNode = (nextValues, withHistory = false) => {
    if (!selectedNode || !definition.supported) return;
    const latestNode = useEditorStore
      .getState()
      .nodes.find((n) => n.id === selectedNode.id);
    const merged = { ...(latestNode?.filters || {}) };
    for (const key of Object.keys(definition.defaults)) {
      const def = definition.defaults[key];
      const val = nextValues[key];
      if (!Number.isFinite(Number(val)) || isEqualish(val, def)) {
        delete merged[key];
      } else {
        merged[key] = val;
      }
    }
    updateNode(selectedNode.id, { filters: merged }, { withHistory });
  };

  const restoreOriginal = (withHistory = false) => {
    if (!selectedNode) return;
    updateNode(
      selectedNode.id,
      { filters: { ...originalFiltersRef.current } },
      { withHistory },
    );
  };

  const schedulePreviewApply = (nextValues) => {
    pendingPreviewValuesRef.current = nextValues;
    if (previewTimerRef.current) return;
    previewTimerRef.current = window.setTimeout(() => {
      previewTimerRef.current = 0;
      const payload = pendingPreviewValuesRef.current;
      pendingPreviewValuesRef.current = null;
      if (payload) applyValuesToNode(payload, false);
    }, 48);
  };

  const onUpdateValue = (key, val) => {
    const row = definition.rows.find((r) => r.key === key);
    if (!row) return;
    const next = {
      ...values,
      [key]: clamp(Number(val) || 0, row.min, row.max),
    };
    setValues(next);
    if (previewEnabled && !isComparing) {
      schedulePreviewApply(next);
    }
  };

  const onTogglePreview = (enabled) => {
    setPreviewEnabled(enabled);
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = 0;
    }
    pendingPreviewValuesRef.current = null;
    if (!enabled) {
      restoreOriginal(false);
    } else {
      applyValuesToNode(values, false);
    }
  };

  const handleReset = () => {
    const resetValues = { ...baselineValues };
    setValues(resetValues);
    if (previewEnabled) {
      applyValuesToNode(resetValues, false);
    } else {
      restoreOriginal(false);
    }
  };

  const handleCancel = () => {
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = 0;
    }
    restoreOriginal(false);
    onClose();
  };

  const handleOk = () => {
    if (previewTimerRef.current) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = 0;
    }
    if (definition.supported && hasDirtyValues) {
      applyValuesToNode(values, true);
    }
    onClose();
  };

  const handleCompareStart = () => {
    if (!previewEnabled) return;
    setIsComparing(true);
    restoreOriginal(false);
  };

  const handleCompareEnd = () => {
    if (!previewEnabled) return;
    setIsComparing(false);
    applyValuesToNode(values, false);
  };

  const dirtyKeys = !definition.supported
    ? []
    : definition.rows
        .filter((row) => {
          const current =
            values[row.key] ??
            definition.initial[row.key] ??
            definition.defaults[row.key] ??
            0;
          const baseline =
            baselineValues[row.key] ??
            definition.initial[row.key] ??
            definition.defaults[row.key] ??
            0;
          return !isEqualish(current, baseline);
        })
        .map((row) => row.key);

  const hasDirtyValues = dirtyKeys.length > 0;

  const applyPreset = (presetValues) => {
    if (!definition.supported || !presetValues) return;
    const next = {};
    for (const row of definition.rows) {
      const base = definition.defaults[row.key] ?? 0;
      const raw = presetValues[row.key] ?? base;
      next[row.key] = clamp(Number(raw) || 0, row.min, row.max);
    }
    setValues(next);
    if (previewEnabled && !isComparing) {
      schedulePreviewApply(next);
    }
  };

  const handlePresetChange = (presetKey) => {
    setSelectedPreset(presetKey);
    if (!presetKey) return;
    const preset = presetOptions.find((item) => item.key === presetKey);
    if (preset) applyPreset(preset.values);
  };

  const getCurrentAdjustmentPayload = () => {
    const normalizedValues = {};
    for (const row of definition.rows) {
      normalizedValues[row.key] = Number(
        values[row.key] ?? definition.defaults[row.key] ?? 0,
      );
    }
    return {
      type,
      values: normalizedValues,
    };
  };

  const handleCopySettings = async () => {
    if (!definition.supported) return;
    const payload = getCurrentAdjustmentPayload();
    const serialized = JSON.stringify(payload);
    try {
      window.localStorage.setItem(ADJUSTMENT_CLIPBOARD_KEY, serialized);
    } catch {
      // ignore storage failures
    }
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(serialized);
      }
    } catch {
      // clipboard may be blocked by browser permissions
    }
  };

  const handlePasteSettings = async () => {
    if (!definition.supported) return;
    let raw = "";
    try {
      if (navigator?.clipboard?.readText) {
        raw = await navigator.clipboard.readText();
      }
    } catch {
      // clipboard may be blocked
    }
    if (!raw) {
      try {
        raw = window.localStorage.getItem(ADJUSTMENT_CLIPBOARD_KEY) || "";
      } catch {
        raw = "";
      }
    }
    if (!raw) return;

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const sourceValues = parsed?.values;
    if (!sourceValues || typeof sourceValues !== "object") return;

    const next = { ...values };
    let changed = false;
    for (const row of definition.rows) {
      if (sourceValues[row.key] === undefined) continue;
      next[row.key] = clamp(Number(sourceValues[row.key]) || 0, row.min, row.max);
      changed = true;
    }
    if (!changed) return;

    setSelectedPreset("");
    setValues(next);
    if (previewEnabled && !isComparing) {
      schedulePreviewApply(next);
    }
  };

  useEffect(() => {
    const isEditableTarget = (target) => {
      if (!target) return false;
      const tag = target.tagName;
      return (
        target.isContentEditable ||
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT"
      );
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleCancel();
        return;
      }
      if (e.key === "Enter" && !isEditableTarget(e.target)) {
        e.preventDefault();
        handleOk();
        return;
      }
      if (
        e.code === "Space" &&
        previewEnabled &&
        !isComparing &&
        !isEditableTarget(e.target)
      ) {
        e.preventDefault();
        handleCompareStart();
        return;
      }

      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isCtrlOrCmd && e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        void handleCopySettings();
        return;
      }
      if (isCtrlOrCmd && e.shiftKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        void handlePasteSettings();
      }
    };

    const onKeyUp = (e) => {
      if (e.code === "Space" && previewEnabled && isComparing) {
        e.preventDefault();
        handleCompareEnd();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    handleCancel,
    handleCompareEnd,
    handleCompareStart,
    handleCopySettings,
    handleOk,
    handlePasteSettings,
    isComparing,
    previewEnabled,
  ]);

  const resetRowValue = (rowKey) => {
    if (!definition.supported) return;
    const def = definition.defaults[rowKey];
    if (def === undefined) return;
    const next = { ...values, [rowKey]: def };
    setValues(next);
    if (previewEnabled && !isComparing) {
      schedulePreviewApply(next);
    }
  };

  if (!selectedNode) {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0,0,0,0.7)",
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        onClick={onClose}
      >
        <div
          style={{
            background: UI.panel,
            border: `1px solid ${UI.border}`,
            borderRadius: 6,
            minWidth: 320,
            padding: 18,
            color: UI.muted,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          Please select one layer first.
        </div>
      </div>
    );
  }

  return (
    <Dialog open={true} onOpenChange={(open) => !open && handleCancel()}>
      <DialogContent className="max-w-[430px] p-0 flex flex-col gap-0 border-[#444] bg-[#2a2a2a] text-[#e8eaed] overflow-hidden select-none outline-none">
        <DialogHeader className="bg-[#333] border-b border-[#444] px-3.5 py-3 flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[13px] font-semibold flex-1">{definition.title}</DialogTitle>
          <DialogDescription className="sr-only">
            Fine tune {definition.title} values and preview changes before applying to the selected layer.
          </DialogDescription>
        </DialogHeader>

        <div className="p-4 overflow-y-auto max-h-[calc(88vh-108px)] bg-[#2a2a2a]">
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: UI.muted, marginBottom: 6 }}>
              Preview Histogram
            </div>
            <Histogram imageData={histogramData} />
          </div>

          {!definition.supported && (
            <div style={{ fontSize: 12, color: UI.muted, lineHeight: 1.5 }}>
              This adjustment UI is not wired yet. Use Filter panel for now.
            </div>
          )}

          {definition.supported && presetOptions.length > 0 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <label style={{ fontSize: 11, color: UI.muted, whiteSpace: "nowrap" }}>
                Preset
              </label>
              <Select value={selectedPreset || "custom"} onValueChange={(val) => handlePresetChange(val === "custom" ? "" : val)}>
                <SelectTrigger className="flex-1 h-7 text-[11px] bg-[#404040] border-[#444] text-[#e8eaed]">
                  <SelectValue placeholder="Custom" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="custom" className="text-[11px]">Custom</SelectItem>
                  {presetOptions.map((preset) => (
                    <SelectItem key={preset.key} value={preset.key} className="text-[11px]">
                      {preset.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {definition.supported &&
            definition.rows.map((row) => (
              <SliderRow
                key={row.key}
                label={row.label}
                value={Number(values[row.key] ?? definition.initial[row.key] ?? 0)}
                min={row.min}
                max={row.max}
                step={row.step}
                unit={row.unit}
                onReset={() => resetRowValue(row.key)}
                isDirty={dirtyKeys.includes(row.key)}
                resetDisabled={!dirtyKeys.includes(row.key)}
                displayValue={
                  row.displayValue
                    ? row.displayValue(values[row.key] ?? definition.initial[row.key] ?? 0)
                    : undefined
                }
                onChange={(val) => onUpdateValue(row.key, val)}
              />
            ))}
        </div>
        <DialogFooter className="flex flex-row justify-between items-center px-[14px] py-[10px] border-t border-[#444] bg-[#252525] sm:justify-between w-full">
          <Label className="flex items-center gap-1.5 text-[11px] text-[#9aa0a6] cursor-pointer font-normal m-0" style={{ marginBottom: 0 }}>
            <input
              type="checkbox"
              checked={previewEnabled}
              onChange={(e) => onTogglePreview(e.target.checked)}
              className="accent-[#1a73e8]"
            />
            Live Preview
          </Label>
          <div className="flex gap-2 items-center">
            <Button
              variant={isComparing ? "secondary" : "outline"}
              size="sm"
              onMouseDown={handleCompareStart}
              onMouseUp={handleCompareEnd}
              onMouseLeave={handleCompareEnd}
              onTouchStart={handleCompareStart}
              onTouchEnd={handleCompareEnd}
              className={`h-7 px-2.5 text-xs border-[#444] ${isComparing ? 'bg-[#404040]' : 'bg-transparent text-[#e8eaed]'}`}
              title="Hold to view original"
            >
              {isComparing ? "Original" : "Before"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs bg-transparent border-[#444] text-[#e8eaed] disabled:text-[#9aa0a6]"
              onClick={() => void handleCopySettings()}
              disabled={!definition.supported}
              title="Copy adjustment settings (Ctrl/Cmd+Shift+C)"
            >
              Copy
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs bg-transparent border-[#444] text-[#e8eaed] disabled:text-[#9aa0a6]"
              onClick={() => void handlePasteSettings()}
              disabled={!definition.supported}
              title="Paste adjustment settings (Ctrl/Cmd+Shift+V)"
            >
              Paste
            </Button>
            <Button
              variant="outline"
              size="sm"
              className={`h-7 px-3.5 text-xs border-[#444] ${hasDirtyValues ? 'bg-transparent text-[#e8eaed]' : 'bg-[#2f2f2f] text-[#9aa0a6]'}`}
              onClick={handleReset}
              disabled={!hasDirtyValues}
            >
              Reset
            </Button>
            <div className="text-[10px] text-[#9aa0a6] px-1">
              {hasDirtyValues ? `${dirtyKeys.length} changed` : "No changes"}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-3.5 text-xs bg-[#404040] border-[#444] text-[#e8eaed]"
              onClick={handleCancel}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="h-7 px-4 text-xs font-semibold bg-[#1a73e8] text-white hover:bg-[#1a73e8]/90"
              onClick={handleOk}
            >
              OK
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
