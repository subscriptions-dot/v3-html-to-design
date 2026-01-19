import { nanoid } from "nanoid";
import { toPng } from "html-to-image";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "META", "LINK", "HEAD", "TITLE", "NOSCRIPT"]);

/**
 * Helper: Parse Color to Hex/RGBA
 * Returns explicit hex for opaque colors, or rgba string for transparent ones.
 * Returns "transparent" for fully transparent colors.
 */
function parseColor(color) {
  if (!color || color === "transparent" || color === "rgba(0, 0, 0, 0)" || color === "rgba(0,0,0,0)") return "transparent";
  if (color.startsWith("#")) return color;

  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d*\.?\d+))?\)/);
  if (!m) return "#000000";

  const r = parseInt(m[1], 10);
  const g = parseInt(m[2], 10);
  const b = parseInt(m[3], 10);
  const a = m[4] !== undefined ? parseFloat(m[4]) : 1;

  if (a === 0) return "transparent";
  if (a < 1) return `rgba(${r}, ${g}, ${b}, ${a})`;

  const toHex = (n) => {
    const hex = n.toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * 0a. Helper: Fetch Icon SVG from Iconify API (no auth needed)
 */
async function fetchIconSVG(iconClass) {
  // Extract icon name: "ri-lightbulb-flash-line" → "lightbulb-flash-line"
  const match = iconClass.match(/ri-([\w-]+)/);
  if (!match) return null;
  
  const iconName = match[1];
  try {
    const response = await fetch(`https://api.iconify.design/ri/${iconName}.svg`, {
      method: 'GET',
      cache: 'force-cache' // Cache for performance
    });
    if (response.ok) {
      const svgText = await response.text();
      console.log(`  ✅ Fetched icon: ${iconName}`);
      return svgText;
    }
  } catch (err) {
    console.warn(`  ⚠️ Failed to fetch icon: ${iconName}`, err.message);
  }
  return null;
}

/**
 * 0b. Helper: Replace Icon Fonts with SVG in DOM
 */
async function convertIconsToSVG(doc, win) {
  const iconElements = doc.querySelectorAll('[class*="ri-"]');
  console.log(`🔍 Found ${iconElements.length} icon elements`);
  
  let converted = 0;
  for (const iconEl of iconElements) {
    const iconClass = Array.from(iconEl.classList).find(c => c.startsWith('ri-'));
    if (!iconClass) continue;
    
    const svgText = await fetchIconSVG(iconClass);
    if (svgText) {
      // Create temporary container to parse SVG
      const temp = doc.createElement('div');
      temp.innerHTML = svgText;
      const svg = temp.querySelector('svg');
      
      if (svg) {
        // Copy computed styles to SVG (use iframe window)
        const cs = win.getComputedStyle(iconEl);
        svg.setAttribute('width', cs.fontSize);
        svg.setAttribute('height', cs.fontSize);
        
        // Get actual color value (not 'currentColor')
        const fillColor = cs.color && cs.color !== 'currentColor' ? cs.color : '#ffffff';
        
        // ONLY replace 'currentColor' fills - preserve any explicit colors in the SVG
        // This keeps multi-color and outlined icons intact
        const paths = svg.querySelectorAll('path, circle, rect, polygon, line');
        paths.forEach(p => {
          const currentFill = p.getAttribute('fill');
          // Only replace if fill is 'currentColor' or not set
          if (currentFill === 'currentColor' || !currentFill) {
            p.setAttribute('fill', parseColor(fillColor));
          }
          // Also handle stroke
          const currentStroke = p.getAttribute('stroke');
          if (currentStroke === 'currentColor') {
            p.setAttribute('stroke', parseColor(fillColor));
          }
        });
        
        // Set svg fill style for elements that inherit
        svg.style.fill = parseColor(fillColor);
        
        // Replace icon element with SVG
        iconEl.replaceWith(svg);
        converted++;
      }
    }
  }
  
  console.log(`✅ Converted ${converted}/${iconElements.length} icons to SVG`);
  return converted;
}


/**
 * 0. Helper: Rasterize Element to PNG
 * Now accepts either an element directly or a selector string
 */
async function rasterizeElement(doc, elOrSelector, width, height) {
  const el = typeof elOrSelector === 'string' 
    ? doc.querySelector(elOrSelector) 
    : elOrSelector;
    
  if (!el) {
    console.warn(`Rasterize failed: element not found`);
    return null;
  }

  const name = el.className ? el.className.split(' ')[0] : el.tagName;
  
  try {
     console.log(`📸 Rasterizing: ${name}...`);
     const pngPromise = toPng(el, {
        width, height,
        pixelRatio: 2, // Higher quality for blur effects
        style: { transform: 'none' },
        cacheBust: true,
        backgroundColor: null, // Preserve transparency
        // Don't skip fonts - needed for proper rendering
     });
     
     const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("Timeout")), 10000) // 10 sec for complex effects with fonts
     );

     const dataUrl = await Promise.race([pngPromise, timeoutPromise]);
     console.log(`✅ Rasterized ${name} - ${dataUrl.length} bytes`);
     return dataUrl;
  } catch (err) {
     console.warn(`⚠️ Rasterize failed for ${name}:`, err.message);
     return null;
  }
}

/**
 * 1. Helper: Parse CSS Linear Gradient
 */
function parseGradient(cssImage, width, height) {
  if (!cssImage || !cssImage.includes("linear-gradient")) return null;

  const match = cssImage.match(/linear-gradient\((.*)\)/);
  if (!match) return null;

  let content = match[1];
  const parts = content.split(/,(?![^(]*\))/).map(s => s.trim());
  if (parts.length < 2) return null;

  let angle = 180; 
  let stopStartIndex = 0;
  
  const first = parts[0];
  if (first.includes("deg")) {
    angle = parseFloat(first);
    stopStartIndex = 1;
  } else if (first.startsWith("to ")) {
    const side = first.replace("to ", "");
    if (side === "top") angle = 0;
    if (side === "bottom") angle = 180;
    if (side === "left") angle = 270;
    if (side === "right") angle = 90;
    stopStartIndex = 1;
  }

  const rawStops = parts.slice(stopStartIndex);
  const stops = [];
  
  rawStops.forEach((s, i) => {
    const spaceHigh = s.lastIndexOf(" ");
    let color = s;
    let pos = i / Math.max(1, rawStops.length - 1);

    if (spaceHigh > 0) {
      const pStr = s.substring(spaceHigh + 1);
      const cStr = s.substring(0, spaceHigh);
      if (pStr.includes("%")) {
         color = cStr;
         pos = parseFloat(pStr) / 100;
      }
    }
    stops.push(pos);
    stops.push(parseColor(color));
  });

  let start = { x: 0, y: 0 };
  let end = { x: 0, y: height };

  if (Math.abs(angle - 180) < 5) { start = { x: 0, y: 0 }; end = { x: 0, y: height }; }
  else if (Math.abs(angle - 90) < 5) { start = { x: 0, y: 0 }; end = { x: width, y: 0 }; }
  else if (Math.abs(angle - 0) < 5 || Math.abs(angle - 360) < 5) { start = { x: 0, y: height }; end = { x: 0, y: 0 }; }
  else if (Math.abs(angle - 270) < 5) { start = { x: width, y: 0 }; end = { x: 0, y: 0 }; }

  return {
    fillLinearGradientStartPoint: start,
    fillLinearGradientEndPoint: end,
    fillLinearGradientColorStops: stops,
    fillPriority: 'linear-gradient'
  };
}

/**
 * 2. Helper: Check Visibility
 */
function isVisible(el, win) {
  if (!el || !el.getBoundingClientRect) return false;
  const cs = win.getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden") return false;
  
  // Keep text with stroke even if transparent (e.g., outline text)
  const hasTextStroke = cs.webkitTextStroke && cs.webkitTextStroke !== 'none' && cs.webkitTextStroke !== '0px';
  if (hasTextStroke) return true;
  
  if (parseFloat(cs.opacity || "1") <= 0) return false;
  
  // Special case: blur elements may be clipped by overflow:hidden parents
  // Check if element has blur filter - if so, use CSS dimensions instead of clipped rect
  const hasBlur = cs.filter && cs.filter.includes('blur');
  if (hasBlur) {
    // Use computed width/height which aren't affected by parent clipping
    const cssW = parseFloat(cs.width) || 0;
    const cssH = parseFloat(cs.height) || 0;
    if (cssW >= 1 || cssH >= 1) return true;
  }
  
  const r = el.getBoundingClientRect();
  if (r.width < 1 && r.height < 1) return false;
  return true;
}

/**
 * 3. Core: Detect Artboard Bounds
 */
function detectArtboard(doc, win) {
  // Priority 1: Check for explicit artboard meta tags
  const metaW = doc.querySelector('meta[name="artboard-width"]')?.content;
  const metaH = doc.querySelector('meta[name="artboard-height"]')?.content;
  if (metaW && metaH) return { width: +metaW, height: +metaH, minX: 0, minY: 0 };

  // Priority 2: Check for explicit body width/height CSS properties
  // This is more reliable than bounding rect since elements may extend beyond body
  const bodyStyle = win.getComputedStyle(doc.body);
  const bodyWidth = parseFloat(bodyStyle.width);
  const bodyHeight = parseFloat(bodyStyle.height);
  
  // If body has explicit pixel dimensions (not 100% or auto), use those
  if (bodyWidth > 0 && bodyHeight > 0 && 
      !bodyStyle.width.includes('%') && !bodyStyle.height.includes('%')) {
    console.log(`🎯 Using body CSS dimensions: ${bodyWidth}x${bodyHeight}`);
    return { width: Math.round(bodyWidth), height: Math.round(bodyHeight), minX: 0, minY: 0 };
  }
  
  // Priority 3: Check for a main wrapper/container with explicit dimensions
  // Common container class names used in design tools and HTML exports
  const wrapperSelectors = [
    '.poster', '.artboard', '.canvas', '.frame', '.page',
    '.wrapper', '.container', '.main', '.content',
    '[class*="poster"]', '[class*="artboard"]', '[class*="frame"]',
    // Also check first direct child of body with explicit dimensions
    'body > div'
  ];
  
  const wrappers = doc.querySelectorAll(wrapperSelectors.join(', '));
  for (const wrapper of wrappers) {
    const wStyle = win.getComputedStyle(wrapper);
    const wWidth = parseFloat(wStyle.width);
    const wHeight = parseFloat(wStyle.height);
    // Must have reasonable dimensions (at least 200x200) and be explicit pixels
    if (wWidth >= 200 && wHeight >= 200 && 
        !wStyle.width.includes('%') && !wStyle.height.includes('%')) {
      // Get the wrapper's position in the viewport (important when centered via flexbox)
      const wRect = wrapper.getBoundingClientRect();
      console.log(`🎯 Using wrapper '${wrapper.className || wrapper.tagName}' dimensions: ${wWidth}x${wHeight} at (${wRect.left}, ${wRect.top})`);
      return { 
        width: Math.round(wWidth), 
        height: Math.round(wHeight), 
        minX: wRect.left, 
        minY: wRect.top 
      };
    }
  }

  // Priority 4: Fall back to element bounding box calculation
  // But clamp to body dimensions to avoid including overflow elements
  let minX = 0, minY = 0, maxX = bodyWidth || 1080, maxY = bodyHeight || 1350;
  const els = Array.from(doc.body.querySelectorAll("*"));
  let found = false;

  for (const el of els) {
    if (SKIP_TAGS.has(el.tagName)) continue;
    if (!isVisible(el, win)) continue;

    const r = el.getBoundingClientRect();
    // Only include elements within body bounds (ignore overflow)
    if (r.left >= 0 && r.top >= 0) {
      maxX = Math.max(maxX, Math.min(r.right, bodyWidth || Infinity));
      maxY = Math.max(maxY, Math.min(r.bottom, bodyHeight || Infinity));
      found = true;
    }
  }

  if (!found) {
    return { width: 1080, height: 1350, minX: 0, minY: 0 };
  }

  return {
    width: Math.ceil(maxX - minX) || 1080,
    height: Math.ceil(maxY - minY) || 1350,
    minX: 0,
    minY: 0
  };
}

/**
 * 3.1 Core: Detect Page Gradient
 */
function detectPageGradient(doc, win) {
  const body = doc.body;
  const bcs = win.getComputedStyle(body);
  if (bcs.backgroundImage && bcs.backgroundImage.includes("gradient")) {
     return { css: bcs.backgroundImage, src: "body" };
  }
  const els = Array.from(body.children);
  const vW = Math.max(doc.documentElement.clientWidth, win.innerWidth || 0);
  const vH = Math.max(doc.documentElement.clientHeight, win.innerHeight || 0);

  for (const el of els) {
     if (SKIP_TAGS.has(el.tagName)) continue;
     const r = el.getBoundingClientRect();
     if (r.width >= vW * 0.9 && r.height >= vH * 0.9) {
        const cs = win.getComputedStyle(el);
        if (cs.backgroundImage && cs.backgroundImage.includes("gradient")) {
           return { css: cs.backgroundImage, src: "wrapper" };
        }
     }
  }
  return null;
}

/**
 * 4. Helper: Image Fetch
 */
async function imgToDataURL(src) {
  try {
    const res = await fetch(src, { mode: "cors", cache: "no-cache" });
    if (!res.ok) throw new Error("img fetch failed");
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

/**
 * 5. Core: DOM -> Nodes Mapping
 */
function extractNodes(doc, win, bounds, page, fitMode, includeBg = true) {
  const els = Array.from(doc.body.querySelectorAll("*"));
  const out = [];

  const srcW = Math.max(1, bounds.width || 1);
  const srcH = Math.max(1, bounds.height || 1);

  // Use scale=1 and no offset to keep elements at their original positions
  // The page dimensions should match the detected artboard to avoid sizing issues
  let scale = 1, ox = 0, oy = 0;

  // Only apply scaling if page dimensions differ significantly from source
  // and user explicitly requested fit/fill mode
  if (fitMode === "fit" && (Math.abs(page.width - srcW) > 1 || Math.abs(page.height - srcH) > 1)) {
    const sx = page.width / srcW;
    const sy = page.height / srcH;
    scale = Math.min(sx, sy) || 1;
    ox = (page.width - srcW * scale) / 2;
    oy = (page.height - srcH * scale) / 2;
  } else if (fitMode === "fill" && (Math.abs(page.width - srcW) > 1 || Math.abs(page.height - srcH) > 1)) {
    const sx = page.width / srcW;
    const sy = page.height / srcH;
    scale = Math.max(sx, sy) || 1;
    ox = (page.width - srcW * scale) / 2;
    oy = (page.height - srcH * scale) / 2;
  } else {
    // Default: no scaling, no offset - use original dimensions
    scale = 1;
    ox = 0;
    oy = 0;
  }
  
  // Ensure valid numbers
  ox = isNaN(ox) ? 0 : ox;
  oy = isNaN(oy) ? 0 : oy;
  scale = isNaN(scale) ? 1 : scale;

  const globalGradient = detectPageGradient(doc, win);

  if (includeBg) {
    const bcs = win.getComputedStyle(doc.body);
    let bg = bcs.backgroundColor;
    if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") {
       bg = "#ffffff";
    }

    const bgNode = {
      id: "bg-base-" + nanoid(6),
      type: "rect", name: "Page BG",
      x: 0, y: 0, w: page.width || 1080, h: page.height || 1350,
      stroke: null, opacity: 1, rotation: 0,
      locked: true, visible: true, zIndex: -999
    };

    if (globalGradient) {
       const gradProps = parseGradient(globalGradient.css, page.width, page.height);
       if (gradProps) Object.assign(bgNode, gradProps);
       else bgNode.fill = parseColor(bg);
    } else {
       bgNode.fill = parseColor(bg);
    }
    
    out.push(bgNode);
  }

  for (const el of els) {
    if (SKIP_TAGS.has(el.tagName)) continue;
    if (!isVisible(el, win)) continue;

    const r = el.getBoundingClientRect();
    const cs = win.getComputedStyle(el);
    const tag = el.tagName;

    // Check for blur filter first - blur elements may be clipped by overflow:hidden
    let blurRadius = 0;
    const hasBlur = cs.filter && cs.filter.includes("blur");
    if (hasBlur) {
      const bMatch = cs.filter.match(/blur\((\d+(?:\.\d+)?)px\)/);
      if (bMatch) blurRadius = (parseFloat(bMatch[1]) || 0) * scale;
    }
    
    // For blur elements, use CSS dimensions if rect is clipped (small)
    let x, y, w, h;
    if (hasBlur && (r.width < 10 || r.height < 10)) {
      // Element is likely clipped by overflow:hidden parent
      // Use computed CSS width/height and position from offset parent
      w = (parseFloat(cs.width) || r.width) * scale;
      h = (parseFloat(cs.height) || r.height) * scale;
      
      // Get position from element's offset or computed left/top
      const parent = el.offsetParent || el.parentElement;
      const parentRect = parent ? parent.getBoundingClientRect() : { left: 0, top: 0 };
      
      // Parse position values (can be negative for decorative elements)
      const cssTop = parseFloat(cs.top) || 0;
      const cssLeft = parseFloat(cs.left) || 0;
      const cssRight = cs.right !== 'auto' ? parseFloat(cs.right) : null;
      
      // Calculate position relative to parent
      if (cssRight !== null && cssLeft === 0) {
        // Element positioned from right
        const parentW = parseFloat(win.getComputedStyle(parent).width) || parentRect.width;
        x = ox + ((parentRect.left - bounds.minX) + parentW - w/scale - cssRight) * scale;
      } else {
        x = ox + ((parentRect.left - bounds.minX) + cssLeft) * scale;
      }
      y = oy + ((parentRect.top - bounds.minY) + cssTop) * scale;
      
      console.log(`  🔵 Blur element using CSS dimensions: ${w.toFixed(0)}x${h.toFixed(0)} at (${x.toFixed(0)},${y.toFixed(0)})`);
    } else {
      x = ox + (r.left - bounds.minX) * scale;
      y = oy + (r.top - bounds.minY) * scale;
      w = r.width * scale;
      h = r.height * scale;
    }
    
    // Check validity - ensure positive dimensions
    if (isNaN(x) || isNaN(y) || isNaN(w) || isNaN(h)) continue;
    w = Math.max(1, w);
    h = Math.max(1, h);

    let blendMode = undefined;
    if (cs.mixBlendMode && cs.mixBlendMode !== "normal") {
       blendMode = cs.mixBlendMode;
    }

    if (w < 1 || h < 1) continue;

    const commonProps = {
      opacity: isNaN(parseFloat(cs.opacity)) ? 1 : parseFloat(cs.opacity),
      rotation: 0,
      locked: false, 
      visible: true,
      blurRadius,
      globalCompositeOperation: blendMode,
      // Convert CSS blur to Konva filters format
      filters: blurRadius > 0 ? { blur: blurRadius } : undefined,
    };

    if (tag === "IMG") {
      const src = el.getAttribute("src");
      if (src) {
        out.push({
          id: "img-" + nanoid(6),
          type: "image", name: "Image",
          x, y, w, h,
          src,
          ...commonProps
        });
      }
      continue;
    }

    // Handle SVG elements (converted icons)
    if (tag === "svg") {  // lowercase - browser returns "svg" not "SVG"
       // Get the full SVG outerHTML with all attributes preserved
       const svgFull = el.outerHTML;
       
       // Get viewBox for proper scaling
       const viewBox = el.getAttribute('viewBox') || '0 0 24 24';
       
       // Get fill color from the first path element
       const firstPath = el.querySelector('path, circle, rect, polygon');
       let fillColor = '#ffffff';
       if (firstPath) {
         const pathFill = firstPath.getAttribute('fill');
         if (pathFill && pathFill !== 'currentColor') {
           fillColor = parseColor(pathFill);
         }
       }
       
       // Store as icon type with FULL SVG preserved for vector export
       out.push({
         id: "icon-" + nanoid(6),
         type: "icon",
         name: "Icon",
         x, y, w, h,
         svgFull: svgFull,           // Full SVG with all attributes for export
         svgContent: el.innerHTML,   // Inner paths for backward compat
         viewBox: viewBox,           // Original viewBox
         fill: fillColor,
         ...commonProps
       });
       console.log(`  ✅ Extracted icon at (${x},${y}) size ${w}x${h}`);
       continue;
    }

    let directText = "";
    el.childNodes.forEach(c => {
       if (c.nodeType === 3) directText += c.textContent;
    });
    directText = directText.replace(/\s+/g, " ").trim();

    const bgImg = cs.backgroundImage;
    const bgClip = cs.webkitBackgroundClip || cs.backgroundClip;
    const isTextGradient = (bgClip === "text") && bgImg && bgImg.includes("gradient");

    const fontSize = Math.max(6, Math.round((parseFloat(cs.fontSize) || 16) * scale));

    if (directText.length > 0) {
       const lineH = (parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.2)) / (parseFloat(cs.fontSize) || 16) || 1.2;
       const textHeight = Math.max(10, Math.round(fontSize * lineH * 1.2));

       const textNode = {
         id: "txt-" + nanoid(6),
         type: "text", name: tag,
         x, y,
         text: directText,
         fontSize,
         fontFamily: (cs.fontFamily || "Inter").split(",")[0].replace(/['"]/g, "").trim(),
         fill: parseColor(cs.color || "#000"),
         width: w,
         height: textHeight,
         align: cs.textAlign || 'left',
         letterSpacing: parseFloat(cs.letterSpacing) || 0,
         lineHeight: lineH,
         fontStyle: (cs.fontWeight >= 600 || cs.fontWeight === "bold" ? "bold " : "") + (cs.fontStyle === "italic" ? "italic" : ""),
         ...commonProps
       };

       // Handle webkit-text-stroke for outline text
       const strokeStyle = cs.webkitTextStroke;
       if (strokeStyle && strokeStyle !== 'none' && strokeStyle !== '0px') {
         // Parse "2px #fff" format
         const match = strokeStyle.match(/([\d.]+)px\s+(.+)/);
         if (match) {
           textNode.stroke = parseColor(match[2]); // Color
           textNode.strokeWidth = (parseFloat(match[1]) || 0) * scale; // Width
           
           // If fill is transparent, use stroke color as fill for better visibility
           if (cs.color === 'transparent' || cs.color === 'rgba(0, 0, 0, 0)') {
             textNode.fill = parseColor(match[2]); // Use stroke color
           }
         }
       }

       if (isTextGradient) {
         const grad = parseGradient(bgImg, w, fontSize * 1.5); 
         if (grad) {
            Object.assign(textNode, grad);
            textNode.fillPriority = 'linear-gradient'; 
         }
       }

       out.push(textNode);
    }

    const bg = cs.backgroundColor;
    const bgParsed = parseColor(bg);
    const hasBgColor = bgParsed !== "transparent";
    const hasGradient = bgImg && bgImg.includes("linear-gradient");
    
    // Check border
    const borderCol = parseColor(cs.borderColor);
    const hasBorder = cs.borderWidth && (parseFloat(cs.borderWidth) || 0) > 0 && 
                      cs.borderStyle && cs.borderStyle !== 'none' &&
                      borderCol !== "transparent";
    
    if (isTextGradient) {
       continue; 
    }

    if (hasGradient && globalGradient && bgImg === globalGradient.css) {
        if (w >= page.width * 0.9 && h >= page.height * 0.9) {
           continue; 
        }
    }

    if (hasBgColor || hasGradient || hasBorder) {
       // Calculate border-radius correctly (handle percentage values like "50%")
       let borderRadius = 0;
       const brValue = cs.borderRadius;
       if (brValue) {
         if (brValue.includes('%')) {
           // For percentage border-radius, calculate based on element dimensions
           const brPercent = parseFloat(brValue) / 100;
           // Use the smaller dimension for consistent circular shapes
           borderRadius = Math.min(w, h) * brPercent * 0.5;
         } else {
           borderRadius = (parseFloat(brValue) || 0) * scale;
         }
       }
       
       // Determine if this is a circle/ellipse (border-radius >= half of min dimension)
       const isCircle = borderRadius >= Math.min(w, h) * 0.5 - 1;
       
       const node = {
         id: isCircle ? "ellipse-" + nanoid(6) : "rect-" + nanoid(6),
         type: isCircle ? "ellipse" : "rect",
         name: isCircle ? "Circle" : "Block",
         x, y, w, h,
         stroke: hasBorder ? borderCol : null,
         strokeWidth: hasBorder ? (parseFloat(cs.borderWidth) || 0) * scale : 0,
         radius: isCircle ? 0 : borderRadius, // Ellipse doesn't need radius
         ...commonProps
       };

       if (hasGradient) {
         const grad = parseGradient(bgImg, w, h);
         if (grad) Object.assign(node, grad);
         else node.fill = parseColor(bg || "transparent"); 
       } else if (hasBgColor) {
         node.fill = parseColor(bg);
       } else {
         // Border-only element (no fill)
         node.fill = "transparent";
       }

       if (directText.length > 0) {
          const txtNode = out.pop();
          out.push(node);
          out.push(txtNode);
       } else {
          out.push(node);
       }
    }
  }

  return out;
}

/**
 * 6. Helper: Build Sandbox
 */
function buildIFrame(html, viewportW = 1080, viewportH = 1350) {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    Object.assign(iframe.style, {
      position: "fixed", left: "-9999px", top: "-9999px", // Off-screen to avoid flash
      width: viewportW + "px", height: viewportH + "px",
      border: "0", opacity: "0", pointerEvents: "none", background: "white",
      visibility: "hidden", zIndex: "-1"
    });
    iframe.setAttribute("sandbox", "allow-same-origin allow-scripts");
    document.body.appendChild(iframe);

    iframe.onload = async () => {
      const doc = iframe.contentDocument;
      const win = iframe.contentWindow;
      
      const style = doc.createElement("style");
      style.textContent = "html, body { margin:0; padding:0; overflow:hidden; } * { box-sizing:border-box; }";
      doc.head.appendChild(style);
      
      // Inject Fonts or scripts if needed?
      
      await new Promise(r => setTimeout(r, 2000)); // Wait 2s for CDN fonts (e.g., Remix Icons)
      try { await doc.fonts?.ready; } catch{}
      await new Promise(r => setTimeout(r, 500)); // Extra buffer for slow CDN
      
      resolve({ iframe, doc, win });
    };
    iframe.srcdoc = html;
  });
}

/**
 * 7. EXPORTED APIs
 */
export async function analyzeHtmlForWizard(html, probeViewport = { w: 1200, h: 1600 }) {
  const { iframe, doc, win } = await buildIFrame(html, probeViewport.w, probeViewport.h);
  const detected = detectArtboard(doc, win);
  document.body.removeChild(iframe);
  return {
    detected: { width: detected.width || 1080, height: detected.height || 1350 },
    bounds: detected 
  };
}

export async function importHtmlToNodes(html, options) {
  console.log("🟢 importHtmlToNodes START", options);
  
  const {
    viewportW, viewportH,
    pageW, pageH,
    fitMode,  
    includeBg = true,
    inlineImages = true,
  } = options;

  console.log("🟡 Building iframe...");
  const { iframe, doc, win } = await buildIFrame(html, viewportW, viewportH);
  console.log("✅ Iframe built");
  
  // Re-detect with official viewport to be safe
  console.log("🟡 Detecting artboard...");
  const bounds = detectArtboard(doc, win); 
  console.log("✅ Artboard detected:", bounds);
  
  // Capture dimensions needed for rasterization
  const captureW = bounds.width;
  const captureH = bounds.height;

  // Convert icon fonts to SVG before rasterization
  console.log("🔄 Converting icon fonts to SVG...");
  await convertIconsToSVG(doc, win);

  // Helper: Toggle text visibility
  const toggleTextVisibility = (shouldHide) => {
    const all = doc.querySelectorAll('*');
    for (const el of all) {
      if (SKIP_TAGS.has(el.tagName)) continue;
      // Check if element has direct text content
      let hasText = false;
      for (const c of el.childNodes) {
        if (c.nodeType === 3 && c.textContent.trim().length > 0) {
          hasText = true;
          break;
        }
      }
      
      if (hasText) {
        if (shouldHide) {
           el.dataset.originalOpacity = el.style.opacity;
           el.style.setProperty('opacity', '0', 'important');
        } else {
           // Restore
           if (el.dataset.originalOpacity) {
              el.style.opacity = el.dataset.originalOpacity;
              delete el.dataset.originalOpacity;
           } else {
              el.style.removeProperty('opacity');
           }
        }
      }
    }
  };

  // STRATEGY 1: DISABLED - Full body capture creates non-editable single image
  // Instead, we use selective rasterization (Strategy 2) for complex backgrounds only
  console.log("🔵 Skipping full body capture to preserve editable layers");
  let fullBodyCapture = null;
  
  /* DISABLED - Creates single non-editable image
  try {
    // Hide text for background capture
    toggleTextVisibility(true);
    
    // Wait a moment for styles to apply
    await new Promise(r => setTimeout(r, 50)); 
    
    const bodyDataUrl = await rasterizeElement(doc, 'body', captureW, captureH);
    
    // Restore text immediately
    toggleTextVisibility(false);
    
    if (bodyDataUrl) {
      fullBodyCapture = {
        id: "full-bg-" + nanoid(6),
        type: "image",
        name: "Background (Full Design)",
        x: 0, y: 0,
        w: pageW, h: pageH,
        src: bodyDataUrl,
        opacity: 1, rotation: 0,
        locked: true, visible: true,
        zIndex: -1000
      };
      console.log("  ✅ Full body captured successfully!");
    }
  } catch (err) {
    console.warn("  ⚠️ Full body capture failed, using hybrid approach", err.message);
  }
  */

  // SMART RASTERIZATION STRATEGY
  // Instead of hardcoding class names, intelligently detect elements that need rasterization
  // based on their CSS properties (blur, complex gradients, backdrop-filter, etc.)
  
  console.log("🔵 Scanning for complex visual elements...");
  const bgRasterNodes = [];
  const page = { width: pageW, height: pageH };
  
  // Helper: Check if element should be rasterized
  const shouldRasterize = (el, cs) => {
    // CRITICAL: Check for icons FIRST - they must NEVER be rasterized
    // (Both font icons and converted SVGs)
    const hasIcons = el.querySelector('i[class*="ri-"]') !== null || el.querySelector('svg') !== null;
    if (hasIcons) {
      console.log(`  🚫 Skipping rasterization (contains icons): ${el.tagName}.${el.className || '(no class)'}`);
      return false;
    }
    
    // Skip if element has text content (should be editable)
    let hasText = false;
    for (const c of el.childNodes) {
      if (c.nodeType === 3 && c.textContent.trim().length > 0) {
        hasText = true;
        break;
      }
    }
    if (hasText) return false;
    
    // Skip if element is interactive (button, link, input)
    const tag = el.tagName.toLowerCase();
    if (['a', 'button', 'input', 'select', 'textarea'].includes(tag)) return false;
    
    // DON'T rasterize blur filter elements - let Konva apply the blur effect
    // This preserves the soft glow and allows editing
    // (html-to-image clips to element bounds, cutting off blur)
    if (cs.filter && cs.filter !== 'none' && cs.filter.includes('blur')) {
      return false; // Will be extracted as shape with Konva blur filter
    }
    
    // Rasterize if has backdrop-filter (glassmorphism)
    if (cs.backdropFilter && cs.backdropFilter !== 'none') {
      return true;
    }
    
    // Rasterize if has mix-blend-mode
    if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') {
      return true;
    }
    
    // Rasterize if has complex gradient (radial or multiple color stops)
    const bgImg = cs.backgroundImage;
    if (bgImg && bgImg !== 'none') {
      if (bgImg.includes('radial-gradient')) return true;
      // Count color stops in linear gradient
      const matches = bgImg.match(/rgba?\([^)]+\)/g);
      if (matches && matches.length > 2) return true;
    }
    
    // DON'T rasterize border-only elements - extractNodes will handle them as editable rects
    const hasBorder = cs.borderWidth && parseFloat(cs.borderWidth) > 0 && 
                      cs.borderStyle && cs.borderStyle !== 'none';
    const hasBg = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    
    if (hasBorder && !hasBg && !bgImg) {
      return false; // Border-only element - let extractNodes handle it
    }
    
    // Rasterize if element is purely decorative (no children with content)
    // This catches decorative shapes like filled circles, accent shapes, etc.
    const hasContentChildren = Array.from(el.children).some(child => {
      return child.textContent.trim().length > 0 || 
             child.tagName.toLowerCase() === 'img' ||
             child.tagName.toLowerCase() === 'svg' ||
             child.tagName.toLowerCase() === 'a' ||
             child.tagName.toLowerCase() === 'button';
    });
    
    // If element has no text, no content children, but has a background, it's decorative
    if (!hasText && !hasContentChildren && hasBg) {
      return true;
    }
    
    return false;
  };
  
  // Scan all elements
  const allElements = Array.from(doc.body.querySelectorAll('*'));
  const elementsToRasterize = [];
  
  for (const el of allElements) {
    if (SKIP_TAGS.has(el.tagName)) continue;
    const cs = win.getComputedStyle(el);
    
    if (shouldRasterize(el, cs)) {
      // Check if this element is not a child of another element we're already rasterizing
      const isNested = elementsToRasterize.some(parent => parent.contains(el));
      if (!isNested) {
        elementsToRasterize.push(el);
        console.log(`  � Marked for rasterization: ${el.tagName}.${el.className || '(no class)'}`);
      }
    }
  }
  
  // Rasterize identified elements
  console.log(`🔵 Rasterizing ${elementsToRasterize.length} complex elements...`);
  for (const el of elementsToRasterize) {
    try {
      // Get element's actual bounding rect for proper sizing
      const elRect = el.getBoundingClientRect();
      
      // Use element's natural position relative to artboard
      const elX = elRect.left - bounds.minX;
      const elY = elRect.top - bounds.minY;
      // Use element's natural size
      const elW = Math.max(1, elRect.width);
      const elH = Math.max(1, elRect.height);
      
      // CRITICAL: If element has icons, hide them during rasterization
      const icons = el.querySelectorAll('i[class*="ri-"], svg');
      const iconStates = [];
      
      if (icons.length > 0) {
        console.log(`  🎭 Temporarily hiding ${icons.length} icons for clean container rasterization`);
        icons.forEach(icon => {
          iconStates.push({
            element: icon,
            originalDisplay: icon.style.display,
            originalVisibility: icon.style.visibility
          });
          icon.style.display = 'none';
          icon.style.visibility = 'hidden';
        });
        
        // Wait for styles to apply
        await new Promise(r => setTimeout(r, 50));
      }
      
      // Pass element directly with its actual dimensions
      const dataUrl = await rasterizeElement(doc, el, elW, elH);
      
      // Restore icons immediately
      if (iconStates.length > 0) {
        console.log(`  🎭 Restoring ${iconStates.length} icons`);
        iconStates.forEach(state => {
          state.element.style.display = state.originalDisplay;
          state.element.style.visibility = state.originalVisibility;
        });
      }
      
      if (dataUrl) {
        bgRasterNodes.push({
          id: "raster-" + nanoid(6),
          type: "image",
          name: `Raster: ${el.tagName}.${el.className || 'element'}`,
          x: elX, y: elY,
          w: elW, h: elH,
          src: dataUrl,
          opacity: 1, rotation: 0,
          locked: true, visible: true,
          zIndex: -500
        });
        
        console.log(`  ✅ Rasterized: ${el.tagName}.${el.className || '(no class)'} at (${elX.toFixed(0)},${elY.toFixed(0)}) ${elW.toFixed(0)}x${elH.toFixed(0)}`);
        
        // DON'T remove element if it contains icons - they need to be extracted separately
        if (icons.length === 0) {
          el.remove(); // Remove from DOM to prevent duplicate extraction
        } else {
          console.log(`  ⚠️ Keeping element in DOM (contains ${icons.length} icons for separate extraction)`);
        }
      }
    } catch (err) {
      console.warn(`  ⚠️ Failed to rasterize ${el.tagName}:`, err.message);
    }
  }
  console.log("🔵 Rasterization complete. Captured", bgRasterNodes.length, "layers");

  console.log("🟡 Extracting nodes...");
  let nodes = extractNodes(doc, win, bounds, page, fitMode, fullBodyCapture ? false : includeBg);
  console.log("✅ Nodes extracted:", nodes.length);

  // Add Full Body Capture if available (best quality)
  if (fullBodyCapture) {
    console.log("🎨 Using full body capture as background");
    nodes.unshift(fullBodyCapture);
  } 
  // Otherwise add Raster nodes at bottom (just above Page BG)
  else if (bgRasterNodes.length > 0) {
    const bgIndex = nodes.findIndex(n => n.name === "Page BG");
    if (bgIndex >= 0) {
      nodes.splice(bgIndex + 1, 0, ...bgRasterNodes);
    } else {
      nodes.unshift(...bgRasterNodes);
    }
  }

  console.log("🟡 Inlining images:", inlineImages);
  if (inlineImages) {
    const imageNodes = nodes.filter((n) => n.type === "image" && !n.name.startsWith("Raster FX"));
    console.log("  → Found", imageNodes.length, "images to inline");
    for (const im of imageNodes) {
      console.log("  → Inlining:", im.src.substring(0, 50));
      im.src = await imgToDataURL(im.src);
    }
  }
  console.log("✅ Images inlined");

  console.log("🟡 Cleaning up iframe");
  document.body.removeChild(iframe);
  console.log("✅ Cleanup done");
  
  console.log("🟢 importHtmlToNodes COMPLETE");
  return { nodes, detected: { width: bounds.width, height: bounds.height } };
}
