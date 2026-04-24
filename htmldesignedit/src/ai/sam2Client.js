import { logger } from "../utils/logger";
const toPngDataUrl = (imageData) => {
  if (!imageData?.width || !imageData?.height) return null;
  const canvas = document.createElement("canvas");
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/png");
};

const decodeMaskImage = async (maskDataUrl, width, height) => {
  const img = new Image();
  img.src = maskDataUrl;
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i += 1) {
    const a = data[i * 4 + 3];
    const v = data[i * 4];
    out[i] = Math.max(a, v) > 127 ? 255 : 0;
  }
  return out;
};

const countMaskPixels = (mask) => {
  if (!mask) return 0;
  let count = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] > 0) count += 1;
  }
  return count;
};

const clampPoint = (x, y, width, height) => ({
  x: Math.max(0, Math.min(width - 1, Math.round(Number(x) || 0))),
  y: Math.max(0, Math.min(height - 1, Math.round(Number(y) || 0))),
});

const collectConnectedComponentAtPoint = (mask, width, height, hintPoint) => {
  if (!mask || !hintPoint) return null;
  const { x, y } = clampPoint(hintPoint.x, hintPoint.y, width, height);
  const start = y * width + x;
  if (mask[start] === 0) return null;

  const total = width * height;
  const seen = new Uint8Array(total);
  const stack = [start];
  const out = new Uint8Array(total);
  seen[start] = 1;
  out[start] = 255;

  while (stack.length > 0) {
    const idx = stack.pop();
    const px = idx % width;
    const py = Math.floor(idx / width);

    if (px > 0) {
      const left = idx - 1;
      if (!seen[left] && mask[left] > 0) {
        seen[left] = 1;
        out[left] = 255;
        stack.push(left);
      }
    }
    if (px < width - 1) {
      const right = idx + 1;
      if (!seen[right] && mask[right] > 0) {
        seen[right] = 1;
        out[right] = 255;
        stack.push(right);
      }
    }
    if (py > 0) {
      const up = idx - width;
      if (!seen[up] && mask[up] > 0) {
        seen[up] = 1;
        out[up] = 255;
        stack.push(up);
      }
    }
    if (py < height - 1) {
      const down = idx + width;
      if (!seen[down] && mask[down] > 0) {
        seen[down] = 1;
        out[down] = 255;
        stack.push(down);
      }
    }
  }

  return out;
};

const selectBestSam2Component = (mask, width, height, options = {}) => {
  if (!mask || mask.length !== width * height) return null;
  const regionMask =
    options.regionMask && options.regionMask.length === mask.length
      ? options.regionMask
      : null;
  const hintPoint = options.hintPoint || null;
  const total = width * height;

  const constrainedMask = new Uint8Array(mask);
  if (regionMask) {
    for (let i = 0; i < total; i += 1) {
      if (regionMask[i] === 0) constrainedMask[i] = 0;
    }
  }

  const allowedArea = regionMask ? countMaskPixels(regionMask) : total;
  if (allowedArea <= 0) return null;

  const hintedComponent = collectConnectedComponentAtPoint(
    constrainedMask,
    width,
    height,
    hintPoint,
  );
  const hintedArea = countMaskPixels(hintedComponent);
  if (hintedArea > 0 && hintedArea / allowedArea <= 0.86) {
    return hintedComponent;
  }

  const seen = new Uint8Array(total);
  const focus = hintPoint
    ? clampPoint(hintPoint.x, hintPoint.y, width, height)
    : { x: width * 0.5, y: height * 0.5 };
  const minArea = Math.max(36, Math.floor(allowedArea * 0.00006));

  let bestMask = null;
  let bestScore = -Infinity;
  let bestAreaRatio = 0;
  let bestSideTouches = 0;
  let bestContainsHint = false;

  for (let i = 0; i < total; i += 1) {
    if (seen[i] || constrainedMask[i] === 0) continue;
    const stack = [i];
    const component = [];
    seen[i] = 1;

    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let borderTouches = 0;
    let touchesLeft = 0;
    let touchesRight = 0;
    let touchesTop = 0;
    let touchesBottom = 0;
    let containsHint = false;
    const hintIndex = hintPoint ? focus.y * width + focus.x : -1;

    while (stack.length > 0) {
      const idx = stack.pop();
      component.push(idx);
      area += 1;
      if (idx === hintIndex) containsHint = true;
      const x = idx % width;
      const y = Math.floor(idx / width);
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x === 0) {
        borderTouches += 1;
        touchesLeft = 1;
      }
      if (x === width - 1) {
        borderTouches += 1;
        touchesRight = 1;
      }
      if (y === 0) {
        borderTouches += 1;
        touchesTop = 1;
      }
      if (y === height - 1) {
        borderTouches += 1;
        touchesBottom = 1;
      }

      if (x > 0) {
        const left = idx - 1;
        if (!seen[left] && constrainedMask[left] > 0) {
          seen[left] = 1;
          stack.push(left);
        }
      }
      if (x < width - 1) {
        const right = idx + 1;
        if (!seen[right] && constrainedMask[right] > 0) {
          seen[right] = 1;
          stack.push(right);
        }
      }
      if (y > 0) {
        const up = idx - width;
        if (!seen[up] && constrainedMask[up] > 0) {
          seen[up] = 1;
          stack.push(up);
        }
      }
      if (y < height - 1) {
        const down = idx + width;
        if (!seen[down] && constrainedMask[down] > 0) {
          seen[down] = 1;
          stack.push(down);
        }
      }
    }

    if (area < minArea) continue;

    const centroidX = sumX / Math.max(1, area);
    const centroidY = sumY / Math.max(1, area);
    const dx = (centroidX - focus.x) / Math.max(1, width * 0.5);
    const dy = (centroidY - focus.y) / Math.max(1, height * 0.5);
    const focusDistance = Math.sqrt(dx * dx + dy * dy);
    const bboxW = Math.max(1, maxX - minX + 1);
    const bboxH = Math.max(1, maxY - minY + 1);
    const compactness = Math.max(0.02, Math.min(1, area / (bboxW * bboxH)));
    const areaRatio = area / allowedArea;
    const borderRatio = borderTouches / Math.max(1, area);
    const sideTouches = touchesLeft + touchesRight + touchesTop + touchesBottom;

    const focusWeight = hintPoint
      ? containsHint
        ? 2.25
        : Math.max(0.15, 0.9 - focusDistance)
      : Math.max(0.35, 1.2 - focusDistance);
    const compactnessWeight = 0.35 + compactness * 0.65;
    const borderWeight = Math.max(0.05, 1 - Math.min(0.95, borderRatio * 8.5));
    const sideWeight = sideTouches >= 3 ? 0.12 : sideTouches === 2 ? 0.5 : 1;
    const giantWeight = areaRatio > 0.92 ? 0.05 : areaRatio > 0.84 ? 0.22 : areaRatio > 0.72 ? 0.55 : 1;
    const score = area * focusWeight * compactnessWeight * borderWeight * sideWeight * giantWeight;

    if (score > bestScore) {
      bestScore = score;
      bestAreaRatio = areaRatio;
      bestSideTouches = sideTouches;
      bestContainsHint = containsHint;
      const out = new Uint8Array(total);
      for (const idx of component) out[idx] = 255;
      bestMask = out;
    }
  }

  if (!bestMask) return hintedArea > 0 ? hintedComponent : constrainedMask;
  if (hintPoint && bestSideTouches >= 3 && bestAreaRatio >= 0.72) {
    if (hintedArea > 0 && hintedArea / allowedArea <= 0.9) return hintedComponent;
    return null;
  }
  if (hintPoint && !bestContainsHint && hintedArea > 0 && hintedArea / allowedArea <= 0.9) {
    return hintedComponent;
  }
  if (bestAreaRatio > 0.96 && hintedArea > 0) return hintedComponent;
  return bestMask;
};

const getMaskBounds = (mask, width, height) => {
  if (!mask || mask.length !== width * height) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let found = false;
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] <= 0) continue;
    found = true;
    const x = i % width;
    const y = Math.floor(i / width);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!found) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
};

const clampRectToImage = (rect, width, height) => {
  if (!rect) return null;
  const x0 = Math.max(0, Math.min(width - 1, Math.floor(rect.x)));
  const y0 = Math.max(0, Math.min(height - 1, Math.floor(rect.y)));
  const x1 = Math.max(x0 + 1, Math.min(width, Math.ceil(rect.x + rect.width)));
  const y1 = Math.max(y0 + 1, Math.min(height, Math.ceil(rect.y + rect.height)));
  return {
    x: x0,
    y: y0,
    width: Math.max(1, x1 - x0),
    height: Math.max(1, y1 - y0),
  };
};

const createRoiRect = (width, height, options = {}) => {
  const hintPoint = options?.hintPoint || null;
  if (!hintPoint) return null;
  const hint = clampPoint(hintPoint.x, hintPoint.y, width, height);
  const regionMask =
    options.regionMask && options.regionMask.length === width * height
      ? options.regionMask
      : null;
  const regionBounds = regionMask ? getMaskBounds(regionMask, width, height) : null;
  const baseSpan = Math.max(128, Math.round(Math.min(width, height) * 0.58));
  const regionSpan = regionBounds
    ? Math.max(regionBounds.width, regionBounds.height) * 1.12
    : baseSpan;
  const span = Math.max(baseSpan, Math.round(regionSpan));
  const rect = clampRectToImage(
    {
      x: hint.x - span * 0.5,
      y: hint.y - span * 0.5,
      width: span,
      height: span,
    },
    width,
    height,
  );
  if (!rect) return null;
  if (rect.width * rect.height > width * height * 0.94) return null;
  return rect;
};

const cropImageData = (imageData, rect) => {
  const out = new ImageData(rect.width, rect.height);
  const srcData = imageData.data;
  const srcWidth = imageData.width;
  const dstData = out.data;
  for (let y = 0; y < rect.height; y += 1) {
    const srcRow = (rect.y + y) * srcWidth;
    const dstRow = y * rect.width;
    for (let x = 0; x < rect.width; x += 1) {
      const srcIdx = (srcRow + rect.x + x) * 4;
      const dstIdx = (dstRow + x) * 4;
      dstData[dstIdx] = srcData[srcIdx];
      dstData[dstIdx + 1] = srcData[srcIdx + 1];
      dstData[dstIdx + 2] = srcData[srcIdx + 2];
      dstData[dstIdx + 3] = srcData[srcIdx + 3];
    }
  }
  return out;
};

const cropMask = (mask, width, height, rect) => {
  if (!mask || mask.length !== width * height) return null;
  const out = new Uint8Array(rect.width * rect.height);
  for (let y = 0; y < rect.height; y += 1) {
    const srcRow = (rect.y + y) * width;
    const dstRow = y * rect.width;
    for (let x = 0; x < rect.width; x += 1) {
      out[dstRow + x] = mask[srcRow + rect.x + x];
    }
  }
  return out;
};

const pasteMask = (mask, rect, width, height) => {
  if (!mask || mask.length !== rect.width * rect.height) return null;
  const out = new Uint8Array(width * height);
  for (let y = 0; y < rect.height; y += 1) {
    const srcRow = y * rect.width;
    const dstRow = (rect.y + y) * width;
    for (let x = 0; x < rect.width; x += 1) {
      out[dstRow + rect.x + x] = mask[srcRow + x];
    }
  }
  return out;
};

const analyzeMask = (mask, width, height, options = {}) => {
  if (!mask || mask.length !== width * height) return null;
  const regionMask =
    options.regionMask && options.regionMask.length === mask.length
      ? options.regionMask
      : null;
  const allowedArea = regionMask ? countMaskPixels(regionMask) : width * height;
  if (allowedArea <= 0) return null;

  let area = 0;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let sideTouches = [0, 0, 0, 0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x;
      if (mask[idx] <= 0) continue;
      if (regionMask && regionMask[idx] === 0) continue;
      area += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x === 0) sideTouches[0] = 1;
      if (x === width - 1) sideTouches[1] = 1;
      if (y === 0) sideTouches[2] = 1;
      if (y === height - 1) sideTouches[3] = 1;
    }
  }

  if (area <= 0) return null;
  const areaRatio = area / allowedArea;
  const bboxArea = Math.max(1, (maxX - minX + 1) * (maxY - minY + 1));
  const compactness = Math.max(0.01, Math.min(1, area / bboxArea));
  const touches = sideTouches[0] + sideTouches[1] + sideTouches[2] + sideTouches[3];
  const hintPoint = options.hintPoint || null;
  const hint = hintPoint ? clampPoint(hintPoint.x, hintPoint.y, width, height) : null;
  const hintInside = hint ? mask[hint.y * width + hint.x] > 0 : false;

  return {
    area,
    areaRatio,
    compactness,
    sideTouches: touches,
    hintInside: !!hintInside,
  };
};

const scoreCandidateMask = (mask, width, height, options = {}) => {
  const info = analyzeMask(mask, width, height, options);
  if (!info) return -Infinity;
  let score = info.area;
  score *= 0.4 + info.compactness * 0.6;
  if (options.hintPoint) {
    score *= info.hintInside ? 2.2 : 0.24;
  }
  if (info.sideTouches >= 3) score *= 0.18;
  else if (info.sideTouches === 2) score *= 0.58;
  if (info.areaRatio > 0.7) score *= 0.45;
  if (info.areaRatio > 0.85) score *= 0.18;
  if (info.areaRatio < 0.00008) score *= 0.2;
  return score;
};

export function isSam2Mode(mode) {
  return mode === "sam2-medium";
}

export function isModelPreloaded() {
  return loadedModelSize !== null; // Check if any model is loaded
}
let removeBackgroundFn = null;
let loadedModelSize = null; // Track WHICH model is loaded
let preloadPromise = null;
let sam2FailureCount = 0;
let sam2BlockedUntil = 0;

const IMG_LY_MODELS = new Set(["isnet", "isnet_fp16", "isnet_quint8"]);

const normalizeDeviceBgModel = (modelSize) => {
  const value = String(modelSize || "").trim().toLowerCase();
  if (IMG_LY_MODELS.has(value)) return value;
  if (value === "fast") return "isnet_fp16";
  if (value === "eco" || value === "low" || value === "small") return "isnet_quint8";
  
  if (value !== "auto" && value !== "isnet") {
    logger.warn(`[Local AI] Model "${modelSize}" is only supported in Cloud Pro mode. Falling back to ISNet for local processing.`);
  }
  return "isnet";
};

const getRemoveBackgroundFn = async () => {
  if (removeBackgroundFn) return removeBackgroundFn;
  const mod = await import("@imgly/background-removal");
  removeBackgroundFn = mod.removeBackground;
  return removeBackgroundFn;
};

// Preload model once and cache it
const preloadModel = async (modelSize = 'medium') => {
  modelSize = normalizeDeviceBgModel(modelSize);
  // Check if THIS specific model is already loaded
  if (loadedModelSize === modelSize) {
    logger.info(`[SAM2] ${modelSize} model already loaded, using cached version`);
    return;
  }
  
  if (preloadPromise) {
    logger.info('[SAM2] Preload already in progress, waiting...');
    return preloadPromise;
  }
  
  // Switching models - need to reload
  if (loadedModelSize) {
    logger.info(`[SAM2] Switching from ${loadedModelSize} to ${modelSize} model...`);
  } else {
    logger.info(`[SAM2] Preloading ${modelSize} model (one-time download)...`);
  }
  
  preloadPromise = (async () => {
    try {
      const mod = await import("@imgly/background-removal");
      
      // Preload the model by calling preload if available
      if (mod.preload) {
        await mod.preload({
          model: modelSize,
          device: "gpu",
        }).catch(async (gpuErr) => {
          logger.warn('[SAM2] GPU preload failed, trying CPU:', gpuErr.message);
          // Fallback to CPU
          await mod.preload({
            model: modelSize,
            device: "cpu",
          });
        });
      }
      
      removeBackgroundFn = mod.removeBackground;
      loadedModelSize = modelSize; // Track which model is now loaded
      logger.info(`[SAM2] ${modelSize} model preloaded successfully! ✓`);
    } catch (err) {
      logger.error('[SAM2] Preload failed:', err);
      throw err;
    } finally {
      preloadPromise = null;
    }
  })();
  
  return preloadPromise;
};

const dataUrlToBlob = async (dataUrl) => {
  const res = await fetch(dataUrl);
  return res.blob();
};

const runSam2Inference = async ({
  imageData,
  modelSize,
  removeBackground,
  configs,
  logLabel = "full",
}) => {
  const width = imageData?.width || 0;
  const height = imageData?.height || 0;
  if (!width || !height) return null;
  const image = toPngDataUrl(imageData);
  if (!image) return null;
  const inputBlob = await dataUrlToBlob(image);

  let lastError = null;
  for (const config of configs) {
    try {
      logger.info(
        `[SAM2] ${logLabel} processing with ${modelSize} model on ${config.device.toUpperCase()}...`,
      );
      const maskBlob = await removeBackground(inputBlob, {
        model: modelSize,
        device: config.device,
        progress: (key, current, total) => {
          if (key !== "download") {
            logger.info(`[SAM2] ${logLabel} ${key}: ${current}/${total}`);
          }
        },
        output: {
          format: "image/png",
          type: "mask",
          quality: 1.0,
        },
        debug: false,
      });

      const maskDataUrl = URL.createObjectURL(maskBlob);
      try {
        return await decodeMaskImage(maskDataUrl, width, height);
      } finally {
        URL.revokeObjectURL(maskDataUrl);
      }
    } catch (err) {
      lastError = err;
      logger.warn(
        `[SAM2] ${logLabel} ${config.device.toUpperCase()} failed:`,
        err?.message || err,
      );
    }
  }

  throw lastError || new Error(`SAM2 ${logLabel} processing failed`);
};

export async function requestSam2Mask(imageData, options = {}) {
  const width = imageData?.width || 0;
  const height = imageData?.height || 0;
  if (!width || !height) return null;

  if (Date.now() < sam2BlockedUntil) {
    const blockedErr = new Error("SAM2 temporarily unavailable");
    blockedErr.code = "SAM2_UNAVAILABLE";
    throw blockedErr;
  }

  // Get model size from options (default: 'medium')
  const modelSize = normalizeDeviceBgModel(options.modelSize || options.model || 'isnet');

  // Preload model if not already done
  await preloadModel(modelSize);
  
  const removeBackground = await getRemoveBackgroundFn();
  const configs = [
    { device: "gpu" },
    { device: "cpu" }
  ];

  try {
    const candidates = [];
    const fullRawMask = await runSam2Inference({
      imageData,
      modelSize,
      removeBackground,
      configs,
      logLabel: "full",
    });
    const fullMask = selectBestSam2Component(fullRawMask, width, height, options);
    if (fullMask) candidates.push(fullMask);

    const roiRect = createRoiRect(width, height, options);
    if (roiRect) {
      try {
        const roiImageData = cropImageData(imageData, roiRect);
        const roiHint = options.hintPoint
          ? { x: options.hintPoint.x - roiRect.x, y: options.hintPoint.y - roiRect.y }
          : null;
        const roiRegionMask =
          options.regionMask && options.regionMask.length === width * height
            ? cropMask(options.regionMask, width, height, roiRect)
            : null;

        const roiRawMask = await runSam2Inference({
          imageData: roiImageData,
          modelSize,
          removeBackground,
          configs,
          logLabel: "roi",
        });
        const roiSelectedLocal = selectBestSam2Component(
          roiRawMask,
          roiRect.width,
          roiRect.height,
          {
            ...options,
            hintPoint: roiHint,
            regionMask: roiRegionMask,
          },
        );
        const roiProjected = roiSelectedLocal
          ? pasteMask(roiSelectedLocal, roiRect, width, height)
          : null;
        if (roiProjected) candidates.push(roiProjected);
      } catch (roiErr) {
        logger.warn("[SAM2] ROI pass failed, keeping full-image result:", roiErr?.message || roiErr);
      }
    }

    let bestMask = null;
    let bestScore = -Infinity;
    for (const candidate of candidates) {
      const score = scoreCandidateMask(candidate, width, height, options);
      if (score > bestScore) {
        bestScore = score;
        bestMask = candidate;
      }
    }

    sam2FailureCount = 0;
    sam2BlockedUntil = 0;
    return bestMask;
  } catch (err) {
    sam2FailureCount += 1;
    if (sam2FailureCount >= 2) {
      sam2BlockedUntil = Date.now() + 12000;
    }
    err.code = err.code || "SAM2_UNAVAILABLE";
    logger.error("[SAM2] All modes failed. Last error:", err);
    throw err;
  }
}
