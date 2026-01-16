/**
 * Eyedropper Tool - Sample color AND full appearance from canvas/objects
 * Illustrator-style: copies fill, stroke, gradient, text styles, effects
 */

export class EyedropperTool {
  constructor() {
    this.onColorPicked = null;
    this.onStylePicked = null;
    this.mode = 'color'; // 'color' or 'appearance' (Illustrator has both)
  }

  /**
   * Set mode: 'color' for just color, 'appearance' for full style copy
   */
  setMode(mode) {
    this.mode = mode;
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
   * Sample full appearance from a node (Illustrator-style)
   * Copies fill, stroke, gradient, shadow, text styles, etc.
   * @param {Object} sourceNode - The node to sample from
   * @param {Object} targetNode - The node to apply styles to
   * @param {Function} updateNode - Callback to update node
   */
  sampleAppearance(sourceNode, targetNode, updateNode) {
    if (!sourceNode || !targetNode) return null;
    
    const appearance = this.extractAppearance(sourceNode);
    
    if (updateNode && appearance) {
      // Apply appearance to target node based on its type
      const applicableStyles = {};
      
      // Copy fill (solid or gradient)
      if (targetNode.type === 'rect' || targetNode.type === 'circle' || 
          targetNode.type === 'polygon' || targetNode.type === 'star') {
        if (appearance.fill) applicableStyles.fill = appearance.fill;
        if (appearance.fillLinearGradientColorStops) {
          applicableStyles.fillLinearGradientColorStops = appearance.fillLinearGradientColorStops;
          applicableStyles.fillLinearGradientStartPoint = appearance.fillLinearGradientStartPoint;
          applicableStyles.fillLinearGradientEndPoint = appearance.fillLinearGradientEndPoint;
        }
        if (appearance.fillRadialGradientColorStops) {
          applicableStyles.fillRadialGradientColorStops = appearance.fillRadialGradientColorStops;
          applicableStyles.fillRadialGradientStartPoint = appearance.fillRadialGradientStartPoint;
          applicableStyles.fillRadialGradientEndPoint = appearance.fillRadialGradientEndPoint;
          applicableStyles.fillRadialGradientStartRadius = appearance.fillRadialGradientStartRadius;
          applicableStyles.fillRadialGradientEndRadius = appearance.fillRadialGradientEndRadius;
        }
      }
      
      // Copy stroke
      if (appearance.stroke) applicableStyles.stroke = appearance.stroke;
      if (appearance.strokeWidth) applicableStyles.strokeWidth = appearance.strokeWidth;
      
      // Copy shadow/effects
      if (appearance.shadowColor) {
        applicableStyles.shadowColor = appearance.shadowColor;
        applicableStyles.shadowBlur = appearance.shadowBlur;
        applicableStyles.shadowOffsetX = appearance.shadowOffsetX;
        applicableStyles.shadowOffsetY = appearance.shadowOffsetY;
        applicableStyles.shadowOpacity = appearance.shadowOpacity;
        applicableStyles.shadowEnabled = appearance.shadowEnabled;
      }
      
      // Copy text styles (only if both are text)
      if (sourceNode.type === 'text' && targetNode.type === 'text') {
        if (appearance.fontSize) applicableStyles.fontSize = appearance.fontSize;
        if (appearance.fontFamily) applicableStyles.fontFamily = appearance.fontFamily;
        if (appearance.fontWeight) applicableStyles.fontWeight = appearance.fontWeight;
        if (appearance.fontStyle) applicableStyles.fontStyle = appearance.fontStyle;
        if (appearance.textDecoration) applicableStyles.textDecoration = appearance.textDecoration;
        if (appearance.align) applicableStyles.align = appearance.align;
        if (appearance.letterSpacing) applicableStyles.letterSpacing = appearance.letterSpacing;
        if (appearance.lineHeight) applicableStyles.lineHeight = appearance.lineHeight;
      }
      
      // Copy opacity
      if (appearance.opacity !== undefined) applicableStyles.opacity = appearance.opacity;
      
      updateNode(targetNode.id, applicableStyles, { withHistory: true });
      
      return applicableStyles;
    }
    
    return appearance;
  }

  /**
   * Extract full appearance from a node
   * @param {Object} node - Source node
   * @returns {Object} - Appearance object with all style properties
   */
  extractAppearance(node) {
    if (!node) return null;
    
    const appearance = {
      // Basic fill
      fill: node.fill,
      
      // Linear gradient
      fillLinearGradientColorStops: node.fillLinearGradientColorStops,
      fillLinearGradientStartPoint: node.fillLinearGradientStartPoint,
      fillLinearGradientEndPoint: node.fillLinearGradientEndPoint,
      
      // Radial gradient
      fillRadialGradientColorStops: node.fillRadialGradientColorStops,
      fillRadialGradientStartPoint: node.fillRadialGradientStartPoint,
      fillRadialGradientEndPoint: node.fillRadialGradientEndPoint,
      fillRadialGradientStartRadius: node.fillRadialGradientStartRadius,
      fillRadialGradientEndRadius: node.fillRadialGradientEndRadius,
      
      // Stroke
      stroke: node.stroke,
      strokeWidth: node.strokeWidth,
      
      // Shadow/Effects
      shadowColor: node.shadowColor,
      shadowBlur: node.shadowBlur,
      shadowOffsetX: node.shadowOffsetX,
      shadowOffsetY: node.shadowOffsetY,
      shadowOpacity: node.shadowOpacity,
      shadowEnabled: node.shadowEnabled,
      
      // Text styles
      fontSize: node.fontSize,
      fontFamily: node.fontFamily,
      fontWeight: node.fontWeight,
      fontStyle: node.fontStyle,
      textDecoration: node.textDecoration,
      align: node.align,
      letterSpacing: node.letterSpacing,
      lineHeight: node.lineHeight,
      
      // Opacity
      opacity: node.opacity
    };
    
    // Remove undefined values
    Object.keys(appearance).forEach(key => {
      if (appearance[key] === undefined) {
        delete appearance[key];
      }
    });
    
    return appearance;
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
