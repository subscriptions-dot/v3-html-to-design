// Quick Selection Tool - Intelligent Edge-Detection Selection
// Adapted from PhotoDemon's quick selection implementation

/**
 * Quick Selection Tool - Brush-based selection with edge detection
 * @description Paint to select with automatic edge snapping
 */

export class QuickSelectionTool {
  constructor() {
    // Brush settings
    this.size = 50;
    this.hardness = 100; // Quick selection uses hard brush
    
    // Selection mode
    this.mode = 'add'; // add, subtract, intersect
    
    // Edge detection settings
    this.edgeTolerance = 32; // 0-255
    this.autoEnhance = true;
    this.sampleAllLayers = false;
    
    // Selection mask
    this.selectionMask = null;
  }

  /**
   * Paint selection at point
   */
  paintSelection(imageData, x, y, existingMask = null) {
    const width = imageData.width;
    const height = imageData.height;

    // Initialize or use existing mask
    if (!existingMask) {
      this.selectionMask = new Uint8Array(width * height);
    } else {
      this.selectionMask = new Uint8Array(existingMask);
    }

    // Get brush area
    const radius = Math.ceil(this.size / 2);
    const brushMask = this.createBrushMask(radius);

    // Apply edge-detection selection
    this.applyEdgeDetectionSelection(imageData, x, y, radius, brushMask);

    // Auto-enhance edges if enabled
    if (this.autoEnhance) {
      this.enhanceEdges(imageData, width, height);
    }

    return this.selectionMask;
  }

  /**
   * Create brush mask
   */
  createBrushMask(radius) {
    const diameter = radius * 2;
    const mask = new Uint8Array(diameter * diameter);

    for (let y = 0; y < diameter; y++) {
      for (let x = 0; x < diameter; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance <= radius) {
          // Hard edge for quick selection
          mask[y * diameter + x] = 255;
        }
      }
    }

    return mask;
  }

  /**
   * Apply edge-detection selection
   * Uses Sobel edge detection to find boundaries
   */
  applyEdgeDetectionSelection(imageData, centerX, centerY, radius, brushMask) {
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const diameter = radius * 2;

    // Calculate edge map
    const edgeMap = this.calculateEdgeMap(imageData);

    // Get center pixel color
    const centerIndex = (centerY * width + centerX) * 4;
    const centerR = data[centerIndex];
    const centerG = data[centerIndex + 1];
    const centerB = data[centerIndex + 2];

    // Process brush area
    for (let by = 0; by < diameter; by++) {
      for (let bx = 0; bx < diameter; bx++) {
        const brushValue = brushMask[by * diameter + bx];
        if (brushValue === 0) continue;

        const x = centerX - radius + bx;
        const y = centerY - radius + by;

        if (x < 0 || x >= width || y < 0 || y >= height) continue;

        const index = y * width + x;
        const pixelIndex = index * 4;

        // Check if pixel is similar to center color
        const r = data[pixelIndex];
        const g = data[pixelIndex + 1];
        const b = data[pixelIndex + 2];

        const colorDiff = Math.sqrt(
          Math.pow(r - centerR, 2) +
          Math.pow(g - centerG, 2) +
          Math.pow(b - centerB, 2)
        );

        // Check edge strength
        const edgeStrength = edgeMap[index];

        // Select if color is similar AND edge is weak (not on boundary)
        // OR if we're very close to center
        const distToCenter = Math.sqrt(
          Math.pow(x - centerX, 2) +
          Math.pow(y - centerY, 2)
        );

        let shouldSelect = false;

        if (distToCenter < radius / 3) {
          // Always select near center
          shouldSelect = true;
        } else if (colorDiff < this.edgeTolerance && edgeStrength < 50) {
          // Select similar colors with weak edges
          shouldSelect = true;
        }

        // Apply selection based on mode
        if (shouldSelect) {
          if (this.mode === 'add') {
            this.selectionMask[index] = 255;
          } else if (this.mode === 'subtract') {
            this.selectionMask[index] = 0;
          } else if (this.mode === 'intersect') {
            // Only keep if already selected
            if (this.selectionMask[index] === 0) {
              this.selectionMask[index] = 0;
            }
          }
        }
      }
    }
  }

  /**
   * Calculate edge map using Sobel operator
   */
  calculateEdgeMap(imageData) {
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const edgeMap = new Uint8Array(width * height);

    // Sobel kernels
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

        // Apply Sobel kernels
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const px = x + kx;
            const py = y + ky;
            const index = (py * width + px) * 4;

            // Use luminosity
            const lum = (data[index] + data[index + 1] + data[index + 2]) / 3;

            gx += lum * sobelX[ky + 1][kx + 1];
            gy += lum * sobelY[ky + 1][kx + 1];
          }
        }

        // Calculate gradient magnitude
        const magnitude = Math.sqrt(gx * gx + gy * gy);
        const index = y * width + x;
        edgeMap[index] = Math.min(255, magnitude);
      }
    }

    return edgeMap;
  }

  /**
   * Enhance selection edges
   * Snaps selection to strong edges
   */
  enhanceEdges(imageData, width, height) {
    const edgeMap = this.calculateEdgeMap(imageData);
    const newMask = new Uint8Array(this.selectionMask);

    // Find edge pixels in selection
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const index = y * width + x;

        if (this.selectionMask[index] > 0) {
          // Check if this is an edge pixel
          const isEdge = this.isSelectionEdge(x, y, width, height);

          if (isEdge) {
            // Look for nearby strong edges
            const strongEdge = this.findNearbyStrongEdge(x, y, edgeMap, width, height);

            if (strongEdge) {
              // Snap to strong edge
              newMask[index] = 0;
              newMask[strongEdge.y * width + strongEdge.x] = 255;
            }
          }
        }
      }
    }

    this.selectionMask = newMask;
  }

  /**
   * Check if pixel is on selection edge
   */
  isSelectionEdge(x, y, width, height) {
    const index = y * width + x;

    // Check 4-way neighbors
    const neighbors = [
      this.selectionMask[index - 1],
      this.selectionMask[index + 1],
      this.selectionMask[index - width],
      this.selectionMask[index + width]
    ];

    return neighbors.some(n => n === 0);
  }

  /**
   * Find nearby strong edge
   */
  findNearbyStrongEdge(x, y, edgeMap, width, height) {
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

  /**
   * Set selection mode
   */
  setMode(mode) {
    if (['add', 'subtract', 'intersect'].includes(mode)) {
      this.mode = mode;
    }
  }

  /**
   * Get selection mask as ImageData
   */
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
