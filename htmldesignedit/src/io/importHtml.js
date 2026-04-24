import { logger } from "../utils/logger";
import { nanoid } from "nanoid";
import { toPng } from "html-to-image";

// Helper: Fetch icon SVG from Iconify API
async function fetchIconSVG(iconClass) {
  const match = iconClass.match(/ri-([\w-]+)/);
  if (!match) return null;
  
  const iconName = match[1];
  try {
    const response = await fetch(`https://api.iconify.design/ri/${iconName}.svg`, {
      method: 'GET',
      cache: 'force-cache'
    });
    if (response.ok) {
      const svgText = await response.text();
      logger.info(`  ✅ Fetched icon: ${iconName}`);
      return { svgText, iconName };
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

// Helper: Convert icon fonts to SVG in DOM (mutates DOM)
// Must be called BEFORE the main element walk
async function convertIconsToSVGInDOM(doc, win) {
  const iconElements = doc.querySelectorAll('[class*="ri-"]');
  logger.info(`🔍 Found ${iconElements.length} icon elements to convert`);
  
  let converted = 0;
  for (const iconEl of iconElements) {
    const iconClass = Array.from(iconEl.classList).find(c => c.startsWith('ri-'));
    if (!iconClass) continue;
    
    const result = await fetchIconSVG(iconClass);
    if (result) {
      const { svgText, iconName } = result;
      const cs = win.getComputedStyle(iconEl);
      
      const svg = parseAndSanitizeSvg(svgText, doc, win);
      
      if (svg) {
        // Get computed color (handle 'currentColor')
        const color = cs.color && cs.color !== 'currentColor' ? cs.color : '#ffffff';
        const size = cs.fontSize || '24px';
        
        // Apply size and color to SVG
        svg.setAttribute('width', size);
        svg.setAttribute('height', size);
        svg.style.width = size;
        svg.style.height = size;
        svg.style.display = 'inline-block';
        
        // Apply fill color to all paths inside SVG
        const paths = svg.querySelectorAll('path, circle, rect, polygon, line');
        paths.forEach(p => {
          p.setAttribute('fill', color);
          p.style.fill = color;
        });
        
        // Mark as converted icon for special handling during extraction
        svg.setAttribute('data-icon-name', iconName);
        svg.classList.add('converted-icon');
        
        // Replace icon element with SVG
        iconEl.replaceWith(svg);
        converted++;
      }
    }
  }
  
  logger.info(`✅ Converted ${converted}/${iconElements.length} icons to SVG`);
  return converted;
}

// Helper: Check if element has CSS filter that needs rasterization
function hasComplexFilter(computed) {
  const filter = computed.filter;
  if (!filter || filter === 'none') return false;
  // Blur, drop-shadow, and other filters need rasterization
  return filter.includes('blur') || filter.includes('drop-shadow') || filter.includes('saturate');
}

// Helper: Check if element is an icon font element
function isIconFontElement(el, computed) {
  const fontFamily = computed.fontFamily.toLowerCase();
  // Common icon font families
  const iconFonts = ['remixicon', 'fontawesome', 'material', 'ionicons', 'feather', 'icomoon'];
  return iconFonts.some(font => fontFamily.includes(font));
}

// Helper: Get pseudo-element content (for icon fonts)
function getPseudoContent(el, win) {
  try {
    const before = win.getComputedStyle(el, '::before');
    const after = win.getComputedStyle(el, '::after');
    
    // Get content property (removes quotes)
    const beforeContent = before.content;
    const afterContent = after.content;
    
    // Return the first non-empty content
    if (beforeContent && beforeContent !== 'none' && beforeContent !== '""' && beforeContent !== "''") {
      return { 
        content: beforeContent.replace(/['"]/g, ''), 
        fontFamily: before.fontFamily,
        fontSize: before.fontSize,
        color: before.color
      };
    }
    if (afterContent && afterContent !== 'none' && afterContent !== '""' && afterContent !== "''") {
      return { 
        content: afterContent.replace(/['"]/g, ''), 
        fontFamily: after.fontFamily,
        fontSize: after.fontSize,
        color: after.color
      };
    }
  } catch (e) {
    logger.warn('Could not get pseudo content:', e);
  }
  return null;
}

// Helper: Rasterize an element to data URL using canvas
async function rasterizeElement(el, rect, win) {
  try {
    // Use html-to-image if available, otherwise canvas approach
    const canvas = win.document.createElement('canvas');
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext('2d');
    
    // Clone the element and its styles
    const clone = el.cloneNode(true);
    clone.style.position = 'absolute';
    clone.style.left = '0';
    clone.style.top = '0';
    clone.style.margin = '0';
    
    // Create a container for rendering
    const container = win.document.createElement('div');
    container.style.cssText = `
      position: absolute;
      left: -9999px;
      top: -9999px;
      width: ${rect.width}px;
      height: ${rect.height}px;
      overflow: hidden;
    `;
    container.appendChild(clone);
    win.document.body.appendChild(container);
    
    // Use foreignObject to render HTML in SVG then to canvas
    const svgData = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${rect.width}" height="${rect.height}">
        <foreignObject width="100%" height="100%">
          <div xmlns="http://www.w3.org/1999/xhtml" style="width: 100%; height: 100%;">
            ${clone.outerHTML}
          </div>
        </foreignObject>
      </svg>
    `;
    
    const img = new Image();
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    container.remove();
    
    return canvas.toDataURL('image/png');
  } catch (e) {
    logger.warn('Could not rasterize element:', e);
    return null;
  }
}

// Helper: Extract <link> tags from HTML string (for stylesheets, fonts)
function extractLinkTags(htmlString) {
  const linkRegex = /<link[^>]*>/gi;
  const matches = htmlString.match(linkRegex) || [];
  return matches.join('\n');
}

// Helper: Extract <style> tags from HTML string
function extractStyleTags(htmlString) {
  const styleRegex = /<style[^>]*>[\s\S]*?<\/style>/gi;
  const matches = htmlString.match(styleRegex) || [];
  return matches.join('\n');
}

// FIX 1: Render Pipeline & Fix 2: Artboard Contract
export async function importHtmlString(htmlString, targetWidth = 1080, targetHeight = 1350) {
  logger.info("Starting HTML Import Pipeline...", { targetWidth, targetHeight });

  // Extract original stylesheets and styles from the HTML
  const originalLinks = extractLinkTags(htmlString);
  const originalStyles = extractStyleTags(htmlString);
  logger.info(`Extracted ${originalLinks.split('<link').length - 1} link tags from original HTML`);

  // 1. Create a VISIBLE Iframe (Critical Fix: No hidden display:none containers)
  // We position it Fixed top-left but allow it to render.
  // We can maybe push it off-screen visually if needed, but it MUST be "visible" to the browser engine.
  const iframe = document.createElement("iframe");
  Object.assign(iframe.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: `${targetWidth}px`,
    height: `${targetHeight}px`,
    border: "2px solid red", // Debug border to see it (removed in prod or helpful for user to see "Scanning")
    zIndex: "9999", // Ensure it's on top initially to allow rendering
    backgroundColor: "#ffffff",
    opacity: "1", // Explicit opacity
    pointerEvents: "none", // Don't block user clicks if possible, but for import usually we block UI.
  });

  // Sanity check: Remove any previous artifacts
  const existing = document.getElementById("import-sandbox");
  if (existing) document.body.removeChild(existing);
  
  iframe.id = "import-sandbox";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow.document;

  // 2. Strict Contract: Inject with constrained body
  // Include original stylesheets from the HTML for proper rendering (fonts, icons, etc.)
  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <!-- Original stylesheets from imported HTML (for fonts, icons, etc.) -->
        ${originalLinks}
        <!-- Fallback icon font stylesheets in case original HTML doesn't include them -->
        <link href="https://cdnjs.cloudflare.com/ajax/libs/remixicon/4.6.0/remixicon.min.css" rel="stylesheet">
        <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" rel="stylesheet">
        <!-- Original styles from imported HTML -->
        ${originalStyles}
        <style>
          /* Normalize & Reset */
          * { box-sizing: border-box; }
          html, body {
            margin: 0; padding: 0;
            width: ${targetWidth}px;
            height: ${targetHeight}px;
            overflow: hidden; /* Clip content outside artboard */
            background-color: white;
            font-family: sans-serif;
            -webkit-font-smoothing: antialiased;
          }
          /* Ensure images don't break layout */
          img { display: block; max-width: 100%; height: auto; }
        </style>
      </head>
      <body>
        <div id="root-context" style="width: 100%; height: 100%; position: relative;">
            ${htmlString}
        </div>
      </body>
    </html>
  `);
  doc.close();

  // 3. Wait for Resources (Images/Fonts)
  // This is crucial. If we read rects before layout settles, 'canvas blank'.
  // Also need to wait for icon fonts (RemixIcon, FontAwesome) to load
  await new Promise((resolve) => {
    // Basic timeout + load check
    iframe.onload = () => {
       logger.info("🖼️ Iframe loaded, waiting for fonts...");
       // Longer wait for icon fonts to load from CDN
       setTimeout(resolve, 1500);
    };
    // Fallback if onload missed
    setTimeout(resolve, 3000); 
  });
  
  // Extra wait for fonts to render
  logger.info("⏳ Waiting for fonts to fully render...");
  await new Promise(r => setTimeout(r, 500));

  // 3b. Convert icon fonts to SVG BEFORE the DOM walk
  // This replaces <i class="ri-xxx"> with actual <svg> elements
  logger.info("🔄 Converting icon fonts to SVG...");
  const convertedCount = await convertIconsToSVGInDOM(doc, iframe.contentWindow);
  logger.info(`🎨 Icon conversion complete: ${convertedCount} icons converted to SVG`);

  // 4. Parse DOM -> Nodes
  const nodes = [];
  let globalZ = 0;

  // We need to calculate ClientRects relative to the iframe's viewport (0,0)
  // Since we are IN the iframe contentWindow, basic getBoundingClientRect is correct for that window.
  
  const walker = document.createTreeWalker(
      doc.body, 
      NodeFilter.SHOW_ELEMENT 
  );

  let currentNode = walker.currentNode;
  
  // Collect all elements first to avoid walker exhaustion issues if we modify DOM (we won't, but safe practice)
  const elements = [currentNode];
  while(walker.nextNode()) elements.push(walker.currentNode);

  for (const el of elements) {
      if (el === doc.body || el.id === 'root-context') continue;

      const style = window.getComputedStyle(el); // Computed style from inside iframe (hopefully)
      // Note: window.getComputedStyle needs the element to be in THIS window context? 
      // Actually `el` is from `iframe.contentWindow.document`.
      // So we should use `iframe.contentWindow.getComputedStyle(el)`.
      const computed = iframe.contentWindow.getComputedStyle(el);

      const rect = el.getBoundingClientRect();
      
      // Visibility Check (Robust)
      if (
          computed.display === 'none' || 
          computed.visibility === 'hidden' || 
          parseFloat(computed.opacity) === 0 ||
          rect.width === 0 || 
          rect.height === 0
      ) {
          continue;
      }

      // Valid Node! 
      // Geometry relative to Artboard (0,0 top-left of iframe body)
      const x = rect.left; 
      const y = rect.top;
      const w = rect.width;
      const h = rect.height;

      const navProps = {
          x: x || 0, 
          y: y || 0, 
          w: w || 0, 
          h: h || 0,
          rotation: 0, 
          opacity: isNaN(parseFloat(computed.opacity)) ? 1 : parseFloat(computed.opacity),
          zIndex: computed.zIndex === 'auto' ? globalZ++ : parseInt(computed.zIndex) + globalZ++,
          visible: true
      };

      // Type Detection
      
      // PRIORITY 1: Elements with CSS filters (blur, etc.) - need rasterization
      // Check if this element OR its container has blur filter
      const hasBlur = hasComplexFilter(computed);
      const parentHasBlur = el.parentElement && hasComplexFilter(iframe.contentWindow.getComputedStyle(el.parentElement));
      
      if (hasBlur && !parentHasBlur) {
          // Rasterize this entire element (including children) as an image
          logger.info(`Rasterizing blurred element: ${el.className || el.tagName}`);
          
          // For blurred mesh backgrounds, we need to capture the visual output
          // Create a simple colored representation for now, or mark for html-to-image capture
          const bgColor = computed.backgroundColor;
          
          // Store info for later rasterization pass
          nodes.push({
              id: nanoid(),
              type: 'image',
              name: `Raster: ${el.className || el.tagName}`,
              needsRasterize: true,
              rasterElement: el,
              fill: bgColor !== 'rgba(0, 0, 0, 0)' ? bgColor : '#000000',
              filter: computed.filter,
              ...navProps
          });
          continue;
      }
      
      // Skip children of blurred containers (they're included in parent rasterization)
      if (parentHasBlur) {
          continue;
      }
      
      // PRIORITY 2: Converted Icon SVG elements (from icon fonts)
      if (el.tagName === 'svg' && el.classList.contains('converted-icon')) {
          const iconName = el.getAttribute('data-icon-name') || 'icon';
          // Get the SVG content (paths)
          const svgContent = el.innerHTML;
          
          // Get fill color from first path
          const firstPath = el.querySelector('path, circle, rect, polygon');
          const fill = firstPath ? (firstPath.getAttribute('fill') || '#ffffff') : '#ffffff';
          
          logger.info(`Found converted icon SVG: ${iconName}`);
          nodes.push({
              id: nanoid(),
              type: 'icon',
              name: `Icon: ${iconName}`,
              iconName: iconName,
              svgContent: svgContent,
              fill: fill,
              ...navProps,
          });
          continue;
      }
      
      // PRIORITY 2b: Fallback for unconverted icon fonts (RemixIcon, FontAwesome, etc.)
      // This handles cases where API fetch failed or non-Remix icon fonts
      // Check for icon font classes or common icon element patterns
      if (el.tagName === 'I' || el.tagName === 'SPAN') {
          const hasIconClass = Array.from(el.classList).some(c => 
            c.startsWith('ri-') || c.startsWith('fa-') || c.startsWith('fa ') ||
            c.startsWith('material-') || c.startsWith('ion-') || c.startsWith('icon-')
          );
          
          const pseudoContent = getPseudoContent(el, iframe.contentWindow);
          
          if (pseudoContent && pseudoContent.content) {
              logger.info(`Found icon font via pseudo-element: ${pseudoContent.content.substring(0, 10)}`);
              nodes.push({
                  id: nanoid(),
                  type: 'text',
                  name: 'Icon',
                  text: pseudoContent.content,
                  fontSize: parseFloat(pseudoContent.fontSize) || parseFloat(computed.fontSize) || 24,
                  fontFamily: pseudoContent.fontFamily || computed.fontFamily,
                  fill: pseudoContent.color || computed.color || '#ffffff',
                  align: 'center',
                  isIcon: true,
                  ...navProps,
              });
              continue;
          } else if (hasIconClass) {
              // Last resort: rasterize the icon element as an image
              // This ensures icons are never lost, even if font/API fails
              logger.info(`Found icon class but no pseudo-content, marking for rasterization: ${el.className}`);
              nodes.push({
                  id: nanoid(),
                  type: 'image',
                  name: `Icon: ${el.className}`,
                  needsRasterize: true,
                  rasterElement: el,
                  ...navProps,
              });
              continue;
          }
      }
      
      // IMAGE
      if (el.tagName === 'IMG') {
          nodes.push({
              id: nanoid(),
              type: 'image',
              name: 'Image',
              src: el.src,
              ...navProps
          });
          continue;
      }

      // TEXT (Leaf nodes usually)
      if (el.childNodes.length > 0) {
           let hasText = false;
           // Check for direct text content
           for (let i = 0; i < el.childNodes.length; i++) {
               const node = el.childNodes[i];
               if (node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0) {
                   hasText = true;
                   break;
               }
           }
           
           if (hasText) {
               // It's a Text Container
               nodes.push({
                   id: nanoid(),
                   type: 'text',
                   name: el.innerText.substring(0, 10) || 'Text',
                   text: el.innerText, 
                   fontSize: parseFloat(computed.fontSize) || 16,
                   fontFamily: computed.fontFamily || 'Arial',
                   fill: computed.color || '#000000',
                   align: computed.textAlign || 'left',
                   ...navProps,
               });
               continue; 
           }
      }

      // BACKGROUND / RECT
      const hasBg = computed.backgroundColor !== 'rgba(0, 0, 0, 0)' && computed.backgroundColor !== 'transparent';
      const hasBorder = computed.borderWidth !== '0px' && computed.borderStyle !== 'none' && computed.borderColor;
      
      if (hasBg || hasBorder) {
          nodes.push({
              id: nanoid(),
              type: 'rect',
              name: 'Container',
              fill: computed.backgroundColor || 'transparent',
              stroke: hasBorder ? computed.borderColor : null,
              strokeWidth: hasBorder ? (parseFloat(computed.borderWidth) || 0) : 0,
              radius: parseFloat(computed.borderRadius) || 0,
              ...navProps
          });
      }
  }
  
  // POST-PROCESSING: Rasterize elements that need it (blur filters, etc.)
  // Use html-to-image to capture the actual visual output
  logger.info("Starting rasterization pass for filtered elements...");
  
  for (const node of nodes) {
    if (node.needsRasterize && node.rasterElement) {
      try {
        const el = node.rasterElement;
        
        // Clone element with all computed styles to main document for rasterization
        // html-to-image works better in main document context
        const clonedEl = el.cloneNode(true);
        const iframeWin = iframe.contentWindow;
        
        // Create wrapper in main document
        const wrapper = document.createElement('div');
        wrapper.style.cssText = `
          position: fixed;
          left: -9999px;
          top: -9999px;
          width: ${Math.ceil(node.w)}px;
          height: ${Math.ceil(node.h)}px;
          overflow: hidden;
          background: transparent;
          z-index: -1;
        `;
        
        // Copy computed styles to cloned element
        const computeAndApply = (src, dest) => {
          const srcStyles = iframeWin.getComputedStyle(src);
          dest.style.cssText = srcStyles.cssText;
          // Also copy filter explicitly
          if (srcStyles.filter) dest.style.filter = srcStyles.filter;
          if (srcStyles.backgroundColor) dest.style.backgroundColor = srcStyles.backgroundColor;
          if (srcStyles.background) dest.style.background = srcStyles.background;
        };
        
        computeAndApply(el, clonedEl);
        
        // Also copy styles to child elements (for blobs in mesh-container)
        const srcChildren = el.querySelectorAll('*');
        const destChildren = clonedEl.querySelectorAll('*');
        for (let i = 0; i < srcChildren.length && i < destChildren.length; i++) {
          computeAndApply(srcChildren[i], destChildren[i]);
        }
        
        // Position cloned element
        clonedEl.style.position = 'absolute';
        clonedEl.style.left = '0';
        clonedEl.style.top = '0';
        clonedEl.style.width = `${Math.ceil(node.w)}px`;
        clonedEl.style.height = `${Math.ceil(node.h)}px`;
        clonedEl.style.margin = '0';
        
        wrapper.appendChild(clonedEl);
        document.body.appendChild(wrapper);
        
        // Small delay for styles to apply
        await new Promise(r => setTimeout(r, 50));
        
        // Use the imported toPng function on the cloned element
        const dataUrl = await toPng(clonedEl, {
          width: Math.ceil(node.w),
          height: Math.ceil(node.h),
          pixelRatio: 2, // Higher quality
          cacheBust: true,
          backgroundColor: null, // Preserve transparency
        });
        
        // Cleanup
        document.body.removeChild(wrapper);
        
        // Update node with rasterized image
        node.src = dataUrl;
        delete node.needsRasterize;
        delete node.rasterElement;
        delete node.filter;
        delete node.fill;
        
        logger.info(`✅ Successfully rasterized: ${node.name}`);
      } catch (e) {
        logger.warn(`⚠️ Failed to rasterize ${node.name}:`, e.message || e);
        // Fallback: keep as placeholder rect
        node.type = 'rect';
        node.fill = node.fill || '#333333';
        delete node.needsRasterize;
        delete node.rasterElement;
      }
    }
  }
  
  // Clean up rasterElement references (can't be serialized)
  for (const node of nodes) {
    delete node.rasterElement;
    delete node.needsRasterize;
  }
  
  // Cleanup
  document.body.removeChild(iframe);
  
  logger.info(`Pipeline Complete. Extracted ${nodes.length} nodes.`);
  return nodes;
}
