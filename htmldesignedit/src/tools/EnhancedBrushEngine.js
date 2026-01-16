// Enhanced Brush Engine - Professional Brush Dynamics
// Adapted from PhotoDemon's Toolpanel_Paintbrush.frm

/**
 * Enhanced Brush Engine - Advanced brush with full dynamics
 * @description Professional brush with pressure sensitivity, scatter, texture, etc.
 */

export class EnhancedBrushEngine {
  constructor() {
    // Basic settings
    this.size = 50;
    this.hardness = 0.5;
    this.opacity = 1.0;
    this.flow = 1.0;
    this.spacing = 25; // Percentage
    
    // Dynamics
    this.angle = 0; // 0-360
    this.roundness = 100; // 0-100 (100 = circle, 0 = line)
    this.scatter = 0; // 0-100
    
    // Pressure sensitivity (requires tablet)
    this.pressureSensitivity = {
      size: false,
      opacity: false,
      flow: false
    };
    
    // Dual brush
    this.dualBrushEnabled = false;
    this.dualBrushSize = 25;
    this.dualBrushSpacing = 50;
    this.dualBrushMode = 'multiply'; // multiply, screen, overlay
    
    // Texture
    this.textureEnabled = false;
    this.texture = null; // HTMLImageElement or Canvas
    this.textureScale = 100; // Percentage
    this.textureDepth = 50; // 0-100
    
    // Color dynamics
    this.colorDynamics = {
      hueJitter: 0, // 0-100
      saturationJitter: 0,
      brightnessJitter: 0
    };
    
    // Wet edges
    this.wetEdges = false;
    this.wetEdgesStrength = 50;
    
    // Airbrush mode
    this.airbrush = false;
    this.airbrushRate = 10; // Pixels per second
    
    // State
    this.lastX = 0;
    this.lastY = 0;
    this.lastPressure = 1.0;
    this.distanceSinceLastDab = 0;
  }

  /**
   * Paint stroke from (x1, y1) to (x2, y2)
   */
  paintStroke(ctx, x1, y1, x2, y2, color, pressure = 1.0) {
    // Calculate distance
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Calculate spacing in pixels
    const spacingPx = (this.size * this.spacing) / 100;

    // Add to accumulated distance
    this.distanceSinceLastDab += distance;

    // Paint dabs along the stroke
    while (this.distanceSinceLastDab >= spacingPx) {
      const t = (this.distanceSinceLastDab - spacingPx) / distance;
      const x = x1 + dx * t;
      const y = y1 + dy * t;

      this.paintDab(ctx, x, y, color, pressure);

      this.distanceSinceLastDab -= spacingPx;
    }

    this.lastX = x2;
    this.lastY = y2;
    this.lastPressure = pressure;
  }

  /**
   * Paint single brush dab
   */
  paintDab(ctx, x, y, color, pressure) {
    // Apply pressure to size/opacity/flow
    let dabSize = this.size;
    let dabOpacity = this.opacity;
    let dabFlow = this.flow;

    if (this.pressureSensitivity.size) {
      dabSize *= pressure;
    }
    if (this.pressureSensitivity.opacity) {
      dabOpacity *= pressure;
    }
    if (this.pressureSensitivity.flow) {
      dabFlow *= pressure;
    }

    // Apply scatter
    let dabX = x;
    let dabY = y;
    if (this.scatter > 0) {
      const scatterAmount = (this.size * this.scatter) / 100;
      dabX += (Math.random() - 0.5) * scatterAmount * 2;
      dabY += (Math.random() - 0.5) * scatterAmount * 2;
    }

    // Apply color dynamics
    const dabColor = this.applyColorDynamics(color);

    // Create brush stamp
    const stamp = this.createBrushStamp(dabSize, dabOpacity, dabFlow, dabColor);

    // Apply texture if enabled
    if (this.textureEnabled && this.texture) {
      this.applyTexture(stamp);
    }

    // Apply dual brush if enabled
    if (this.dualBrushEnabled) {
      this.applyDualBrush(stamp);
    }

    // Draw stamp
    ctx.save();
    ctx.globalAlpha = dabFlow;
    ctx.drawImage(stamp, dabX - dabSize / 2, dabY - dabSize / 2);
    ctx.restore();
  }

  /**
   * Create brush stamp
   */
  createBrushStamp(size, opacity, flow, color) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const centerX = size / 2;
    const centerY = size / 2;

    // Create elliptical brush based on roundness and angle
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate((this.angle * Math.PI) / 180);
    ctx.scale(1, this.roundness / 100);

    // Create gradient for hardness
    const gradient = ctx.createRadialGradient(
      0, 0, (size / 2) * this.hardness,
      0, 0, size / 2
    );

    // Parse color
    const rgb = this.parseColor(color);
    gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${opacity})`);
    gradient.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Apply wet edges if enabled
    if (this.wetEdges) {
      this.applyWetEdges(ctx, size);
    }

    return canvas;
  }

  /**
   * Apply texture to brush stamp
   */
  applyTexture(stamp) {
    const ctx = stamp.getContext('2d');
    const size = stamp.width;

    // Create texture pattern
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = size;
    tempCanvas.height = size;
    const tempCtx = tempCanvas.getContext('2d');

    // Scale texture
    const scale = this.textureScale / 100;
    tempCtx.drawImage(this.texture, 0, 0, size * scale, size * scale);

    // Get texture data
    const textureData = tempCtx.getImageData(0, 0, size, size);
    const stampData = ctx.getImageData(0, 0, size, size);

    // Blend texture with stamp
    const depth = this.textureDepth / 100;
    for (let i = 0; i < stampData.data.length; i += 4) {
      const textureLum = (textureData.data[i] + textureData.data[i + 1] + textureData.data[i + 2]) / 3 / 255;
      const factor = 1 - (1 - textureLum) * depth;
      
      stampData.data[i + 3] *= factor;
    }

    ctx.putImageData(stampData, 0, 0);
  }

  /**
   * Apply dual brush
   */
  applyDualBrush(stamp) {
    const ctx = stamp.getContext('2d');
    const size = stamp.width;

    // Create dual brush stamp
    const dualCanvas = document.createElement('canvas');
    dualCanvas.width = size;
    dualCanvas.height = size;
    const dualCtx = dualCanvas.getContext('2d');

    const gradient = dualCtx.createRadialGradient(
      size / 2, size / 2, 0,
      size / 2, size / 2, this.dualBrushSize / 2
    );
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');

    dualCtx.fillStyle = gradient;
    dualCtx.beginPath();
    dualCtx.arc(size / 2, size / 2, this.dualBrushSize / 2, 0, Math.PI * 2);
    dualCtx.fill();

    // Blend with main stamp
    ctx.globalCompositeOperation = this.dualBrushMode;
    ctx.drawImage(dualCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * Apply wet edges effect
   */
  applyWetEdges(ctx, size) {
    const imageData = ctx.getImageData(0, 0, size, size);
    const data = imageData.data;

    // Enhance edges
    const strength = this.wetEdgesStrength / 100;
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const i = (y * size + x) * 4;

        // Calculate gradient
        const gx = data[i + 4] - data[i - 4];
        const gy = data[i + size * 4] - data[i - size * 4];
        const gradient = Math.sqrt(gx * gx + gy * gy);

        // Enhance alpha at edges
        if (gradient > 0) {
          data[i + 3] = Math.min(255, data[i + 3] * (1 + gradient * strength));
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  /**
   * Apply color dynamics (jitter)
   */
  applyColorDynamics(color) {
    if (this.colorDynamics.hueJitter === 0 && 
        this.colorDynamics.saturationJitter === 0 && 
        this.colorDynamics.brightnessJitter === 0) {
      return color;
    }

    const rgb = this.parseColor(color);
    const hsl = this.rgbToHSL(rgb.r, rgb.g, rgb.b);

    // Apply jitter
    if (this.colorDynamics.hueJitter > 0) {
      const jitter = (Math.random() - 0.5) * this.colorDynamics.hueJitter * 3.6;
      hsl.h = (hsl.h + jitter + 360) % 360;
    }

    if (this.colorDynamics.saturationJitter > 0) {
      const jitter = (Math.random() - 0.5) * this.colorDynamics.saturationJitter;
      hsl.s = Math.max(0, Math.min(100, hsl.s + jitter));
    }

    if (this.colorDynamics.brightnessJitter > 0) {
      const jitter = (Math.random() - 0.5) * this.colorDynamics.brightnessJitter;
      hsl.l = Math.max(0, Math.min(100, hsl.l + jitter));
    }

    const newRgb = this.hslToRGB(hsl.h, hsl.s, hsl.l);
    return `rgb(${newRgb.r}, ${newRgb.g}, ${newRgb.b})`;
  }

  /**
   * Parse color string to RGB
   */
  parseColor(color) {
    // Handle hex
    if (color.startsWith('#')) {
      const hex = color.replace('#', '');
      return {
        r: parseInt(hex.substr(0, 2), 16),
        g: parseInt(hex.substr(2, 2), 16),
        b: parseInt(hex.substr(4, 2), 16)
      };
    }

    // Handle rgb/rgba
    const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
      return {
        r: parseInt(match[1]),
        g: parseInt(match[2]),
        b: parseInt(match[3])
      };
    }

    return { r: 0, g: 0, b: 0 };
  }

  /**
   * RGB to HSL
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
   * HSL to RGB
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
   * Reset stroke state
   */
  resetStroke() {
    this.distanceSinceLastDab = 0;
  }

  /**
   * Set texture from image
   */
  setTexture(image) {
    this.texture = image;
    this.textureEnabled = true;
  }
}

export default EnhancedBrushEngine;
