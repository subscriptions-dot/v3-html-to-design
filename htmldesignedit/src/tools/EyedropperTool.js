/**
 * Eyedropper Tool - Sample color from canvas
 * Simple tool that gets pixel color at click position
 */

export class EyedropperTool {
  constructor() {
    this.onColorPicked = null;
  }

  /**
   * Sample color from canvas at click position
   * @param {number} x - Click X coordinate
   * @param {number} y - Click Y coordinate  
   * @param {Function} getCanvasPixel - Callback to get pixel data from canvas
   * @param {Function} onColorPicked - Callback when color is picked
   */
  handleMouseDown(x, y, getCanvasPixel, onColorPicked) {
    try {
      // Get pixel color at position
      const pixelData = getCanvasPixel(x, y);
      
      if (pixelData) {
        // Convert RGBA to hex color
        const hex = this.rgbaToHex(
          pixelData.r,
          pixelData.g,
          pixelData.b,
          pixelData.a
        );
        
        // Call callback with picked color
        if (onColorPicked) {
          onColorPicked(hex, pixelData);
        }
        
        return { color: hex, rgba: pixelData };
      }
    } catch (error) {
      console.error('Eyedropper error:', error);
    }
    
    return null;
  }

  /**
   * Convert RGBA values to hex color string
   */
  rgbaToHex(r, g, b, a = 255) {
    const toHex = (n) => {
      const hex = Math.round(n).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    
    // If fully opaque, return simple hex
    if (a === 255) {
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }
    
    // Include alpha in hex
    return `#${toHex(r)}${toHex(g)}${toHex(b)}${toHex(a)}`;
  }

  /**
   * Get color name description (optional utility)
   */
  getColorName(r, g, b) {
    // Simple color naming
    if (r > 200 && g < 100 && b < 100) return 'Red';
    if (r < 100 && g > 200 && b < 100) return 'Green';
    if (r < 100 && g < 100 && b > 200) return 'Blue';
    if (r > 200 && g > 200 && b < 100) return 'Yellow';
    if (r > 200 && g < 100 && b > 200) return 'Magenta';
    if (r < 100 && g > 200 && b > 200) return 'Cyan';
    if (r > 200 && g > 200 && b > 200) return 'White';
    if (r < 50 && g < 50 && b < 50) return 'Black';
    return 'Custom';
  }
}

export default EyedropperTool;
