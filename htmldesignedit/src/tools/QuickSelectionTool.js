// Quick Selection Tool - Intelligent Edge-Detection Selection
// Adapted from PhotoDemon's quick selection implementation

/**
 * Quick Selection Tool - Brush-based selection with edge detection
 * @description Paint to select with automatic edge snapping
 */

export class QuickSelectionTool {
  constructor() {
    this.size = 50;
    this.hardness = 100;
    this.mode = 'add';
    this.edgeTolerance = 32;
    this.autoEnhance = true;
    this.sampleAllLayers = false;
    this.selectionMask = null;
    this._width = 0;
    this._height = 0;
  }

  paintSelection(imageData, x, y, existingMask = null, canvasWidth = null, canvasHeight = null) {
    this._width = canvasWidth || imageData.width || 0;
    this._height = canvasHeight || imageData.height || 0;
    
    if (!this._width || !this._height || this._width <= 0 || this._height <= 0) {
      console.error("QuickSelectionTool: Invalid dimensions", this._width, this._height);
      return null;
    }

    if (!existingMask) {
      this.selectionMask = new Uint8Array(this._width * this._height);
    } else {
      this.selectionMask = new Uint8Array(existingMask);
    }

    const radius = Math.ceil(this.size / 2);
    const brushMask = this.createBrushMask(radius);

    this.applyEdgeDetectionSelection(imageData, x, y, radius, brushMask);

    if (this.autoEnhance) {
      this.enhanceEdges(imageData);
    }

    return this.selectionMask;
  }

  createBrushMask(radius) {
    const diameter = radius * 2;
    const mask = new Uint8Array(diameter * diameter);

    for (let y = 0; y < diameter; y++) {
      for (let x = 0; x < diameter; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance <= radius) {
          mask[y * diameter + x] = 255;
        }
      }
    }

    return mask;
  }

  applyEdgeDetectionSelection(imageData, centerX, centerY, radius, brushMask) {
    const width = this._width;
    const height = this._height;
    const data = imageData.data;
    const diameter = radius * 2;

    const edgeMap = this.calculateEdgeMap(imageData);

    const centerIndex = (centerY * width + centerX) * 4;
    const centerR = data[centerIndex];
    const centerG = data[centerIndex + 1];
    const centerB = data[centerIndex + 2];

    for (let by = 0; by < diameter; by++) {
      for (let bx = 0; bx < diameter; bx++) {
        const brushValue = brushMask[by * diameter + bx];
        if (brushValue === 0) continue;

        const x = centerX - radius + bx;
        const y = centerY - radius + by;

        if (x < 0 || x >= width || y < 0 || y >= height) continue;

        const index = y * width + x;
        const pixelIndex = index * 4;

        const r = data[pixelIndex];
        const g = data[pixelIndex + 1];
        const b = data[pixelIndex + 2];

        const colorDiff = Math.sqrt(
          Math.pow(r - centerR, 2) +
          Math.pow(g - centerG, 2) +
          Math.pow(b - centerB, 2)
        );

        const edgeStrength = edgeMap[index];

        const distToCenter = Math.sqrt(
          Math.pow(x - centerX, 2) +
          Math.pow(y - centerY, 2)
        );

        let shouldSelect = false;

        if (distToCenter < radius / 3) {
          shouldSelect = true;
        } else if (colorDiff < this.edgeTolerance && edgeStrength < 50) {
          shouldSelect = true;
        }

        if (shouldSelect) {
          if (this.mode === 'add') {
            this.selectionMask[index] = 255;
          } else if (this.mode === 'subtract') {
            this.selectionMask[index] = 0;
          } else if (this.mode === 'intersect') {
            if (this.selectionMask[index] === 0) {
              this.selectionMask[index] = 0;
            }
          }
        }
      }
    }
  }

  calculateEdgeMap(imageData) {
    const width = this._width;
    const height = this._height;
    const data = imageData.data;
    const edgeMap = new Uint8Array(width * height);

    const sobelX = [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1]
    ];

    const sobelY = [
      [-1, -2, -1],
      [0, 0, 0],
      [1, 2, 1]
    ];

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let gx = 0, gy = 0;

        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const px = x + kx;
            const py = y + ky;
            const index = (py * width + px) * 4;

            const lum = (data[index] + data[index + 1] + data[index + 2]) / 3;

            gx += lum * sobelX[ky + 1][kx + 1];
            gy += lum * sobelY[ky + 1][kx + 1];
          }
        }

        const magnitude = Math.sqrt(gx * gx + gy * gy);
        const index = y * width + x;
        edgeMap[index] = Math.min(255, magnitude);
      }
    }

    return edgeMap;
  }

  enhanceEdges(imageData) {
    const width = this._width;
    const height = this._height;
    const edgeMap = this.calculateEdgeMap(imageData);
    const newMask = new Uint8Array(this.selectionMask);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const index = y * width + x;

        if (this.selectionMask[index] > 0) {
          const isEdge = this.isSelectionEdge(x, y);

          if (isEdge) {
            const strongEdge = this.findNearbyStrongEdge(x, y, edgeMap);

            if (strongEdge) {
              newMask[index] = 0;
              newMask[strongEdge.y * width + strongEdge.x] = 255;
            }
          }
        }
      }
    }

    this.selectionMask = newMask;
  }

  isSelectionEdge(x, y) {
    const width = this._width;
    const index = y * width + x;

    const neighbors = [
      this.selectionMask[index - 1],
      this.selectionMask[index + 1],
      this.selectionMask[index - width],
      this.selectionMask[index + width]
    ];

    return neighbors.some(n => n === 0);
  }

  findNearbyStrongEdge(x, y, edgeMap) {
    const width = this._width;
    const height = this._height;
    const searchRadius = 3;
    let maxEdge = 0;
    let maxPos = null;

    for (let dy = -searchRadius; dy <= searchRadius; dy++) {
      for (let dx = -searchRadius; dx <= searchRadius; dx++) {
        const nx = x + dx;
        const ny = y + dy;

        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const index = ny * width + nx;
          const edgeStrength = edgeMap[index];

          if (edgeStrength > maxEdge && edgeStrength > 100) {
            maxEdge = edgeStrength;
            maxPos = { x: nx, y: ny };
          }
        }
      }
    }

    return maxPos;
  }

  setMode(mode) {
    if (['add', 'subtract', 'intersect'].includes(mode)) {
      this.mode = mode;
    }
  }

  getMaskAsImageData(width, height) {
    const imageData = new ImageData(width, height);
    const data = imageData.data;

    for (let i = 0; i < this.selectionMask.length; i++) {
      const value = this.selectionMask[i];
      const index = i * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = value;
    }

    return imageData;
  }
}

export default QuickSelectionTool;
