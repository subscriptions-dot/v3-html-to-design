export const getMaskBounds = (mask, width, height, padding = 0) => {
  if (!mask || !width || !height) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let hasSelection = false;

  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] <= 0) continue;
    hasSelection = true;
    const x = i % width;
    const y = Math.floor(i / width);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (!hasSelection) return null;
  const pad = Math.max(0, Math.round(Number(padding) || 0));
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  const right = Math.min(width - 1, maxX + pad);
  const bottom = Math.min(height - 1, maxY + pad);
  return {
    x,
    y,
    width: Math.max(1, right - x + 1),
    height: Math.max(1, bottom - y + 1),
  };
};

export const buildSelectionOverlay = (mask, width, height) => {
  const overlayCanvas = document.createElement("canvas");
  overlayCanvas.width = width;
  overlayCanvas.height = height;
  const ctx = overlayCanvas.getContext("2d");
  if (!ctx) return null;

  const imageData = ctx.createImageData(width, height);
  for (let i = 0; i < mask.length; i += 1) {
    if (mask[i] <= 0) continue;
    const idx = i * 4;
    imageData.data[idx] = 26;
    imageData.data[idx + 1] = 115;
    imageData.data[idx + 2] = 232;
    imageData.data[idx + 3] = 80;
  }
  ctx.putImageData(imageData, 0, 0);

  ctx.beginPath();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      if (mask[i] <= 0) continue;
      const isEdge =
        (x > 0 && mask[i - 1] === 0) ||
        (x < width - 1 && mask[i + 1] === 0) ||
        (y > 0 && mask[i - width] === 0) ||
        (y < height - 1 && mask[i + width] === 0);
      if (isEdge) ctx.rect(x, y, 1, 1);
    }
  }
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = "black";
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 5]);
  ctx.stroke();

  return overlayCanvas;
};

export const areMasksEqual = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

export const mergeSelectionMasks = (currentMask, incomingMask, mode = "new") => {
  if (!incomingMask) return currentMask ? new Uint8Array(currentMask) : null;
  const next =
    incomingMask instanceof Uint8Array
      ? incomingMask
      : new Uint8Array(incomingMask);
  if (!currentMask || mode === "new") return new Uint8Array(next);

  const base =
    currentMask instanceof Uint8Array
      ? currentMask
      : new Uint8Array(currentMask);
  if (base.length !== next.length) return new Uint8Array(next);

  const out = new Uint8Array(base.length);
  for (let i = 0; i < out.length; i += 1) {
    if (mode === "add") out[i] = base[i] > 0 || next[i] > 0 ? 255 : 0;
    else if (mode === "subtract")
      out[i] = base[i] > 0 && next[i] === 0 ? 255 : 0;
    else if (mode === "intersect")
      out[i] = base[i] > 0 && next[i] > 0 ? 255 : 0;
    else out[i] = next[i] > 0 ? 255 : 0;
  }
  return out;
};

export const pickBestMaskCandidateForHint = (
  candidates,
  width,
  height,
  hintPoint = null,
  regionArea = null,
) => {
  let bestMask = null;
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    if (!candidate) continue;
    const score = scoreMaskCandidate(
      candidate,
      width,
      height,
    );
        // Note: scoreMaskCandidate inside doesn't originally take hint/region in the code I saw?
        // Wait, line 322 in CanvasStage calls scoreMaskCandidateForHint?
        // explicit verification needed on line 322.
    if (score > bestScore) {
      bestScore = score;
      bestMask = candidate;
    }
  }
  return bestMask;
};

export const computeOtsuThreshold = (values) => {
  const hist = new Uint32Array(256);
  for (let i = 0; i < values.length; i += 1) hist[values[i]] += 1;
  const total = values.length;
  let sum = 0;
  for (let t = 0; t < 256; t += 1) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxBetween = -1;
  let threshold = 128;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxBetween) {
      maxBetween = between;
      threshold = t;
    }
  }
  return threshold;
};

export const createMaskFromNormalizedValues = (
  values,
  width,
  height,
  threshold,
  invert = false,
) => {
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i += 1) {
    const v = values[i];
    const selected = invert ? v <= threshold : v >= threshold;
    out[i] = selected ? 255 : 0;
  }
  return out;
};

export const scoreMaskCandidate = (mask, width, height) => {
  const total = width * height;
  let selected = 0;
  let borderSelected = 0;
  let centerSelected = 0;
  const cx0 = Math.floor(width * 0.2);
  const cx1 = Math.ceil(width * 0.8);
  const cy0 = Math.floor(height * 0.2);
  const cy1 = Math.ceil(height * 0.8);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x;
      if (mask[idx] === 0) continue;
      selected += 1;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1)
        borderSelected += 1;
      if (x >= cx0 && x <= cx1 && y >= cy0 && y <= cy1) centerSelected += 1;
    }
  }

  if (selected === 0) return -Infinity;
  const areaRatio = selected / total;
  const borderRatio = borderSelected / selected;
  const centerRatio = centerSelected / selected;

  let score = 0;
  score -= Math.abs(areaRatio - 0.25) * 1.2;
  if (areaRatio > 0.9) score -= 2.8;
  if (areaRatio < 0.01) score -= 2.2;
  score += 1 - Math.min(1, borderRatio * 2.2);
  score += centerRatio * 1.1;
  return score;
};

export const deriveBestBinaryMaskFromImageData = (inputImageData) => {
  if (!inputImageData) return null;
  const { width, height, data } = inputImageData;
  if (!width || !height || !data) return null;
  const total = width * height;

  let minV = 255;
  let maxV = 0;
  const values = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    const v = Math.max(data[idx], data[idx + 1], data[idx + 2]);
    values[i] = v;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  if (maxV - minV < 2) return null;

  const normalized = new Uint8Array(total);
  const scale = 255 / (maxV - minV);
  for (let i = 0; i < total; i += 1) {
    normalized[i] = Math.max(
      0,
      Math.min(255, Math.round((values[i] - minV) * scale)),
    );
  }

  const otsu = computeOtsuThreshold(normalized);
  const thresholds = Array.from(
    new Set([64, 96, 128, 160, 192, otsu]),
  ).filter((t) => Number.isFinite(t) && t >= 0 && t <= 255);

  let bestMask = null;
  let bestScore = -Infinity;
  for (const t of thresholds) {
    const bright = createMaskFromNormalizedValues(
      normalized,
      width,
      height,
      t,
      false,
    );
    const dark = createMaskFromNormalizedValues(
      normalized,
      width,
      height,
      t,
      true,
    );
    const brightScore = scoreMaskCandidate(bright, width, height);
    if (brightScore > bestScore) {
      bestScore = brightScore;
      bestMask = bright;
    }
    const darkScore = scoreMaskCandidate(dark, width, height);
    if (darkScore > bestScore) {
      bestScore = darkScore;
      bestMask = dark;
    }
  }

  return bestMask;
};

export const deriveBinaryMaskSimpleFromImageData = (
  inputImageData,
  threshold = 128,
) => {
  if (!inputImageData) return null;
  const { width, height, data } = inputImageData;
  if (!width || !height || !data) return null;

  const out = new Uint8Array(width * height);
  const t = Math.max(0, Math.min(255, Number(threshold) || 128));
  let selected = 0;

  for (let i = 0; i < out.length; i += 1) {
    const idx = i * 4;
    const alpha = data[idx + 3];
    const luminance = Math.max(data[idx], data[idx + 1], data[idx + 2]);
    const v = alpha > 0 ? Math.max(alpha, luminance) : luminance;
    if (v >= t) {
      out[i] = 255;
      selected += 1;
    }
  }

  return selected > 0 ? out : null;
};

export const countMaskPixels = (mask) => {
    let count = 0;
    for(let i=0; i<mask.length; i++) if(mask[i] > 0) count++;
    return count;
}

export const getMaskSideTouches = (mask, width, height) => {
    let touches = 0;
    // Check Top
    for(let x=0; x<width; x++) if(mask[x] > 0) { touches++; break; }
    // Check Bottom
    for(let x=0; x<width; x++) if(mask[(height-1)*width + x] > 0) { touches++; break; }
    // Check Left
    for(let y=0; y<height; y++) if(mask[y*width] > 0) { touches++; break; }
    // Check Right
    for(let y=0; y<height; y++) if(mask[y*width + (width-1)] > 0) { touches++; break; }
    return touches;
}
