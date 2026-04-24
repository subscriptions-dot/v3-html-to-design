// jsPDF is dynamically imported in exportStageToPDF to reduce bundle size

/**
 * Parse color for gradient stops - keeps RGB value even for transparent colors
 * Returns { color: "#rrggbb", opacity: 0-1 }
 */
function parseColorForGradient(color) {
  if (!color || color === 'transparent') {
    // Transparent: use black with 0 opacity
    return { color: '#000000', opacity: 0 };
  }
  
  if (color === 'none') {
    return { color: '#000000', opacity: 0 };
  }
  
  // Handle rgba(r, g, b, a) format
  const rgbaMatch = color.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/i);
  if (rgbaMatch) {
    const r = parseInt(rgbaMatch[1], 10);
    const g = parseInt(rgbaMatch[2], 10);
    const b = parseInt(rgbaMatch[3], 10);
    const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
    
    const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    return { color: hex, opacity: a };
  }
  
  // Handle hsla format
  const hslaMatch = color.match(/hsla?\s*\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+))?\s*\)/i);
  if (hslaMatch) {
    const h = parseFloat(hslaMatch[1]) / 360;
    const s = parseFloat(hslaMatch[2]) / 100;
    const l = parseFloat(hslaMatch[3]) / 100;
    const a = hslaMatch[4] !== undefined ? parseFloat(hslaMatch[4]) : 1;
    
    // HSL to RGB conversion
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    
    const hex = `#${Math.round(r * 255).toString(16).padStart(2, '0')}${Math.round(g * 255).toString(16).padStart(2, '0')}${Math.round(b * 255).toString(16).padStart(2, '0')}`;
    return { color: hex, opacity: a };
  }
  
  // Already hex or named color - return as-is with full opacity
  return { color: color, opacity: 1 };
}

/**
 * Check if a node has a gradient fill
 */
function hasGradientFill(node) {
  return (node.fillLinearGradientColorStops && node.fillLinearGradientColorStops.length > 0) ||
         (node.fillRadialGradientColorStops && node.fillRadialGradientColorStops.length > 0);
}

/**
 * Generate SVG gradient definition for a node
 * Returns { id: string, definition: string } or null
 */
function generateGradientDef(node, gradientId) {
  // Linear gradient
  if (node.fillLinearGradientColorStops && node.fillLinearGradientColorStops.length > 0) {
    const startPoint = node.fillLinearGradientStartPoint || { x: 0, y: 0 };
    const endPoint = node.fillLinearGradientEndPoint || { x: node.w || 100, y: 0 };
    const colorStops = node.fillLinearGradientColorStops;
    
    // Convert Konva color stops format [pos, color, pos, color, ...] to SVG stops
    const stops = [];
    for (let i = 0; i < colorStops.length; i += 2) {
      const position = colorStops[i];
      const color = colorStops[i + 1];
      const parsed = parseColorForGradient(color);
      stops.push(`<stop offset="${Math.round(position * 100)}%" stop-color="${parsed.color}" stop-opacity="${parsed.opacity}"/>`);
    }
    
    // Use gradientUnits="userSpaceOnUse" for absolute coordinates
    return {
      id: gradientId,
      definition: `<linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="${startPoint.x}" y1="${startPoint.y}" x2="${endPoint.x}" y2="${endPoint.y}">
      ${stops.join('\n      ')}
    </linearGradient>`
    };
  }
  
  // Radial gradient
  if (node.fillRadialGradientColorStops && node.fillRadialGradientColorStops.length > 0) {
    const startPoint = node.fillRadialGradientStartPoint || { x: (node.w || 100) / 2, y: (node.h || 100) / 2 };
    const endPoint = node.fillRadialGradientEndPoint || { x: (node.w || 100) / 2, y: (node.h || 100) / 2 };
    const startRadius = node.fillRadialGradientStartRadius || 0;
    const endRadius = node.fillRadialGradientEndRadius || Math.max(node.w || 100, node.h || 100) / 2;
    const colorStops = node.fillRadialGradientColorStops;
    
    // Convert Konva color stops format to SVG stops
    const stops = [];
    for (let i = 0; i < colorStops.length; i += 2) {
      const position = colorStops[i];
      const color = colorStops[i + 1];
      const parsed = parseColorForGradient(color);
      stops.push(`<stop offset="${Math.round(position * 100)}%" stop-color="${parsed.color}" stop-opacity="${parsed.opacity}"/>`);
    }
    
    // SVG radial gradient: cx/cy is center, r is outer radius, fx/fy is focal point
    return {
      id: gradientId,
      definition: `<radialGradient id="${gradientId}" gradientUnits="userSpaceOnUse" cx="${endPoint.x}" cy="${endPoint.y}" r="${endRadius}" fx="${startPoint.x}" fy="${startPoint.y}">
      ${stops.join('\n      ')}
    </radialGradient>`
    };
  }
  
  return null;
}

/**
 * Parse any CSS color (hex, rgb, rgba, named, transparent) to SVG-compatible format
 * Returns { fill: "#rrggbb" or "none", opacity: 0-1 }
 */
function parseColorToSVG(color) {
  if (!color || color === 'transparent' || color === 'none') {
    return { fill: 'none', opacity: 1 };
  }
  
  // Handle rgba(r, g, b, a) format
  const rgbaMatch = color.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/i);
  if (rgbaMatch) {
    const r = parseInt(rgbaMatch[1], 10);
    const g = parseInt(rgbaMatch[2], 10);
    const b = parseInt(rgbaMatch[3], 10);
    const a = rgbaMatch[4] !== undefined ? parseFloat(rgbaMatch[4]) : 1;
    
    // If alpha is 0, treat as transparent
    if (a === 0) {
      return { fill: 'none', opacity: 1 };
    }
    
    const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    return { fill: hex, opacity: a };
  }
  
  // Handle hsla format
  const hslaMatch = color.match(/hsla?\s*\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*([\d.]+))?\s*\)/i);
  if (hslaMatch) {
    const h = parseFloat(hslaMatch[1]) / 360;
    const s = parseFloat(hslaMatch[2]) / 100;
    const l = parseFloat(hslaMatch[3]) / 100;
    const a = hslaMatch[4] !== undefined ? parseFloat(hslaMatch[4]) : 1;
    
    if (a === 0) {
      return { fill: 'none', opacity: 1 };
    }
    
    // HSL to RGB conversion
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    
    const hex = `#${Math.round(r * 255).toString(16).padStart(2, '0')}${Math.round(g * 255).toString(16).padStart(2, '0')}${Math.round(b * 255).toString(16).padStart(2, '0')}`;
    return { fill: hex, opacity: a };
  }
  
  // Already hex or named color - return as-is
  return { fill: color, opacity: 1 };
}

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
 * Build SVG transform attribute matching Konva's exact transform order:
 * translate(x,y) → rotate(deg) → skew → scale → translate(-offsetX, -offsetY)
 * 
 * Konva rotates around (0,0) in local space by default. The offset property
 * moves the origin point for rotation/scale. This function replicates that
 * exact behavior for SVG export.
 */
function buildTransform(node) {
  const transforms = [];
  const x = node.x || 0;
  const y = node.y || 0;
  const rotation = node.rotation || 0;
  const scaleX = node.scaleX ?? 1;
  const scaleY = node.scaleY ?? 1;
  const offsetX = node.offsetX || 0;
  const offsetY = node.offsetY || 0;
  const skewX = node.skewX || 0;
  const skewY = node.skewY || 0;
  
  // Check if we need any transform at all
  const hasTransform = x !== 0 || y !== 0 || rotation !== 0 || 
                       scaleX !== 1 || scaleY !== 1 || 
                       offsetX !== 0 || offsetY !== 0 ||
                       skewX !== 0 || skewY !== 0;
  
  if (!hasTransform) return '';
  
  // Konva transform order: translate → rotate → skew → scale → translate(-offset)
  
  // Step 1: Translate to position
  if (x !== 0 || y !== 0) {
    transforms.push(`translate(${x}, ${y})`);
  }
  
  // Step 2: Rotate around origin (0,0 in local space)
  // Konva always rotates around the offset point, which is at local (0,0)
  if (rotation !== 0) {
    transforms.push(`rotate(${rotation})`);
  }
  
  // Step 3: Apply skew if present
  if (skewX !== 0) {
    transforms.push(`skewX(${skewX})`);
  }
  if (skewY !== 0) {
    transforms.push(`skewY(${skewY})`);
  }
  
  // Step 4: Apply scale
  if (scaleX !== 1 || scaleY !== 1) {
    transforms.push(`scale(${scaleX}, ${scaleY})`);
  }
  
  // Step 5: Apply offset (moves content relative to the transform origin)
  if (offsetX !== 0 || offsetY !== 0) {
    transforms.push(`translate(${-offsetX}, ${-offsetY})`);
  }
  
  return transforms.length > 0 ? `transform="${transforms.join(' ')}"` : '';
}

/**
 * Convert a single node to SVG element - Illustrator compatible
 * @param {Object} node - The node to convert
 * @param {Array} nodes - All nodes (for group children lookup)
 * @param {Set} usedFonts - Track used fonts
 * @param {Object} gradientDefs - Object to collect gradient definitions { id: definition }
 */
function nodeToSVG(node, nodes, usedFonts = new Set(), gradientDefs = {}) {
  if (!node.visible && node.visible !== undefined) return '';
  
  const opacity = node.opacity ?? 1;
  const x = node.x || 0;
  const y = node.y || 0;
  
  // Generate unique ID for Illustrator layer naming
  const layerId = `layer-${node.id || Math.random().toString(36).slice(2)}`;
  const layerName = (node.name || node.type || 'unnamed').replace(/[<>&"']/g, '');
  
  // Build transform using shared helper
  const transform = buildTransform(node);
  
  // Check for gradient fill and generate definition if needed
  let fillValue = 'none';
  let fillOpacity = 1;
  
  if (hasGradientFill(node)) {
    const gradientId = `gradient-${node.id || Math.random().toString(36).slice(2)}`;
    const gradientDef = generateGradientDef(node, gradientId);
    if (gradientDef) {
      gradientDefs[gradientDef.id] = gradientDef.definition;
      fillValue = `url(#${gradientId})`;
    }
  } else {
    const parsed = parseColorToSVG(node.fill);
    fillValue = parsed.fill;
    fillOpacity = parsed.opacity;
  }
  
  if (node.type === 'rect') {
    const { fill: stroke } = parseColorToSVG(node.stroke);
    const strokeWidth = node.strokeWidth || 0;
    const radius = node.radius || 0;
    const finalOpacity = opacity * fillOpacity;
    
    // For rects, use 0,0 position since transform handles translation
    return `<rect id="${layerId}" data-name="${layerName}" x="0" y="0" width="${node.w}" height="${node.h}" 
            fill="${fillValue}" stroke="${stroke}" stroke-width="${strokeWidth}" 
            rx="${radius}" ry="${radius}" opacity="${finalOpacity}" 
            ${transform}/>`;
  }
  
  if (node.type === 'circle') {
    const finalOpacity = opacity * fillOpacity;
    
    // Circle positioned at origin, transform handles translation
    return `<circle id="${layerId}" data-name="${layerName}" cx="0" cy="0" r="${node.radius}" 
            fill="${fillValue}" opacity="${finalOpacity}"
            ${transform}/>`;
  }
  
  if (node.type === 'text') {
    const { fill, opacity: fillOpacity } = parseColorToSVG(node.fill || '#000000');
    const textOpacity = opacity * fillOpacity;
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
    
    // Use shared buildTransform to handle position, rotation, scale, and offset
    const textTransform = buildTransform(node);
    
    return `<text id="${layerId}" data-name="${layerName}" 
            font-family="${fontFamily}" font-size="${fontSize}" font-weight="${fontWeight}" font-style="${fontStyle}"
            fill="${fill}" opacity="${textOpacity}" text-anchor="${textAnchor}"
            ${textTransform}>${tspans}</text>`;
  }
  
  if (node.type === 'polygon') {
    const { fill: stroke } = parseColorToSVG(node.stroke);
    const strokeWidth = node.strokeWidth || 0;
    const sides = node.sides || 6;
    const radius = node.radius || 50;
    const finalOpacity = opacity * fillOpacity;
    
    // Generate polygon points centered at origin
    const points = [];
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
      points.push(`${radius * Math.cos(angle)},${radius * Math.sin(angle)}`);
    }
    
    return `<polygon id="${layerId}" data-name="${layerName}" points="${points.join(' ')}" 
            fill="${fillValue}" stroke="${stroke}" stroke-width="${strokeWidth}" opacity="${finalOpacity}"
            ${transform}/>`;
  }
  
  if (node.type === 'star') {
    const { fill: stroke } = parseColorToSVG(node.stroke);
    const strokeWidth = node.strokeWidth || 0;
    const numPoints = node.numPoints || 5;
    const outerRadius = node.outerRadius || 50;
    const innerRadius = node.innerRadius || 25;
    const finalOpacity = opacity * fillOpacity;
    
    // Generate star points centered at origin
    const points = [];
    for (let i = 0; i < numPoints * 2; i++) {
      const r = i % 2 === 0 ? outerRadius : innerRadius;
      const angle = (Math.PI * i) / numPoints - Math.PI / 2;
      points.push(`${r * Math.cos(angle)},${r * Math.sin(angle)}`);
    }
    
    return `<polygon id="${layerId}" data-name="${layerName}" points="${points.join(' ')}" 
            fill="${fillValue}" stroke="${stroke}" stroke-width="${strokeWidth}" opacity="${finalOpacity}"
            ${transform}/>`;
  }
  
  if (node.type === 'line' || node.type === 'arrow') {
    const { fill: stroke } = parseColorToSVG(node.stroke || '#000000');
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
  
  if (node.type === 'icon' && (node.svgContent || node.svgFull)) {
    // Export icon using the full preserved SVG markup if available
    // This keeps all root attributes (fill, stroke, defs, clipPath) intact
    const { fill } = parseColorToSVG(node.fill || '#ffffff');
    
    // Parse viewBox to get original dimensions
    const viewBox = node.viewBox || '0 0 24 24';
    const vbParts = viewBox.split(/\s+/).map(Number);
    const vbWidth = vbParts[2] || 24;
    const vbHeight = vbParts[3] || 24;
    
    // Scale factor to match the node's actual size
    const scaleX = (node.w || 24) / vbWidth;
    const scaleY = (node.h || 24) / vbHeight;
    
    // If we have the full SVG, extract and use it with proper attributes
    if (node.svgFull) {
      // Parse out the inner content from svgFull (remove outer <svg> wrapper)
      // and preserve all original attributes like fill="none", stroke settings, etc.
      const svgMatch = node.svgFull.match(/<svg[^>]*>([\s\S]*)<\/svg>/i);
      const innerContent = svgMatch ? svgMatch[1] : node.svgContent || '';
      
      // Only replace 'currentColor' with the specified fill
      const recoloredContent = innerContent
        .replace(/fill="currentColor"/g, `fill="${fill}"`)
        .replace(/stroke="currentColor"/g, `stroke="${fill}"`);
      
      return `<g id="${layerId}" data-name="${layerName}" ${transform} opacity="${opacity}">
        <g transform="scale(${scaleX}, ${scaleY})">
          ${recoloredContent}
        </g>
      </g>`;
    }
    
    // Fallback: use svgContent directly
    const content = node.svgContent || '';
    const recoloredContent = content
      .replace(/fill="currentColor"/g, `fill="${fill}"`)
      .replace(/stroke="currentColor"/g, `stroke="${fill}"`);
    
    return `<g id="${layerId}" data-name="${layerName}" ${transform} opacity="${opacity}">
      <g transform="scale(${scaleX}, ${scaleY})">
        ${recoloredContent}
      </g>
    </g>`;
  }
  
  if (node.type === 'path' && node.pathData) {
    const { fill, opacity: fillOpacity } = parseColorToSVG(node.fill || 'none');
    const { fill: stroke } = parseColorToSVG(node.stroke || '#000000');
    const strokeWidth = node.strokeWidth || 1;
    const finalOpacity = opacity * fillOpacity;
    
    return `<path id="${layerId}" data-name="${layerName}" d="${node.pathData}" 
            fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"
            opacity="${finalOpacity}" ${transform}/>`;
  }
  
  if (node.type === 'group') {
    const children = nodes.filter(n => n.parentId === node.id);
    // For groups, transform handles parent position, children use relative coords
    const childrenSVG = children.map(child => {
      return nodeToSVG(child, nodes, usedFonts, gradientDefs);
    }).join('\n    ');
    
    return `<g id="${layerId}" data-name="${layerName}" ${transform} opacity="${opacity}">
    ${childrenSVG}
  </g>`;
  }
  
  // Unknown type - try to render as rect if dimensions available
  if (node.w && node.h) {
    const { fill, opacity: fillOpacity } = parseColorToSVG(node.fill || '#cccccc');
    const finalOpacity = opacity * fillOpacity;
    return `<rect id="${layerId}" data-name="${layerName}" x="0" y="0" width="${node.w}" height="${node.h}" 
            fill="${fill}" opacity="${finalOpacity}" ${transform}/>`;
  }
  
  return '';
}

/**
 * Build complete SVG from nodes
 */
export function buildSVGFromNodes(nodes, page) {
  // Track used fonts and gradient definitions
  const usedFonts = new Set();
  const gradientDefs = {};
  
  // Filter top-level nodes (no parent)
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible);
  
  // Convert each node to SVG
  const elements = topLevelNodes.map(node => nodeToSVG(node, nodes, usedFonts, gradientDefs)).join('\n');
  
  // Build gradient definitions
  const gradientDefsStr = Object.values(gradientDefs).join('\n    ');
  
  // Build complete SVG document
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" 
     xmlns:xlink="http://www.w3.org/1999/xlink"
     width="${page.width}" 
     height="${page.height}" 
     viewBox="0 0 ${page.width} ${page.height}">
  <defs>
    ${gradientDefsStr}
  </defs>
  <rect width="100%" height="100%" fill="${page.background || '#ffffff'}"/>
  ${elements}
</svg>`;
  
  return svg;
}

/**
 * Export as Adobe Illustrator-compatible SVG
 * ------------------------------------------
 * True binary .ai files CANNOT be created in a browser (proprietary Adobe format).
 * However, Illustrator natively opens SVG files with its own xmlns namespace
 * and preserves layers, paths, text, and gradients as fully editable objects.
 *
 * The exported file will have a .svg extension but will open perfectly in
 * Illustrator, Affinity Designer, Inkscape, and Figma.
 */
export async function exportStageAsIllustrator(nodes, page) {
  if (!nodes || !page) throw new Error("Nodes and page data required");

  const W = page.width  || 800;
  const H = page.height || 600;

  const usedFonts   = new Set();
  const gradientDefs = {};

  // Build layers — use Illustrator-style <g> groups with id/label
  const topLevel = nodes.filter(n => !n.parentId && n.visible !== false);

  const layerElements = topLevel.map((node, idx) => {
    const svgEl = nodeToSVG(node, nodes, usedFonts, gradientDefs);
    const label = node.name || node.type || `Layer ${idx + 1}`;
    return `  <g id="layer-${node.id || idx}" inkscape:label="${label}" inkscape:groupmode="layer">\n    ${svgEl}\n  </g>`;
  }).join('\n');

  const gradientDefsStr = Object.values(gradientDefs).join('\n    ');

  // Google Fonts @import for any web fonts used
  const fontImports = usedFonts.size > 0
    ? `<style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=${[...usedFonts].map(f => f.replace(/ /g, '+')).join('&family=')}');
  </style>`
    : '';

  const now       = new Date().toISOString();
  const docWidth  = (W / 96 * 25.4).toFixed(3);   // px → mm
  const docHeight = (H / 96 * 25.4).toFixed(3);

  const svg = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Exported by Web Design Editor — open in Adobe Illustrator, Affinity, Inkscape or Figma -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg
  version="1.1"
  xmlns="http://www.w3.org/2000/svg"
  xmlns:xlink="http://www.w3.org/1999/xlink"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:cc="http://creativecommons.org/ns#"
  xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
  xmlns:svg="http://www.w3.org/2000/svg"
  xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
  xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.0.dtd"
  width="${W}px"
  height="${H}px"
  viewBox="0 0 ${W} ${H}"
  id="svg-root">

  <!-- Metadata (Illustrator / Inkscape) -->
  <metadata>
    <rdf:RDF>
      <cc:Work rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type rdf:resource="http://purl.org/dc/dcmitype/StillImage"/>
        <dc:title>Design Export</dc:title>
        <dc:date>${now}</dc:date>
        <dc:description>Exported from Web Design Editor</dc:description>
      </cc:Work>
    </rdf:RDF>
  </metadata>

  <!-- Inkscape / Illustrator document settings -->
  <sodipodi:namedview
    id="namedview-1"
    pagecolor="${page.background || '#ffffff'}"
    bordercolor="#666666"
    borderopacity="1.0"
    inkscape:document-units="px"
    showgrid="false"
    units="px"
    inkscape:current-layer="svg-root">
    <inkscape:grid type="xygrid" id="grid1"/>
  </sodipodi:namedview>

  <defs>
    <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
      <polygon points="0 0, 10 3.5, 0 7" fill="currentColor"/>
    </marker>
    ${gradientDefsStr}
  </defs>

  ${fontImports}

  <!-- Artboard / Background -->
  <g id="artboard-background" inkscape:label="Background" inkscape:groupmode="layer">
    <rect id="artboard" x="0" y="0" width="${W}" height="${H}"
          fill="${page.background || '#ffffff'}" stroke="none"/>
  </g>

  <!-- Design Layers -->
${layerElements}

</svg>`;

  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

/**
 * Export stage as SVG (Adobe Illustrator optimized)\n * - Fully editable vector content with proper layer structure
 * - Compatible with Illustrator, Inkscape, Figma
 */
export async function exportStageAsSVG(nodes, page, stage) {
  if (!nodes || !page) throw new Error("Nodes and page data required");
  
  // Track used fonts and gradient definitions for Illustrator
  const usedFonts = new Set();
  const gradientDefs = {};
  
  // Build editable vector layers
  const topLevelNodes = nodes.filter(n => !n.parentId && n.visible !== false);
  const vectorLayers = topLevelNodes.map(node => nodeToSVG(node, nodes, usedFonts, gradientDefs)).join('\n    ');
  
  // Build gradient definitions
  const gradientDefsStr = Object.values(gradientDefs).join('\n    ');
  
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
    ${gradientDefsStr}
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
  
  const { jsPDF } = await import('jspdf');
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
  } catch (err) {
    // Fallback: high-quality raster
    const dataUrl = stage.toDataURL({ pixelRatio: 3, mimeType: 'image/png' });
    pdf.addImage(dataUrl, 'PNG', 0, 0, mmWidth, mmHeight);
  }
  
  pdf.save(fileName);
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

