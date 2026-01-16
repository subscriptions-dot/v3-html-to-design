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
 * Convert a single node to SVG element - Illustrator compatible
 */
function nodeToSVG(node, nodes) {
  if (!node.visible) return '';
  
  const opacity = node.opacity ?? 1;
  const rotation = node.rotation || 0;
  const x = node.x || 0;
  const y = node.y || 0;
  
  // Generate unique ID for Illustrator layer naming
  const layerId = `layer-${node.id || Math.random().toString(36).slice(2)}`;
  const layerName = (node.name || node.type || 'unnamed').replace(/[<>&"']/g, '');
  
  // Build transform string properly for Illustrator compatibility
  let transform = '';
  if (rotation) {
    const cx = x + (node.w || node.radius || 0) / 2;
    const cy = y + (node.h || node.radius || 0) / 2;
    transform = `rotate(${rotation}, ${cx}, ${cy})`;
  }
  
  if (node.type === 'rect') {
    const fill = node.fill || '#000000';
    const stroke = node.stroke || 'none';
    const strokeWidth = node.strokeWidth || 0;
    const radius = node.radius || 0;
    
    return `<rect id="${layerId}" data-name="${layerName}" x="${x}" y="${y}" width="${node.w}" height="${node.h}" 
            fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" 
            rx="${radius}" ry="${radius}" opacity="${opacity}" 
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'circle') {
    const fill = node.fill || '#000000';
    
    return `<circle id="${layerId}" data-name="${layerName}" cx="${x}" cy="${y}" r="${node.radius}" 
            fill="${fill}" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'text') {
    const fill = node.fill || '#000000';
    const fontSize = node.fontSize || 16;
    const fontFamily = node.fontFamily || 'Arial, sans-serif';
    const fontWeight = node.fontStyle?.includes('bold') ? 'bold' : 'normal';
    const fontStyle = node.fontStyle?.includes('italic') ? 'italic' : 'normal';
    const text = (node.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lines = text.split('\n');
    
    // Multi-line text support for Illustrator
    const tspans = lines.map((line, i) => 
      `<tspan x="${x}" dy="${i === 0 ? 0 : fontSize * 1.2}">${line}</tspan>`
    ).join('');
    
    return `<text id="${layerId}" data-name="${layerName}" x="${x}" y="${y + fontSize}" 
            font-family="${fontFamily}" font-size="${fontSize}px" font-weight="${fontWeight}" font-style="${fontStyle}"
            fill="${fill}" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}>${tspans}</text>`;
  }
  
  if (node.type === 'polygon') {
    const fill = node.fill || '#000000';
    const sides = node.sides || 6;
    const radius = node.radius || 50;
    
    // Generate polygon points
    const points = [];
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
      points.push(`${x + radius * Math.cos(angle)},${y + radius * Math.sin(angle)}`);
    }
    
    return `<polygon id="${layerId}" data-name="${layerName}" points="${points.join(' ')}" 
            fill="${fill}" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'star') {
    const fill = node.fill || '#000000';
    const numPoints = node.numPoints || 5;
    const outerRadius = node.outerRadius || 50;
    const innerRadius = node.innerRadius || 25;
    
    // Generate star points
    const points = [];
    for (let i = 0; i < numPoints * 2; i++) {
      const radius = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (Math.PI * i) / numPoints - Math.PI / 2;
      points.push(`${x + radius * Math.cos(angle)},${y + radius * Math.sin(angle)}`);
    }
    
    return `<polygon id="${layerId}" data-name="${layerName}" points="${points.join(' ')}" 
            fill="${fill}" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'line' || node.type === 'arrow') {
    const stroke = node.stroke || '#000000';
    const strokeWidth = node.strokeWidth || 2;
    const pts = node.points || [0, 0, 100, 100];
    const pathData = `M ${pts[0]} ${pts[1]} L ${pts[2]} ${pts[3]}`;
    
    let markerEnd = '';
    if (node.type === 'arrow') {
      markerEnd = 'marker-end="url(#arrowhead)"';
    }
    
    return `<path id="${layerId}" data-name="${layerName}" d="${pathData}" 
            stroke="${stroke}" stroke-width="${strokeWidth}" fill="none"
            opacity="${opacity}" ${markerEnd}
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'image' && node.src) {
    return `<image id="${layerId}" data-name="${layerName}" x="${x}" y="${y}" width="${node.w}" height="${node.h}" 
            href="${node.src}" preserveAspectRatio="none" opacity="${opacity}"
            ${transform ? `transform="${transform}"` : ''}/>`;
  }
  
  if (node.type === 'group') {
    const children = nodes.filter(n => n.parentId === node.id);
    // For groups, render children with their relative positions (already stored relative to group)
    const childrenSVG = children.map(child => {
      // Clone child with absolute coordinates for rendering
      const absoluteChild = {
        ...child,
        x: (child.x || 0) + x,
        y: (child.y || 0) + y
      };
      return nodeToSVG(absoluteChild, nodes);
    }).join('\n    ');
    
    return `<g id="${layerId}" data-name="${layerName}" ${rotation ? `transform="rotate(${rotation}, ${x}, ${y})"` : ''} opacity="${opacity}">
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
 * Export stage as SVG (Adobe Illustrator optimized)
 * - Fully editable vector content with proper layer structure
 * - Compatible with Illustrator, Inkscape, Figma
 */
export async function exportStageAsSVG(nodes, page, stage) {
  if (!nodes || !page) throw new Error("Nodes and page data required");
  
  // Build editable vector layers
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible !== false);
  const vectorLayers = topLevelNodes.map(node => nodeToSVG(node, nodes)).join('\n    ');
  
  // Build clean SVG structure optimized for Illustrator
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg version="1.1" 
     xmlns="http://www.w3.org/2000/svg" 
     xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${page.width}" 
     height="${page.height}" 
     viewBox="0 0 ${page.width} ${page.height}"
     xml:space="preserve">
  
  <!-- Arrow marker definition -->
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

