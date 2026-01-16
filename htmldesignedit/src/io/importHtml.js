import { nanoid } from "nanoid";

// FIX 1: Render Pipeline & Fix 2: Artboard Contract
export async function importHtmlString(htmlString, targetWidth = 1080, targetHeight = 1350) {
  console.log("Starting HTML Import Pipeline...", { targetWidth, targetHeight });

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
  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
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
  await new Promise((resolve) => {
    // Basic timeout + load check
    iframe.onload = () => {
       setTimeout(resolve, 800); // Extra safety buffer for fonts
    };
    // Fallback if onload missed
    setTimeout(resolve, 2000); 
  });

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
  
  // Cleanup
  document.body.removeChild(iframe);
  
  console.log(`Pipeline Complete. Extracted ${nodes.length} nodes.`);
  return nodes;
}
