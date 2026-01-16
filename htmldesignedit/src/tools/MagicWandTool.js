// Magic Wand Tool - Flood Fill Selection Algorithm
// Adapted from PhotoDemon's pdSelection.cls

/**
 * Magic Wand Tool - Select contiguous pixels based on color similarity
 * @param {ImageData} imageData - Canvas image data
 * @param {number} startX - Click X coordinate
 * @param {number} startY - Click Y coordinate
 * @param {number} tolerance - Color tolerance (0-255)
 * @param {boolean} contiguous - Only select connected pixels
 * @param {boolean} antiAlias - Smooth selection edges
 * @param {boolean} sampleAllLayers - Sample from all visible layers
 * @returns {ImageData} Selection mask (white = selected, black = not selected)
 */

export class MagicWandTool {
  constructor() {
    this.tolerance = 32; // Default tolerance
    this.contiguous = true;
    this.antiAlias = true;
    this.sampleAllLayers = false;
  }

  /**
   * Create selection from click point
   */
  createSelection(imageData, startX, startY, options = {}) {
    const {
      tolerance = this.tolerance,
      contiguous = this.contiguous,
      antiAlias = this.antiAlias
    } = options;

    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;

    // Create selection mask
    const selectionMask = new Uint8Array(width * height);
    
    // Get starting pixel color
    const startIndex = (startY * width + startX) * 4;
    const startR = data[startIndex];
    const startG = data[startIndex + 1];
    const startB = data[startIndex + 2];
    const startA = data[startIndex + 3];

    if (contiguous) {
      // Flood fill algorithm for contiguous selection
      this.floodFill(data, width, height, startX, startY, startR, startG, startB, startA, tolerance, selectionMask);
    } else {
      // Select all similar pixels (non-contiguous)
      this.selectSimilar(data, width, height, startR, startG, startB, startA, tolerance, selectionMask);
    }

    // Apply anti-aliasing to selection edges
    if (antiAlias) {
      this.antiAliasSelection(selectionMask, width, height);
    }

    // Convert mask to ImageData for visualization
    return this.maskToImageData(selectionMask, width, height);
  }

  /**
   * Flood fill algorithm (4-way connectivity)
   * Adapted from PhotoDemon's flood fill implementation
   */
  floodFill(data, width, height, startX, startY, targetR, targetG, targetB, targetA, tolerance, mask) {
    const stack = [[startX, startY]];
    const visited = new Set();

    while (stack.length > 0) {
      const [x, y] = stack.pop();
      
      // Check bounds
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      
      // Check if already visited
      const key = y * width + x;
      if (visited.has(key)) continue;
      visited.add(key);

      // Get pixel color
      const index = key * 4;
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const a = data[index + 3];

      // Check if color matches within tolerance
      if (!this.colorMatches(r, g, b, a, targetR, targetG, targetB, targetA, tolerance)) {
        continue;
      }

      // Mark as selected
      mask[key] = 255;

      // Add neighbors to stack (4-way connectivity)
      stack.push([x + 1, y]);
      stack.push([x - 1, y]);
      stack.push([x, y + 1]);
      stack.push([x, y - 1]);
    }
  }

  /**
   * Select all similar pixels (non-contiguous)
   */
  selectSimilar(data, width, height, targetR, targetG, targetB, targetA, tolerance, mask) {
    const totalPixels = width * height;
    
    for (let i = 0; i < totalPixels; i++) {
      const index = i * 4;
      const r = data[index];
      const g = data[index + 1];
      const b = data[index + 2];
      const a = data[index + 3];

      if (this.colorMatches(r, g, b, a, targetR, targetG, targetB, targetA, tolerance)) {
        mask[i] = 255;
      }
    }
  }

  /**
   * Check if two colors match within tolerance
   * Uses Euclidean distance in RGB space
   */
  colorMatches(r1, g1, b1, a1, r2, g2, b2, a2, tolerance) {
    // If alpha is 0, treat as transparent (always different)
    if (a1 === 0 && a2 === 0) return true;
    if (a1 === 0 || a2 === 0) return false;

    // Calculate color distance
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    const da = a1 - a2;

    // Euclidean distance
    const distance = Math.sqrt(dr * dr + dg * dg + db * db + da * da);
    
    // Normalize tolerance (0-255 → 0-441 for RGBA)
    const maxDistance = tolerance * Math.sqrt(4); // sqrt(255^2 * 4)
    
    return distance <= maxDistance;
  }

  /**
   * Anti-alias selection edges
   * Creates smooth transitions at selection boundaries
   */
  antiAliasSelection(mask, width, height) {
    const newMask = new Uint8Array(mask);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const index = y * width + x;
        
        // Only process edge pixels
        if (mask[index] === 0 || mask[index] === 255) {
          // Check if this is an edge pixel
          const neighbors = [
            mask[index - 1],           // left
            mask[index + 1],           // right
            mask[index - width],       // top
            mask[index + width],       // bottom
            mask[index - width - 1],   // top-left
            mask[index - width + 1],   // top-right
            mask[index + width - 1],   // bottom-left
            mask[index + width + 1]    // bottom-right
          ];

          const selectedCount = neighbors.filter(v => v === 255).length;
          const totalCount = neighbors.length;

          // If on edge, create gradient
          if (selectedCount > 0 && selectedCount < totalCount) {
            // Partial selection based on neighbor ratio
            newMask[index] = Math.round((selectedCount / totalCount) * 255);
          }
        }
      }
    }

    // Copy back
    mask.set(newMask);
  }

  /**
   * Convert selection mask to ImageData for visualization
   * Creates "marching ants" effect data
   */
  maskToImageData(mask, width, height) {
    const imageData = new ImageData(width, height);
    const data = imageData.data;

    for (let i = 0; i < mask.length; i++) {
      const value = mask[i];
      const index = i * 4;
      
      // White for selected, transparent for not selected
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = value; // Use mask value as alpha
    }

    return imageData;
  }

  /**
   * Grow selection by specified pixels
   */
  growSelection(mask, width, height, pixels) {
    const newMask = new Uint8Array(mask);

    for (let iteration = 0; iteration < pixels; iteration++) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = y * width + x;
          
          if (mask[index] === 0) {
            // Check if any neighbor is selected
            const hasSelectedNeighbor = 
              (x > 0 && mask[index - 1] > 0) ||
              (x < width - 1 && mask[index + 1] > 0) ||
              (y > 0 && mask[index - width] > 0) ||
              (y < height - 1 && mask[index + width] > 0);

            if (hasSelectedNeighbor) {
              newMask[index] = 255;
            }
          }
        }
      }
      mask.set(newMask);
    }
  }

  /**
   * Shrink selection by specified pixels
   */
  shrinkSelection(mask, width, height, pixels) {
    const newMask = new Uint8Array(mask);

    for (let iteration = 0; iteration < pixels; iteration++) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = y * width + x;
          
          if (mask[index] > 0) {
            // Check if any neighbor is not selected
            const hasUnselectedNeighbor = 
              (x > 0 && mask[index - 1] === 0) ||
              (x < width - 1 && mask[index + 1] === 0) ||
              (y > 0 && mask[index - width] === 0) ||
              (y < height - 1 && mask[index + width] === 0);

            if (hasUnselectedNeighbor) {
              newMask[index] = 0;
            }
          }
        }
      }
      mask.set(newMask);
    }
  }

  /**
   * Feather selection edges
   */
  featherSelection(mask, width, height, radius) {
    if (radius === 0) return;

    const newMask = new Uint8Array(mask);
    const kernel = this.createGaussianKernel(radius);
    const kernelSize = kernel.length;
    const kernelRadius = Math.floor(kernelSize / 2);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let weightSum = 0;

        for (let ky = 0; ky < kernelSize; ky++) {
          for (let kx = 0; kx < kernelSize; kx++) {
            const px = x + kx - kernelRadius;
            const py = y + ky - kernelRadius;

            if (px >= 0 && px < width && py >= 0 && py < height) {
              const index = py * width + px;
              const weight = kernel[ky][kx];
              sum += mask[index] * weight;
              weightSum += weight;
            }
          }
        }

        const index = y * width + x;
        newMask[index] = Math.round(sum / weightSum);
      }
    }

    mask.set(newMask);
  }

  /**
   * Create Gaussian kernel for feathering
   */
  createGaussianKernel(radius) {
    const size = radius * 2 + 1;
    const kernel = [];
    const sigma = radius / 3;
    const twoSigmaSquare = 2 * sigma * sigma;
    let sum = 0;

    for (let y = 0; y < size; y++) {
      kernel[y] = [];
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const value = Math.exp(-(dx * dx + dy * dy) / twoSigmaSquare);
        kernel[y][x] = value;
        sum += value;
      }
    }

    // Normalize
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        kernel[y][x] /= sum;
      }
    }

    return kernel;
  }

  /**
   * Invert selection
   */
  invertSelection(mask) {
    for (let i = 0; i < mask.length; i++) {
      mask[i] = 255 - mask[i];
    }
  }
}

export default MagicWandTool;
