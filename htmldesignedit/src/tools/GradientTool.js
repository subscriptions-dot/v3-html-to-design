// Gradient Tool - Advanced Gradient Rendering
// Adapted from PhotoDemon's Toolpanel_Gradient.frm

/**
 * Gradient Tool - Create and apply gradients
 * @description Supports Linear, Radial, Angle, Reflected, and Diamond gradients
 */

export class GradientTool {
  constructor() {
    // Gradient type
    this.type = 'linear'; // linear, radial, angle, reflected, diamond
    
    // Gradient stops (color + position)
    this.stops = [
      { position: 0, color: '#000000', opacity: 1 },
      { position: 1, color: '#ffffff', opacity: 1 }
    ];
    
    // Settings
    this.reverse = false;
    this.dither = true;
    this.opacity = 1.0;
    this.blendMode = 'source-over';
    
    // Drawing state
    this.startX = 0;
    this.startY = 0;
    this.endX = 0;
    this.endY = 0;
  }

  /**
   * Set gradient start point
   */
  setStart(x, y) {
    this.startX = x;
    this.startY = y;
  }

  /**
   * Set gradient end point
   */
  setEnd(x, y) {
    this.endX = x;
    this.endY = y;
  }

  /**
   * Apply gradient to canvas
   */
  apply(ctx, width, height) {
    let gradient;

    switch (this.type) {
      case 'linear':
        gradient = this.createLinearGradient(ctx);
        break;
      case 'radial':
        gradient = this.createRadialGradient(ctx);
        break;
      case 'angle':
        gradient = this.createAngleGradient(ctx, width, height);
        break;
      case 'reflected':
        gradient = this.createReflectedGradient(ctx);
        break;
      case 'diamond':
        gradient = this.createDiamondGradient(ctx, width, height);
        break;
      default:
        gradient = this.createLinearGradient(ctx);
    }

    if (gradient) {
      ctx.globalAlpha = this.opacity;
      ctx.globalCompositeOperation = this.blendMode;
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1.0;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /**
   * Create linear gradient
   */
  createLinearGradient(ctx) {
    const gradient = ctx.createLinearGradient(
      this.startX, this.startY,
      this.endX, this.endY
    );

    this.addColorStops(gradient);
    return gradient;
  }

  /**
   * Create radial gradient
   */
  createRadialGradient(ctx) {
    const radius = Math.sqrt(
      Math.pow(this.endX - this.startX, 2) +
      Math.pow(this.endY - this.startY, 2)
    );

    const gradient = ctx.createRadialGradient(
      this.startX, this.startY, 0,
      this.startX, this.startY, radius
    );

    this.addColorStops(gradient);
    return gradient;
  }

  /**
   * Create angle gradient (conical)
   * Canvas doesn't support conic gradients natively, so we use pixel manipulation
   */
  createAngleGradient(ctx, width, height) {
    // Create temporary canvas for angle gradient
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    const imageData = tempCtx.createImageData(width, height);
    const data = imageData.data;

    const centerX = this.startX;
    const centerY = this.startY;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = x - centerX;
        const dy = y - centerY;
        let angle = Math.atan2(dy, dx);
        
        // Normalize angle to 0-1
        angle = (angle + Math.PI) / (2 * Math.PI);
        
        // Get color at this angle
        const color = this.getColorAtPosition(angle);
        
        const index = (y * width + x) * 4;
        data[index] = color.r;
        data[index + 1] = color.g;
        data[index + 2] = color.b;
        data[index + 3] = color.a * 255;
      }
    }

    tempCtx.putImageData(imageData, 0, 0);
    
    // Return pattern instead of gradient
    return ctx.createPattern(tempCanvas, 'no-repeat');
  }

  /**
   * Create reflected gradient
   */
  createReflectedGradient(ctx) {
    // Reflected gradient is like linear but mirrors on both sides
    const dx = this.endX - this.startX;
    const dy = this.endY - this.startY;
    
    const gradient = ctx.createLinearGradient(
      this.startX - dx, this.startY - dy,
      this.endX, this.endY
    );

    // Add stops in reverse for first half
    const reversedStops = [...this.stops].reverse();
    reversedStops.forEach(stop => {
      const pos = (1 - stop.position) / 2;
      gradient.addColorStop(pos, this.colorToString(stop));
    });

    // Add normal stops for second half
    this.stops.forEach(stop => {
      const pos = 0.5 + stop.position / 2;
      gradient.addColorStop(pos, this.colorToString(stop));
    });

    return gradient;
  }

  /**
   * Create diamond gradient
   * Uses pixel manipulation for diamond shape
   */
  createDiamondGradient(ctx, width, height) {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    const imageData = tempCtx.createImageData(width, height);
    const data = imageData.data;

    const centerX = this.startX;
    const centerY = this.startY;
    const maxDist = Math.sqrt(
      Math.pow(this.endX - this.startX, 2) +
      Math.pow(this.endY - this.startY, 2)
    );

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        // Diamond distance (Manhattan distance)
        const dx = Math.abs(x - centerX);
        const dy = Math.abs(y - centerY);
        const dist = (dx + dy) / maxDist;
        
        // Clamp to 0-1
        const position = Math.min(1, Math.max(0, dist));
        
        // Get color at this position
        const color = this.getColorAtPosition(position);
        
        const index = (y * width + x) * 4;
        data[index] = color.r;
        data[index + 1] = color.g;
        data[index + 2] = color.b;
        data[index + 3] = color.a * 255;
      }
    }

    tempCtx.putImageData(imageData, 0, 0);
    return ctx.createPattern(tempCanvas, 'no-repeat');
  }

  /**
   * Add color stops to gradient
   */
  addColorStops(gradient) {
    // Fix: use ONE reversal — either reverse stops array OR invert positions, not both.
    // Previous code did both, causing gradient direction to be wrong.
    if (this.reverse) {
      const reversedStops = [...this.stops].reverse();
      reversedStops.forEach((stop, i) => {
        // When reversing, re-map the position to maintain distribution
        const reversedPosition = 1 - stop.position;
        gradient.addColorStop(Math.max(0, Math.min(1, reversedPosition)), this.colorToString(stop));
      });
    } else {
      this.stops.forEach(stop => {
        gradient.addColorStop(Math.max(0, Math.min(1, stop.position)), this.colorToString(stop));
      });
    }
  }

  /**
   * Convert stop to CSS color string
   */
  colorToString(stop) {
    // Parse hex color
    const hex = stop.color.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    
    return `rgba(${r}, ${g}, ${b}, ${stop.opacity})`;
  }

  /**
   * Get interpolated color at position
   */
  getColorAtPosition(position) {
    // Find surrounding stops
    let before = this.stops[0];
    let after = this.stops[this.stops.length - 1];

    for (let i = 0; i < this.stops.length - 1; i++) {
      if (position >= this.stops[i].position && position <= this.stops[i + 1].position) {
        before = this.stops[i];
        after = this.stops[i + 1];
        break;
      }
    }

    // Interpolate
    const range = after.position - before.position;
    const t = range === 0 ? 0 : (position - before.position) / range;

    const beforeRGB = this.hexToRGB(before.color);
    const afterRGB = this.hexToRGB(after.color);

    return {
      r: Math.round(beforeRGB.r + (afterRGB.r - beforeRGB.r) * t),
      g: Math.round(beforeRGB.g + (afterRGB.g - beforeRGB.g) * t),
      b: Math.round(beforeRGB.b + (afterRGB.b - beforeRGB.b) * t),
      a: before.opacity + (after.opacity - before.opacity) * t
    };
  }

  /**
   * Convert hex to RGB
   */
  hexToRGB(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
  }

  /**
   * Add gradient stop
   */
  addStop(position, color, opacity = 1) {
    this.stops.push({ position, color, opacity });
    this.stops.sort((a, b) => a.position - b.position);
  }

  /**
   * Remove gradient stop
   */
  removeStop(index) {
    if (this.stops.length > 2) {
      this.stops.splice(index, 1);
    }
  }

  /**
   * Update gradient stop
   */
  updateStop(index, updates) {
    if (this.stops[index]) {
      Object.assign(this.stops[index], updates);
      this.stops.sort((a, b) => a.position - b.position);
    }
  }

  /**
   * Load gradient preset
   */
  loadPreset(preset) {
    const presets = {
      'blackToWhite': [
        { position: 0, color: '#000000', opacity: 1 },
        { position: 1, color: '#ffffff', opacity: 1 }
      ],
      'rainbow': [
        { position: 0, color: '#ff0000', opacity: 1 },
        { position: 0.17, color: '#ff7f00', opacity: 1 },
        { position: 0.33, color: '#ffff00', opacity: 1 },
        { position: 0.5, color: '#00ff00', opacity: 1 },
        { position: 0.67, color: '#0000ff', opacity: 1 },
        { position: 0.83, color: '#4b0082', opacity: 1 },
        { position: 1, color: '#9400d3', opacity: 1 }
      ],
      'sunset': [
        { position: 0, color: '#ff6b35', opacity: 1 },
        { position: 0.5, color: '#f7931e', opacity: 1 },
        { position: 1, color: '#fdc830', opacity: 1 }
      ],
      'ocean': [
        { position: 0, color: '#2e3192', opacity: 1 },
        { position: 0.5, color: '#1bffff', opacity: 1 },
        { position: 1, color: '#00d4ff', opacity: 1 }
      ],
      'fire': [
        { position: 0, color: '#ff0000', opacity: 1 },
        { position: 0.5, color: '#ff7f00', opacity: 1 },
        { position: 1, color: '#ffff00', opacity: 1 }
      ]
    };

    if (presets[preset]) {
      this.stops = structuredClone(presets[preset]);
    }
  }

  /**
   * Get available presets
   */
  getPresets() {
    return ['blackToWhite', 'rainbow', 'sunset', 'ocean', 'fire'];
  }
}

export default GradientTool;
