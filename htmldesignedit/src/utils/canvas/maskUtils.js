import { getNodeRectInArtboardSpace } from './renderUtils';


export const createMaskFromLayerPixels = (layerId, stage, pageWidth, pageHeight) => {
  if (!stage || !layerId) return null;
  const imageNode = stage.findOne(`#node-${layerId}`);
  if (!imageNode) return null;

  const localCanvas = imageNode.toCanvas({ pixelRatio: 1 });
  const nodeRect = getNodeRectInArtboardSpace(imageNode, stage);
  if (
    !localCanvas ||
    !nodeRect ||
    nodeRect.width <= 0 ||
    nodeRect.height <= 0
  )
    return null;

  const localCtx = localCanvas.getContext("2d");
  if (!localCtx) return null;
  const localData = localCtx.getImageData(
    0,
    0,
    localCanvas.width,
    localCanvas.height,
  );
  const localMask = new Uint8Array(localCanvas.width * localCanvas.height);

  for (let i = 0; i < localMask.length; i += 1) {
    localMask[i] = localData.data[i * 4 + 3] > 0 ? 255 : 0;
  }

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = localCanvas.width;
  maskCanvas.height = localCanvas.height;
  const maskCtx = maskCanvas.getContext("2d");
  if (!maskCtx) return null;
  const maskImageData = maskCtx.createImageData(
    maskCanvas.width,
    maskCanvas.height,
  );
  for (let i = 0; i < localMask.length; i += 1) {
    if (localMask[i] <= 0) continue;
    const idx = i * 4;
    maskImageData.data[idx] = 255;
    maskImageData.data[idx + 1] = 255;
    maskImageData.data[idx + 2] = 255;
    maskImageData.data[idx + 3] = 255;
  }
  maskCtx.putImageData(maskImageData, 0, 0);

  const pageCanvas = document.createElement("canvas");
  pageCanvas.width = pageWidth;
  pageCanvas.height = pageHeight;
  const pageCtx = pageCanvas.getContext("2d");
  if (!pageCtx) return null;
  pageCtx.clearRect(0, 0, pageWidth, pageHeight);
  pageCtx.drawImage(
    maskCanvas,
    nodeRect.x,
    nodeRect.y,
    nodeRect.width,
    nodeRect.height,
  );

  const projectedData = pageCtx.getImageData(
    0,
    0,
    pageWidth,
    pageHeight,
  ).data;
  const finalMask = new Uint8Array(pageWidth * pageHeight);
  for (let i = 0; i < finalMask.length; i += 1) {
    finalMask[i] = projectedData[i * 4 + 3] > 10 ? 255 : 0;
  }
  return finalMask;
};

export const maskArrayToImageData = (mask, width, height) => {
  if (!mask || mask.length !== width * height) return null;
  const imageData = new ImageData(width, height);
  for (let i = 0; i < mask.length; i += 1) {
    const idx = i * 4;
    const v = mask[i] > 0 ? 255 : 0;
    imageData.data[idx] = v;
    imageData.data[idx + 1] = v;
    imageData.data[idx + 2] = v;
    imageData.data[idx + 3] = v;
  }
  return imageData;
};

export const imageDataToBinaryMask = (inputImageData, threshold = 128) => {
  if (
    !inputImageData?.data ||
    !inputImageData?.width ||
    !inputImageData?.height
  )
    return null;
  const total = inputImageData.width * inputImageData.height;
  const out = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    const v = Math.max(
      inputImageData.data[idx],
      inputImageData.data[idx + 1],
      inputImageData.data[idx + 2],
      inputImageData.data[idx + 3],
    );
    out[i] = v >= threshold ? 255 : 0;
  }
  return out;
};

export const countMaskPixels = (mask) => {
  if (!mask) return 0;
  let count = 0;
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] > 0) count += 1;
  }
  return count;
};

export const getMaskSideTouches = (mask, width, height) => {
  if (!mask) return 0;
  let touchLeft = 0;
  let touchRight = 0;
  let touchTop = 0;
  let touchBottom = 0;
  for (let y = 0; y < height; y += 1) {
    if (!touchLeft && mask[y * width] > 0) touchLeft = 1;
    if (!touchRight && mask[y * width + (width - 1)] > 0) touchRight = 1;
  }
  for (let x = 0; x < width; x += 1) {
    if (!touchTop && mask[x] > 0) touchTop = 1;
    if (!touchBottom && mask[(height - 1) * width + x] > 0) touchBottom = 1;
  }
  return touchLeft + touchRight + touchTop + touchBottom;
};

export const buildAdaptivePointMask = (
  objectTool,
  imageData,
  hintPoint,
  regionMask,
  width,
  height,
  baseTolerance = 32,
) => {
  if (!objectTool || !imageData || !hintPoint) return null;
  const regionArea = regionMask
    ? countMaskPixels(regionMask)
    : width * height;
  const tolerances = Array.from(
    new Set([
      Math.max(4, Math.round(Number(baseTolerance) || 32)),
      Math.max(4, Math.round((Number(baseTolerance) || 32) * 0.75)),
      Math.max(4, Math.round((Number(baseTolerance) || 32) * 0.55)),
      3,
    ]),
  );

  let bestMask = null;
  let bestArea = Infinity;
  for (const tol of tolerances) {
    const mask = objectTool.detectObjectAtPoint(
      imageData,
      hintPoint.x,
      hintPoint.y,
      {
        tolerance: tol,
        regionMask,
      },
    );
    const area = countMaskPixels(mask);
    if (!mask || area <= 0) continue;
    const sides = getMaskSideTouches(mask, width, height);
    const areaRatio = area / Math.max(1, regionArea);

    // Early accept: reasonably bounded point component.
    if (areaRatio <= 0.45 && sides <= 2) return mask;

    if (area < bestArea) {
      bestArea = area;
      bestMask = mask;
    }
  }

  return bestMask;
};

export const getStableObjectTolerance = (rawTolerance) => {
  const t = Math.max(0, Math.min(255, Number(rawTolerance) || 0));
  const normalized = t / 255;
  // Keep selection stable at high slider values while still allowing aggressive picks.
  return Math.max(2, Math.min(96, Math.round(2 + Math.pow(normalized, 0.78) * 94)));
};

export const getPresetAdjustedObjectTolerance = (baseTolerance, preset = "auto") => {
  const base = Math.max(2, Math.min(96, Math.round(Number(baseTolerance) || 32)));
  // BUG-04: Tighter factors for portrait/product to improve edge precision on complex subjects
  const factor = preset === "portrait" ? 0.72 : preset === "product" ? 0.58 : 1;
  return Math.max(2, Math.min(96, Math.round(base * factor)));
};

export const getEffectiveObjectTolerance = (rawTolerance, preset = "auto") =>
  getPresetAdjustedObjectTolerance(getStableObjectTolerance(rawTolerance), preset);


export const extractMaskByBounds = (mask, width, height, bounds) => {
  if (!mask || !bounds) return null;
  const bx = Math.max(0, Math.min(width - 1, Math.round(bounds.x || 0)));
  const by = Math.max(0, Math.min(height - 1, Math.round(bounds.y || 0)));
  const bw = Math.max(1, Math.min(width - bx, Math.round(bounds.width || 1)));
  const bh = Math.max(1, Math.min(height - by, Math.round(bounds.height || 1)));
  const out = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y += 1) {
    const srcRow = (by + y) * width + bx;
    out.set(mask.subarray(srcRow, srcRow + bw), y * bw);
  }
  return out;
};

export const placeMaskByBounds = (mask, bounds, targetWidth, targetHeight) => {
  if (!mask || !bounds) return null;
  const bx = Math.max(
    0,
    Math.min(targetWidth - 1, Math.round(bounds.x || 0)),
  );
  const by = Math.max(
    0,
    Math.min(targetHeight - 1, Math.round(bounds.y || 0)),
  );
  const bw = Math.max(
    1,
    Math.min(targetWidth - bx, Math.round(bounds.width || 1)),
  );
  const bh = Math.max(
    1,
    Math.min(targetHeight - by, Math.round(bounds.height || 1)),
  );

  const out = new Uint8Array(targetWidth * targetHeight);
  for (let y = 0; y < bh; y += 1) {
    const srcOffset = y * bw;
    const dstOffset = (by + y) * targetWidth + bx;
    for (let x = 0; x < bw; x += 1) {
      if (mask[srcOffset + x] > 0) out[dstOffset + x] = 255;
    }
  }
  return out;
};

export const extractImageDataByBounds = (imageData, bounds) => {
  if (!imageData || !bounds) return null;
  const srcWidth = imageData.width;
  const srcHeight = imageData.height;
  const bx = Math.max(0, Math.min(srcWidth - 1, Math.round(bounds.x || 0)));
  const by = Math.max(
    0,
    Math.min(srcHeight - 1, Math.round(bounds.y || 0)),
  );
  const bw = Math.max(
    1,
    Math.min(srcWidth - bx, Math.round(bounds.width || 1)),
  );
  const bh = Math.max(
    1,
    Math.min(srcHeight - by, Math.round(bounds.height || 1)),
  );
  const out = new ImageData(bw, bh);
  const src = imageData.data;
  const dst = out.data;
  for (let y = 0; y < bh; y += 1) {
    const srcStart = ((by + y) * srcWidth + bx) * 4;
    const dstStart = y * bw * 4;
    dst.set(src.subarray(srcStart, srcStart + bw * 4), dstStart);
  }
  return out;
};

export const scoreMaskCandidateForHint = (
  mask,
  width,
  height,
  hintPoint = null,
  regionArea = null,
) => {
  if (!mask) return -Infinity;
  const area = countMaskPixels(mask);
  if (area <= 0) return -Infinity;
  const sides = getMaskSideTouches(mask, width, height);
  const safeArea = Math.max(1, regionArea || width * height);
  const areaRatio = area / safeArea;
  const hintIdx = hintPoint
    ? Math.max(0, Math.min(height - 1, Math.round(hintPoint.y || 0))) *
        width +
      Math.max(0, Math.min(width - 1, Math.round(hintPoint.x || 0)))
    : -1;
  const hasHint = hintIdx >= 0 ? mask[hintIdx] > 0 : true;

  let score = 0;
  score += hasHint ? 3.8 : -2.2;  // BUG-04: stronger hint weight
  score += Math.max(0, 1.5 - Math.abs(areaRatio - 0.15) * 3.5); // prefer smaller focused objects
  if (areaRatio > 0.82) score -= 3.8;
  else if (areaRatio > 0.62) score -= 1.8;
  if (areaRatio < 0.0008) score -= 2.5;
  if (sides >= 3) score -= 2.8;
  else if (sides === 2) score -= 1.1;
  return score;
};

export const pickBestMaskCandidateForHint = (
  candidates,
  width,
  height,
  hintPoint,
  regionArea = null,
) => {
  if (!candidates || candidates.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const mask of candidates) {
    const score = scoreMaskCandidateForHint(
      mask,
      width,
      height,
      hintPoint,
      regionArea
    );
    if (score > bestScore) {
      bestScore = score;
      best = mask;
    }
  }
  return best;
};
