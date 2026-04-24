// Simple Mask Painter - Exact copy of brush behavior
// Paint on offscreen canvas, no updates until Apply

export class SimpleMaskPainter {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.previewCanvas = null;
    this.previewCtx = null;
    this.isDrawing = false;
    this.lastX = null;
    this.lastY = null;
    this.ready = false;
    this.initPromise = null;
    this.initToken = 0;
  }

  init(maskSrc, width, height) {
    const token = ++this.initToken;
    this.ready = false;
    this.initPromise = null;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d');
    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.width = width;
    this.previewCanvas.height = height;
    this.previewCtx = this.previewCanvas.getContext('2d');
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.imageSmoothingQuality = 'high';
    }
    if (this.previewCtx) {
      this.previewCtx.imageSmoothingEnabled = true;
      this.previewCtx.imageSmoothingQuality = 'high';
      this.previewCtx.clearRect(0, 0, width, height);
    }

    const finalize = () => {
      if (token !== this.initToken) return;
      this.ready = true;
    };

    if (maskSrc) {
      this.initPromise = new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (token !== this.initToken || !this.ctx) {
            resolve();
            return;
          }
          this.ctx.clearRect(0, 0, width, height);
          this.ctx.drawImage(img, 0, 0, width, height);
          if (this.previewCtx) {
            this.previewCtx.clearRect(0, 0, width, height);
          }
          finalize();
          resolve();
        };
        img.onerror = () => {
          if (token !== this.initToken || !this.ctx) {
            resolve();
            return;
          }
          this.ctx.fillStyle = '#ffffff';
          this.ctx.fillRect(0, 0, width, height);
          if (this.previewCtx) {
            this.previewCtx.clearRect(0, 0, width, height);
          }
          finalize();
          resolve();
        };
        img.src = maskSrc;
      });
      return this.initPromise;
    } else {
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fillRect(0, 0, width, height);
      if (this.previewCtx) {
        this.previewCtx.clearRect(0, 0, width, height);
      }
      finalize();
      return Promise.resolve();
    }
  }

  startStroke(x, y, size, hardness, color, pressure = 1) {
    this.isDrawing = true;
    this.lastX = x;
    this.lastY = y;
    this.paintDab(x, y, size * Math.max(0.1, pressure), hardness, color);
  }

  continueStroke(x, y, size, hardness, color, pressure = 1) {
    if (!this.isDrawing || !this.ctx) return;

    if (this.lastX !== null && this.lastY !== null) {
      const dx = x - this.lastX;
      const dy = y - this.lastY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const effectiveSize = Math.max(1, size * Math.max(0.1, pressure));
      const steps = Math.max(1, Math.ceil(dist / Math.max(1, effectiveSize * 0.1)));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = this.lastX + dx * t;
        const py = this.lastY + dy * t;
        this.paintDab(px, py, effectiveSize, hardness, color);
      }
    }

    this.lastX = x;
    this.lastY = y;
  }

  paintDab(x, y, size, hardness, color) {
    if (!this.ctx || !this.ready) return;

    this.ctx.save();
    
    const radius = size / 2;
    const rgb = this.parseColor(color);
    
    // Create a dab with the given hardness
    const grad = this.ctx.createRadialGradient(x, y, 0, x, y, radius);
    const h = Math.max(0, Math.min(100, hardness)) / 100;
    
    // Hardness 100% = solid circle. 0% = full soft gradient.
    grad.addColorStop(0, `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`);
    if (h > 0) {
      grad.addColorStop(h, `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`);
    }
    grad.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.fillStyle = grad;
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.fill();

    if (this.previewCtx) {
      this.previewCtx.save();
      this.previewCtx.globalCompositeOperation = 'source-over';
      const previewGrad = this.previewCtx.createRadialGradient(x, y, 0, x, y, radius);
      const previewColor = color === '#000000'
        ? { r: 255, g: 90, b: 90 }
        : color === '#808080'
          ? { r: 255, g: 193, b: 7 }
          : { r: 91, g: 176, b: 255 };
      previewGrad.addColorStop(0, `rgba(${previewColor.r}, ${previewColor.g}, ${previewColor.b}, 0.92)`);
      if (h > 0) {
        previewGrad.addColorStop(h, `rgba(${previewColor.r}, ${previewColor.g}, ${previewColor.b}, 0.92)`);
      }
      previewGrad.addColorStop(1, `rgba(${previewColor.r}, ${previewColor.g}, ${previewColor.b}, 0)`);
      this.previewCtx.fillStyle = previewGrad;
      this.previewCtx.beginPath();
      this.previewCtx.arc(x, y, radius, 0, Math.PI * 2);
      this.previewCtx.fill();
      this.previewCtx.restore();
    }
    
    this.ctx.restore();
  }

  endStroke() {
    this.isDrawing = false;
    this.lastX = null;
    this.lastY = null;
  }

  getMaskDataURL() {
    if (!this.canvas) return null;
    return this.canvas.toDataURL('image/png');
  }

  isReady() {
    return !!this.ready && !!this.canvas && !!this.ctx;
  }

  destroy() {
    this.canvas = null;
    this.ctx = null;
    this.previewCanvas = null;
    this.previewCtx = null;
    this.isDrawing = false;
    this.lastX = null;
    this.lastY = null;
    this.ready = false;
    this.initPromise = null;
  }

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
}

export default SimpleMaskPainter;
