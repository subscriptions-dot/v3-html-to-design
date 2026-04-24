import { logger } from "../logger";

/**
 * Captures image data from a Konva node.
 * @param {Konva.Node} konvaNode 
 * @returns {Promise<ImageData>}
 */
export const captureNodeImageData = async (konvaNode) => {
  const pixelRatio = 1;
  const canvas = konvaNode.toCanvas({ pixelRatio });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Failed to get canvas context from node");
  
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

export const captureImageLayerSourceData = async (node) => {
  const sourceSrc = node?.src || node?.imageSrc;
  if (!sourceSrc) throw new Error("Image source not found");

  const width = Math.max(1, Math.round(node.w || node.width || 1));
  const height = Math.max(1, Math.round(node.h || node.height || 1));
  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = sourceSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to create image canvas");

  if (node.cropWidth || node.cropHeight || node.cropX !== undefined || node.cropY !== undefined) {
    const sx = node.cropX || 0;
    const sy = node.cropY || 0;
    const sw = node.cropWidth || img.naturalWidth || img.width;
    const sh = node.cropHeight || img.naturalHeight || img.height;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
  } else {
    ctx.drawImage(img, 0, 0, width, height);
  }

  return ctx.getImageData(0, 0, width, height);
};

/**
 * Applies a binary mask to ImageData and returns a PNG DataURL.
 * @param {ImageData} imageData 
 * @param {Uint8Array} mask 
 * @returns {string}
 */
export const applyMaskToImageData = (imageData, mask) => {
  const { data, width, height } = imageData;
  
  // Safety check
  if (mask.length !== width * height) {
    logger.error("[AI] Mask size mismatch:", mask.length, "vs", width * height);
    return null;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');
  
  const outImageData = new ImageData(new Uint8ClampedArray(data), width, height);
  const outData = outImageData.data;

  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 0) {
      outData[i * 4 + 3] = 0; // Set Alpha to 0
    }
  }

  outCtx.putImageData(outImageData, 0, 0);
  return outCanvas.toDataURL('image/png');
};
