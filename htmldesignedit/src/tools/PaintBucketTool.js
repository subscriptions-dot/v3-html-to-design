// Paint Bucket Tool - Advanced Fill with Patterns and Gradients
// Adapted from PhotoDemon's Toolpanel_Fill.frm

/**
 * Paint Bucket Tool - Fill areas with color, pattern, or gradient
 * @description Intelligent fill tool with tolerance and contiguous options
 */

export class PaintBucketTool {
  constructor() {
    // Fill settings
    this.fillType = 'solid'; // solid, gradient, pattern
    this.color = '#000000';
    this.tolerance = 32; // 0-255
    this.contiguous = true;
    this.antiAlias = true;
    this.sampleAllLayers = false;
    this.opacity = 1.0;
    
    // Gradient settings (if fillType === 'gradient')
    this.gradientTool = null; // Will be set to GradientTool instance
    
    // Pattern settings (if fillType === 'pattern')
    this.pattern = null; // HTMLImageElement or Canvas
  }

  /**
   * Fill area at click point
   * @param {CanvasRenderingContext2D} ctx - Canvas context
   * @param {number} x - Click X coordinate
   * @param {number} y - Click Y coordinate
   */
  fill(ctx, x, y) {
    const canvas = ctx.canvas;
    const width = canvas.width;
    const height = canvas.height;

    // Get image data
    const imageData = ctx.getImageData(0, 0, width, height);
    
    // Create fill mask using flood fill
    const mask = this.createFillMask(imageData, x, y);
    
    // Apply fill based on type
    switch (this.fillType) {
      case 'solid':
        this.applySolidFill(ctx, mask, width, height);
        break;
      case 'gradient':
        this.applyGradientFill(ctx, mask, width, height);
        break;
      case 'pattern':
        this.applyPatternFill(ctx, mask, width, height);
        break;
    }
  }

  /**
   * Create fill mask using flood fill algorithm
   */
  createFillMask(imageData, startX, startY) {
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const mask = new Uint8Array(width * height);

    // Get starting pixel color
    const startIndex = (startY * width + startX) * 4;
    const targetR = data[startIndex];
    const targetG = data[startIndex + 1];
    const targetB = data[startIndex + 2];
    const targetA = data[startIndex + 3];

    if (this.contiguous) {
      // Flood fill for contiguous area
      this.floodFill(data, width, height, startX, startY, targetR, targetG, targetB, targetA, mask);
    } else {
      // Fill all similar pixels
      this.fillSimilar(data, width, height, targetR, targetG, targetB, targetA, mask);
    }

    // Apply anti-aliasing
    if (this.antiAlias) {
      this.antiAliasMask(mask, width, height);
    }

    return mask;
  }

  /**
   * Flood fill algorithm
   */
  floodFill(data, width, height, startX, startY, targetR, targetG, targetB, targetA, mask) {
    const stack = [[startX, startY]];
    const visited = new Set();

    while (stack.length > 0) {
      const [x, y] = stack.pop();
      
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      
      const key = y * width + x;
      if (visited.has(key)) continue;
      visited.add(key);

      const index = key * 4;
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const a = data[index + 3];

      if (!this.colorMatches(r, g, b, a, targetR, targetG, targetB, targetA)) {
        continue;
      }

      mask[key] = 255;

      stack.push([x + 1, y]);
      stack.push([x - 1, y]);
      stack.push([x, y + 1]);
      stack.push([x, y - 1]);
    }
  }

  /**
   * Fill all similar pixels
   */
  fillSimilar(data, width, height, targetR, targetG, targetB, targetA, mask) {
    const totalPixels = width * height;
    
    for (let i = 0; i < totalPixels; i++) {
      const index = i * 4;
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const a = data[index + 3];

      if (this.colorMatches(r, g, b, a, targetR, targetG, targetB, targetA)) {
        mask[i] = 255;
      }
    }
  }

  /**
   * Check if colors match within tolerance
   */
  colorMatches(r1, g1, b1, a1, r2, g2, b2, a2) {
    if (a1 === 0 && a2 === 0) return true;
    if (a1 === 0 || a2 === 0) return false;

    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    const da = a1 - a2;

    const distance = Math.sqrt(dr * dr + dg * dg + db * db + da * da);
    const maxDistance = this.tolerance * Math.sqrt(4);
    
    return distance <= maxDistance;
  }

  /**
   * Anti-alias mask edges
   */
  antiAliasMask(mask, width, height) {
    const newMask = new Uint8Array(mask);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const index = y * width + x;
        
        if (mask[index] === 0 || mask[index] === 255) {
          const neighbors = [
            mask[index - 1],
            mask[index + 1],
            mask[index - width],
            mask[index + width],
            mask[index - width - 1],
            mask[index - width + 1],
            mask[index + width - 1],
            mask[index + width + 1]
          ];

          const selectedCount = neighbors.filter(v => v === 255).length;
          const totalCount = neighbors.length;

          if (selectedCount > 0 && selectedCount < totalCount) {
            newMask[index] = Math.round((selectedCount / totalCount) * 255);
          }
        }
      }
    }

    mask.set(newMask);
  }

  /**
   * Apply solid color fill
   */
  applySolidFill(ctx, mask, width, height) {
    const imageData = ctx.createImageData(width, height);
    const data = imageData.data;

    // Parse color
    const rgb = this.hexToRGB(this.color);

    for (let i = 0; i < mask.length; i++) {
      if (mask[i] > 0) {
        const index = i * 4;
        data[index] = rgb.r;
        data[index + 1] = rgb.g;
        data[index + 2] = rgb.b;
        data[index + 3] = Math.round(mask[i] * this.opacity);
      }
    }

    // Create temp canvas for masked fill
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.putImageData(imageData, 0, 0);

    // Draw to main canvas
    ctx.drawImage(tempCanvas, 0, 0);
  }

  /**
   * Apply gradient fill
   */
  applyGradientFill(ctx, mask, width, height) {
    if (!this.gradientTool) {
      console.warn('Gradient tool not set');
      return;
    }

    // Create temp canvas for gradient
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');

    // Apply gradient
    this.gradientTool.apply(tempCtx, width, height);

    // Get gradient image data
    const gradientData = tempCtx.getImageData(0, 0, width, height);
    const gData = gradientData.data;

    // Apply mask
    for (let i = 0; i < mask.length; i++) {
      const index = i * 4;
      gData[index + 3] = Math.round((gData[index + 3] / 255) * mask[i] * this.opacity * 255);
    }

    tempCtx.putImageData(gradientData, 0, 0);
    ctx.drawImage(tempCanvas, 0, 0);
  }

  /**
   * Apply pattern fill
   */
  applyPatternFill(ctx, mask, width, height) {
    if (!this.pattern) {
      console.warn('Pattern not set');
      return;
    }

    // Create pattern
    const pattern = ctx.createPattern(this.pattern, 'repeat');

    // Create temp canvas for masked pattern
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');

    // Fill with pattern
    tempCtx.fillStyle = pattern;
    tempCtx.fillRect(0, 0, width, height);

    // Get pattern data
    const patternData = tempCtx.getImageData(0, 0, width, height);
    const pData = patternData.data;

    // Apply mask
    for (let i = 0; i < mask.length; i++) {
      const index = i * 4;
      pData[index + 3] = Math.round((pData[index + 3] / 255) * mask[i] * this.opacity * 255);
    }

    tempCtx.putImageData(patternData, 0, 0);
    ctx.drawImage(tempCanvas, 0, 0);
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
   * Set pattern from image
   */
  setPattern(image) {
    this.pattern = image;
    this.fillType = 'pattern';
  }

  /**
   * Set gradient tool
   */
  setGradientTool(gradientTool) {
    this.gradientTool = gradientTool;
    this.fillType = 'gradient';
  }
}

export default PaintBucketTool;
