import { logger } from "../utils/logger";
/**
 * Convert SVG data URL to PNG data URL
 * (For better Illustrator compatibility)
 */
import { nodeToSVGElement } from './svgExporter.js';

async function svgDataUrlToPng(svgDataUrl, width, height) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * 2; // 2x for quality
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      logger.warn('Failed to convert SVG to PNG, using original');
      resolve(svgDataUrl);
    };
    img.src = svgDataUrl;
  });
}

/**
 * Convert node to SVG element with all styles
 * IMPROVED: Converts SVG icons to PNG for Illustrator compatibility
 */
async function nodeToSVGElementAsync(node, nodes) {
  if (!node.visible) return '';
  
  const opacity = node.opacity ?? 1;
  const x = node.x || 0;
  const y = node.y || 0;
  const rotation = node.rotation || 0;
  
  let transform = '';
  if (rotation) {
    transform = `transform="rotate(${rotation} ${x} ${y})"`;
  }
  
  // Image (including icons) - CONVERT SVG to PNG for Illustrator
  if (node.type === 'image' && node.src) {
    let finalSrc = node.src;
    
    // If it's an SVG data URL, convert to PNG for better compatibility
    if (node.src.startsWith('data:image/svg+xml')) {
      try {
        finalSrc = await svgDataUrlToPng(node.src, node.w, node.h);
        logger.info(`  ✓ Converted icon to PNG: ${node.name}`);
      } catch (err) {
        logger.warn(`  ⚠️ Icon conversion failed: ${node.name}`);
      }
    }
    
    return `<image
      id="${node.id}"
      x="${x}"
      y="${y}"
      width="${node.w}"
      height="${node.h}"
      xlink:href="${finalSrc}"
      opacity="${opacity}"
      ${transform}
    />`;
  }
  
  // For other types, use synchronous version
  return nodeToSVGElement(node, nodes);
}

export { svgDataUrlToPng, nodeToSVGElementAsync };
