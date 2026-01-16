// Polygon Selection Tool - Point-to-Point Selection
// Adapted from PhotoDemon's polygon selection implementation

/**
 * Polygon Selection Tool - Create selection by clicking points
 * @description Click to add points, double-click or Enter to close
 */

export class PolygonSelectionTool {
  constructor() {
    // Points array
    this.points = [];
    
    // Settings
    this.featherRadius = 0; // 0-250
    this.antiAlias = true;
    
    // State
    this.isActive = false;
    this.isClosed = false;
  }

  /**
   * Start new polygon
   */
  start(x, y) {
    this.points = [{ x, y }];
    this.isActive = true;
    this.isClosed = false;
  }

  /**
   * Add point to polygon
   */
  addPoint(x, y) {
    if (!this.isActive) {
      this.start(x, y);
      return;
    }

    // Check if clicking near first point (close polygon)
    if (this.points.length >= 3) {
      const first = this.points[0];
      const distance = Math.sqrt(
        Math.pow(x - first.x, 2) +
        Math.pow(y - first.y, 2)
      );

      if (distance < 10) {
        this.close();
        return;
      }
    }

    this.points.push({ x, y });
  }

  /**
   * Close polygon and create selection
   */
  close() {
    if (this.points.length < 3) {
      console.warn('Need at least 3 points for polygon');
      return null;
    }

    this.isClosed = true;
    this.isActive = false;

    return this.points;
  }

  /**
   * Cancel polygon
   */
  cancel() {
    this.points = [];
    this.isActive = false;
    this.isClosed = false;
  }

  /**
   * Create selection mask from polygon
   */
  createSelectionMask(width, height) {
    if (!this.isClosed || this.points.length < 3) {
      return null;
    }

    const mask = new Uint8Array(width * height);

    // Fill polygon using scanline algorithm
    this.fillPolygon(mask, width, height);

    // Apply anti-aliasing
    if (this.antiAlias) {
      this.antiAliasEdges(mask, width, height);
    }

    // Apply feathering
    if (this.featherRadius > 0) {
      this.featherMask(mask, width, height);
    }

    return mask;
  }

  /**
   * Fill polygon using scanline algorithm
   */
  fillPolygon(mask, width, height) {
    // For each scanline
    for (let y = 0; y < height; y++) {
      // Find intersections with polygon edges
      const intersections = [];

      for (let i = 0; i < this.points.length; i++) {
        const p1 = this.points[i];
        const p2 = this.points[(i + 1) % this.points.length];

        // Check if edge crosses scanline
        if ((p1.y <= y && p2.y > y) || (p2.y <= y && p1.y > y)) {
          // Calculate intersection X
          const t = (y - p1.y) / (p2.y - p1.y);
          const x = p1.x + t * (p2.x - p1.x);
          intersections.push(Math.round(x));
        }
      }

      // Sort intersections
      intersections.sort((a, b) => a - b);

      // Fill between pairs of intersections
      for (let i = 0; i < intersections.length; i += 2) {
        if (i + 1 < intersections.length) {
          const x1 = Math.max(0, intersections[i]);
          const x2 = Math.min(width - 1, intersections[i + 1]);

          for (let x = x1; x <= x2; x++) {
            mask[y * width + x] = 255;
          }
        }
      }
    }
  }

  /**
   * Anti-alias polygon edges
   */
  antiAliasEdges(mask, width, height) {
    const newMask = new Uint8Array(mask);

    // Process edge pixels
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const index = y * width + x;

        // Check if this is an edge pixel
        if (this.isEdgePixel(mask, x, y, width, height)) {
          // Calculate distance to polygon edge
          const distance = this.distanceToPolygonEdge(x, y);

          if (distance < 1.5) {
            // Partial coverage based on distance
            const coverage = 1 - (distance / 1.5);
            newMask[index] = Math.round(coverage * 255);
          }
        }
      }
    }

    // Copy back
    mask.set(newMask);
  }

  /**
   * Check if pixel is on edge
   */
  isEdgePixel(mask, x, y, width, height) {
    const index = y * width + x;
    const value = mask[index];

    // Check 8 neighbors
    const neighbors = [
      mask[index - width - 1], mask[index - width], mask[index - width + 1],
      mask[index - 1],                              mask[index + 1],
      mask[index + width - 1], mask[index + width], mask[index + width + 1]
    ];

    // Edge if value differs from any neighbor
    return neighbors.some(n => n !== value);
  }

  /**
   * Calculate distance from point to nearest polygon edge
   */
  distanceToPolygonEdge(px, py) {
    let minDistance = Infinity;

    for (let i = 0; i < this.points.length; i++) {
      const p1 = this.points[i];
      const p2 = this.points[(i + 1) % this.points.length];

      const distance = this.distanceToLineSegment(px, py, p1.x, p1.y, p2.x, p2.y);
      minDistance = Math.min(minDistance, distance);
    }

    return minDistance;
  }

  /**
   * Calculate distance from point to line segment
   */
  distanceToLineSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
      // Point to point
      return Math.sqrt((px - x1) * (px - x1) + (py - y1) * (py - y1));
    }

    // Calculate projection
    let t = ((px - x1) * dx + (py - y1) * dy) / lengthSquared;
    t = Math.max(0, Math.min(1, t));

    const projX = x1 + t * dx;
    const projY = y1 + t * dy;

    return Math.sqrt((px - projX) * (px - projX) + (py - projY) * (py - projY));
  }

  /**
   * Feather mask edges
   */
  featherMask(mask, width, height) {
    const kernel = this.createGaussianKernel(this.featherRadius);
    const kernelSize = kernel.length;
    const kernelRadius = Math.floor(kernelSize / 2);
    const newMask = new Uint8Array(mask);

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
   * Get preview path for drawing
   */
  getPreviewPath() {
    if (this.points.length === 0) return null;

    return {
      points: this.points,
      isClosed: this.isClosed
    };
  }

  /**
   * Check if point is near first point (for closing)
   */
  isNearFirstPoint(x, y, threshold = 10) {
    if (this.points.length < 3) return false;

    const first = this.points[0];
    const distance = Math.sqrt(
      Math.pow(x - first.x, 2) +
      Math.pow(y - first.y, 2)
    );

    return distance < threshold;
  }

  /**
   * Remove last point
   */
  removeLastPoint() {
    if (this.points.length > 1) {
      this.points.pop();
    }
  }

  /**
   * Get selection mask as ImageData
   */
  getMaskAsImageData(width, height) {
    const mask = this.createSelectionMask(width, height);
    if (!mask) return null;

    const imageData = new ImageData(width, height);
    const data = imageData.data;

    for (let i = 0; i < mask.length; i++) {
      const value = mask[i];
      const index = i * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = value;
    }

    return imageData;
  }
}

export default PolygonSelectionTool;
