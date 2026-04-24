import { nanoid } from "nanoid";
import { toPng } from "html-to-image";
import { logger } from "./logger";

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "META", "LINK", "HEAD", "TITLE", "NOSCRIPT"]);
const COLOR_PARSE_CACHE = new Map();

/**
 * Helper: Parse Color to Hex/RGBA
 * Returns explicit hex for opaque colors, or rgba string for transparent ones.
 * Returns "transparent" for fully transparent colors.
 */
function parseColor(color) {
  const key = String(color || "").trim();
  if (!key) return "transparent";
  if (COLOR_PARSE_CACHE.has(key)) return COLOR_PARSE_CACHE.get(key);

  if (key === "transparent" || key === "rgba(0, 0, 0, 0)" || key === "rgba(0,0,0,0)") {
    COLOR_PARSE_CACHE.set(key, "transparent");
    return "transparent";
  }
  if (key.startsWith("#")) {
    COLOR_PARSE_CACHE.set(key, key);
    return key;
  }

  let src = key;
  let m = src.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d*\.?\d+))?\)/);

  // Resolve named/hsl colors via CSS engine when possible.
  if (!m && typeof document !== "undefined" && typeof window !== "undefined") {
    const probe = document.createElement("span");
    probe.style.color = key;
    document.body?.appendChild(probe);
    const resolved = (window.getComputedStyle(probe).color || "").trim();
    probe.remove();
    src = resolved || key;
    m = src.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d*\.?\d+))?\)/);
  }

  if (!m) {
    COLOR_PARSE_CACHE.set(key, "#000000");
    return "#000000";
  }

  const r = parseInt(m[1], 10);
  const g = parseInt(m[2], 10);
  const b = parseInt(m[3], 10);
  const a = m[4] !== undefined ? parseFloat(m[4]) : 1;

  if (a === 0) {
    COLOR_PARSE_CACHE.set(key, "transparent");
    return "transparent";
  }
  if (a < 1) {
    const rgba = `rgba(${r}, ${g}, ${b}, ${a})`;
    COLOR_PARSE_CACHE.set(key, rgba);
    return rgba;
  }

  const toHex = (n) => {
    const hex = n.toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  };
  const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  COLOR_PARSE_CACHE.set(key, hex);
  return hex;
}

function splitCssTopLevelList(value) {
  const src = String(value || "");
  const out = [];
  let buf = "";
  let depth = 0;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === "(") {
      depth += 1;
      buf += ch;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      buf += ch;
      continue;
    }
    if (ch === "," && depth === 0) {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }

  if (buf.trim()) out.push(buf.trim());
  return out;
}

function parseAlphaFromColor(color) {
  const input = String(color || "").trim();
  if (!input || input === "transparent") return 0;
  const rgba = input.match(/rgba?\(([^)]+)\)/i);
  if (rgba) {
    const parts = rgba[1].split(",").map((p) => p.trim());
    if (parts.length >= 4) {
      const alpha = parseFloat(parts[3]);
      if (Number.isFinite(alpha)) return Math.max(0, Math.min(1, alpha));
    }
    return 1;
  }
  if (input.startsWith("#")) {
    const raw = input.slice(1);
    if (raw.length === 4) {
      const a = parseInt(raw[3] + raw[3], 16);
      return a / 255;
    }
    if (raw.length === 8) {
      const a = parseInt(raw.slice(6, 8), 16);
      return a / 255;
    }
  }
  return 1;
}

function parseRgbComponents(color) {
  if (!color) return null;
  const hex = String(color).trim();
  if (hex.startsWith("#")) {
    const raw = hex.slice(1);
    if (raw.length === 3) {
      return {
        r: parseInt(raw[0] + raw[0], 16),
        g: parseInt(raw[1] + raw[1], 16),
        b: parseInt(raw[2] + raw[2], 16),
      };
    }
    if (raw.length === 6) {
      return {
        r: parseInt(raw.slice(0, 2), 16),
        g: parseInt(raw.slice(2, 4), 16),
        b: parseInt(raw.slice(4, 6), 16),
      };
    }
  }
  const m = String(color).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return null;
  return {
    r: Math.max(0, Math.min(255, parseInt(m[1], 10))),
    g: Math.max(0, Math.min(255, parseInt(m[2], 10))),
    b: Math.max(0, Math.min(255, parseInt(m[3], 10))),
  };
}

function relativeLuminance({ r, g, b }) {
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function median(values) {
  if (!values || values.length === 0) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function normalizeGlobalOpacityIfNeeded(nodes) {
  if (!Array.isArray(nodes) || nodes.length < 3) return nodes;

  const candidates = nodes.filter((n) => n && n.name !== "Page BG");
  const opacities = candidates
    .map((n) => Number.isFinite(n.opacity) ? n.opacity : 1)
    .filter((v) => v > 0 && v <= 1);

  if (opacities.length < 3) return nodes;

  const med = median(opacities);
  // Detect "everything looks washed out" patterns
  if (med >= 0.65) return nodes;

  const scale = Math.min(4, 1 / Math.max(0.05, med));
  logger.log(`🎛️ Opacity normalization applied (median=${med.toFixed(3)}, scale=${scale.toFixed(2)})`);

  return nodes.map((n) => {
    if (!n || n.name === "Page BG") return n;
    const current = Number.isFinite(n.opacity) ? n.opacity : 1;
    return { ...n, opacity: Math.min(1, current * scale) };
  });
}

function detectAdaptiveFallbackBackground(doc, win) {
  const htmlBg = parseColor(win.getComputedStyle(doc.documentElement).backgroundColor);
  if (htmlBg !== "transparent") return htmlBg;

  const body = doc.body;
  if (!body) return "#ffffff";

  const textSamples = [];
  const bgSamples = [];
  const all = body.querySelectorAll("*");
  let scanned = 0;

  for (const el of all) {
    if (scanned > 600) break;
    scanned += 1;
    if (SKIP_TAGS.has(el.tagName)) continue;

    const rect = el.getBoundingClientRect();
    if (!rect || rect.width < 2 || rect.height < 2) continue;

    const cs = win.getComputedStyle(el);

    const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (txt.length > 0) {
      const rgb = parseRgbComponents(parseColor(cs.color));
      if (rgb) {
        textSamples.push({
          lum: relativeLuminance(rgb),
          w: Math.min(40, txt.length),
        });
      }
    }

    const bg = parseColor(cs.backgroundColor);
    if (bg !== "transparent") {
      const rgb = parseRgbComponents(bg);
      if (rgb) {
        bgSamples.push({
          lum: relativeLuminance(rgb),
          w: Math.min(15000, rect.width * rect.height),
        });
      }
    }
  }

  if (bgSamples.length > 0) {
    const total = bgSamples.reduce((s, v) => s + v.w, 0) || 1;
    const avg = bgSamples.reduce((s, v) => s + v.lum * v.w, 0) / total;
    if (avg < 0.35) return "#111827";
    if (avg > 0.75) return "#ffffff";
  }

  if (textSamples.length > 0) {
    const total = textSamples.reduce((s, v) => s + v.w, 0) || 1;
    const avg = textSamples.reduce((s, v) => s + v.lum * v.w, 0) / total;
    return avg > 0.55 ? "#111827" : "#ffffff";
  }

  return "#ffffff";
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
      logger.log(`  ✅ Fetched icon: ${iconName}`);
      return svgText;
    }
  } catch (err) {
    logger.warn(`  ⚠️ Failed to fetch icon: ${iconName}`, err.message);
  }
  return null;
}

function parseAndSanitizeSvg(svgText, doc, win) {
  const parser = new win.DOMParser();
  const parsed = parser.parseFromString(svgText, "image/svg+xml");
  const sourceSvg = parsed.querySelector("svg");
  if (!sourceSvg) return null;

  sourceSvg.querySelectorAll("script, foreignObject").forEach((el) => el.remove());
  [sourceSvg, ...sourceSvg.querySelectorAll("*")].forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = (attr.value || "").trim().toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
      }
      if ((name === "href" || name === "xlink:href") && value.startsWith("javascript:")) {
        el.removeAttribute(attr.name);
      }
    });
  });

  return doc.importNode(sourceSvg, true);
}

/**
 * 0b. Helper: Replace Icon Fonts with SVG in DOM
 */
async function convertIconsToSVG(doc, win) {
  const iconElements = doc.querySelectorAll('[class*="ri-"]');
  logger.log(`🔍 Found ${iconElements.length} icon elements`);
  
  let converted = 0;
  for (const iconEl of iconElements) {
    const iconClass = Array.from(iconEl.classList).find(c => c.startsWith('ri-'));
    if (!iconClass) continue;
    
    const svgText = await fetchIconSVG(iconClass);
    if (svgText) {
      const svg = parseAndSanitizeSvg(svgText, doc, win);
      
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
  
  logger.log(`✅ Converted ${converted}/${iconElements.length} icons to SVG`);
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
    logger.warn(`Rasterize failed: element not found`);
    return null;
  }

  const name = el.className ? el.className.split(' ')[0] : el.tagName;
  
  try {
     logger.log(`📸 Rasterizing: ${name}...`);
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
     logger.log(`✅ Rasterized ${name} - ${dataUrl.length} bytes`);
     return dataUrl;
  } catch (err) {
     logger.warn(`⚠️ Rasterize failed for ${name}:`, err.message);
     return null;
  }
}

/**
 * 1. Helper: Parse CSS Linear Gradient
 */
function normalizeAngleDeg(angle) {
  if (!Number.isFinite(angle)) return 180;
  const n = angle % 360;
  return n < 0 ? n + 360 : n;
}

function parseGradientAngle(firstToken) {
  const first = String(firstToken || "").trim().toLowerCase();
  if (!first) return null;

  if (first.includes("deg")) {
    const deg = parseFloat(first);
    if (Number.isFinite(deg)) return normalizeAngleDeg(deg);
  }
  if (first.includes("turn")) {
    const turns = parseFloat(first);
    if (Number.isFinite(turns)) return normalizeAngleDeg(turns * 360);
  }
  if (first.includes("rad")) {
    const rad = parseFloat(first);
    if (Number.isFinite(rad)) return normalizeAngleDeg((rad * 180) / Math.PI);
  }

  if (first.startsWith("to ")) {
    const tokens = first
      .replace("to ", "")
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);
    let vx = 0;
    let vy = 0;
    if (tokens.includes("left")) vx = -1;
    if (tokens.includes("right")) vx = 1;
    if (tokens.includes("top")) vy = -1;
    if (tokens.includes("bottom")) vy = 1;
    if (vx !== 0 || vy !== 0) {
      // CSS: 0deg points up. Convert direction vector to CSS angle.
      return normalizeAngleDeg((Math.atan2(vx, -vy) * 180) / Math.PI);
    }
  }

  return null;
}

function resolveGradientEndpoints(angleDeg, width, height) {
  const angle = normalizeAngleDeg(angleDeg);
  if (Math.abs(angle - 180) < 0.5) return { start: { x: 0, y: 0 }, end: { x: 0, y: height } };
  if (Math.abs(angle - 90) < 0.5) return { start: { x: 0, y: 0 }, end: { x: width, y: 0 } };
  if (Math.abs(angle - 0) < 0.5 || Math.abs(angle - 360) < 0.5) {
    return { start: { x: 0, y: height }, end: { x: 0, y: 0 } };
  }
  if (Math.abs(angle - 270) < 0.5) return { start: { x: width, y: 0 }, end: { x: 0, y: 0 } };

  const rad = (angle * Math.PI) / 180;
  const vx = Math.sin(rad);
  const vy = -Math.cos(rad);
  const cx = width / 2;
  const cy = height / 2;
  const halfDiag = Math.sqrt(width * width + height * height) / 2;
  return {
    start: { x: cx - vx * halfDiag, y: cy - vy * halfDiag },
    end: { x: cx + vx * halfDiag, y: cy + vy * halfDiag },
  };
}

function parseGradient(cssImage, width, height) {
  if (!cssImage || !cssImage.includes("linear-gradient")) return null;

  // Support only a single gradient layer. Multi-layer backgrounds
  // (e.g. grid patterns with 2 gradients) are not representable as one
  // Konva gradient and previously produced corrupted black bands.
  const layers = splitCssTopLevelList(cssImage);
  if (layers.length !== 1) return null;
  const layer = layers[0];
  if (!/^linear-gradient\(/i.test(layer)) return null;

  const match = layer.match(/linear-gradient\(([\s\S]*)\)/i);
  if (!match) return null;

  let content = match[1];
  const parts = splitCssTopLevelList(content).map((s) => s.trim());
  if (parts.length < 2) return null;

  let angle = 180;
  let stopStartIndex = 0;
  
  const parsedAngle = parseGradientAngle(parts[0]);
  if (parsedAngle !== null) {
    angle = parsedAngle;
    stopStartIndex = 1;
  }

  const rawStops = parts.slice(stopStartIndex);
  const stops = [];
  const gradLength = Math.max(1, Math.sqrt(width * width + height * height));
  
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
      } else if (pStr.endsWith("px")) {
         color = cStr;
         pos = parseFloat(pStr) / gradLength;
      } else if (/^\d*\.?\d+$/.test(pStr)) {
         color = cStr;
         const raw = parseFloat(pStr);
         pos = raw > 1 ? raw / 100 : raw;
      }
    }
    const clampedPos = Math.max(0, Math.min(1, Number.isFinite(pos) ? pos : 0));
    stops.push(clampedPos);
    stops.push(parseColor(color));
  });

  const { start, end } = resolveGradientEndpoints(angle, width, height);

  return {
    fillLinearGradientStartPoint: start,
    fillLinearGradientEndPoint: end,
    fillLinearGradientColorStops: stops,
    fillPriority: 'linear-gradient'
  };
}

function parseRadialGradient(cssImage, width, height) {
  if (!cssImage || !cssImage.includes("radial-gradient")) return null;
  const layers = splitCssTopLevelList(cssImage);
  if (layers.length !== 1) return null;
  const layer = layers[0];
  if (!/^radial-gradient\(/i.test(layer)) return null;

  const match = layer.match(/radial-gradient\(([\s\S]*)\)/i);
  if (!match) return null;
  const parts = splitCssTopLevelList(match[1]).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;

  let stopStartIndex = 0;
  let cx = width / 2;
  let cy = height / 2;
  const first = String(parts[0] || "").toLowerCase();
  if (
    first.includes("circle") ||
    first.includes("ellipse") ||
    first.includes("closest") ||
    first.includes("farthest") ||
    first.includes("at ")
  ) {
    stopStartIndex = 1;
    const atMatch = first.match(/\bat\s+([-\d.]+%?|[-\d.]+px)\s+([-\d.]+%?|[-\d.]+px)/i);
    if (atMatch) {
      const parsePos = (token, max) => {
        const t = String(token || "").trim();
        if (t.endsWith("%")) return (parseFloat(t) / 100) * max;
        if (t.endsWith("px")) return parseFloat(t);
        return parseFloat(t);
      };
      const px = parsePos(atMatch[1], width);
      const py = parsePos(atMatch[2], height);
      if (Number.isFinite(px)) cx = px;
      if (Number.isFinite(py)) cy = py;
    }
  }

  const rawStops = parts.slice(stopStartIndex);
  const stops = [];
  const maxRadius = Math.max(width, height) / 2;
  rawStops.forEach((s, i) => {
    const spaceHigh = s.lastIndexOf(" ");
    let color = s;
    let pos = i / Math.max(1, rawStops.length - 1);
    if (spaceHigh > 0) {
      const pStr = s.substring(spaceHigh + 1).trim();
      const cStr = s.substring(0, spaceHigh).trim();
      if (pStr.includes("%")) {
        color = cStr;
        pos = parseFloat(pStr) / 100;
      } else if (pStr.endsWith("px")) {
        color = cStr;
        pos = parseFloat(pStr) / Math.max(1, maxRadius);
      }
    }
    const clampedPos = Math.max(0, Math.min(1, Number.isFinite(pos) ? pos : 0));
    stops.push(clampedPos);
    stops.push(parseColor(color));
  });

  return {
    fillRadialGradientStartPoint: { x: cx, y: cy },
    fillRadialGradientEndPoint: { x: cx, y: cy },
    fillRadialGradientStartRadius: 0,
    fillRadialGradientEndRadius: Math.max(1, maxRadius),
    fillRadialGradientColorStops: stops,
    fillPriority: "radial-gradient",
  };
}

function parseCssGradient(cssImage, width, height) {
  if (!cssImage || cssImage === "none") return null;
  if (cssImage.includes("linear-gradient")) {
    const linear = parseGradient(cssImage, width, height);
    if (linear) return linear;
  }
  if (cssImage.includes("radial-gradient")) {
    const radial = parseRadialGradient(cssImage, width, height);
    if (radial) return radial;
  }
  return null;
}

function parseShadowLayer(shadowLayer) {
  let src = String(shadowLayer || "").trim();
  if (!src || src === "none") return null;
  if (/\binset\b/i.test(src)) return null;

  const colorMatch = src.match(
    /(rgba?\([^)]+\)|hsla?\([^)]+\)|#[0-9a-fA-F]{3,8}|transparent)\s*$/i,
  ) || src.match(/^(rgba?\([^)]+\)|hsla?\([^)]+\)|#[0-9a-fA-F]{3,8}|transparent)/i);
  let color = "#000000";
  if (colorMatch) {
    color = colorMatch[1];
    src = src.replace(colorMatch[0], " ").trim();
  }

  const lengths = src
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => /^[-+]?\d*\.?\d+(px)?$/i.test(t))
    .map((t) => parseFloat(t));
  if (lengths.length < 2) return null;

  const offsetX = lengths[0] || 0;
  const offsetY = lengths[1] || 0;
  const blur = lengths[2] || 0;
  const spread = lengths[3] || 0;
  return {
    offsetX,
    offsetY,
    blur: Math.max(0, blur),
    spread: Math.max(0, spread),
    color: parseColor(color),
    opacity: parseAlphaFromColor(color),
  };
}

function isComplexShadowValue(shadowValue) {
  const layers = splitCssTopLevelList(shadowValue).filter(Boolean);
  if (layers.length !== 1) return true;
  const parsed = parseShadowLayer(layers[0]);
  if (!parsed) return true;
  if (parsed.spread > 0.01) return true;
  return false;
}

function extractDropShadowEffect(shadowValue) {
  if (!shadowValue || shadowValue === "none") return null;
  const layers = splitCssTopLevelList(shadowValue).filter(Boolean);
  if (layers.length !== 1) return null;
  const parsed = parseShadowLayer(layers[0]);
  if (!parsed) return null;
  if (parsed.spread > 0.01) return null;

  return {
    dropShadow: {
      enabled: true,
      color: parsed.color,
      blur: parsed.blur,
      offsetX: parsed.offsetX,
      offsetY: parsed.offsetY,
      opacity: Math.max(0, Math.min(1, parsed.opacity)),
    },
  };
}

function normalizeImportedText(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function collectInlineAwareText(el) {
  const raw = el?.innerText ?? el?.textContent ?? "";
  return normalizeImportedText(raw);
}

function normalizeFontStack(fontFamily) {
  const raw = String(fontFamily || "").trim();
  if (!raw) return "Inter, sans-serif";
  // Keep full CSS stack so browser can fall back correctly
  // when a custom imported font is unavailable.
  if (raw.includes(",")) return raw;
  return `${raw}, sans-serif`;
}

function hasTextualBlockChildren(el, win) {
  if (!el?.children?.length) return false;
  for (const child of el.children) {
    if (SKIP_TAGS.has(child.tagName)) continue;
    const childText = normalizeImportedText(child.innerText || child.textContent || "");
    if (!childText) continue;

    const cs = win.getComputedStyle(child);
    const display = cs.display || "";
    if (
      display === "block" ||
      display === "flex" ||
      display === "grid" ||
      display === "table" ||
      display === "list-item"
    ) {
      return true;
    }
  }
  return false;
}

function hasAsymmetricBorder(cs) {
  const sides = getBorderSides(cs, 1).filter((s) => s.active);
  if (sides.length === 0) return false;
  if (sides.length < 4) return true;
  const [first] = sides;
  return sides.some(
    (s) =>
      s.style !== first.style ||
      Math.abs((s.width || 0) - (first.width || 0)) > 0.01 ||
      s.color !== first.color
  );
}

function hasAnyBorder(cs) {
  return getBorderSides(cs, 1).some((s) => s.active);
}

function getBorderSides(cs, scale = 1) {
  if (!cs) return [];
  const sideDefs = [
    { key: "top", width: cs.borderTopWidth, style: cs.borderTopStyle, color: cs.borderTopColor },
    { key: "right", width: cs.borderRightWidth, style: cs.borderRightStyle, color: cs.borderRightColor },
    { key: "bottom", width: cs.borderBottomWidth, style: cs.borderBottomStyle, color: cs.borderBottomColor },
    { key: "left", width: cs.borderLeftWidth, style: cs.borderLeftStyle, color: cs.borderLeftColor },
  ];
  return sideDefs.map((s) => {
    const width = (parseFloat(s.width) || 0) * scale;
    const style = s.style || "none";
    const color = parseColor(s.color || "transparent");
    const active = width > 0 && style !== "none" && color !== "transparent";
    return { ...s, width, style, color, active };
  });
}

function resolveCornerRadius(brValue, w, h, scale = 1) {
  if (!brValue) return 0;
  const raw = String(brValue).trim();
  if (!raw) return 0;

  if (raw.includes("%")) {
    const brPercent = parseFloat(raw) / 100;
    if (!Number.isFinite(brPercent)) return 0;
    const rawRadius = Math.min(w, h) * brPercent;
    return Math.min(Math.min(w, h) * 0.5, Math.max(0, rawRadius));
  }

  const px = parseFloat(raw);
  if (!Number.isFinite(px)) return 0;
  return Math.max(0, px * scale);
}

function hasStyledInlineRuns(el, win) {
  if (!el || !win) return false;
  const inlineNodes = el.querySelectorAll("span,strong,em,b,i,u,small,mark,a,sup,sub");
  if (inlineNodes.length === 0) return false;

  const base = win.getComputedStyle(el);
  for (const node of inlineNodes) {
    const txt = normalizeImportedText(node.textContent || "");
    if (!txt) continue;
    const cs = win.getComputedStyle(node);

    if (
      cs.color !== base.color ||
      cs.fontWeight !== base.fontWeight ||
      cs.fontStyle !== base.fontStyle ||
      cs.textDecorationLine !== base.textDecorationLine ||
      cs.textTransform !== base.textTransform ||
      cs.letterSpacing !== base.letterSpacing ||
      (parseFloat(cs.borderBottomWidth) || 0) > 0 ||
      (parseFloat(cs.borderTopWidth) || 0) > 0
    ) {
      return true;
    }
  }
  return false;
}

function hasPseudoVisualStyle(pseudoStyle) {
  if (!pseudoStyle) return false;
  const content = String(pseudoStyle.content || "").trim();
  const hasContent =
    content &&
    content !== "none" &&
    content !== "normal" &&
    content !== '""' &&
    content !== "''";
  const hasBg =
    pseudoStyle.backgroundImage !== "none" ||
    parseColor(pseudoStyle.backgroundColor) !== "transparent";
  const hasBorder = hasAnyBorder(pseudoStyle);
  const hasShadow = pseudoStyle.boxShadow && pseudoStyle.boxShadow !== "none";
  return hasContent || hasBg || hasBorder || hasShadow;
}

function hasPseudoLiteralContent(pseudoStyle) {
  const content = String(pseudoStyle?.content || "").trim();
  if (!content || content === "none" || content === "normal") return false;
  if (content === '""' || content === "''") return false;
  return true;
}

function parseCssLengthValue(raw, base) {
  const src = String(raw || "").trim().toLowerCase();
  if (!src || src === "auto" || src === "none") return null;
  if (src.endsWith("%")) {
    const pct = parseFloat(src);
    if (!Number.isFinite(pct)) return null;
    return (pct / 100) * base;
  }
  if (src.endsWith("px")) {
    const px = parseFloat(src);
    return Number.isFinite(px) ? px : null;
  }
  const plain = parseFloat(src);
  return Number.isFinite(plain) ? plain : null;
}

function canVectorizePseudoStyle(pseudoStyle) {
  if (!hasPseudoVisualStyle(pseudoStyle)) return true;
  if (!pseudoStyle) return false;
  if (hasPseudoLiteralContent(pseudoStyle)) return false;

  const bgImg = pseudoStyle.backgroundImage;
  if (bgImg && bgImg !== "none" && !parseCssGradient(bgImg, 100, 100)) {
    return false;
  }
  if (pseudoStyle.boxShadow && pseudoStyle.boxShadow !== "none" && isComplexShadowValue(pseudoStyle.boxShadow)) {
    return false;
  }
  if (pseudoStyle.filter && pseudoStyle.filter !== "none") return false;
  if (pseudoStyle.backdropFilter && pseudoStyle.backdropFilter !== "none") return false;
  if (pseudoStyle.mixBlendMode && pseudoStyle.mixBlendMode !== "normal") return false;
  if (pseudoStyle.clipPath && pseudoStyle.clipPath !== "none") return false;
  if ((pseudoStyle.maskImage && pseudoStyle.maskImage !== "none") || (pseudoStyle.webkitMaskImage && pseudoStyle.webkitMaskImage !== "none")) {
    return false;
  }
  return true;
}

function extractPseudoShapeNode({
  pseudoStyle,
  pseudoType,
  elementRect,
  elementBounds,
  page,
  transform,
  scale,
  commonProps,
  el,
}) {
  if (!pseudoStyle || !hasPseudoVisualStyle(pseudoStyle)) return null;
  if (!canVectorizePseudoStyle(pseudoStyle)) return null;

  const position = String(pseudoStyle.position || "").toLowerCase();
  if (position && !["absolute", "relative", "fixed"].includes(position)) return null;

  const left = parseCssLengthValue(pseudoStyle.left, elementRect.width);
  const right = parseCssLengthValue(pseudoStyle.right, elementRect.width);
  const top = parseCssLengthValue(pseudoStyle.top, elementRect.height);
  const bottom = parseCssLengthValue(pseudoStyle.bottom, elementRect.height);

  let rawW = parseCssLengthValue(pseudoStyle.width, elementRect.width);
  let rawH = parseCssLengthValue(pseudoStyle.height, elementRect.height);
  if (!(rawW > 0) && Number.isFinite(left) && Number.isFinite(right)) {
    rawW = Math.max(0, elementRect.width - left - right);
  }
  if (!(rawH > 0) && Number.isFinite(top) && Number.isFinite(bottom)) {
    rawH = Math.max(0, elementRect.height - top - bottom);
  }

  const pseudoBorderSides = getBorderSides(pseudoStyle, 1).filter((s) => s.active);
  const pseudoHasBorder = pseudoBorderSides.length > 0;
  const pseudoBgColor = parseColor(pseudoStyle.backgroundColor);
  const pseudoHasBg = pseudoBgColor !== "transparent";
  const pseudoGrad = parseCssGradient(
    pseudoStyle.backgroundImage,
    Math.max(1, (rawW || 0) * scale),
    Math.max(1, (rawH || 0) * scale),
  );
  const pseudoHasGradient = !!pseudoGrad;

  if (!(rawW > 0)) {
    if (pseudoHasBg || pseudoHasGradient || pseudoHasBorder) rawW = elementRect.width;
  }
  if (!(rawH > 0)) {
    if (pseudoHasBg || pseudoHasGradient || pseudoHasBorder) {
      const borderDriven = Math.max(
        parseFloat(pseudoStyle.borderTopWidth) || 0,
        parseFloat(pseudoStyle.borderBottomWidth) || 0,
        parseFloat(pseudoStyle.borderLeftWidth) || 0,
        parseFloat(pseudoStyle.borderRightWidth) || 0,
      );
      rawH = borderDriven > 0 ? borderDriven : 1;
    }
  }

  if (!(rawW > 0) || !(rawH > 0)) return null;

  let rawX = elementRect.left;
  if (Number.isFinite(left)) rawX += left;
  else if (Number.isFinite(right)) rawX += elementRect.width - right - rawW;

  let rawY = elementRect.top;
  if (Number.isFinite(top)) rawY += top;
  else if (Number.isFinite(bottom)) rawY += elementRect.height - bottom - rawH;

  const x = transform.ox + (rawX - elementBounds.minX) * transform.scale;
  const y = transform.oy + (rawY - elementBounds.minY) * transform.scale;
  const w = Math.max(1, rawW * transform.scale);
  const h = Math.max(1, rawH * transform.scale);

  const node = {
    id: `pseudo-${pseudoType}-${nanoid(6)}`,
    type: "rect",
    name: inferSemanticShapeName({
      el,
      isCircle: false,
      hasBgColor: pseudoHasBg || pseudoHasGradient,
      hasBorder: pseudoHasBorder,
      x,
      y,
      w,
      h,
      page,
    }),
    x,
    y,
    w,
    h,
    radius: resolveCornerRadius(pseudoStyle.borderRadius, w, h, scale),
    layerEffects: extractDropShadowEffect(pseudoStyle.boxShadow),
    ...commonProps,
  };

  if (pseudoHasGradient && pseudoGrad) {
    Object.assign(node, pseudoGrad);
  } else if (pseudoHasBg) {
    node.fill = pseudoBgColor;
  } else {
    node.fill = "rgba(0,0,0,0)";
  }

  if (pseudoHasBorder) {
    node.stroke = pseudoBorderSides[0].color;
    node.strokeWidth =
      Math.max(
        parseFloat(pseudoStyle.borderTopWidth) || 0,
        parseFloat(pseudoStyle.borderRightWidth) || 0,
        parseFloat(pseudoStyle.borderBottomWidth) || 0,
        parseFloat(pseudoStyle.borderLeftWidth) || 0,
      ) * scale;
    node.strokeScaleEnabled = false;
  }

  return node;
}

function hasMeaningfulChildContent(el, win) {
  if (!el?.children?.length) return false;
  for (const child of el.children) {
    if (SKIP_TAGS.has(child.tagName)) continue;
    const tag = String(child.tagName || "").toLowerCase();
    if (["img", "svg", "video", "canvas", "input", "button", "a"].includes(tag)) {
      return true;
    }
    const txt = normalizeImportedText(child.innerText || child.textContent || "");
    if (txt.length > 0) return true;
    const cs = win.getComputedStyle(child);
    if (
      parseColor(cs.backgroundColor) !== "transparent" ||
      hasAnyBorder(cs) ||
      (cs.backgroundImage && cs.backgroundImage !== "none")
    ) {
      return true;
    }
  }
  return false;
}

function tokenSetFromElement(el) {
  const out = new Set();
  if (!el) return out;

  const push = (value) => {
    String(value || "")
      .toLowerCase()
      .split(/[^a-z0-9_-]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => out.add(t));
  };

  push(el.tagName || "");
  push(el.id || "");
  push(typeof el.className === "string" ? el.className : "");
  return out;
}

function hasAnyToken(tokens, candidates) {
  if (!tokens || !candidates) return false;
  for (const c of candidates) {
    if (tokens.has(c)) return true;
  }
  return false;
}

function inferSemanticTextName({ el, tag, text, fontSize, y, page }) {
  const tokens = tokenSetFromElement(el);
  const textValue = String(text || "").trim();
  const lowerText = textValue.toLowerCase();
  const t = String(tag || "").toUpperCase();
  const pageH = Math.max(1, page?.height || 1);

  if (hasAnyToken(tokens, ["headline", "title", "hero", "main-title"]) || t === "H1") {
    return "Headline";
  }
  if (hasAnyToken(tokens, ["subheadline", "subtitle", "sub-headline"]) || t === "H2") {
    return "Subheadline";
  }
  if (
    hasAnyToken(tokens, ["footer", "brand-tag", "hashtag", "tag", "brand"]) ||
    lowerText.startsWith("#")
  ) {
    return "Footer Tag";
  }
  if (hasAnyToken(tokens, ["description", "body", "copy", "caption"])) {
    return "Body Text";
  }
  if (fontSize >= 56) return "Headline";
  if (y >= pageH * 0.78 && fontSize <= 34) return "Footer Text";
  if (t === "P" || t === "SPAN" || t === "DIV") return "Text";
  return t || "Text";
}

function inferSemanticShapeName({
  el,
  isCircle,
  hasBgColor,
  hasBorder,
  x,
  y,
  w,
  h,
  page,
}) {
  const tokens = tokenSetFromElement(el);
  const pageArea = Math.max(1, (page?.width || 1) * (page?.height || 1));
  const area = Math.max(0, w * h);

  if (hasAnyToken(tokens, ["card", "panel", "container"]) && hasBgColor) {
    return "Card Background";
  }
  if (
    hasAnyToken(tokens, ["accent", "highlight", "line", "shape", "deco", "decor", "square", "dot"]) ||
    (area <= pageArea * 0.015 && (hasBgColor || hasBorder))
  ) {
    return "Accent Shape";
  }
  if (
    hasAnyToken(tokens, ["footer", "brand-tag", "hashtag", "tag"]) &&
    y > (page?.height || 0) * 0.72
  ) {
    return "Footer Tag";
  }
  if (hasBgColor && area > pageArea * 0.2) return "Section Background";
  return isCircle ? "Circle" : "Block";
}

function inferSemanticImageName(el) {
  const tokens = tokenSetFromElement(el);
  if (hasAnyToken(tokens, ["icon", "logo", "symbol"])) return "Icon";
  if (hasAnyToken(tokens, ["background", "bg", "pattern"])) return "Background Image";
  return "Image";
}

function inferSemanticRasterName(el) {
  const tokens = tokenSetFromElement(el);
  if (hasAnyToken(tokens, ["highlight", "accent", "line", "deco", "shape", "square", "dot"])) {
    return "Raster: Accent Shape";
  }
  if (hasAnyToken(tokens, ["background", "bg", "pattern", "grid"])) {
    return "Raster: Background";
  }
  if (hasAnyToken(tokens, ["card", "panel", "container"])) {
    return "Raster: Card Background";
  }
  return `Raster: ${el.tagName}.${el.className || "element"}`;
}

function parseComputedZIndex(cs) {
  if (!cs) return 0;
  if (!cs.zIndex || cs.zIndex === "auto") return 0;
  const n = parseInt(cs.zIndex, 10);
  return Number.isFinite(n) ? n : 0;
}

function createsStackingContext(cs) {
  if (!cs) return false;
  const positioned = cs.position && cs.position !== "static";
  if (positioned && cs.zIndex && cs.zIndex !== "auto") return true;
  if ((parseFloat(cs.opacity || "1") || 1) < 1) return true;
  if (cs.transform && cs.transform !== "none") return true;
  if (cs.filter && cs.filter !== "none") return true;
  if (cs.backdropFilter && cs.backdropFilter !== "none") return true;
  if (cs.mixBlendMode && cs.mixBlendMode !== "normal") return true;
  if (cs.isolation === "isolate") return true;
  if (cs.perspective && cs.perspective !== "none") return true;
  return false;
}

function getStackDepth(el, win) {
  let depth = 0;
  let cur = el?.parentElement || null;
  while (cur && cur !== win.document.body) {
    if (createsStackingContext(win.getComputedStyle(cur))) depth += 1;
    cur = cur.parentElement;
  }
  return depth;
}

function withImportMeta(node, baseMeta, localOrder = 0) {
  return {
    ...node,
    __importDomIndex: baseMeta.domIndex,
    __importLocalOrder: localOrder,
    __importZIndex: baseMeta.zIndex,
    __importStackDepth: baseMeta.stackDepth,
  };
}

function isImportTextName(name) {
  const s = String(name || "").toLowerCase();
  return s === "headline" || s === "subheadline" || s === "text" || s === "body text" || s === "footer text";
}

function reconstructImportedZOrder(nodes) {
  if (!Array.isArray(nodes) || nodes.length < 2) return nodes;
  const rank = (node) => {
    if (!node) return 0;
    if (node.name === "Page BG") return -1000;
    if (String(node.name || "").startsWith("Artboard BG")) return -900;
    if (String(node.name || "").startsWith("Raster:")) return -100;
    if (isImportTextName(node.name) || node.type === "text") return 100;
    return 0;
  };

  return [...nodes].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    const z = (a?.__importZIndex ?? 0) - (b?.__importZIndex ?? 0);
    if (z !== 0) return z;
    const sd = (a?.__importStackDepth ?? 0) - (b?.__importStackDepth ?? 0);
    if (sd !== 0) return sd;
    const di = (a?.__importDomIndex ?? 0) - (b?.__importDomIndex ?? 0);
    if (di !== 0) return di;
    const lo = (a?.__importLocalOrder ?? 0) - (b?.__importLocalOrder ?? 0);
    if (lo !== 0) return lo;
    return 0;
  });
}

function cleanupImportMeta(nodes) {
  if (!Array.isArray(nodes)) return nodes;
  return nodes.map((n) => {
    if (!n || typeof n !== "object") return n;
    const clone = { ...n };
    delete clone.__importDomIndex;
    delete clone.__importLocalOrder;
    delete clone.__importZIndex;
    delete clone.__importStackDepth;
    return clone;
  });
}

function extractStyledInlineRunNodes(el, win, bounds, transform, page, baseMeta, commonProps, ownerName) {
  const runs = [];
  const walker = win.document.createTreeWalker(el, win.NodeFilter.SHOW_TEXT);
  let textNode = null;
  let runOrder = 0;

  while ((textNode = walker.nextNode())) {
    const raw = String(textNode.textContent || "");
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text) continue;

    const range = win.document.createRange();
    range.selectNodeContents(textNode);
    const rect = range.getBoundingClientRect();
    if (!rect || rect.width < 0.5 || rect.height < 0.5) continue;

    const styleEl = textNode.parentElement || el;
    const cs = win.getComputedStyle(styleEl);
    const fontSize = Math.max(6, Math.round((parseFloat(cs.fontSize) || 16) * transform.scale));
    const lineH =
      (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2) /
        (parseFloat(cs.fontSize) || 16) || 1.2;

    const node = {
      id: "txt-run-" + nanoid(6),
      type: "text",
      name:
        ownerName ||
        inferSemanticTextName({
          el: styleEl,
          tag: styleEl.tagName,
          text,
          fontSize,
          y: transform.oy + (rect.top - bounds.minY) * transform.scale,
          page,
        }),
      x: transform.ox + (rect.left - bounds.minX) * transform.scale,
      y: transform.oy + (rect.top - bounds.minY) * transform.scale,
      text,
      fontSize,
      fontFamily: normalizeFontStack(cs.fontFamily),
      fill: parseColor(cs.color || "#000"),
      width: Math.max(8, rect.width * transform.scale + Math.max(4, fontSize * 0.2)),
      height: Math.max(8, rect.height * transform.scale + Math.max(4, fontSize * 0.2)),
      align: cs.textAlign || "left",
      letterSpacing: parseFloat(cs.letterSpacing) || 0,
      lineHeight: lineH,
      fontStyle:
        ((cs.fontWeight >= 600 ||
          cs.fontWeight === "bold" ||
          /bold/i.test(cs.fontFamily || ""))
          ? "bold "
          : "") + (cs.fontStyle === "italic" ? "italic" : ""),
      layerEffects: extractDropShadowEffect(cs.textShadow),
      ...commonProps,
    };

    runs.push(withImportMeta(node, baseMeta, 200 + runOrder));
    runOrder += 1;
  }

  return runs;
}

async function waitForFontStability(doc, win, timeoutMs = 6000) {
  if (!doc?.fonts) return;
  const defaultFamilies = new Set([
    "serif",
    "sans-serif",
    "monospace",
    "cursive",
    "fantasy",
    "system-ui",
    "ui-sans-serif",
    "ui-serif",
    "ui-monospace",
  ]);

  const familySet = new Set();
  const all = Array.from(doc.body?.querySelectorAll("*") || []).slice(0, 600);
  for (const el of all) {
    const ff = (win.getComputedStyle(el).fontFamily || "")
      .split(",")[0]
      .replace(/['"]/g, "")
      .trim();
    if (!ff) continue;
    if (defaultFamilies.has(ff.toLowerCase())) continue;
    familySet.add(ff);
  }

  const timed = (promise, ms) =>
    Promise.race([
      promise,
      new Promise((resolve) => setTimeout(resolve, ms)),
    ]);

  try {
    const loads = [...familySet].map((ff) => doc.fonts.load(`16px "${ff}"`));
    await timed(Promise.allSettled(loads), timeoutMs);
    await timed(doc.fonts.ready, timeoutMs);
    await new Promise((r) => win.requestAnimationFrame(() => win.requestAnimationFrame(r)));
  } catch {
    // Ignore font load failures and continue with fallback fonts.
  }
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
    logger.log(`🎯 Using body CSS dimensions: ${bodyWidth}x${bodyHeight}`);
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
      logger.log(`🎯 Using wrapper '${wrapper.className || wrapper.tagName}' dimensions: ${wWidth}x${wHeight} at (${wRect.left}, ${wRect.top})`);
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

function resolveFitTransform(srcW, srcH, page, fitMode) {
  const safeSrcW = Math.max(1, srcW || 1);
  const safeSrcH = Math.max(1, srcH || 1);
  let scale = 1;
  let ox = 0;
  let oy = 0;

  const pageDiffers =
    Math.abs((page?.width || safeSrcW) - safeSrcW) > 1 ||
    Math.abs((page?.height || safeSrcH) - safeSrcH) > 1;

  if (fitMode === "fit" && pageDiffers) {
    const sx = page.width / safeSrcW;
    const sy = page.height / safeSrcH;
    scale = Math.min(sx, sy) || 1;
    ox = (page.width - safeSrcW * scale) / 2;
    oy = (page.height - safeSrcH * scale) / 2;
  } else if (fitMode === "fill" && pageDiffers) {
    const sx = page.width / safeSrcW;
    const sy = page.height / safeSrcH;
    scale = Math.max(sx, sy) || 1;
    ox = (page.width - safeSrcW * scale) / 2;
    oy = (page.height - safeSrcH * scale) / 2;
  }

  return {
    scale: Number.isFinite(scale) ? scale : 1,
    ox: Number.isFinite(ox) ? ox : 0,
    oy: Number.isFinite(oy) ? oy : 0,
  };
}

function normalizeImportedBackgroundOrder(nodes, page) {
  if (!Array.isArray(nodes) || nodes.length === 0) return nodes;
  const bgIndex = nodes.findIndex((n) => n?.name === "Page BG");
  if (bgIndex < 0) return nodes;

  const near = (a, b, eps = 3) => Math.abs((a || 0) - (b || 0)) <= eps;
  const pageArea = Math.max(1, (page?.width || 1) * (page?.height || 1));
  const fullPageBlocks = [];
  const columnBgBlocks = [];
  const keep = [];

  nodes.forEach((node, idx) => {
    if (!node || idx === bgIndex) {
      keep.push(node);
      return;
    }
    const isSolidBlock =
      node.type === "rect" &&
      !node.parentId &&
      parseColor(node.fill || "transparent") !== "transparent" &&
      String(node.name || "").toLowerCase() !== "border segment";

    const isFullPageBlock =
      isSolidBlock &&
      near(node.x, 0) &&
      near(node.y, 0) &&
      near(node.w, page.width) &&
      near(node.h, page.height);

    // Multi-panel / column backgrounds (e.g. 1080x1350 blocks inside 4320x1350 page).
    const blockArea = Math.max(0, (node.w || 0) * (node.h || 0));
    const isColumnBgBlock =
      isSolidBlock &&
      !isFullPageBlock &&
      near(node.y, 0, 4) &&
      (node.h || 0) >= (page.height || 0) * 0.92 &&
      (node.w || 0) >= (page.width || 0) * 0.12 &&
      blockArea >= pageArea * 0.12;

    if (isFullPageBlock) {
      fullPageBlocks.push({
        ...node,
        name: "Artboard BG",
        locked: true,
      });
    } else if (isColumnBgBlock) {
      columnBgBlocks.push({
        ...node,
        name: "Artboard Column BG",
        locked: true,
      });
    } else {
      keep.push(node);
    }
  });

  if (fullPageBlocks.length === 0 && columnBgBlocks.length === 0) return nodes;

  const pageBgNode = keep.find((n) => n?.name === "Page BG");
  const withoutPageBg = keep.filter((n) => n?.name !== "Page BG");
  // Global import stacking system:
  // 1) Full-page BG blocks (absolute bottom)
  // 2) Page BG
  // 3) Large column/panel BG blocks
  // 4) Remaining content layers
  const head = [];
  if (fullPageBlocks.length > 0) head.push(...fullPageBlocks);
  if (pageBgNode) head.push(pageBgNode);
  if (columnBgBlocks.length > 0) head.push(...columnBgBlocks);
  return [...head, ...withoutPageBg];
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

function buildStaticSignalProfile(html) {
  const src = String(html || "");
  const lower = src.toLowerCase();
  const count = (re) => (src.match(re) || []).length;

  const classTokenCounts = {};
  const classAttrRegex = /class\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = classAttrRegex.exec(src))) {
    const tokens = m[1]
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);
    for (const t of tokens) {
      classTokenCounts[t] = (classTokenCounts[t] || 0) + 1;
    }
  }
  const topTokens = Object.entries(classTokenCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([token, freq]) => ({ token, freq }));

  return {
    htmlLength: src.length,
    tags: {
      h1: count(/<h1\b/gi),
      h2: count(/<h2\b/gi),
      div: count(/<div\b/gi),
      span: count(/<span\b/gi),
      img: count(/<img\b/gi),
      svg: count(/<svg\b/gi),
      p: count(/<p\b/gi),
    },
    cssSignals: {
      linearGradient: count(/linear-gradient\s*\(/gi),
      multiBackgroundDecl:
        (lower.match(/background-image\s*:[^;]*linear-gradient[^;]*,[^;]*linear-gradient/gi) || [])
          .length,
      radialGradient: count(/radial-gradient\s*\(/gi),
      pseudoBefore: count(/::before|:before/gi),
      pseudoAfter: count(/::after|:after/gi),
      clipPath: count(/clip-path\s*:/gi),
      mask: count(/mask-image\s*:|-webkit-mask-image\s*:/gi),
      mixBlendMode: count(/mix-blend-mode\s*:/gi),
      backdropFilter: count(/backdrop-filter\s*:/gi),
      filter: count(/[^-]filter\s*:/gi),
      boxShadow: count(/box-shadow\s*:/gi),
      textShadow: count(/text-shadow\s*:/gi),
      zIndex: count(/z-index\s*:/gi),
    },
    semanticHints: {
      headline: count(/\bheadline\b/gi),
      subheadline: count(/\bsub-?headline\b|\bsubtitle\b/gi),
      footer: count(/\bfooter\b|\bbrand-tag\b|\bhashtag\b/gi),
      accent: count(/\baccent\b|\bhighlight\b|\bdeco?r\b|\bsquare\b|\bdot\b/gi),
      card: count(/\bcard\b|\bpanel\b|\bcontainer\b/gi),
    },
    topClassTokens: topTokens,
  };
}

function normalizeComparableText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function classifyAccentColorKind(color) {
  const rgb = parseRgbComponents(parseColor(color));
  if (!rgb) return "other";
  const { r, g, b } = rgb;

  const near = (a, c, t = 18) => Math.abs(a - c) <= t;
  if (r >= 150 && g <= 120 && b <= 120 && r - g >= 35) return "red";
  if (near(r, g) && near(g, b)) {
    if (r >= 215) return "light-gray";
    if (r >= 115) return "gray";
    return "dark";
  }
  if (r <= 90 && g <= 90 && b <= 90) return "dark";
  return "other";
}

function collectExpectedVisualContract(doc, win, bounds, page, fitMode) {
  const els = Array.from(doc.body.querySelectorAll("*"));
  const expectedAccents = [];
  const expectedBoldText = [];
  const pageArea = Math.max(1, (page?.width || 1) * (page?.height || 1));
  const { scale, ox, oy } = resolveFitTransform(
    Math.max(1, bounds?.width || 1),
    Math.max(1, bounds?.height || 1),
    page,
    fitMode,
  );

  for (const el of els) {
    if (SKIP_TAGS.has(el.tagName)) continue;
    if (!isVisible(el, win)) continue;

    const cs = win.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) continue;

    const normText = normalizeComparableText(el.innerText || el.textContent || "");
    if (normText) {
      const isBold =
        cs.fontWeight >= 600 ||
        cs.fontWeight === "bold" ||
        /bold/i.test(cs.fontFamily || "");
      if (isBold) {
        expectedBoldText.push({
          norm: normText.slice(0, 220),
          y: oy + (rect.top - bounds.minY) * scale,
          fontSize: Math.max(6, Math.round((parseFloat(cs.fontSize) || 16) * scale)),
        });
      }
    }

    if (normText) continue;
    if (hasMeaningfulChildContent(el, win)) continue;

    const bg = parseColor(cs.backgroundColor);
    const hasBg = bg !== "transparent";
    const borderSides = getBorderSides(cs, 1).filter((s) => s.active);
    const hasBorder = borderSides.length > 0;
    if (!hasBg && !hasBorder) continue;

    const w = Math.max(1, rect.width * scale);
    const h = Math.max(1, rect.height * scale);
    const x = ox + (rect.left - bounds.minX) * scale;
    const y = oy + (rect.top - bounds.minY) * scale;
    const area = w * h;
    if (area > pageArea * 0.03) continue;

    const sem = inferSemanticShapeName({
      el,
      isCircle: false,
      hasBgColor: hasBg,
      hasBorder,
      x,
      y,
      w,
      h,
      page,
    });
    const tokens = tokenSetFromElement(el);
    const likelyAccent =
      sem === "Accent Shape" ||
      hasAnyToken(tokens, ["accent", "highlight", "deco", "decor", "square", "dot", "line"]) ||
      area <= pageArea * 0.012 ||
      Math.min(w, h) <= 10;
    if (!likelyAccent) continue;

    const colorSource = hasBg ? bg : borderSides[0].color;
    expectedAccents.push({
      x,
      y,
      w,
      h,
      color: colorSource,
      colorKind: classifyAccentColorKind(colorSource),
      isLine: (h <= 8 && w >= h * 2.4) || (w <= 8 && h >= w * 2.4),
      isOutline: !hasBg && hasBorder,
    });
  }

  const dedupBold = [];
  const seenBold = new Set();
  for (const e of expectedBoldText) {
    const key = `${e.norm}|${Math.round(e.y / 6)}`;
    if (seenBold.has(key)) continue;
    seenBold.add(key);
    dedupBold.push(e);
  }

  return {
    accents: expectedAccents,
    textBold: dedupBold,
  };
}

function collectImportedAccentNodes(nodes) {
  if (!Array.isArray(nodes)) return [];
  const out = [];
  nodes.forEach((node, idx) => {
    if (!node || node.visible === false) return;
    if (node.type !== "rect") return;
    if (node.parentId) return;
    const name = String(node.name || "").toLowerCase();
    if (name !== "accent shape" && name !== "border segment") return;
    const w = Math.max(1, Number(node.w) || Number(node.width) || 1);
    const h = Math.max(1, Number(node.h) || Number(node.height) || 1);
    const colorSource =
      parseColor(node.fill || "transparent") !== "transparent"
        ? node.fill
        : node.stroke || "transparent";
    out.push({
      idx,
      id: node.id,
      x: Number(node.x) || 0,
      y: Number(node.y) || 0,
      w,
      h,
      isLine: (h <= 8 && w >= h * 2.4) || (w <= 8 && h >= w * 2.4),
      isOutline: parseColor(node.fill || "transparent") === "transparent" && !!node.stroke,
      colorKind: classifyAccentColorKind(colorSource),
    });
  });
  return out;
}

function findMatchingAccentIndex(expected, imported, usedIndices) {
  for (let i = 0; i < imported.length; i += 1) {
    if (usedIndices.has(i)) continue;
    const actual = imported[i];

    if (expected.isLine && !actual.isLine) continue;
    const colorMatch =
      expected.colorKind === "other" ||
      actual.colorKind === expected.colorKind ||
      (expected.colorKind === "gray" && actual.colorKind === "light-gray");
    if (!colorMatch) continue;

    const expectedCx = expected.x + expected.w / 2;
    const expectedCy = expected.y + expected.h / 2;
    const actualCx = actual.x + actual.w / 2;
    const actualCy = actual.y + actual.h / 2;
    const dist = Math.hypot(expectedCx - actualCx, expectedCy - actualCy);

    const sizeOk =
      Math.abs(expected.w - actual.w) <= Math.max(10, expected.w * 0.75) &&
      Math.abs(expected.h - actual.h) <= Math.max(10, expected.h * 0.75);
    const distOk = dist <= Math.max(18, Math.min(expected.w, expected.h) * 2);

    if (sizeOk && distOk) return i;
  }
  return -1;
}

function autoHealAccentShapes(nodes, expectedAccents) {
  if (!Array.isArray(nodes) || !Array.isArray(expectedAccents) || expectedAccents.length === 0) {
    return { nodes, added: 0, missing: 0 };
  }

  const importedAccents = collectImportedAccentNodes(nodes);
  const used = new Set();
  const missing = [];
  for (const expected of expectedAccents) {
    const matchedIdx = findMatchingAccentIndex(expected, importedAccents, used);
    if (matchedIdx >= 0) {
      used.add(matchedIdx);
    } else {
      missing.push(expected);
    }
  }

  if (missing.length === 0) return { nodes, added: 0, missing: 0 };

  const insertionIndex = (() => {
    if (importedAccents.length > 0) {
      return Math.min(
        nodes.length,
        Math.max(...importedAccents.map((a) => a.idx)) + 1,
      );
    }
    const firstText = nodes.findIndex((n) => n?.type === "text");
    return firstText >= 0 ? firstText : nodes.length;
  })();

  const addedNodes = missing.slice(0, 80).map((shape, i) => {
    const fallbackFill =
      shape.colorKind === "red"
        ? "#d73333"
        : shape.colorKind === "gray" || shape.colorKind === "light-gray"
          ? "#bfbfbf"
          : "#202020";

    const color = parseColor(shape.color || fallbackFill);
    const isOutline = shape.isOutline === true;
    return {
      id: `accent-heal-${nanoid(6)}`,
      type: "rect",
      name: "Accent Shape",
      x: shape.x,
      y: shape.y,
      w: Math.max(1, shape.w),
      h: Math.max(1, shape.h),
      radius: 0,
      fill: isOutline ? "transparent" : (color === "transparent" ? fallbackFill : color),
      stroke: isOutline ? (color === "transparent" ? "#202020" : color) : undefined,
      strokeWidth: isOutline ? 1 : undefined,
      opacity: 1,
      rotation: 0,
      visible: true,
      locked: false,
      __importDomIndex: Number.MAX_SAFE_INTEGER - 200 + i,
      __importLocalOrder: i,
      __importZIndex: 0,
      __importStackDepth: 0,
    };
  });

  const healed = [
    ...nodes.slice(0, insertionIndex),
    ...addedNodes,
    ...nodes.slice(insertionIndex),
  ];
  return { nodes: healed, added: addedNodes.length, missing: missing.length };
}

function autoHealTextWeight(nodes, expectedBoldText) {
  if (!Array.isArray(nodes) || !Array.isArray(expectedBoldText) || expectedBoldText.length === 0) {
    return { nodes, fixed: 0 };
  }

  let fixed = 0;
  const healed = nodes.map((node) => {
    if (!node || node.type !== "text") return node;
    const currentStyle = String(node.fontStyle || "");
    if (/\bbold\b/i.test(currentStyle)) return node;

    const nodeNorm = normalizeComparableText(node.text || "");
    if (!nodeNorm) return node;
    const nodeY = Number(node.y) || 0;
    const nodeSize = Number(node.fontSize) || 16;

    const hasExpectedBold = expectedBoldText.some((exp) => {
      if (!exp?.norm) return false;
      const textMatch =
        nodeNorm.includes(exp.norm) ||
        exp.norm.includes(nodeNorm) ||
        nodeNorm.slice(0, 48) === exp.norm.slice(0, 48);
      if (!textMatch) return false;
      if (Math.abs((exp.y || 0) - nodeY) > 72) return false;
      if (Math.abs((exp.fontSize || nodeSize) - nodeSize) > 18) return false;
      return true;
    });

    if (!hasExpectedBold) return node;
    fixed += 1;
    const italic = /\bitalic\b/i.test(currentStyle) ? "italic" : "";
    return {
      ...node,
      fontStyle: `bold ${italic}`.trim(),
    };
  });

  return { nodes: healed, fixed };
}

function runImportSelfCheckAndHeal(nodes, expectedContract) {
  if (!expectedContract) {
    return { nodes, report: { accentAdded: 0, textWeightFixed: 0 } };
  }

  const accentHeal = autoHealAccentShapes(nodes, expectedContract.accents || []);
  const textHeal = autoHealTextWeight(accentHeal.nodes, expectedContract.textBold || []);

  const report = {
    accentAdded: accentHeal.added,
    accentMissingEstimated: accentHeal.missing,
    textWeightFixed: textHeal.fixed,
  };

  if (report.accentAdded > 0 || report.textWeightFixed > 0) {
    logger.warn(
      `⚠️ Import self-check auto-healed: +${report.accentAdded} accent layers, ${report.textWeightFixed} text weight fixes`,
    );
  }

  return { nodes: textHeal.nodes, report };
}

function groupImportedAccentLayers(nodes, options = {}) {
  if (!Array.isArray(nodes) || nodes.length === 0) return { nodes, grouped: false, count: 0 };
  const minCount = Number.isFinite(options.minCount) ? options.minCount : 8;
  const groupName = options.groupName || "Accent Pattern";

  const candidates = nodes
    .map((node, idx) => ({ node, idx }))
    .filter(({ node }) => {
      if (!node || node.type === "group") return false;
      if (node.parentId) return false;
      if (node.visible === false) return false;
      const name = String(node.name || "").toLowerCase();
      return name === "accent shape" || name === "border segment";
    });

  if (candidates.length < minCount) return { nodes, grouped: false, count: candidates.length };

  const sorted = [...candidates].sort((a, b) => a.idx - b.idx);
  const segments = [];
  let segment = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const curr = sorted[i];
    const prev = sorted[i - 1];
    if (curr.idx === prev.idx + 1) {
      segment.push(curr);
    } else {
      segments.push(segment);
      segment = [curr];
    }
  }
  segments.push(segment);

  const bestSegment = segments
    .filter((s) => s.length >= minCount)
    .sort((a, b) => b.length - a.length)[0];
  if (!bestSegment) return { nodes, grouped: false, count: candidates.length };

  const minX = Math.min(...bestSegment.map(({ node }) => Number(node.x) || 0));
  const minY = Math.min(...bestSegment.map(({ node }) => Number(node.y) || 0));
  const firstIdx = Math.min(...bestSegment.map(({ idx }) => idx));
  const groupId = `grp-accent-${nanoid(6)}`;

  const groupedChildIds = bestSegment.map(({ node }) => node.id);
  const groupNode = {
    id: groupId,
    type: "group",
    name: groupName,
    x: minX,
    y: minY,
    opacity: 1,
    rotation: 0,
    visible: true,
    locked: false,
    children: groupedChildIds,
    expanded: false,
  };

  const candidateIdSet = new Set(groupedChildIds);
  const remapped = nodes.map((node) => {
    if (!node || !candidateIdSet.has(node.id)) return node;
    return {
      ...node,
      parentId: groupId,
      x: (Number(node.x) || 0) - minX,
      y: (Number(node.y) || 0) - minY,
    };
  });

  const out = [];
  remapped.forEach((node, idx) => {
    if (idx === firstIdx) out.push(groupNode);
    out.push(node);
  });
  return { nodes: out, grouped: true, count: groupedChildIds.length };
}

/**
 * 5. Core: DOM -> Nodes Mapping
 */
function extractNodes(doc, win, bounds, page, fitMode, includeBg = true) {
  const els = Array.from(doc.body.querySelectorAll("*"));
  const out = [];
  const compositeTextOwners = new WeakSet();
  const richRunOwners = new WeakSet();
  const COMPOSITE_TEXT_TAGS = new Set([
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "P",
    "LI",
    "BUTTON",
    "A",
    "BLOCKQUOTE",
  ]);

  const srcW = Math.max(1, bounds.width || 1);
  const srcH = Math.max(1, bounds.height || 1);

  const { scale, ox, oy } = resolveFitTransform(srcW, srcH, page, fitMode);

  const globalGradient = detectPageGradient(doc, win);

  if (includeBg) {
    const bcs = win.getComputedStyle(doc.body);
    let bg = bcs.backgroundColor;
    if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") {
       bg = detectAdaptiveFallbackBackground(doc, win);
       logger.log(`🎨 Adaptive BG fallback selected: ${bg}`);
    }

    const bgNode = {
      id: "bg-base-" + nanoid(6),
      type: "rect", name: "Page BG",
      x: 0, y: 0, w: page.width || 1080, h: page.height || 1350,
      stroke: null, opacity: 1, rotation: 0,
      locked: true, visible: true, zIndex: -999
    };

    if (globalGradient) {
       const gradProps = parseCssGradient(globalGradient.css, page.width, page.height);
       if (gradProps) Object.assign(bgNode, gradProps);
       else bgNode.fill = parseColor(bg);
    } else {
       bgNode.fill = parseColor(bg);
    }
    
    out.push(
      withImportMeta(
        bgNode,
        {
          domIndex: -1,
          zIndex: parseComputedZIndex(bcs),
          stackDepth: 0,
        },
        0,
      ),
    );
  }

  let domIndex = 0;
  for (const el of els) {
    const currentDomIndex = domIndex;
    domIndex += 1;
    if (SKIP_TAGS.has(el.tagName)) continue;
    if (!isVisible(el, win)) continue;

    const r = el.getBoundingClientRect();
    const cs = win.getComputedStyle(el);
    const tag = el.tagName;
    const baseMeta = {
      domIndex: currentDomIndex,
      zIndex: parseComputedZIndex(cs),
      stackDepth: getStackDepth(el, win),
    };
    let localOrder = 0;
    const pushNode = (node, forceOrder = null) => {
      const ord = forceOrder ?? localOrder;
      if (forceOrder === null) localOrder += 1;
      out.push(withImportMeta(node, baseMeta, ord));
    };
    const isInsideRichRunOwner = (() => {
      let p = el.parentElement;
      while (p) {
        if (richRunOwners.has(p)) return true;
        p = p.parentElement;
      }
      return false;
    })();

    let x = ox + (r.left - bounds.minX) * scale;
    let y = oy + (r.top - bounds.minY) * scale;
    let w = r.width * scale;
    let h = r.height * scale;
    
    // Check validity - ensure positive dimensions
    if (isNaN(x) || isNaN(y) || isNaN(w) || isNaN(h)) continue;
    w = Math.max(1, w);
    h = Math.max(1, h);

    let blurRadius = 0;
    if (cs.filter && cs.filter.includes("blur")) {
      const bMatch = cs.filter.match(/blur\((\d+(?:\.\d+)?)px\)/);
      if (bMatch) blurRadius = (parseFloat(bMatch[1]) || 0) * scale;
    }

    let blendMode = undefined;
    if (cs.mixBlendMode && cs.mixBlendMode !== "normal") {
       blendMode = cs.mixBlendMode;
    }

    // Common properties for all nodes
    const commonProps = {
      draggable: true,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: parseFloat(cs.opacity || "1"),
      listening: true, // Ensure it can catch events
      perfectDrawEnabled: false, // Performance optimization
      hitStrokeWidth: 10, // Easier selection for thin items
      locked: false, 
      visible: true,
      blurRadius,
      blendMode,
    };

    let pseudoBeforeNode = null;
    let pseudoAfterNode = null;
    try {
      const beforeStyle = win.getComputedStyle(el, "::before");
      const afterStyle = win.getComputedStyle(el, "::after");
      pseudoBeforeNode = extractPseudoShapeNode({
        pseudoStyle: beforeStyle,
        pseudoType: "before",
        elementRect: r,
        elementBounds: bounds,
        page,
        transform: { scale, ox, oy },
        scale,
        commonProps,
        el,
      });
      pseudoAfterNode = extractPseudoShapeNode({
        pseudoStyle: afterStyle,
        pseudoType: "after",
        elementRect: r,
        elementBounds: bounds,
        page,
        transform: { scale, ox, oy },
        scale,
        commonProps,
        el,
      });
    } catch {
      pseudoBeforeNode = null;
      pseudoAfterNode = null;
    }
    const pushPseudoVisuals = () => {
      if (el.dataset?.importRasterizedVisual === "1") return;
      if (pseudoBeforeNode) pushNode(pseudoBeforeNode, 180);
      if (pseudoAfterNode) pushNode(pseudoAfterNode, 360);
    };
    
    // Ensure minimum dimensions for hit detection
    if (w < 1) w = 1;
    if (h < 1) h = 1;

    if (tag === "IMG") {
      const src = el.getAttribute("src");
      if (src) {
        // Use display dimensions from getBoundingClientRect
        // These already account for CSS styling (object-fit, transforms, etc.)
        pushNode({
          id: "img-" + nanoid(6),
          type: "image", name: inferSemanticImageName(el),
          x, y, w, h,
          src,
          layerEffects: extractDropShadowEffect(cs.boxShadow),
          ...commonProps,
          hitStrokeWidth: 20, // Extra hitbox for images
        });
      }
      pushPseudoVisuals();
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
       pushNode({
         id: "icon-" + nanoid(6),
         type: "icon",
         name: "Icon",
         x, y, w, h,
         svgFull: svgFull,           // Full SVG with all attributes for export
         svgContent: el.innerHTML,   // Inner paths for backward compat
         viewBox: viewBox,           // Original viewBox
         fill: fillColor,
         layerEffects: extractDropShadowEffect(cs.boxShadow),
         ...commonProps
       });
       logger.log(`  ✅ Extracted icon at (${x},${y}) size ${w}x${h}`);
       pushPseudoVisuals();
       continue;
    }

    let directText = "";
    el.childNodes.forEach((c) => {
      if (c.nodeType === Node.TEXT_NODE) directText += c.textContent || "";
      if (c.nodeType === Node.ELEMENT_NODE && c.tagName === "BR") directText += "\n";
    });
    directText = normalizeImportedText(directText);

    const hasBr = !!el.querySelector("br");
    const hasInlineStyleRuns = hasStyledInlineRuns(el, win);
    const shouldUseCompositeText =
      (COMPOSITE_TEXT_TAGS.has(tag) && !hasInlineStyleRuns) ||
      ((!directText || hasBr) &&
        (tag === "DIV" || tag === "SPAN") &&
        !hasTextualBlockChildren(el, win) &&
        !hasInlineStyleRuns);

    const visualHandledByRaster = el.dataset?.importRasterizedVisual === "1";
    let nodeText = shouldUseCompositeText ? collectInlineAwareText(el) : directText;
    if (visualHandledByRaster) {
      // If this element was already rasterized, avoid duplicate direct text output.
      nodeText = "";
    }
    if (isInsideRichRunOwner) {
      nodeText = "";
    }
    const fontSize = Math.max(6, Math.round((parseFloat(cs.fontSize) || 16) * scale));
    const semanticBaseName = inferSemanticTextName({
      el,
      tag,
      text: nodeText || (el.innerText || ""),
      fontSize,
      y,
      page,
    });
    if (!isInsideRichRunOwner && hasInlineStyleRuns && (COMPOSITE_TEXT_TAGS.has(tag) || tag === "DIV" || tag === "SPAN")) {
      const runNodes = extractStyledInlineRunNodes(
        el,
        win,
        bounds,
        { scale, ox, oy },
        page,
        baseMeta,
        commonProps,
        semanticBaseName,
      );
      if (runNodes.length > 0) {
        runNodes.forEach((n, idx) => pushNode(n, 300 + idx));
        richRunOwners.add(el);
        nodeText = "";
      }
    }
    if (shouldUseCompositeText && nodeText.length > 0) {
      compositeTextOwners.add(el);
    }

    // If parent paragraph/headline owns the text content, don't duplicate it on spans.
    const parentUsesCompositeText =
      !!el.parentElement && compositeTextOwners.has(el.parentElement);
    if (tag === "SPAN" && parentUsesCompositeText) {
      nodeText = "";
    }

    const bgImg = cs.backgroundImage;
    const bgClip = cs.webkitBackgroundClip || cs.backgroundClip;
    const isTextGradient = (bgClip === "text") && bgImg && bgImg.includes("gradient");

    if (nodeText.length > 0) {
       const lineH = (parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.2)) / (parseFloat(cs.fontSize) || 16) || 1.2;
       // CRITICAL FIX: Use actual DOM bounding box height (h) instead of calculated single-line height
       // This ensures multi-line text has correct hitbox covering all lines
       const textHeight = Math.max(h, fontSize * lineH) + Math.max(4, fontSize * 0.2);
       const textWidth = Math.max(w, fontSize * 0.6) + Math.max(6, fontSize * 0.25);

       const textNode = {
         id: "txt-" + nanoid(6),
         type: "text", name: semanticBaseName,
         x, y,
         text: nodeText,
         fontSize,
         fontFamily: normalizeFontStack(cs.fontFamily),
         fill: parseColor(cs.color || "#000"),
         width: textWidth,
         height: textHeight,
         align: cs.textAlign || 'left',
         letterSpacing: parseFloat(cs.letterSpacing) || 0,
         lineHeight: lineH,
         fontStyle:
           ((cs.fontWeight >= 600 ||
             cs.fontWeight === "bold" ||
             /bold/i.test(cs.fontFamily || ""))
             ? "bold "
             : "") + (cs.fontStyle === "italic" ? "italic" : ""),
         layerEffects: extractDropShadowEffect(cs.textShadow),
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
         const grad = parseCssGradient(bgImg, w, fontSize * 1.5); 
         if (grad) {
            Object.assign(textNode, grad);
            textNode.fillPriority = grad.fillPriority || 'linear-gradient'; 
         }
       }

       pushNode(textNode);
    }

    const bg = cs.backgroundColor;
    const bgParsed = parseColor(bg);
    const bgGradient = parseCssGradient(bgImg, w, h);
    let hasBgColor = bgParsed !== "transparent";
    let hasGradient = !!bgGradient;
    
    // Check border with per-side fidelity (shorthand borderColor can differ per side).
    const borderSides = getBorderSides(cs, scale);
    const activeBorderSides = borderSides.filter((s) => s.active);
    let hasBorder = activeBorderSides.length > 0;
    const hasAsymmetricBorderNow = hasAsymmetricBorder(cs);
    if (visualHandledByRaster) {
      hasBgColor = false;
      hasGradient = false;
      hasBorder = false;
    }
    
    if (isTextGradient) {
       pushPseudoVisuals();
       continue; 
    }

    if (hasGradient && globalGradient && bgImg === globalGradient.css) {
        if (w >= page.width * 0.9 && h >= page.height * 0.9) {
           pushPseudoVisuals();
           continue; 
        }
    }

    // Add rect for background/border
    if (hasBgColor || hasGradient || hasBorder) {
       // Preserve corner/L-shape borders by creating side segments instead of full-box stroke.
       if (hasBorder && hasAsymmetricBorderNow) {
         const pushSeg = (sx, sy, sw, sh, idx, color) => {
           if (sw <= 0 || sh <= 0) return;
           pushNode({
             id: `border-seg-${nanoid(6)}-${idx}`,
             type: "rect",
             name: "Accent Shape",
             x: sx,
             y: sy,
             w: sw,
             h: sh,
             fill: color,
             radius: 0,
             ...commonProps,
           });
         };
         const top = borderSides.find((s) => s.key === "top");
         const right = borderSides.find((s) => s.key === "right");
         const bottom = borderSides.find((s) => s.key === "bottom");
         const left = borderSides.find((s) => s.key === "left");

         const pushAllBorderSegments = () => {
           if (top?.active) pushSeg(x, y, w, top.width, 0, top.color);
           if (right?.active) pushSeg(x + w - right.width, y, right.width, h, 1, right.color);
           if (bottom?.active) pushSeg(x, y + h - bottom.width, w, bottom.width, 2, bottom.color);
           if (left?.active) pushSeg(x, y, left.width, h, 3, left.color);
         };

         // Border-only element (e.g., corner brackets).
         if (!hasBgColor && !hasGradient) {
           pushAllBorderSegments();
           pushPseudoVisuals();
           continue;
         }

         // Elements with fill + asymmetric border should keep fill as one block,
         // and borders as side segments (instead of incorrect full-box stroke).
         const borderRadius = resolveCornerRadius(cs.borderRadius, w, h, scale);

         const baseNode = {
           id: "rect-" + nanoid(6),
           type: "rect",
           name: inferSemanticShapeName({
             el,
             isCircle: borderRadius >= Math.min(w, h) * 0.5 - 1,
             hasBgColor,
             hasBorder,
             x,
             y,
             w,
             h,
             page,
           }),
           x, y, w, h,
           radius: borderRadius,
           layerEffects: extractDropShadowEffect(cs.boxShadow),
           ...commonProps
         };
         if (hasGradient) {
           if (bgGradient) Object.assign(baseNode, bgGradient);
           else baseNode.fill = parseColor(bg || "transparent");
         } else {
           baseNode.fill = parseColor(bg || "transparent");
         }

         if (nodeText.length > 0) {
           const txtNode = out.pop();
           pushNode(baseNode);
           pushAllBorderSegments();
           pushNode(txtNode);
         } else {
           pushNode(baseNode);
           pushAllBorderSegments();
         }
         pushPseudoVisuals();
         continue;
       }

       // Calculate border-radius correctly (handle percentage values like "50%")
       const borderRadius = resolveCornerRadius(cs.borderRadius, w, h, scale);
       
       // Determine if this is a circle/ellipse (border-radius >= half of min dimension)
       const isCircle = borderRadius >= Math.min(w, h) * 0.5 - 1;
       
       const node = {
         id: "rect-" + nanoid(6),
         type: "rect",
         name: inferSemanticShapeName({
           el,
           isCircle,
           hasBgColor,
           hasBorder,
           x,
           y,
           w,
           h,
           page,
         }),
         x, y, w, h,
         radius: borderRadius,
         layerEffects: extractDropShadowEffect(cs.boxShadow),
         ...commonProps
       };

       if (hasGradient) {
         if (bgGradient) Object.assign(node, bgGradient);
         else node.fill = parseColor(bg || "transparent"); 
       } else if (hasBgColor) {
         node.fill = parseColor(bg);
       } else {
         // Border-only element (no fill) or element with no visual fill/border but content
         node.fill = "rgba(0,0,0,0)"; // Transparent fill for hit detection
       }

       if (hasBorder) {
         node.stroke = activeBorderSides[0].color;
         node.strokeWidth =
          Math.max(
            parseFloat(cs.borderTopWidth) || 0,
            parseFloat(cs.borderRightWidth) || 0,
            parseFloat(cs.borderBottomWidth) || 0,
             parseFloat(cs.borderLeftWidth) || 0
           ) * scale;
         node.strokeScaleEnabled = false; // Don't scale border width
       }

       if (nodeText.length > 0) {
          const txtNode = out.pop();
          pushNode(node);
          pushNode(txtNode);
       } else {
          pushNode(node);
       }
    }

    pushPseudoVisuals();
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
      
      await new Promise(r => setTimeout(r, 1200)); // Initial style/network settle
      await waitForFontStability(doc, win, 7000);

      // Deterministic mode: finish all running animations so we capture final visual state.
      try {
        const animations = doc.getAnimations ? doc.getAnimations({ subtree: true }) : [];
        animations.forEach((anim) => {
          try { anim.finish(); } catch (e) { /* ignore */ }
        });
      } catch (e) {
        logger.warn("Animation finishing failed in import sandbox:", e?.message || e);
      }

      // Let style/layout settle after forcing animation completion.
      await new Promise((r) => win.requestAnimationFrame(() => win.requestAnimationFrame(r)));
      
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
  logger.log("🟢 importHtmlToNodes START", options);
  
  const {
    viewportW, viewportH,
    pageW, pageH,
    customW, customH,
    fitMode,  
    fidelityMode = "strict",
    includeBg = true,
    inlineImages = true,
    selfCheck = true,
    autoGroupAccents = true,
  } = options;

  const normalizedPageW = Number.isFinite(pageW) && pageW > 0 ? pageW : customW;
  const normalizedPageH = Number.isFinite(pageH) && pageH > 0 ? pageH : customH;
  const normalizedViewportW =
    Number.isFinite(viewportW) && viewportW > 0 ? viewportW : normalizedPageW;
  const normalizedViewportH =
    Number.isFinite(viewportH) && viewportH > 0 ? viewportH : normalizedPageH;

  if (!Number.isFinite(normalizedPageW) || !Number.isFinite(normalizedPageH)) {
    throw new Error("Invalid HTML import size.");
  }

  logger.log("🟡 Building iframe...");
  const { iframe, doc, win } = await buildIFrame(html, normalizedViewportW, normalizedViewportH);
  logger.log("✅ Iframe built");
  
  // Re-detect with official viewport to be safe
  logger.log("🟡 Detecting artboard...");
  const bounds = detectArtboard(doc, win); 
  logger.log("✅ Artboard detected:", bounds);
  
  // Capture dimensions needed for rasterization
  const captureW = bounds.width;
  const captureH = bounds.height;
  const page = { width: normalizedPageW, height: normalizedPageH };
  const expectedVisualContract = selfCheck
    ? collectExpectedVisualContract(doc, win, bounds, page, fitMode)
    : null;
  if (expectedVisualContract) {
    logger.log(
      `🧪 Self-check baseline: ${expectedVisualContract.accents.length} accents, ${expectedVisualContract.textBold.length} bold text hints`,
    );
  }

  // Convert icon fonts to SVG before rasterization
  logger.log("🔄 Converting icon fonts to SVG...");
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
  logger.log("🔵 Skipping full body capture to preserve editable layers");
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
        w: normalizedPageW, h: normalizedPageH,
        src: bodyDataUrl,
        opacity: 1, rotation: 0,
        locked: true, visible: true,
        zIndex: -1000
      };
      logger.log("  ✅ Full body captured successfully!");
    }
  } catch (err) {
    logger.warn("  ⚠️ Full body capture failed, using hybrid approach", err.message);
  }
  */

  // SMART RASTERIZATION STRATEGY
  // Instead of hardcoding class names, intelligently detect elements that need rasterization
  // based on their CSS properties (blur, complex gradients, backdrop-filter, etc.)
  
  logger.log("🔵 Scanning for complex visual elements...");
  const bgRasterNodes = [];
  const rasterTransform = resolveFitTransform(bounds.width, bounds.height, page, fitMode);
  
  const getUnsupportedReasons = (el, cs) => {
    const reasons = [];
    const bgImg = cs.backgroundImage;
    if (bgImg && bgImg !== "none") {
      const layers = splitCssTopLevelList(bgImg);
      if (layers.length > 1) reasons.push("multi-background");
      const rect = el.getBoundingClientRect();
      const gradProps = parseCssGradient(
        bgImg,
        Math.max(1, rect.width * rasterTransform.scale),
        Math.max(1, rect.height * rasterTransform.scale),
      );
      if (bgImg.includes("gradient") && !gradProps) reasons.push("unsupported-gradient");
    }
    if (cs.clipPath && cs.clipPath !== "none") reasons.push("clip-path");
    if ((cs.maskImage && cs.maskImage !== "none") || (cs.webkitMaskImage && cs.webkitMaskImage !== "none")) {
      reasons.push("mask");
    }
    if (cs.backgroundBlendMode && cs.backgroundBlendMode !== "normal") reasons.push("background-blend");
    if (cs.filter && cs.filter !== "none") reasons.push("filter");
    if (cs.backdropFilter && cs.backdropFilter !== "none") reasons.push("backdrop-filter");
    if (cs.mixBlendMode && cs.mixBlendMode !== "normal") reasons.push("mix-blend");
    if (cs.boxShadow && cs.boxShadow !== "none" && isComplexShadowValue(cs.boxShadow)) {
      reasons.push("box-shadow");
    }
    if (cs.textShadow && cs.textShadow !== "none" && isComplexShadowValue(cs.textShadow)) {
      reasons.push("text-shadow");
    }
    if (fidelityMode === "strict" && cs.transform && cs.transform !== "none") reasons.push("transform");

    try {
      const before = win.getComputedStyle(el, "::before");
      const after = win.getComputedStyle(el, "::after");
      const beforeVisual = hasPseudoVisualStyle(before);
      const afterVisual = hasPseudoVisualStyle(after);
      if (
        (beforeVisual && !canVectorizePseudoStyle(before)) ||
        (afterVisual && !canVectorizePseudoStyle(after))
      ) {
        reasons.push("pseudo");
      }
    } catch {
      // ignore pseudo-style lookup failures
    }

    return reasons;
  };

  // Helper: Check if element should be rasterized
  const shouldRasterize = (el, cs) => {
    // Direct icon nodes should stay vector/editable.
    const tag = el.tagName.toLowerCase();
    const isDirectIcon =
      tag === "svg" ||
      tag === "i" ||
      Array.from(el.classList || []).some((c) => c.startsWith("ri-"));
    if (isDirectIcon) {
      logger.log(`  🚫 Skipping rasterization (direct icon node): ${el.tagName}.${el.className || "(no class)"}`);
      return false;
    }

    // Detect direct text presence. Keep text layers editable by default.
    let hasText = false;
    for (const c of el.childNodes) {
      if (c.nodeType === 3 && c.textContent.trim().length > 0) {
        hasText = true;
        break;
      }
    }
    const unsupportedReasons = getUnsupportedReasons(el, cs);
    const hasUnsupported = unsupportedReasons.length > 0;
    if (hasText) {
      const hardTextReasons = unsupportedReasons.filter(
        (reason) => !["pseudo", "transform", "text-shadow"].includes(reason),
      );
      if (hardTextReasons.length === 0) {
        return false;
      }
    } else if (!(fidelityMode === "strict" && hasUnsupported)) {
      return false;
    }

    // Skip if element is interactive (button, link, input)
    if (['a', 'button', 'input', 'select', 'textarea'].includes(tag)) return false;

    // Strict mode: rasterize anything with unsupported visual features.
    if (hasUnsupported) return true;

    // Rasterize if has blur filter
    if (cs.filter && cs.filter !== 'none' && cs.filter.includes('blur')) {
      return true;
    }
    
    // Rasterize if has backdrop-filter (glassmorphism)
    if (cs.backdropFilter && cs.backdropFilter !== 'none') {
      return true;
    }
    
    // Rasterize if has mix-blend-mode
    if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') {
      return true;
    }

    // Rasterize if mask-image is used (fade/dot masks etc.)
    const bgImg = cs.backgroundImage;
    const maskImage = cs.maskImage || cs.webkitMaskImage;
    if (maskImage && maskImage !== 'none') {
      return true;
    }
    
    // Rasterize only for gradients we cannot map into native shape gradient props.
    if (bgImg && bgImg !== 'none') {
      const gradProps = parseCssGradient(bgImg, Math.max(1, el.clientWidth), Math.max(1, el.clientHeight));
      if (bgImg.includes("gradient") && !gradProps) return true;
      const layers = splitCssTopLevelList(bgImg);
      if (layers.length > 1 && !gradProps) return true;
      const firstLayer = layers[0] || "";
      if (/^linear-gradient\(/i.test(firstLayer)) {
        const inside = firstLayer.match(/linear-gradient\(([\s\S]*)\)/i)?.[1] || "";
        const parts = splitCssTopLevelList(inside).map((p) => p.trim()).filter(Boolean);
        const stopParts = parts.length > 0 && parseGradientAngle(parts[0]) !== null ? parts.slice(1) : parts;
        if (stopParts.length > 2 && !gradProps) return true;
      }
    }
    
    // DON'T rasterize border-only elements - extractNodes will handle them as editable rects
    const hasBorder = hasAnyBorder(cs);
    const hasBg = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    
    if (hasBorder && !hasBg && !bgImg) {
      // Border-only elements are now handled with per-side editable vectors.
      return false;
    }
    
    // Keep simple solid decorative shapes as editable vectors.
    // These include accent squares/lines/dots and should NOT be rasterized.
    const hasContentChildren = hasMeaningfulChildContent(el, win);
    if (!hasText && !hasContentChildren && hasBg && !bgImg) {
      return false;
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
        logger.log(`  � Marked for rasterization: ${el.tagName}.${el.className || '(no class)'}`);
      }
    }
  }
  
  // Rasterize identified elements
  logger.log(`🔵 Rasterizing ${elementsToRasterize.length} complex elements...`);
  for (const el of elementsToRasterize) {
    try {
      const rasterDomIndex = allElements.indexOf(el);
      // Get element's actual bounding rect for proper sizing
      const elRect = el.getBoundingClientRect();
      // Use element's natural position relative to artboard (allow negative for off-canvas elements)
      const naturalX = elRect.left - bounds.minX;
      const naturalY = elRect.top - bounds.minY;
      // Use element's natural size (don't clamp - allow blurred elements to extend)
      const elW = Math.max(1, elRect.width);
      const elH = Math.max(1, elRect.height);
      const elX = rasterTransform.ox + naturalX * rasterTransform.scale;
      const elY = rasterTransform.oy + naturalY * rasterTransform.scale;
      const scaledW = Math.max(1, elW * rasterTransform.scale);
      const scaledH = Math.max(1, elH * rasterTransform.scale);
      
      const hasChildren = hasMeaningfulChildContent(el, win);
      const hiddenChildren = [];
      if (hasChildren) {
        // Capture only this element's own visual shell (BG/shadow/border),
        // while keeping child content editable as separate layers.
        for (const child of Array.from(el.children)) {
          hiddenChildren.push({
            element: child,
            originalVisibility: child.style.visibility,
          });
          child.style.visibility = "hidden";
        }
        await new Promise((r) => setTimeout(r, 20));
      }
      
      // Pass element directly with its actual dimensions (not full artboard)
      const dataUrl = await rasterizeElement(doc, el, elW, elH);
      
      if (hiddenChildren.length > 0) {
        hiddenChildren.forEach((state) => {
          state.element.style.visibility = state.originalVisibility;
        });
      }
      
      if (dataUrl) {
        // Use natural position and size - don't clamp to artboard
        // This preserves blurred elements that extend beyond artboard
        bgRasterNodes.push({
          id: "raster-" + nanoid(6),
          type: "image",
          name: inferSemanticRasterName(el),
          x: elX, y: elY,
          w: scaledW, h: scaledH,
          src: dataUrl,
          opacity: 1, rotation: 0,
          locked: true, visible: true,
          zIndex: -500,
          __importDomIndex: rasterDomIndex >= 0 ? rasterDomIndex : 0,
          __importLocalOrder: -10,
          __importZIndex: parseComputedZIndex(win.getComputedStyle(el)),
          __importStackDepth: getStackDepth(el, win),
        });
        
        logger.log(`  ✅ Rasterized: ${el.tagName}.${el.className || '(no class)'} at (${elX.toFixed(0)},${elY.toFixed(0)}) ${scaledW.toFixed(0)}x${scaledH.toFixed(0)}`);
        
        // Keep parent in DOM when it has children so children can still be extracted.
        // Mark parent visual as already rasterized to avoid duplicate rect export.
        if (hasChildren) {
          el.dataset.importRasterizedVisual = "1";
          logger.log("  ⚙️ Marked element visual as rasterized; child layers preserved");
        } else {
          el.remove(); // Remove simple leaf visual to prevent duplicates
        }
      }
    } catch (err) {
      logger.warn(`  ⚠️ Failed to rasterize ${el.tagName}:`, err.message);
    }
  }
  logger.log("🔵 Rasterization complete. Captured", bgRasterNodes.length, "layers");

  logger.log("🟡 Extracting nodes...");
  let nodes = extractNodes(doc, win, bounds, page, fitMode, fullBodyCapture ? false : includeBg);
  nodes = normalizeGlobalOpacityIfNeeded(nodes);
  logger.log("✅ Nodes extracted:", nodes.length);

  // Add Full Body Capture if available (best quality)
  if (fullBodyCapture) {
    logger.log("🎨 Using full body capture as background");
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

  // Safety fallback: if parsing/raster extraction produced nothing visible,
  // keep import usable by adding a single full-body raster layer.
  const nonBgNodes = nodes.filter((n) => n && n.name !== "Page BG");
  if (nonBgNodes.length === 0) {
    logger.warn("⚠️ HTML import produced no visible layers. Falling back to full-body raster.");
    const bodyDataUrl = await rasterizeElement(doc, "body", captureW, captureH);
    if (bodyDataUrl) {
      const fallbackNode = {
        id: "fallback-raster-" + nanoid(6),
        type: "image",
        name: "Imported HTML (Raster)",
        x: 0,
        y: 0,
        w: normalizedPageW,
        h: normalizedPageH,
        src: bodyDataUrl,
        opacity: 1,
        rotation: 0,
        locked: false,
        visible: true,
      };
      const pageBgIndex = nodes.findIndex((n) => n.name === "Page BG");
      if (pageBgIndex >= 0) nodes.splice(pageBgIndex + 1, 0, fallbackNode);
      else nodes.unshift(fallbackNode);
      logger.log("✅ Fallback raster layer added");
    } else {
      logger.warn("⚠️ Fallback raster capture failed");
    }
  }

  nodes = reconstructImportedZOrder(nodes);
  if (selfCheck && expectedVisualContract) {
    const healed = runImportSelfCheckAndHeal(nodes, expectedVisualContract);
    nodes = healed.nodes;
  }
  nodes = normalizeImportedBackgroundOrder(nodes, page);
  if (autoGroupAccents) {
    const grouped = groupImportedAccentLayers(nodes, { minCount: 8, groupName: "Accent Pattern" });
    nodes = grouped.nodes;
    if (grouped.grouped) {
      logger.log(`🗂️ Grouped ${grouped.count} accent layers into "${"Accent Pattern"}"`);
    }
  }
  nodes = cleanupImportMeta(nodes);

  logger.log("🟡 Inlining images:", inlineImages);
  if (inlineImages) {
    const imageNodes = nodes.filter((n) => n.type === "image" && !n.name.startsWith("Raster FX"));
    logger.log("  → Found", imageNodes.length, "images to inline");
    for (const im of imageNodes) {
      if (typeof im.src === "string" && !im.src.startsWith("data:")) {
        logger.log("  → Inlining:", im.src.substring(0, 50));
        im.src = await imgToDataURL(im.src);
      }
    }
  }
  logger.log("✅ Images inlined");

  logger.log("🟡 Cleaning up iframe");
  document.body.removeChild(iframe);
  logger.log("✅ Cleanup done");
  
  logger.log("🟢 importHtmlToNodes COMPLETE");
  return { nodes, detected: { width: bounds.width, height: bounds.height } };
}

export const __TEST_ONLY__ = {
  splitCssTopLevelList,
  parseGradient,
  parseCssGradient,
  parseGradientAngle,
  parseShadowLayer,
  canVectorizePseudoStyle,
  isComplexShadowValue,
  extractDropShadowEffect,
  inferSemanticTextName,
  inferSemanticShapeName,
  reconstructImportedZOrder,
  buildStaticSignalProfile,
  resolveCornerRadius,
  classifyAccentColorKind,
  runImportSelfCheckAndHeal,
  groupImportedAccentLayers,
};
