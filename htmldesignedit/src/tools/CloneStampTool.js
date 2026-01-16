// Clone Stamp Tool - Pixel Cloning and Healing
// Adapted from PhotoDemon's Toolpanel_Clone.frm

/**
 * Clone Stamp Tool - Clone pixels from source to destination
 * @description Professional cloning tool with aligned/non-aligned modes and healing
 */

export class CloneStampTool {
  constructor() {
    // Tool settings
    this.size = 50; // Brush size in pixels
    this.hardness = 0.5; // 0 = soft, 1 = hard
    this.opacity = 1.0; // 0-1
    this.flow = 1.0; // 0-1
    this.aligned = true; // Maintain source offset
    this.healingMode = false; // Blend with destination texture
    this.sampleAllLayers = false;
    
    // Source point
    this.sourceX = null;
    this.sourceY = null;
    this.sourceSet = false;
    
    // For aligned mode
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
   * Clone pixels from source to destination
   * @param {CanvasRenderingContext2D} ctx - Destination context
   * @param {CanvasRenderingContext2D} sourceCtx - Source context
   * @param {number} destX - Destination X
   * @param {number} destY - Destination Y
   */
  clone(ctx, sourceCtx, destX, destY) {
    if (!this.sourceSet) {
      console.warn('Clone source not set. Use Alt+Click to set source.');
      return;
    }

    // Calculate source position
    let srcX, srcY;
    
    if (this.aligned) {
      // Aligned mode: maintain offset
      if (!this.offsetSet) {
        this.initialOffsetX = destX - this.sourceX;
        this.initialOffsetY = destY - this.sourceY;
        this.offsetSet = true;
      }
      srcX = destX - this.initialOffsetX;
      srcY = destY - this.initialOffsetY;
    } else {
      // Non-aligned mode: always clone from same source
      srcX = this.sourceX;
      srcY = this.sourceY;
    }

    // Get source image data
    const radius = Math.ceil(this.size / 2);
    const diameter = radius * 2;
    
    try {
      const sourceData = sourceCtx.getImageData(
        srcX - radius,
        srcY - radius,
        diameter,
        diameter
      );

      if (this.healingMode) {
        // Healing mode: blend with destination texture
        const destData = ctx.getImageData(
          destX - radius,
          destY - radius,
          diameter,
          diameter
        );
        this.applyHealing(sourceData, destData, radius);
        this.applyBrush(ctx, destData, destX, destY, radius);
      } else {
        // Normal clone mode
        this.applyBrush(ctx, sourceData, destX, destY, radius);
      }
    } catch (e) {
      console.warn('Clone source out of bounds:', e);
    }
  }

  /**
   * Apply brush with opacity, flow, and hardness
   */
  applyBrush(ctx, imageData, centerX, centerY, radius) {
    const diameter = radius * 2;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = diameter;
    tempCanvas.height = diameter;
    const tempCtx = tempCanvas.getContext('2d');
    
    // Put source data on temp canvas
    tempCtx.putImageData(imageData, 0, 0);
    
    // Create brush mask
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = diameter;
    maskCanvas.height = diameter;
    const maskCtx = maskCanvas.getContext('2d');
    
    // Draw brush shape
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
    
    // Apply mask to source
    tempCtx.globalCompositeOperation = 'destination-in';
    tempCtx.drawImage(maskCanvas, 0, 0);
    
    // Draw to destination with flow
    ctx.globalAlpha = this.flow;
    ctx.drawImage(tempCanvas, centerX - radius, centerY - radius);
    ctx.globalAlpha = 1.0;
  }

  /**
   * Apply healing algorithm
   * Blends source luminosity with destination texture
   */
  applyHealing(sourceData, destData, radius) {
    const diameter = radius * 2;
    const data = sourceData.data;
    const destDataArray = destData.data;

    for (let y = 0; y < diameter; y++) {
      for (let x = 0; x < diameter; x++) {
        const i = (y * diameter + x) * 4;
        
        // Convert to HSL
        const srcHSL = this.rgbToHSL(data[i], data[i + 1], data[i + 2]);
        const destHSL = this.rgbToHSL(destDataArray[i], destDataArray[i + 1], destDataArray[i + 2]);
        
        // Use source luminosity with destination hue/saturation
        const healedHSL = {
          h: destHSL.h,
          s: destHSL.s,
          l: srcHSL.l
        };
        
        // Convert back to RGB
        const healedRGB = this.hslToRGB(healedHSL.h, healedHSL.s, healedHSL.l);
        
        // Blend with original destination
        const blendFactor = 0.7; // How much healing to apply
        data[i] = Math.round(healedRGB.r * blendFactor + destDataArray[i] * (1 - blendFactor));
        data[i + 1] = Math.round(healedRGB.g * blendFactor + destDataArray[i + 1] * (1 - blendFactor));
        data[i + 2] = Math.round(healedRGB.b * blendFactor + destDataArray[i + 2] * (1 - blendFactor));
      }
    }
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
      h = s = 0; // achromatic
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
      r = g = b = l; // achromatic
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
   * Get brush cursor preview
   */
  getCursorCanvas() {
    const size = this.size;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const radius = size / 2;
    
    // Draw brush outline
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(radius, radius, radius - 1, 0, Math.PI * 2);
    ctx.stroke();

    // Draw inner circle for hardness
    if (this.hardness < 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(radius, radius, radius * this.hardness, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw crosshair if source is set
    if (this.sourceSet) {
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(radius - 5, radius);
      ctx.lineTo(radius + 5, radius);
      ctx.moveTo(radius, radius - 5);
      ctx.lineTo(radius, radius + 5);
      ctx.stroke();
    }

    return canvas;
  }

  /**
   * Reset tool state
   */
  reset() {
    this.sourceSet = false;
    this.offsetSet = false;
  }
}

export default CloneStampTool;
