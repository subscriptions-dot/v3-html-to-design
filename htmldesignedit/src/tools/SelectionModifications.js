// Selection Modifications - Advanced Selection Operations
// Adapted from PhotoDemon's Select_GenericModification.frm

/**
 * Selection Modifications - Expand, Contract, Border, Feather, Smooth, Grow, Similar
 * @description Professional selection modification tools
 */

export class SelectionModifications {
  /**
   * Expand selection by specified pixels
   */
  static expand(mask, width, height, pixels) {
    const newMask = new Uint8Array(mask);

    for (let iteration = 0; iteration < pixels; iteration++) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = y * width + x;
          
          if (mask[index] === 0) {
            // Check 8-way neighbors
            const hasSelectedNeighbor = 
              (x > 0 && mask[index - 1] > 0) ||
              (x < width - 1 && mask[index + 1] > 0) ||
              (y > 0 && mask[index - width] > 0) ||
              (y < height - 1 && mask[index + width] > 0) ||
              (x > 0 && y > 0 && mask[index - width - 1] > 0) ||
              (x < width - 1 && y > 0 && mask[index - width + 1] > 0) ||
              (x > 0 && y < height - 1 && mask[index + width - 1] > 0) ||
              (x < width - 1 && y < height - 1 && mask[index + width + 1] > 0);

            if (hasSelectedNeighbor) {
              newMask[index] = 255;
            }
          }
        }
      }
      mask.set(newMask);
    }

    return mask;
  }

  /**
   * Contract selection by specified pixels
   */
  static contract(mask, width, height, pixels) {
    const newMask = new Uint8Array(mask);

    for (let iteration = 0; iteration < pixels; iteration++) {
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = y * width + x;
          
          if (mask[index] > 0) {
            // Check 8-way neighbors
            const hasUnselectedNeighbor = 
              (x > 0 && mask[index - 1] === 0) ||
              (x < width - 1 && mask[index + 1] === 0) ||
              (y > 0 && mask[index - width] === 0) ||
              (y < height - 1 && mask[index + width] === 0) ||
              (x > 0 && y > 0 && mask[index - width - 1] === 0) ||
              (x < width - 1 && y > 0 && mask[index - width + 1] === 0) ||
              (x > 0 && y < height - 1 && mask[index + width - 1] === 0) ||
              (x < width - 1 && y < height - 1 && mask[index + width + 1] === 0);

            if (hasUnselectedNeighbor) {
              newMask[index] = 0;
            }
          }
        }
      }
      mask.set(newMask);
    }

    return mask;
  }

  /**
   * Create border selection
   */
  static border(mask, width, height, borderWidth) {
    // First expand
    const expanded = new Uint8Array(mask);
    this.expand(expanded, width, height, borderWidth);

    // Then contract original
    const contracted = new Uint8Array(mask);
    this.contract(contracted, width, height, borderWidth);

    // Border is expanded minus contracted
    const borderMask = new Uint8Array(width * height);
    for (let i = 0; i < borderMask.length; i++) {
      if (expanded[i] > 0 && contracted[i] === 0) {
        borderMask[i] = 255;
      }
    }

    return borderMask;
  }

  /**
   * Feather selection edges
   */
  static feather(mask, width, height, radius) {
    if (radius === 0) return mask;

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

    return newMask;
  }

  /**
   * Smooth selection edges
   */
  static smooth(mask, width, height, iterations = 2) {
    let newMask = new Uint8Array(mask);

    for (let iter = 0; iter < iterations; iter++) {
      const tempMask = new Uint8Array(newMask);

      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const index = y * width + x;

          // Average with 8 neighbors
          const sum = 
            newMask[index - width - 1] + newMask[index - width] + newMask[index - width + 1] +
            newMask[index - 1] + newMask[index] + newMask[index + 1] +
            newMask[index + width - 1] + newMask[index + width] + newMask[index + width + 1];

          tempMask[index] = Math.round(sum / 9);
        }
      }

      newMask = tempMask;
    }

    return newMask;
  }

  /**
   * Grow selection to similar colors
   */
  static grow(mask, imageData, tolerance = 32) {
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const newMask = new Uint8Array(mask);

    // For each selected pixel, check neighbors
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x;

        if (mask[index] > 0) {
          // Get this pixel's color
          const pixelIndex = index * 4;
          const r = data[pixelIndex];
          const g = data[pixelIndex + 1];
          const b = data[pixelIndex + 2];
          const a = data[pixelIndex + 3];

          // Check 4-way neighbors
          const neighbors = [
            { x: x - 1, y: y },
            { x: x + 1, y: y },
            { x: x, y: y - 1 },
            { x: x, y: y + 1 }
          ];

          neighbors.forEach(({ x: nx, y: ny }) => {
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              const nIndex = ny * width + nx;
              
              if (mask[nIndex] === 0) {
                const nPixelIndex = nIndex * 4;
                const nr = data[nPixelIndex];
                const ng = data[nPixelIndex + 1];
                const nb = data[nPixelIndex + 2];
                const na = data[nPixelIndex + 3];

                if (this.colorMatches(r, g, b, a, nr, ng, nb, na, tolerance)) {
                  newMask[nIndex] = 255;
                }
              }
            }
          });
        }
      }
    }

    return newMask;
  }

  /**
   * Select all similar colors throughout image
   */
  static similar(mask, imageData, tolerance = 32) {
    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const newMask = new Uint8Array(mask);

    // Collect all selected pixel colors
    const selectedColors = [];
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] > 0) {
        const pixelIndex = i * 4;
        selectedColors.push({
          r: data[pixelIndex],
          g: data[pixelIndex + 1],
          b: data[pixelIndex + 2],
          a: data[pixelIndex + 3]
        });
      }
    }

    // Find all similar pixels
    for (let i = 0; i < mask.length; i++) {
      const pixelIndex = i * 4;
      const r = data[pixelIndex];
      const g = data[pixelIndex + 1];
      const b = data[pixelIndex + 2];
      const a = data[pixelIndex + 3];

      // Check if similar to any selected color
      for (const color of selectedColors) {
        if (this.colorMatches(r, g, b, a, color.r, color.g, color.b, color.a, tolerance)) {
          newMask[i] = 255;
          break;
        }
      }
    }

    return newMask;
  }

  /**
   * Invert selection
   */
  static invert(mask) {
    const newMask = new Uint8Array(mask.length);
    for (let i = 0; i < mask.length; i++) {
      newMask[i] = 255 - mask[i];
    }
    return newMask;
  }

  /**
   * Check if colors match within tolerance
   */
  static colorMatches(r1, g1, b1, a1, r2, g2, b2, a2, tolerance) {
    if (a1 === 0 && a2 === 0) return true;
    if (a1 === 0 || a2 === 0) return false;

    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    const da = a1 - a2;

    const distance = Math.sqrt(dr * dr + dg * dg + db * db + da * da);
    const maxDistance = tolerance * Math.sqrt(4);
    
    return distance <= maxDistance;
  }

  /**
   * Create Gaussian kernel for feathering
   */
  static createGaussianKernel(radius) {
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
   * Save selection to file (as PNG)
   */
  static saveToFile(mask, width, height, filename = 'selection.png') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    
    const imageData = ctx.createImageData(width, height);
    const data = imageData.data;

    // Convert mask to grayscale image
    for (let i = 0; i < mask.length; i++) {
      const index = i * 4;
      const value = mask[i];
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);

    // Download
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  /**
   * Load selection from file
   */
  static async loadFromFile(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const data = imageData.data;
        const mask = new Uint8Array(img.width * img.height);

        // Convert to mask (use red channel)
        for (let i = 0; i < mask.length; i++) {
          mask[i] = data[i * 4];
        }

        resolve({ mask, width: img.width, height: img.height });
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
}

export default SelectionModifications;
