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
 * Build transform attribute for a node based on its type and properties
 */
function buildTransform(node) {
  const transforms = [];
  const x = node.x || 0;
  const y = node.y || 0;
  const rotation = node.rotation || 0;
  
  // Translate to position
  if (x !== 0 || y !== 0) {
    transforms.push(`translate(${x}, ${y})`);
  }
  
  // Rotate around appropriate center based on node type
  if (rotation) {
    let cx = 0, cy = 0;
    
    if (node.type === 'rect' || node.type === 'image' || node.type === 'group') {
      // Rectangles/images rotate around their center
      cx = (node.w || 0) / 2;
      cy = (node.h || 0) / 2;
    }
    // For circle, polygon, star - they're centered at origin, so rotate around 0,0
    // Text rotates around its anchor point (0,0 in local coords)
    
    transforms.push(`rotate(${rotation}, ${cx}, ${cy})`);
  }
  
  return transforms.length > 0 ? `transform="${transforms.join(' ')}"` : '';
}

/**
 * Convert a single node to SVG element - Illustrator compatible
 */
function nodeToSVG(node, nodes, usedFonts = new Set()) {
  if (!node.visible && node.visible !== undefined) return '';
  
  const opacity = node.opacity ?? 1;
  const x = node.x || 0;
  const y = node.y || 0;
  
  // Generate unique ID for Illustrator layer naming
  const layerId = `layer-${node.id || Math.random().toString(36).slice(2)}`;
  const layerName = (node.name || node.type || 'unnamed').replace(/[<>&"']/g, '');
  
  // Build transform using shared helper
  const transform = buildTransform(node);
  
  if (node.type === 'rect') {
    const fill = node.fill || '#000000';
    const stroke = node.stroke || 'none';
    const strokeWidth = node.strokeWidth || 0;
    const radius = node.radius || 0;
    
    // For rects, use 0,0 position since transform handles translation
    return `<rect id="${layerId}" data-name="${layerName}" x="0" y="0" width="${node.w}" height="${node.h}" 
            fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" 
            rx="${radius}" ry="${radius}" opacity="${opacity}" 
            ${transform}/>`;
  }
  
  if (node.type === 'circle') {
    const fill = node.fill || '#000000';
    
    // Circle positioned at origin, transform handles translation
    return `<circle id="${layerId}" data-name="${layerName}" cx="0" cy="0" r="${node.radius}" 
            fill="${fill}" opacity="${opacity}"
            ${transform}/>`;
  }
  
  if (node.type === 'text') {
    const fill = node.fill || '#000000';
    const fontSize = node.fontSize || 16;
    // Use a clean font family name for Illustrator
    let fontFamily = node.fontFamily || 'Arial';
    // Remove fallbacks for cleaner Illustrator import
    fontFamily = fontFamily.split(',')[0].trim().replace(/['"]/g, '');
    
    // Track font for potential embedding
    if (usedFonts) usedFonts.add(fontFamily);
    
    const fontWeight = node.fontStyle?.includes('bold') ? 'bold' : (node.fontWeight || 'normal');
    const fontStyle = node.fontStyle?.includes('italic') ? 'italic' : 'normal';
    const text = (node.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lines = text.split('\n');
    // Use Konva's lineHeight multiplier (default 1.2 as ratio of fontSize)
    const lineHeightMultiplier = node.lineHeight && node.lineHeight > 0 ? node.lineHeight : 1.2;
    const lineHeightPx = fontSize * lineHeightMultiplier;
    const align = node.align || 'left';
    const rotation = node.rotation || 0;
    
    // Text anchor for alignment
    const textAnchor = align === 'center' ? 'middle' : (align === 'right' ? 'end' : 'start');
    
    // Multi-line text with explicit y positions for Illustrator compatibility
    // Illustrator ignores dominant-baseline, so we calculate absolute positions
    // Baseline offset: roughly 0.8 * fontSize approximates where text baseline sits from top
    const baselineOffset = fontSize * 0.8;
    const tspans = lines.map((line, i) => {
      const lineY = baselineOffset + (i * lineHeightPx);
      return `<tspan x="0" y="${lineY}">${line || ' '}</tspan>`;
    }).join('');
    
    // Build transform for position and rotation
    const transforms = [];
    if (x !== 0 || y !== 0) {
      transforms.push(`translate(${x}, ${y})`);
    }
    if (rotation) {
      // Rotate around text origin
      transforms.push(`rotate(${rotation})`);
    }
    const textTransform = transforms.length > 0 ? `transform="${transforms.join(' ')}"` : '';
    
    return `<text id="${layerId}" data-name="${layerName}" 
            font-family="${fontFamily}" font-size="${fontSize}" font-weight="${fontWeight}" font-style="${fontStyle}"
            fill="${fill}" opacity="${opacity}" text-anchor="${textAnchor}"
            ${textTransform}>${tspans}</text>`;
  }
  
  if (node.type === 'polygon') {
    const fill = node.fill || '#000000';
    const stroke = node.stroke || 'none';
    const strokeWidth = node.strokeWidth || 0;
    const sides = node.sides || 6;
    const radius = node.radius || 50;
    
    // Generate polygon points centered at origin
    const points = [];
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
      points.push(`${radius * Math.cos(angle)},${radius * Math.sin(angle)}`);
    }
    
    return `<polygon id="${layerId}" data-name="${layerName}" points="${points.join(' ')}" 
            fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" opacity="${opacity}"
            ${transform}/>`;
  }
  
  if (node.type === 'star') {
    const fill = node.fill || '#000000';
    const stroke = node.stroke || 'none';
    const strokeWidth = node.strokeWidth || 0;
    const numPoints = node.numPoints || 5;
    const outerRadius = node.outerRadius || 50;
    const innerRadius = node.innerRadius || 25;
    
    // Generate star points centered at origin
    const points = [];
    for (let i = 0; i < numPoints * 2; i++) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (Math.PI * i) / numPoints - Math.PI / 2;
      points.push(`${r * Math.cos(angle)},${r * Math.sin(angle)}`);
    }
    
    return `<polygon id="${layerId}" data-name="${layerName}" points="${points.join(' ')}" 
            fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" opacity="${opacity}"
            ${transform}/>`;
  }
  
  if (node.type === 'line' || node.type === 'arrow') {
    const stroke = node.stroke || '#000000';
    const strokeWidth = node.strokeWidth || 2;
    const pts = node.points || [0, 0, 100, 100];
    // Path data relative to node position, transform handles translation
    const pathData = `M ${pts[0]} ${pts[1]} L ${pts[2]} ${pts[3]}`;
    
    let markerEnd = '';
    if (node.type === 'arrow') {
      markerEnd = 'marker-end="url(#arrowhead)"';
    }
    
    return `<path id="${layerId}" data-name="${layerName}" d="${pathData}" 
            stroke="${stroke}" stroke-width="${strokeWidth}" fill="none"
            opacity="${opacity}" ${markerEnd}
            ${transform}/>`;
  }
  
  if (node.type === 'image' && node.src) {
    // Use xlink:href for Illustrator compatibility
    return `<image id="${layerId}" data-name="${layerName}" x="0" y="0" width="${node.w}" height="${node.h}" 
            xlink:href="${node.src}" preserveAspectRatio="none" opacity="${opacity}"
            ${transform}/>`;
  }
  
  if (node.type === 'path' && node.pathData) {
    const fill = node.fill || 'none';
    const stroke = node.stroke || '#000000';
    const strokeWidth = node.strokeWidth || 1;
    
    return `<path id="${layerId}" data-name="${layerName}" d="${node.pathData}" 
            fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"
            opacity="${opacity}" ${transform}/>`;
  }
  
  if (node.type === 'group') {
    const children = nodes.filter(n => n.parentId === node.id);
    // For groups, transform handles parent position, children use relative coords
    const childrenSVG = children.map(child => {
      return nodeToSVG(child, nodes, usedFonts);
    }).join('\n    ');
    
    return `<g id="${layerId}" data-name="${layerName}" ${transform} opacity="${opacity}">
    ${childrenSVG}
  </g>`;
  }
  
  // Unknown type - try to render as rect if dimensions available
  if (node.w && node.h) {
    const fill = node.fill || '#cccccc';
    return `<rect id="${layerId}" data-name="${layerName}" x="0" y="0" width="${node.w}" height="${node.h}" 
            fill="${fill}" opacity="${opacity}" ${transform}/>`;
  }
  
  return '';
}

/**
 * Build complete SVG from nodes
 */
export function buildSVGFromNodes(nodes, page) {
  // Track used fonts
  const usedFonts = new Set();
  
  // Filter top-level nodes (no parent)
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible);
  
  // Convert each node to SVG
  const elements = topLevelNodes.map(node => nodeToSVG(node, nodes, usedFonts)).join('\n');
  
  // Build complete SVG document
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" 
     xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${page.width}" 
     height="${page.height}" 
     viewBox="0 0 ${page.width} ${page.height}">
  <rect width="100%" height="100%" fill="${page.background || '#ffffff'}"/>
  ${elements}
</svg>`;
  
  return svg;
}

/**
 * Export stage as SVG (Adobe Illustrator optimized)
 * - Fully editable vector content with proper layer structure
 * - Compatible with Illustrator, Inkscape, Figma
 */
export async function exportStageAsSVG(nodes, page, stage) {
  if (!nodes || !page) throw new Error("Nodes and page data required");
  
  // Track used fonts for Illustrator
  const usedFonts = new Set();
  
  // Build editable vector layers
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible !== false);
  const vectorLayers = topLevelNodes.map(node => nodeToSVG(node, nodes, usedFonts)).join('\n    ');
  
  // Build clean SVG structure optimized for Illustrator
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg version="1.1" 
     xmlns="http://www.w3.org/2000/svg" 
     xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${page.width}" 
     height="${page.height}" 
     viewBox="0 0 ${page.width} ${page.height}">
  
  <defs>
    <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
      <polygon points="0 0, 10 3.5, 0 7" fill="currentColor"/>
    </marker>
  </defs>
  
  <!-- Background Layer -->
  <g id="Background">
    <rect id="bg-rect" x="0" y="0" width="${page.width}" height="${page.height}" fill="${page.background || '#ffffff'}"/>
  </g>
  
  <!-- Content Layer - All Editable Elements -->
  <g id="Content">
    ${vectorLayers}
  </g>
</svg>`;
  
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  
  console.info('SVG Export complete - Open in Illustrator/Inkscape for editing');
  console.info('Fonts used:', Array.from(usedFonts).join(', '));
  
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

