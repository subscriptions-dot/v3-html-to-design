import { logger } from "../utils/logger";
/**
 * Backend AI Client
 * Communicates with Python backend for professional AI segmentation
 */

const BACKEND_URL = 'http://localhost:5008';
const HEALTH_CACHE_MS = 2500;
let cachedBackendHealth = null;
let cachedBackendHealthAt = 0;

// INC-05: Cloud inference queue to prevent concurrent heavy requests
let _activeRequests = 0;
const MAX_CONCURRENT = 2;
const _requestQueue = [];

function enqueueRequest(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      _activeRequests++;
      try {
        resolve(await fn());
      } catch (e) {
        reject(e);
      } finally {
        _activeRequests--;
        if (_requestQueue.length > 0) _requestQueue.shift()();
      }
    };
    if (_activeRequests < MAX_CONCURRENT) run();
    else _requestQueue.push(run);
  });
}

// All models from BG Remove website reference project
const CLOUD_BG_MODEL_ALIASES = new Map([
  ["auto", "auto"],
  ["default", "auto"],
  // BRIA models
  ["rmbg-2.0", "rmbg-2.0"],
  ["bria-rmbg", "rmbg-2.0"],
  ["briaai/rmbg-2.0", "rmbg-2.0"],
  ["rmbg-1.4", "rmbg-1.4"],
  ["briaai/rmbg-1.4", "rmbg-1.4"],
  // BiRefNet family
  ["birefnet", "birefnet"],
  ["zhengpeng7/birefnet", "birefnet"],
  ["birefnet-general", "birefnet-general"],
  ["birefnet-general-lite", "birefnet-general-lite"],
  ["birefnet-portrait", "birefnet-portrait"],
  ["birefnet-dis", "birefnet-dis"],
  ["birefnet-cod", "birefnet-cod"],
  ["birefnet-hrsod", "birefnet-hrsod"],
  ["birefnet-massive", "birefnet-massive"],
  // ISNet family
  ["isnet", "isnet"],
  ["isnet-general-use", "isnet"],
  ["isnet_fp16", "isnet"],
  ["isnet_quint8", "isnet"],
  ["isnet-anime", "isnet-anime"],
  // U2Net family
  ["u2net", "u2net"],
  ["u2netp", "u2netp"],
  ["u2net-human", "u2net-human"],
  ["u2net_human_seg", "u2net-human"],
  // Other models
  ["silueta", "silueta"],
  ["inspyrenet", "inspyrenet"],
  ["sam", "sam"],
]);

// Full engine catalog matching BG Remove website
export const BG_REMOVE_ENGINE_CATALOG = [
  { key: "auto", label: "Auto / Recommended", quality: "balanced", family: "auto", best_for: ["general", "portrait", "product"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "rmbg-1.4", label: "BRIA RMBG 1.4 (Fast)", quality: "balanced", family: "bria", best_for: ["portrait", "product", "general"], recommended: true, supports_click_prompt: false, supports_text_prompt: false },
  { key: "rmbg-2.0", label: "RMBG-2.0 Pro", quality: "high", family: "bria", best_for: ["general", "portrait", "product"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet", label: "BiRefNet Detail", quality: "high", family: "birefnet", best_for: ["hair", "fashion", "logo", "fine-edges"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet-general", label: "BiRefNet General", quality: "high", family: "birefnet", best_for: ["general", "hair", "details"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet-general-lite", label: "BiRefNet Lite", quality: "fast", family: "birefnet", best_for: ["fast-preview", "general"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet-portrait", label: "BiRefNet Portrait", quality: "high", family: "birefnet", best_for: ["portrait", "hair", "people"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet-dis", label: "BiRefNet DIS", quality: "high", family: "birefnet", best_for: ["product", "object", "details"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet-cod", label: "BiRefNet COD", quality: "specialized", family: "birefnet", best_for: ["camouflage", "low-contrast"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet-hrsod", label: "BiRefNet HRSOD", quality: "high", family: "birefnet", best_for: ["high-resolution", "editorial"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "birefnet-massive", label: "BiRefNet Massive", quality: "ultra", family: "birefnet", best_for: ["complex-scene", "details", "hard-case"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "inspyrenet", label: "InSPyReNet", quality: "high", family: "inspyrenet", best_for: ["general", "soft-edges", "high-resolution"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "isnet", label: "ISNet General", quality: "balanced", family: "isnet", best_for: ["general", "object"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "isnet-anime", label: "ISNet Anime", quality: "specialized", family: "isnet", best_for: ["anime", "illustration"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "u2net", label: "U2Net Classic", quality: "balanced", family: "u2net", best_for: ["general", "compatibility"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "u2netp", label: "U2NetP (Fast)", quality: "fast", family: "u2net", best_for: ["fast-preview", "low-memory"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "u2net-human", label: "U2Net Human", quality: "balanced", family: "u2net", best_for: ["portrait", "people", "human"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "silueta", label: "Silueta (Lite)", quality: "fast", family: "lightweight", best_for: ["fast-preview", "portrait"], supports_click_prompt: false, supports_text_prompt: false },
  { key: "sam", label: "SAM (Center Prompt)", quality: "specialized", family: "sam", best_for: ["interactive", "object"], supports_click_prompt: true, supports_text_prompt: false },
];

function normalizeCloudBgModel(model) {
  const key = String(model || "auto").trim().toLowerCase();
  return CLOUD_BG_MODEL_ALIASES.get(key) || "auto";
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch (_) {
    return null;
  }
}

/**
 * Check if backend server is running
 */
export async function checkBackendHealth({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedBackendHealth !== null && now - cachedBackendHealthAt < HEALTH_CACHE_MS) {
    return cachedBackendHealth;
  }

  try {
    const response = await fetch(`${BACKEND_URL}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(2000), // 2 second timeout
    });
    const data = await parseJsonSafe(response);
    const isHealthy = data?.status === 'ok';
    cachedBackendHealth = isHealthy;
    cachedBackendHealthAt = Date.now();
    return isHealthy;
  } catch (error) {
    logger.warn('[Backend] Server not reachable:', error.message);
    cachedBackendHealth = false;
    cachedBackendHealthAt = Date.now();
    return false;
  }
}

/**
 * Read backend model readiness/status.
 * @returns {object|null} backend model status object
 */
export async function getBackendModelStatus() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/model-status`, {
      method: 'GET',
      signal: AbortSignal.timeout(2500),
    });
    const data = await parseJsonSafe(response);
    if (!response.ok || !data?.success) return null;
    return data.models || null;
  } catch (error) {
    logger.warn('[Backend] model-status unavailable:', error.message);
    return null;
  }
}

/**
 * Convert ImageData to base64 string
 */
function imageDataToBase64(imageData) {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

function alignToStep(value, step = 32) {
  const rounded = Math.round(value / step) * step;
  return Math.max(step, rounded);
}

function normalizeBgInputImageData(imageData, quality = 'auto') {
  const srcW = Math.max(1, Number(imageData?.width) || 1);
  const srcH = Math.max(1, Number(imageData?.height) || 1);
  const longest = Math.max(srcW, srcH);

  const q = String(quality || 'auto').toLowerCase();
  const minLongest = q === 'high' ? 1280 : q === 'fast' ? 640 : 1024;
  const maxLongest = q === 'high' ? 1664 : q === 'fast' ? 960 : 1408;
  const targetLongest = Math.max(minLongest, Math.min(maxLongest, longest));
  const scale = longest > 0 ? targetLongest / longest : 1;

  const rawW = Math.max(32, Math.round(srcW * scale));
  const rawH = Math.max(32, Math.round(srcH * scale));
  const reqW = alignToStep(rawW, 32);
  const reqH = alignToStep(rawH, 32);

  if (reqW === srcW && reqH === srcH) {
    return {
      requestImageData: imageData,
      originalWidth: srcW,
      originalHeight: srcH,
      requestWidth: reqW,
      requestHeight: reqH,
    };
  }

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d');
  srcCtx?.putImageData(imageData, 0, 0);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = reqW;
  dstCanvas.height = reqH;
  const dstCtx = dstCanvas.getContext('2d');
  if (!dstCtx) {
    return {
      requestImageData: imageData,
      originalWidth: srcW,
      originalHeight: srcH,
      requestWidth: srcW,
      requestHeight: srcH,
    };
  }
  dstCtx.imageSmoothingEnabled = true;
  dstCtx.imageSmoothingQuality = 'high';
  dstCtx.drawImage(srcCanvas, 0, 0, reqW, reqH);
  const requestImageData = dstCtx.getImageData(0, 0, reqW, reqH);

  return {
    requestImageData,
    originalWidth: srcW,
    originalHeight: srcH,
    requestWidth: reqW,
    requestHeight: reqH,
  };
}

export function shouldRetryShapeMismatch(error) {
  const msg = String(error?.message || '').toLowerCase();
  return (
    msg.includes('rearrange-reduction pattern') ||
    msg.includes('shape mismatch') ||
    msg.includes('cannot divide axis of length') ||
    msg.includes('channels') ||
    msg.includes('truncated \\ux')
  );
}

function normalizeBgMode(mode) {
  const value = String(mode || "").toLowerCase();
  if (value === "fast") return "fast";
  if (value === "fashion" || value === "product") return "fashion";
  return "portrait";
}

/**
 * Convert base64 string to ImageData
 */
async function base64ToImageData(base64String, width, height) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      resolve(imageData);
    };
    img.onerror = reject;
    img.src = base64String;
  });
}

async function resizeBase64Image(base64String, width, height) {
  if (!base64String || !width || !height) return base64String || null;
  const imageData = await base64ToImageData(base64String, width, height);
  return imageDataToBase64(imageData);
}

/**
 * Request professional background removal (Cloud mode).
 * @param {ImageData} imageData - Input image data
 * @returns {Promise<{maskImageData: ImageData, cutoutBase64: string|null, maskBase64: string|null, overlayBase64: string|null, edgeBase64: string|null, meta: object|null}>}
 */
export async function requestBgRemovePro(
  imageData,
  { 
    mode = "portrait", 
    quality = "auto", 
    model = "auto", 
    forceRefine = false, 
    includeOverlay = false,
    sensitivity = 0.5,
    resolution = 1024,
    refine_radius = 5,
    mask_blur = 0,
    mask_contrast = 0,
    mask_feather = 0,
    mask_offset = 0,
    refine_foreground = false,
    invert_output = false
  } = {},
) {
  const normalizedMode = normalizeBgMode(mode);
  const normalizedQuality = String(quality || 'auto').toLowerCase();
  const normalizedModel = normalizeCloudBgModel(model);
  const prepared = normalizeBgInputImageData(imageData, normalizedQuality);

  const sendRequest = async ({ requestMode, requestQuality, requestModel, requestForceRefine }) => {
    const base64Image = imageDataToBase64(prepared.requestImageData);
    const response = await fetch(`${BACKEND_URL}/api/bg-remove-pro`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        image: base64Image,
        mode: requestMode,
        quality: requestQuality,
        model: requestModel,
        force_refine: !!requestForceRefine,
        include_overlay: !!includeOverlay,
        sensitivity,
        resolution,
        refine_radius,
        mask_blur,
        mask_contrast,
        mask_feather,
        mask_offset,
        refine_foreground,
        invert_output
      }),
      signal: AbortSignal.timeout(90000),
    });

    const data = await parseJsonSafe(response);
    if (!response.ok || !data?.success || !data?.mask) {
      const err = new Error(
        data?.error || `HTTP error! status: ${response.status}`
      );
      err.code = data?.code || `HTTP_${response.status}`;
      throw err;
    }
    return data;
  };

  try {
    logger.info("[BG Remove Pro] Sending request to backend...");
    let data;
    try {
      data = await enqueueRequest(() => sendRequest({
        requestMode: normalizedMode,
        requestQuality: normalizedQuality,
        requestModel: normalizedModel,
        requestForceRefine: forceRefine,
      }));
    } catch (primaryError) {
      if (!shouldRetryShapeMismatch(primaryError)) {
        throw primaryError;
      }
      logger.warn('[BG Remove Pro] Shape mismatch, retrying with fast-safe profile...');
      // Note: we'd need to import showToast here if we want to call it directly,
      // but usually we handle toast in the component. Actually, I'll just let it throw or handle in CanvasStage.
      data = await enqueueRequest(() => sendRequest({
        requestMode: 'fast',
        requestQuality: 'fast',
        requestModel: 'rmbg-1.4',
        requestForceRefine: false,
      }));
    }

    const maskImageData = await base64ToImageData(
      data.mask,
      prepared.originalWidth,
      prepared.originalHeight,
    );
    const [cutoutBase64, overlayBase64, edgeBase64] = await Promise.all([
      resizeBase64Image(data.cutout || null, prepared.originalWidth, prepared.originalHeight),
      resizeBase64Image(data.overlay || null, prepared.originalWidth, prepared.originalHeight),
      resizeBase64Image(data.edge || null, prepared.originalWidth, prepared.originalHeight),
    ]);

    cachedBackendHealth = true;
    cachedBackendHealthAt = Date.now();
    logger.info("[BG Remove Pro] ✓ mask + cutout received");
    return {
      maskImageData,
      cutoutBase64,
      maskBase64: data.mask || null,
      overlayBase64,
      edgeBase64,
      meta: data.meta || null,
    };
  } catch (error) {
    const isNetworkError =
      error?.name === "AbortError" ||
      error?.name === "TypeError" ||
      /failed to fetch|network/i.test(String(error?.message || ""));
    cachedBackendHealth = isNetworkError ? false : true;
    cachedBackendHealthAt = Date.now();
    logger.error('[BG Remove Pro] Error:', error);
    throw error;
  }
}

/**
 * Backward compatibility helper used by selection tools.
 * Returns mask ImageData only.
 */
export async function requestU2Net(imageData, options = {}) {
  try {
    const result = await requestBgRemovePro(imageData, options);
    return result?.maskImageData || null;
  } catch (error) {
    logger.error('[Cloud Mask] Error:', error);
    return null;
  }
}

/**
 * Request SAM2 interactive segmentation with click prompts.
 * @param {ImageData} imageData
 * @param {{ hintPoint?: [number,number], box?: number[], mode?: string }} options
 */
export async function requestSam2(
  imageData,
  { hintPoint = null, box = null, mode = 'subject' } = {},
) {
  const prepared = normalizeBgInputImageData(imageData, 'auto');
  const base64Image = imageDataToBase64(prepared.requestImageData);
  try {
    const response = await fetch(`${BACKEND_URL}/api/sam2-tiny`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64Image, mode, hintPoint, box }),
      signal: AbortSignal.timeout(60000),
    });
    const data = await parseJsonSafe(response);
    if (!response.ok || !data?.success || !data?.mask) {
      throw new Error(data?.error || `SAM2 HTTP ${response.status}`);
    }
    const maskImageData = await base64ToImageData(data.mask, prepared.originalWidth, prepared.originalHeight);
    return { maskImageData };
  } catch (error) {
    logger.error('[SAM2] Error:', error);
    throw error;
  }
}

/**
 * Request SAM3 tracker segmentation.
 * @param {ImageData} imageData
 * @param {{ hintPoint?: [number,number], box?: number[], text?: string, detectFirst?: boolean, detectQuery?: string, proRefine?: boolean }} options
 */
export async function requestSam3(
  imageData,
  { hintPoint = null, box = null, text = null, detectFirst = false, detectQuery = null, proRefine = false } = {},
) {
  const prepared = normalizeBgInputImageData(imageData, 'auto');
  const base64Image = imageDataToBase64(prepared.requestImageData);
  try {
    const response = await fetch(`${BACKEND_URL}/api/sam3-tracker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64Image, hintPoint, box, text, detectFirst, detectQuery, proRefine }),
      signal: AbortSignal.timeout(90000),
    });
    const data = await parseJsonSafe(response);
    if (!response.ok || !data?.success || !data?.mask) {
      const err = new Error(data?.error || `SAM3 HTTP ${response.status}`);
      err.code = data?.code;
      throw err;
    }
    const maskImageData = await base64ToImageData(data.mask, prepared.originalWidth, prepared.originalHeight);
    return { maskImageData, meta: data.meta || null };
  } catch (error) {
    logger.error('[SAM3] Error:', error);
    throw error;
  }
}

/**
 * Backward compatibility alias for getBackendModelStatus.
 */
export const getBackendEngineStatus = getBackendModelStatus;
