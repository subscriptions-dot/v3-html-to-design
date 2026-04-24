/**
 * Advanced SVG Exporter
 * Converts design to fully editable SVG with proper vectors
 */
import { logger } from '../utils/logger';

/**
 * Convert SVG data URL to PNG data URL for Illustrator compatibility
 */
async function svgDataUrlToPng(svgDataUrl, width, height) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * 5; // 5x for HIGH quality icons
      canvas.height = height * 5;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      logger.warn('Failed to convert SVG to PNG');
      resolve(svgDataUrl); // Fallback to original
    };
    img.src = svgDataUrl;
  });
}

/**
 * Convert node to SVG element with all styles
 */
function nodeToSVGElement(node, nodes) {
  if (!node.visible) return '';
  
  const opacity = node.opacity ?? 1;
  const x = node.x || 0;
  const y = node.y || 0;
  const rotation = node.rotation || 0;
  
  // Build transform
  let transform = '';
  if (rotation) {
    transform = `transform="rotate(${rotation} ${x} ${y})"`;
  }
  
  // Rectangle
  if (node.type === 'rect') {
    const fill = node.fill || '#000000';
    const stroke = node.stroke || 'none';
    const strokeWidth = node.strokeWidth || 0;
    const radius = node.radius || 0;
    
    // Handle gradients
    let fillAttr = `fill="${fill}"`;
    if (node.fillLinearGradientColorStops) {
      const gradId = `grad-${node.id}`;
      fillAttr = `fill="url(#${gradId})"`;
    }
    
    return `<rect 
      id="${node.id}"
      x="${x}" 
      y="${y}" 
      width="${node.w}" 
      height="${node.h}"
      ${fillAttr}
      stroke="${stroke}"
      stroke-width="${strokeWidth}"
      rx="${radius}"
      ry="${radius}"
      opacity="${opacity}"
      ${transform}
    />`;
  }
  
  // Circle
  if (node.type === 'circle') {
    const fill = node.fill || '#000000';
    const cx = x;
    const cy = y;
    const r = node.radius || 50;
    
    return `<circle
      id="${node.id}"
      cx="${cx}"
      cy="${cy}"
      r="${r}"
      fill="${fill}"
      opacity="${opacity}"
      ${transform}
    />`;
  }
  
  // Text
  if (node.type === 'text') {
    const fill = node.fill || '#000000';
    const fontSize = node.fontSize || 16;
    const fontFamily = node.fontFamily || 'Arial';
    const fontStyle = node.fontStyle || 'normal';
    const fontWeight = fontStyle.includes('bold') ? 'bold' : 'normal';
    const text = (node.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    
    // Handle gradients
    let fillAttr = `fill="${fill}"`;
    if (node.fillLinearGradientColorStops) {
      const gradId = `grad-${node.id}`;
      fillAttr = `fill="url(#${gradId})"`;
    }
    
    return `<text
      id="${node.id}"
      x="${x}"
      y="${y + fontSize * 0.8}"
      font-family="${fontFamily}"
      font-size="${fontSize}"
      font-weight="${fontWeight}"
      ${fillAttr}
      opacity="${opacity}"
      ${transform}
    >${text}</text>`;
  }
  
  
  // Image
  if (node.type === 'image' && node.src) {
    return `<image
      id="${node.id}"
      x="${x}"
      y="${y}"
      width="${node.w}"
      height="${node.h}"
      xlink:href="${node.src}"
      opacity="${opacity}"
      ${transform}
    />`;
  }
  
  // Group
  if (node.type === 'group') {
    const children = nodes.filter(n => n.parentId === node.id);
    const childrenSVG = children.map(child => nodeToSVGElement(child, nodes)).join('\n    ');
    
    return `<g
      id="${node.id}"
      transform="translate(${x}, ${y}) ${rotation ? `rotate(${rotation})` : ''}"
      opacity="${opacity}"
    >
      ${childrenSVG}
    </g>`;
  }
  
  return '';
}

/**
 * Generate gradient definitions
 */
function generateGradientDefs(nodes) {
  const defs = [];
  
  nodes.forEach(node => {
    if (node.fillLinearGradientColorStops && node.visible) {
      const gradId = `grad-${node.id}`;
      const start = node.fillLinearGradientStartPoint || {x: 0, y: 0};
      const end = node.fillLinearGradientEndPoint || {x: 100, y: 0};
      
      const stops = node.fillLinearGradientColorStops
        .map((val, i, arr) => {
          if (i % 2 === 0) {
            const position = val;
            const color = arr[i + 1];
            return `<stop offset="${position * 100}%" stop-color="${color}"/>`;
          }
          return '';
        })
        .filter(Boolean)
        .join('\n      ');
      
      defs.push(`
    <linearGradient id="${gradId}" x1="${start.x}%" y1="${start.y}%" x2="${end.x}%" y2="${end.y}%">
      ${stops}
    </linearGradient>`);
    }
  });
  
  return defs.length > 0 ? `<defs>\n${defs.join('\n')}\n  </defs>` : '';
}

/**
 * Export as pure vector SVG
 */
export function exportAsPureVectorSVG(nodes, page) {
  // Filter visible top-level nodes
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible);
  
  // Generate gradient definitions
  const gradientDefs = generateGradientDefs(nodes);
  
  // Convert nodes to SVG elements
  const elements = topLevelNodes.map(node => nodeToSVGElement(node, nodes)).join('\n  ');
  
  // Build SVG
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${page.width}"
     height="${page.height}"
     viewBox="0 0 ${page.width} ${page.height}">
  ${gradientDefs}
  
  <!-- Background -->
  <rect width="100%" height="100%" fill="${page.background || '#ffffff'}"/>
  
  <!-- Content -->
  ${elements}
</svg>`;
  
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

/**
 * Export as hybrid SVG (CLEAN APPROACH)
 * - Locked layers → Background image 
 * - Unlocked layers → Editable vectors
 */
export async function exportAsHybridSVG(nodes, page, stage) {
  let backgroundDataUrl = '';
  
  if (stage) {
    try {
      // Hide transformer
      const transformer = stage.findOne('Transformer');
      const wasVisible = transformer?.visible();
      if (transformer) transformer.hide();
      
      // Hide all UNLOCKED layers temporarily
      const unlockedKonvaNodes = [];
      
      nodes.forEach(n => {
        if (!n.locked && n.visible) {
          const konvaNode = stage.findOne(`#node-${n.id}`);
          if (konvaNode && konvaNode.visible()) {
            unlockedKonvaNodes.push(konvaNode);
            konvaNode.hide();
          }
        }
      });
      
      stage.batchDraw();
      
      // Capture locked layers only (high quality)
      backgroundDataUrl = stage.toDataURL({ 
        pixelRatio: 3,
        mimeType: "image/png"
      });
      
      // Restore unlocked layers
      unlockedKonvaNodes.forEach(n => n.show());
      if (transformer && wasVisible) transformer.show();
      stage.batchDraw();
      
      logger.info(`✅ Background captured (${unlockedKonvaNodes.length} unlocked layers hidden)`);
    } catch (err) {
      logger.warn('Could not capture background:', err);
    }
  }
  
  // Export unlocked layers as vectors
  const unlockedTopLevel = nodes.filter(n => {
    return !n.parentId && n.visible && !n.locked;
  });
  
  logger.info(`📊 SVG Export:
  - Locked (background): ${nodes.filter(n => n.locked).length} nodes
  - Unlocked (vectors): ${unlockedTopLevel.length} nodes`);
  
  // Convert icons to PNG for Illustrator compatibility
  const vectorElements = [];
  for (const node of unlockedTopLevel) {
    if (node.type === 'image' && node.src && node.src.startsWith('data:image/svg+xml')) {
      // Convert SVG icon to PNG
      try {
        const pngSrc = await svgDataUrlToPng(node.src, node.w, node.h);
        const nodeWithPng = { ...node, src: pngSrc };
        vectorElements.push(nodeToSVGElement(nodeWithPng, nodes));
        logger.info(`  ✓ Icon converted: ${node.name || 'Icon'}`);
      } catch (err) {
        vectorElements.push(nodeToSVGElement(node, nodes));
        logger.warn(`  ⚠️ Icon conversion failed: ${node.name}`);
      }
    } else {
      vectorElements.push(nodeToSVGElement(node, nodes));
    }
  }
  
  const vectorLayers = vectorElements.join('\n    ');
  
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" 
     xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${page.width}" 
     height="${page.height}" 
     viewBox="0 0 ${page.width} ${page.height}">
  
  <!-- Background: Locked Layers -->
  <g id="Background">
    ${backgroundDataUrl 
      ? `<image x="0" y="0" width="${page.width}" height="${page.height}" xlink:href="${backgroundDataUrl}"/>` 
      : `<rect x="0" y="0" width="${page.width}" height="${page.height}" fill="${page.background || '#ffffff'}"/>`
    }
  </g>
  
  <!-- Editable: Unlocked Layers -->
  <g id="Editable-Layers">
    ${vectorLayers}
  </g>
</svg>`;
  
  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}
