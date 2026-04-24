import { useRef, useState } from "react";
import { useEditorStore } from "../store/editorStore";
import { 
  deriveBestBinaryMaskFromImageData,
  deriveBinaryMaskSimpleFromImageData,
  buildSelectionOverlay,
} from "../utils/canvas/selectionUtils";
import {
  checkBackendHealth,
  requestBgRemovePro,
} from "../ai/backendClient";
import { showToast } from "../components/toastService";

export function useSelectionManager(page) {
  const [selectionOverlay, setSelectionOverlay] = useState(null);
  const toastCooldownRef = useRef(new Map());

  // Deduplicated toast helper
  const showToastDedup = (
    key,
    message,
    type = "info",
    duration = 3000,
    cooldown = 1200,
  ) => {
    const now = Date.now();
    const last = toastCooldownRef.current.get(key) || 0;
    if (now - last < cooldown) return;
    toastCooldownRef.current.set(key, now);
    showToast(message, type, duration);
  };

  const requestCloudBgRemoveAssets = async (
    imageData,
    {
      mode = "portrait",
      quality,
      forceRefine,
      context = "local",
      infoDuration = 2600,
      warningDuration = 2200,
      includeOverlay = false,
    } = {},
  ) => {
    const backendAvailable = await checkBackendHealth({ force: true });
    if (!backendAvailable) {
      showToastDedup(
        `bg-pro-offline-${context}`,
        "Cloud backend offline",
        "warning",
        warningDuration,
        1200,
      );
      return { mask: null, cutoutBase64: null, maskBase64: null, reason: "offline" };
    }

    const { 
      bgRemoveQuality: storeQuality,
      bgRemovalModel: model, 
      bgRemoveSensitivity,
      bgRemoveResolution,
      bgRemoveRefineRadius,
      bgRemoveMaskBlur,
      bgRemoveMaskContrast,
      bgRemoveMaskFeather,
      bgRemoveMaskOffset,
      bgRemoveRefineForeground,
      bgRemoveInvertOutput,
    } = useEditorStore.getState();
    const effectiveQuality = quality || storeQuality || "auto";
    const effectiveForceRefine = false;
    
    showToastDedup(
      `bg-pro-processing-${context}`,
      "Removing background with Pro AI...",
      "info",
      infoDuration,
      900,
    );

    try {
      const result = await requestBgRemovePro(imageData, {
        mode,
        quality: effectiveQuality,
        model,
        forceRefine: effectiveForceRefine,
        includeOverlay,
        sensitivity: bgRemoveSensitivity,
        resolution: bgRemoveResolution,
        refine_radius: bgRemoveRefineRadius,
        mask_blur: bgRemoveMaskBlur,
        mask_contrast: bgRemoveMaskContrast,
        mask_feather: bgRemoveMaskFeather,
        mask_offset: bgRemoveMaskOffset,
        refine_foreground: bgRemoveRefineForeground,
        invert_output: bgRemoveInvertOutput,
      });
      if (!result?.maskImageData) {
        return {
          mask: null,
          cutoutBase64: null,
          maskBase64: null,
          reason: "empty",
          error: "Backend returned empty mask",
        };
      }

      let binaryMask = deriveBinaryMaskSimpleFromImageData(
        result.maskImageData,
        104,
      );
      if (!binaryMask) {
        binaryMask = deriveBestBinaryMaskFromImageData(result.maskImageData);
      }
      
      return {
        mask: binaryMask,
        cutoutBase64: result.cutoutBase64 || null,
        maskBase64: result.maskBase64 || null,
        overlayBase64: result.overlayBase64 || null,
        edgeBase64: result.edgeBase64 || null,
        meta: result.meta || null,
        reason: "ok",
      };
    } catch (error) {
      const backendMessage =
        (error && typeof error.message === "string" && error.message.trim()) ||
        "BG remove failed";
      showToastDedup(
        `bg-pro-error-${context}`,
        `BG remove failed: ${backendMessage}`,
        "warning",
        warningDuration,
        1200,
      );
      return {
        mask: null,
        cutoutBase64: null,
        maskBase64: null,
        reason: "error",
        error: backendMessage,
      };
    }
  };

  const applySelectionMask = (mask, layerId = null) => {
    const { setSelectionMask, setSelectionLayerId } = useEditorStore.getState();
    setSelectionMask(mask);
    setSelectionLayerId(layerId);

    if (mask) {
      const overlay = buildSelectionOverlay(mask, page.width, page.height);
      setSelectionOverlay(overlay);
    } else {
      setSelectionOverlay(null);
    }
  };

  const scheduleBrushMaskApply = (mask) => {
    // For now, just apply it. In a real scenario, this might debounce.
    applySelectionMask(mask, useEditorStore.getState().selectionLayerId);
  };

  const flushPendingBrushMask = () => {
    // Placeholder to satisfy calls in useCanvasEvents.
    // In a buffer-based brush, this would commit the buffer.
  };

  const resetSelectionStrokeHistory = () => {
    // Placeholder to satisfy calls in useCanvasEvents.
    // In a buffer-based brush, this would clear the undo/redo stack for the current stroke.
  };

  const undoSelectionBrushStroke = () => {
    // Placeholder for selection history
    return false;
  };

  const redoSelectionBrushStroke = () => {
    // Placeholder for selection history
    return false;
  };

  return {
    selectionOverlay,
    setSelectionOverlay,
    requestCloudBgRemoveAssets,
    showToastDedup,
    applySelectionMask,
    scheduleBrushMaskApply,
    flushPendingBrushMask,
    resetSelectionStrokeHistory,
    undoSelectionBrushStroke,
    redoSelectionBrushStroke,
  };
}
