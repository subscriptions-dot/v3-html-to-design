// Healing Brush Tool - Texture-Preserving Healing
// Adapted from PhotoDemon's healing brush implementation

/**
 * Healing Brush Tool - Blend source with destination texture
 * @description More advanced than Clone Stamp - preserves destination texture
 */

export class HealingBrushTool {
  constructor() {
    // Brush settings
    this.size = 50;
    this.hardness = 0.5;
    this.opacity = 1.0;
    this.sampleRadius = 5; // Radius for texture sampling
    
    // Source point
    this.sourceX = null;
    this.sourceY = null;
    this.sourceSet = false;
    
    // Aligned mode
    this.aligned = true;
    this.initialOffsetX = 0;
    this.initialOffsetY = 0;
    this.offsetSet = false;
  }

  /**
   * Set source point (Alt+Click)
   */
  setSource(x, y) {
    this.sourceX = x;
    this.sourceY = y;
    this.sourceSet = true;
    this.offsetSet = false;
  }

  /**
   * Apply healing brush
   */
  heal(ctx, sourceCtx, destX, destY) {
    if (!this.sourceSet) {
      console.warn('Healing source not set');
      return;
    }

    // Calculate source position
    let srcX, srcY;
    if (this.aligned) {
      if (!this.offsetSet) {
        this.initialOffsetX = destX - this.sourceX;
        this.initialOffsetY = destY - this.sourceY;
        this.offsetSet = true;
      }
      srcX = destX - this.initialOffsetX;
      srcY = destY - this.initialOffsetY;
    } else {
      srcX = this.sourceX;
      srcY = this.sourceY;
    }

    const radius = Math.ceil(this.size / 2);
    const diameter = radius * 2;

    try {
      // Get source and destination data
      const sourceData = sourceCtx.getImageData(srcX - radius, srcY - radius, diameter, diameter);
      const destData = ctx.getImageData(destX - radius, destY - radius, diameter, diameter);

      // Apply healing algorithm
      this.applyHealingAlgorithm(sourceData, destData, radius);

      // Apply brush mask and draw
      this.applyBrushMask(ctx, destData, destX, destY, radius);
    } catch (e) {
      console.warn('Healing source out of bounds:', e);
    }
  }

  /**
   * Advanced healing algorithm
   * Preserves destination texture while using source luminosity
   */
  applyHealingAlgorithm(sourceData, destData, radius) {
    const diameter = radius * 2;
    const srcPixels = sourceData.data;
    const dstPixels = destData.data;

    // Step 1: Extract texture from destination
    const destTexture = this.extractTexture(dstPixels, diameter, diameter);

    // Step 2: Get source luminosity
    const srcLuminosity = this.extractLuminosity(srcPixels, diameter, diameter);

    // Step 3: Blend source luminosity with destination texture
    for (let y = 0; y < diameter; y++) {
      for (let x = 0; x < diameter; x++) {
        const i = (y * diameter + x) * 4;

        // Convert destination to HSL
        const dstHSL = this.rgbToHSL(dstPixels[i], dstPixels[i + 1], dstPixels[i + 2]);

        // Use source luminosity with destination hue/saturation
        const healedHSL = {
          h: dstHSL.h,
          s: dstHSL.s,
          l: srcLuminosity[y * diameter + x]
        };

        // Add back texture
        const healedRGB = this.hslToRGB(healedHSL.h, healedHSL.s, healedHSL.l);

        // Blend with texture
        const textureOffset = destTexture[y * diameter + x];
        dstPixels[i] = this.clamp(healedRGB.r + textureOffset.r);
        dstPixels[i + 1] = this.clamp(healedRGB.g + textureOffset.g);
        dstPixels[i + 2] = this.clamp(healedRGB.b + textureOffset.b);
      }
    }
  }

  /**
   * Extract texture (high-frequency details) from image
   */
  extractTexture(pixels, width, height) {
    const texture = [];

    // Apply high-pass filter to extract texture
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;

        // Get average of surrounding pixels (low-pass)
        let avgR = 0, avgG = 0, avgB = 0, count = 0;

        for (let dy = -this.sampleRadius; dy <= this.sampleRadius; dy++) {
          for (let dx = -this.sampleRadius; dx <= this.sampleRadius; dx++) {
            const nx = x + dx;
            const ny = y + dy;

            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              const ni = (ny * width + nx) * 4;
              avgR += pixels[ni];
              avgG += pixels[ni + 1];
              avgB += pixels[ni + 2];
              count++;
            }
          }
        }

        avgR /= count;
        avgG /= count;
        avgB /= count;

        // Texture = original - average (high-pass)
        texture.push({
          r: pixels[i] - avgR,
          g: pixels[i + 1] - avgG,
          b: pixels[i + 2] - avgB
        });
      }
    }

    return texture;
  }

  /**
   * Extract luminosity from image
   */
  extractLuminosity(pixels, width, height) {
    const luminosity = [];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const hsl = this.rgbToHSL(pixels[i], pixels[i + 1], pixels[i + 2]);
        luminosity.push(hsl.l);
      }
    }

    return luminosity;
  }

  /**
   * Apply brush mask with hardness and opacity
   */
  applyBrushMask(ctx, imageData, centerX, centerY, radius) {
    const diameter = radius * 2;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = diameter;
    tempCanvas.height = diameter;
    const tempCtx = tempCanvas.getContext('2d');

    tempCtx.putImageData(imageData, 0, 0);

    // Create brush mask
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = diameter;
    maskCanvas.height = diameter;
    const maskCtx = maskCanvas.getContext('2d');

    const gradient = maskCtx.createRadialGradient(
      radius, radius, radius * this.hardness,
      radius, radius, radius
    );
    gradient.addColorStop(0, `rgba(255,255,255,${this.opacity})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');

    maskCtx.fillStyle = gradient;
    maskCtx.beginPath();
    maskCtx.arc(radius, radius, radius, 0, Math.PI * 2);
    maskCtx.fill();

    // Apply mask
    tempCtx.globalCompositeOperation = 'destination-in';
    tempCtx.drawImage(maskCanvas, 0, 0);

    // Draw to destination
    ctx.drawImage(tempCanvas, centerX - radius, centerY - radius);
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

  /**
   * Clamp value to 0-255
   */
  clamp(value) {
    return Math.max(0, Math.min(255, Math.round(value)));
  }

  /**
   * Reset tool state
   */
  reset() {
    this.sourceSet = false;
    this.offsetSet = false;
  }
}

export default HealingBrushTool;
