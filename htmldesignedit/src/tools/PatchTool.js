// Patch Tool - Content-Aware Patching
// Adapted from PhotoDemon's patch tool implementation

/**
 * Patch Tool - Content-aware patch with texture blending
 * @description Drag selection to source area for seamless patching
 */

export class PatchTool {
  constructor() {
    this.selectionMask = null;
    this.selectionBounds = null;
    this.sourceX = 0;
    this.sourceY = 0;
    this.destX = 0;
    this.destY = 0;
    this.blendRadius = 10; // Edge blending radius
  }

  /**
   * Set selection to patch
   */
  setSelection(mask, bounds) {
    this.selectionMask = mask;
    this.selectionBounds = bounds; // { x, y, width, height }
  }

  /**
   * Start patch operation
   */
  startPatch(x, y) {
    this.sourceX = x;
    this.sourceY = y;
  }

  /**
   * Apply patch from source to destination
   */
  applyPatch(ctx, sourceCtx, destX, destY) {
    if (!this.selectionMask || !this.selectionBounds) {
      console.warn('No selection for patch tool');
      return;
    }

    this.destX = destX;
    this.destY = destY;

    const { width, height } = this.selectionBounds;

    // Get source and destination image data
    const sourceData = sourceCtx.getImageData(this.sourceX, this.sourceY, width, height);
    const destData = ctx.getImageData(destX, destY, width, height);

    // Apply content-aware patching
    this.contentAwarePatch(sourceData, destData, width, height);

    // Blend edges
    this.blendEdges(destData, width, height);

    // Put back to canvas
    ctx.putImageData(destData, destX, destY);
  }

  /**
   * Content-aware patching algorithm
   * Blends source with destination while preserving texture
   */
  contentAwarePatch(sourceData, destData, width, height) {
    const srcPixels = sourceData.data;
    const dstPixels = destData.data;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const maskIndex = (this.selectionBounds.y + y) * this.selectionMask.width + (this.selectionBounds.x + x);
        
        if (this.selectionMask.data[maskIndex] > 0) {
          const i = (y * width + x) * 4;

          // Get source and destination colors
          const srcR = srcPixels[i];
          const srcG = srcPixels[i + 1];
          const srcB = srcPixels[i + 2];

          const dstR = dstPixels[i];
          const dstG = dstPixels[i + 1];
          const dstB = dstPixels[i + 2];

          // Convert to HSL
          const srcHSL = this.rgbToHSL(srcR, srcG, srcB);
          const dstHSL = this.rgbToHSL(dstR, dstG, dstB);

          // Use source luminosity with destination hue/saturation
          // This preserves the destination's color while using source brightness
          const patchedHSL = {
            h: dstHSL.h,
            s: dstHSL.s,
            l: srcHSL.l
          };

          const patchedRGB = this.hslToRGB(patchedHSL.h, patchedHSL.s, patchedHSL.l);

          // Blend based on mask opacity
          const alpha = this.selectionMask.data[maskIndex] / 255;
          dstPixels[i] = Math.round(patchedRGB.r * alpha + dstR * (1 - alpha));
          dstPixels[i + 1] = Math.round(patchedRGB.g * alpha + dstG * (1 - alpha));
          dstPixels[i + 2] = Math.round(patchedRGB.b * alpha + dstB * (1 - alpha));
        }
      }
    }
  }

  /**
   * Blend edges for seamless transition
   */
  blendEdges(destData, width, height) {
    const pixels = destData.data;

    // Create edge mask
    const edgeMask = new Uint8Array(width * height);
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const maskIndex = (this.selectionBounds.y + y) * this.selectionMask.width + (this.selectionBounds.x + x);
        const index = y * width + x;

        if (this.selectionMask.data[maskIndex] > 0) {
          // Check if this is an edge pixel
          const isEdge = this.isEdgePixel(x, y, width, height);
          if (isEdge) {
            edgeMask[index] = 255;
          }
        }
      }
    }

    // Apply Gaussian blur to edge pixels
    this.blurEdgePixels(pixels, edgeMask, width, height);
  }

  /**
   * Check if pixel is on selection edge
   */
  isEdgePixel(x, y, width, height) {
    const maskIndex = (this.selectionBounds.y + y) * this.selectionMask.width + (this.selectionBounds.x + x);

    // Check 8 neighbors
    const neighbors = [
      [-1, -1], [0, -1], [1, -1],
      [-1,  0],          [1,  0],
      [-1,  1], [0,  1], [1,  1]
    ];

    for (const [dx, dy] of neighbors) {
      const nx = x + dx;
      const ny = y + dy;

      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nMaskIndex = (this.selectionBounds.y + ny) * this.selectionMask.width + (this.selectionBounds.x + nx);
        
        if (this.selectionMask.data[nMaskIndex] === 0) {
          return true; // Found unselected neighbor
        }
      }
    }

    return false;
  }

  /**
   * Blur edge pixels for smooth transition
   */
  blurEdgePixels(pixels, edgeMask, width, height) {
    const blurred = new Uint8ClampedArray(pixels);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x;

        if (edgeMask[index] > 0) {
          let r = 0, g = 0, b = 0, count = 0;

          // Average with neighbors within blend radius
          for (let dy = -this.blendRadius; dy <= this.blendRadius; dy++) {
            for (let dx = -this.blendRadius; dx <= this.blendRadius; dx++) {
              const nx = x + dx;
              const ny = y + dy;

              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const ni = (ny * width + nx) * 4;
                r += pixels[ni];
                g += pixels[ni + 1];
                b += pixels[ni + 2];
                count++;
              }
            }
          }

          const i = index * 4;
          blurred[i] = Math.round(r / count);
          blurred[i + 1] = Math.round(g / count);
          blurred[i + 2] = Math.round(b / count);
        }
      }
    }

    // Copy blurred pixels back
    pixels.set(blurred);
  }

  /**
   * RGB to HSL conversion
   */
  rgbToHSL(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
      h = s = 0;
    } else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }

    return { h: h * 360, s: s * 100, l: l * 100 };
  }

  /**
   * HSL to RGB conversion
   */
  hslToRGB(h, s, l) {
    h /= 360;
    s /= 100;
    l /= 100;

    let r, g, b;

    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };

      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;

      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }

    return {
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255)
    };
  }
}

export default PatchTool;
