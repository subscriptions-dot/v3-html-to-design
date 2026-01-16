import { jsPDF } from "jspdf";

export async function exportStageAsBlob(stage, { format = "png", pixelRatio = 2, bg = null } = {}) {
  if (!stage) throw new Error("Stage not ready");

  // Konva toDataURL
  const dataUrl = stage.toDataURL({
    pixelRatio,
    mimeType: format === "jpg" ? "image/jpeg" : "image/png",
    quality: format === "jpg" ? 0.98 : undefined,
  });

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return blob;
}

/**
 * Export a specific Konva node (layer or group) as a blob
 * @param {Object} node - Konva node to export
 * @param {Object} options - Export options
 * @returns {Promise<Blob>} - PNG blob
 */
export async function exportNodeAsBlob(node, { pixelRatio = 2 } = {}) {
  if (!node) throw new Error("Node not found");

  // Get the node's bounding box to determine export size
  const dataUrl = node.toDataURL({
    pixelRatio,
    mimeType: "image/png",
  });

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return blob;
}

/**
 * Convert a single node to SVG element
 */
function nodeToSVG(node, nodes) {
  if (!node.visible) return '';
  
  const opacity = node.opacity ?? 1;
  const rotation = node.rotation || 0;
  const transform = rotation ? `rotate(${rotation} ${node.x || 0} ${node.y || 0})` : '';
  
  if (node.type === 'rect') {
    const fill = node.fill || '#000000';
    const stroke = node.stroke || 'none';
    const strokeWidth = node.strokeWidth || 0;
    const radius = node.radius || 0;
    
    return `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" 
            fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" 
            rx="${radius}" ry="${radius}" opacity="${opacity}" 
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'circle') {
    const fill = node.fill || '#000000';
    const cx = node.x || 0;
    const cy = node.y || 0;
    
    return `<circle cx="${cx}" cy="${cy}" r="${node.radius}" 
            fill="${fill}" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'text') {
    const fill = node.fill || '#000000';
    const fontSize = node.fontSize || 16;
    const fontFamily = node.fontFamily || 'Arial';
    const text = (node.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    
    return `<text x="${node.x}" y="${node.y + fontSize}" 
            font-family="${fontFamily}" font-size="${fontSize}" 
            fill="${fill}" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}>${text}</text>`;
  }
  
  if (node.type === 'image' && node.src) {
    return `<image x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" 
            href="${node.src}" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'group') {
    const children = nodes.filter(n => n.parentId === node.id);
    const childrenSVG = children.map(child => nodeToSVG(child, nodes)).join('\n');
    
    return `<g transform="translate(${node.x || 0}, ${node.y || 0}) ${rotation ? `rotate(${rotation})` : ''}" opacity="${opacity}">
      ${childrenSVG}
    </g>`;
  }
  
  return '';
}

/**
 * Build complete SVG from nodes
 */
export function buildSVGFromNodes(nodes, page) {
  // Filter top-level nodes (no parent)
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible);
  
  // Convert each node to SVG
  const elements = topLevelNodes.map(node => nodeToSVG(node, nodes)).join('\n');
  
  // Build complete SVG document
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" 
     width="${page.width}" 
     height="${page.height}" 
     viewBox="0 0 ${page.width} ${page.height}">
  <rect width="100%" height="100%" fill="${page.background || '#ffffff'}"/>
  ${elements}
</svg>`;
  
  return svg;
}

/**
 * Export stage as hybrid SVG (Illustrator optimized)
 * - Layer 1: Background (rasterized image with effects)
 * - Layer 2: Editable content (vector text/shapes)
 */
export async function exportStageAsSVG(nodes, page, stage) {
  if (!nodes || !page) throw new Error("Nodes and page data required");
  
  // Step 1: Capture background with effects
  let backgroundDataUrl = '';
  if (stage) {
    try {
      // Hide transformer for clean background
      const transformer = stage.findOne('Transformer');
      const wasVisible = transformer?.visible();
      if (transformer) transformer.hide();
      
      backgroundDataUrl = stage.toDataURL({ 
        pixelRatio: 3, 
        mimeType: "image/png" 
      });
      
      if (transformer && wasVisible) transformer.show();
      stage.batchDraw();
    } catch (err) {
      console.warn('Could not capture background:', err);
    }
  }
  
  // Step 2: Build editable vector layers
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible);
  const vectorLayers = topLevelNodes.map(node => nodeToSVG(node, nodes)).join('\n    ');
  
  // Step 3: Build clean SVG structure
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" 
     xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${page.width}" 
     height="${page.height}" 
     viewBox="0 0 ${page.width} ${page.height}">
  
  <!-- Layer 1: Background (with effects) -->
  <g id="Background-Layer" opacity="1">
    ${backgroundDataUrl 
      ? `<image id="Background-Image" x="0" y="0" width="${page.width}" height="${page.height}" xlink:href="${backgroundDataUrl}"/>` 
      : `<rect id="Background-Rect" width="100%" height="100%" fill="${page.background || '#ffffff'}"/>`
    }
  </g>
  
  <!-- Layer 2: Editable Content -->
  <g id="Content-Layer" opacity="1">
    ${vectorLayers}
  </g>
</svg>`;
  
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  
  console.info('✅ Hybrid SVG Export:\n' +
    '📦 Background Layer: Image with all effects\n' +
    '✏️ Content Layer: Editable text and shapes\n' +
    '💡 Open in Illustrator - both layers visible!');
  
  return blob;
}

/**
 * Export as PDF (rasterized, high quality)
 * Note: For editable PDF, export as SVG and convert in Illustrator/Inkscape
 */
/**
 * Export stage as editable PDF (SVG-based)
 * Same hybrid approach as SVG export
 */
export async function exportStageToPDF(stage, { nodes, page, fileName = "design.pdf" } = {}) {
  // Generate hybrid SVG first  
  const svgBlob = await exportStageAsSVG(nodes, page, stage);
  const svgText = await svgBlob.text();
  
  // Create PDF with proper dimensions (convert px to mm)
  const mmWidth = page.width * 0.264583; // px to mm
  const mmHeight = page.height * 0.264583;
  
  const pdf = new jsPDF({
    orientation: mmWidth > mmHeight ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [mmWidth, mmHeight]
  });
  
  // Embed SVG in PDF (preserves editability where possible)
  try {
    await pdf.svg(svgText, {
      x: 0,
      y: 0,
      width: mmWidth,
      height: mmHeight
    });
    
    console.log('✅ PDF with embedded SVG created');
  } catch (err) {
    console.warn('SVG embedding failed, using image fallback:', err);
    
    // Fallback: high-quality raster
    const dataUrl = stage.toDataURL({ pixelRatio: 3, mimeType: 'image/png' });
    pdf.addImage(dataUrl, 'PNG', 0, 0, mmWidth, mmHeight);
  }
  
  pdf.save(fileName);
  
  console.info('✅ PDF Export:\n' +
    '📄 Format: SVG-based (editable where supported)\n' +
    '📏 Size: ' + mmWidth.toFixed(0) + 'x' + mmHeight.toFixed(0) + 'mm\n' +
    '💡 Open in Adobe Acrobat for best editing');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function downloadBlob(blob, fileName) {
  // CRITICAL: Ensure proper MIME type based on file extension
  let mimeType = blob.type;
  
  if (fileName.endsWith('.png') && blob.type !== 'image/png') {
    mimeType = 'image/png';
  } else if (fileName.endsWith('.jpg') && blob.type !== 'image/jpeg') {
    mimeType = 'image/jpeg';
  } else if (fileName.endsWith('.svg') && blob.type !== 'image/svg+xml') {
    mimeType = 'image/svg+xml;charset=utf-8';
  } else if (fileName.endsWith('.pdf') && blob.type !== 'application/pdf') {
    mimeType = 'application/pdf';
  }
  
  // Create new blob with correct MIME type if needed
  const finalBlob = (blob.type === mimeType) ? blob : new Blob([blob], { type: mimeType });
  
  // Create object URL
  const url = URL.createObjectURL(finalBlob);
  
  // Create anchor element and trigger download
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = fileName; // CRITICAL: This forces download instead of navigation
  a.setAttribute('download', fileName); // Extra insurance for some browsers
  
  // Add to DOM (required for Firefox)
  document.body.appendChild(a);
  
  // Trigger click
  a.click();
  
  // Clean up after a short delay
  setTimeout(() => {
    if (document.body.contains(a)) {
      document.body.removeChild(a);
    }
    URL.revokeObjectURL(url);
  }, 250); // Increased timeout for reliability
}

