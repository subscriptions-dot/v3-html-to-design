// Mask Painting Handler - Photoshop-style mask editing
// Handles painting on layer masks with brush tool

export class MaskPaintingHandler {
  constructor() {
    this.isDrawing = false;
    this.lastX = null;
    this.lastY = null;
    this.maskCanvas = null;
    this.maskCtx = null;
    this.previewCanvas = null;
    this.previewCtx = null;
    this.lastUpdateTime = 0;
  }

  // Initialize mask canvas from existing mask or create new one
  initMaskCanvas(maskSrc, width, height) {
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = width;
    this.maskCanvas.height = height;
    this.maskCtx = this.maskCanvas.getContext('2d');
    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.width = width;
    this.previewCanvas.height = height;
    this.previewCtx = this.previewCanvas.getContext('2d');

    if (maskSrc) {
      // Load existing mask
      const img = new Image();
      img.crossOrigin = 'anonymous';
      return new Promise((resolve, reject) => {
        img.onload = () => {
          this.maskCtx.drawImage(img, 0, 0, width, height);
          if (this.previewCtx) {
            this.previewCtx.clearRect(0, 0, width, height);
          }
          resolve();
        };
        img.onerror = reject;
        img.src = maskSrc;
      });
    } else {
      // Create white mask (fully visible)
      this.maskCtx.fillStyle = '#ffffff';
      this.maskCtx.fillRect(0, 0, width, height);
      if (this.previewCtx) {
        this.previewCtx.clearRect(0, 0, width, height);
      }
      return Promise.resolve();
    }
  }

  // Start painting stroke
  startStroke(x, y, brushSize = 50, brushHardness = 100, color = '#ffffff') {
    this.isDrawing = true;
    this.lastX = x;
    this.lastY = y;
    
    // Paint initial dab
    if (this.maskCtx) {
      this.paintDab(x, y, brushSize, brushHardness, color, 100);
    }
  }

  // Continue painting stroke
  continueStroke(x, y, brushSize, brushHardness, color, opacity = 100) {
    if (!this.isDrawing || !this.maskCtx) return;

    // Interpolate between last point and current point for smooth strokes
    if (this.lastX !== null && this.lastY !== null) {
      const dx = x - this.lastX;
      const dy = y - this.lastY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (brushHardness >= 95) {
        this.paintSegment(this.lastX, this.lastY, x, y, brushSize, color, opacity);
        this.lastX = x;
        this.lastY = y;
        return;
      }

      const steps = Math.max(1, Math.ceil(distance / (brushSize * 0.25)));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = this.lastX + dx * t;
        const py = this.lastY + dy * t;
        this.paintDab(px, py, brushSize, brushHardness, color, opacity);
      }
    } else {
      this.paintDab(x, y, brushSize, brushHardness, color, opacity);
    }

    this.lastX = x;
    this.lastY = y;
    
    // Force canvas update
    if (this.maskCtx) {
      this.maskCtx.save();
      this.maskCtx.restore();
    }
  }

  normalizeOpacity(opacity) {
    if (!Number.isFinite(opacity)) return 1;
    // Opacity should be 0-1 range, convert from percentage if needed
    const normalized = opacity > 1 ? opacity / 100 : opacity;
    return Math.max(0, Math.min(1, normalized));
  }

  paintSegment(x1, y1, x2, y2, brushSize, color, opacity) {
    if (!this.maskCtx) return;
    const rgb = this.parseColor(color);
    const alpha = this.normalizeOpacity(opacity);
    const strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;

    this.maskCtx.save();
    this.maskCtx.globalCompositeOperation = 'source-over';
    this.maskCtx.lineWidth = brushSize;
    this.maskCtx.lineCap = 'round';
    this.maskCtx.lineJoin = 'round';
    this.maskCtx.strokeStyle = strokeStyle;
    this.maskCtx.beginPath();
    this.maskCtx.moveTo(x1, y1);
    this.maskCtx.lineTo(x2, y2);
    this.maskCtx.stroke();
    this.maskCtx.restore();

    if (this.previewCtx) {
      this.previewCtx.save();
      this.previewCtx.globalCompositeOperation = 'source-over';
      this.previewCtx.lineWidth = brushSize;
      this.previewCtx.lineCap = 'round';
      this.previewCtx.lineJoin = 'round';
      this.previewCtx.strokeStyle = strokeStyle;
      this.previewCtx.beginPath();
      this.previewCtx.moveTo(x1, y1);
      this.previewCtx.lineTo(x2, y2);
      this.previewCtx.stroke();
      this.previewCtx.restore();
    }
  }

  // Paint single brush dab
  paintDab(x, y, brushSize, brushHardness, color, opacity) {
    if (!this.maskCtx) {
      return;
    }

    this.maskCtx.save();

    const radius = brushSize / 2;
    const rgb = this.parseColor(color);
    const alpha = this.normalizeOpacity(opacity);

    // White = Reveal (paint white on mask)
    // Black = Hide (paint black on mask)
    // Use source-over to paint directly
    this.maskCtx.globalCompositeOperation = 'source-over';

    if (brushHardness >= 100) {
      // Hard edge - solid color
      this.maskCtx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
      this.maskCtx.beginPath();
      this.maskCtx.arc(x, y, radius, 0, Math.PI * 2);
      this.maskCtx.fill();
    } else {
      // Soft edge - gradient
      const gradient = this.maskCtx.createRadialGradient(x, y, 0, x, y, radius);
      const hardEdge = brushHardness / 100;
      gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`);
      gradient.addColorStop(hardEdge, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`);
      gradient.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
      this.maskCtx.fillStyle = gradient;
      this.maskCtx.beginPath();
      this.maskCtx.arc(x, y, radius, 0, Math.PI * 2);
      this.maskCtx.fill();
    }

    this.maskCtx.restore();

    if (this.previewCtx) {
      this.previewCtx.save();
      const previewRadius = radius;
      const previewGradient = this.previewCtx.createRadialGradient(x, y, 0, x, y, previewRadius);
      const previewRgb = this.parseColor(color);
      const previewAlpha = Math.max(0.12, Math.min(0.9, alpha));
      if (brushHardness >= 100) {
        previewGradient.addColorStop(0, `rgba(${previewRgb.r}, ${previewRgb.g}, ${previewRgb.b}, ${previewAlpha})`);
        previewGradient.addColorStop(1, `rgba(${previewRgb.r}, ${previewRgb.g}, ${previewRgb.b}, ${previewAlpha})`);
      } else {
        const hardEdge = brushHardness / 100;
        previewGradient.addColorStop(0, `rgba(${previewRgb.r}, ${previewRgb.g}, ${previewRgb.b}, ${previewAlpha})`);
        previewGradient.addColorStop(hardEdge, `rgba(${previewRgb.r}, ${previewRgb.g}, ${previewRgb.b}, ${previewAlpha})`);
        previewGradient.addColorStop(1, `rgba(${previewRgb.r}, ${previewRgb.g}, ${previewRgb.b}, 0)`);
      }
      this.previewCtx.globalCompositeOperation = 'source-over';
      this.previewCtx.fillStyle = previewGradient;
      this.previewCtx.beginPath();
      this.previewCtx.arc(x, y, previewRadius, 0, Math.PI * 2);
      this.previewCtx.fill();
      this.previewCtx.restore();
    }
  }

  // End painting stroke
  endStroke() {
    this.isDrawing = false;
    this.lastX = null;
    this.lastY = null;
  }

  // Get mask as data URL
  getMaskDataURL() {
    if (!this.maskCanvas) return null;
    return this.maskCanvas.toDataURL('image/png');
  }

  // Parse color string to RGB
  parseColor(color) {
    if (color.startsWith('#')) {
      const hex = color.replace('#', '');
      return {
        r: parseInt(hex.substr(0, 2), 16),
        g: parseInt(hex.substr(2, 2), 16),
        b: parseInt(hex.substr(4, 2), 16)
      };
    }
    const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
      return {
        r: parseInt(match[1]),
        g: parseInt(match[2]),
        b: parseInt(match[3])
      };
    }
    return { r: 255, g: 255, b: 255 };
  }

  // Clean up
  destroy() {
    this.maskCanvas = null;
    this.maskCtx = null;
    this.previewCanvas = null;
    this.previewCtx = null;
    this.isDrawing = false;
    this.lastX = null;
    this.lastY = null;
    this.lastUpdateTime = 0;
  }
}

export default MaskPaintingHandler;
