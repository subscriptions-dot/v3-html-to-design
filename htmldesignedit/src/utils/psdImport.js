import { nanoid } from "nanoid";
import { logger } from "./logger";

/**
 * Parses a PSD file and returns an array of Node objects for the editor.
 * @param {File} file - The PSD file object.
 * @param {Object} options - { x, y } center coordinates for import.
 * @returns {Promise<Array>} Array of node objects.
 */
export async function parsePsdToNodes(file, { x = 0, y = 0 } = {}) {
  try {
    // Dynamic import to keep bundle size optimized
    const { readPsd } = await import('ag-psd');
    
    logger.info("📄 Starting PSD parse...");
    const arrayBuffer = await file.arrayBuffer();
    
    // CRITICAL: Don't use compositeImageData - we want individual layers!
    // Use skipCompositeImageData to force parsing of individual layers
    const psd = readPsd(arrayBuffer, { 
      useImageData: true,
      skipCompositeImageData: true, // This ensures we get layers, not flattened image
      readThumbnail: true,
      readResourceBlocks: true,
      logMissingFeatures: true,
      readEngineData: true,
      skipLayerPathData: false // Ensure vector shapes and text paths are read
    });
    
    logger.info("✅ PSD parsed:", { 
      width: psd.width, 
      height: psd.height, 
      hasChildren: !!psd.children,
      childCount: psd.children?.length || 0
    });
    
    // x, y passed in are usually the center of the viewport or 0,0 for full import
    const offsetX = x;
    const offsetY = y;
    
    const nodes = [];
    let globalZIndex = 0; // Track layer order

    const imageDataToDataUrl = (imageData) => {
       const canvas = document.createElement('canvas');
       canvas.width = imageData.width;
       canvas.height = imageData.height;
       const ctx = canvas.getContext('2d');
       ctx.putImageData(imageData, 0, 0);
       return canvas.toDataURL();
    };

    const rgbToHex = (c) => {
        if (!c) return "#000000";
        const toHex = (n) => {
            const hex = Math.round(n || 0).toString(16);
            return hex.length === 1 ? "0" + hex : hex;
        }
        return "#" + toHex(c.r) + toHex(c.g) + toHex(c.b);
    };

    const mapBlendMode = (mode) => {
        if (!mode) return 'normal';
        const map = {
            'pass through': 'normal',
            'normal': 'source-over',
            'multiply': 'multiply',
            'screen': 'screen',
            'overlay': 'overlay',
            'darken': 'darken',
            'lighten': 'lighten',
            'color dodge': 'color-dodge',
            'color burn': 'color-burn',
            'hard light': 'hard-light',
            'soft light': 'soft-light',
            'difference': 'difference',
            'exclusion': 'exclusion',
            'hue': 'hue',
            'saturation': 'saturation',
            'color': 'color',
            'luminosity': 'luminosity'
        };
        return map[mode] || 'source-over';
    };

    const extractEffects = (layer) => {
        const props = {};
        
        // Drop Shadow
        if (layer.effects && layer.effects.dropShadow && layer.effects.dropShadow[0]) {
            const ds = layer.effects.dropShadow[0];
            if (ds.enabled) {
                const color = rgbToHex(ds.color);
                const angle = (ds.angle || 0) * (Math.PI / 180);
                const dist = ds.distance || 0;
                
                props.shadowColor = color;
                props.shadowOpacity = ds.opacity != null ? ds.opacity : 1;
                props.shadowBlur = ds.size || 0; // Size corresponds to blur
                props.shadowOffsetX = -Math.cos(angle) * dist; // PSD angle is usually counter-clockwise from x-axis? Needs verify.
                props.shadowOffsetY = Math.sin(angle) * dist;
                props.shadowEnabled = true;
            }
        }

        // Stroke
        if (layer.effects && layer.effects.stroke && layer.effects.stroke[0]) {
            const st = layer.effects.stroke[0];
            if (st.enabled) {
                 props.stroke = rgbToHex(st.color || st.fill?.color);
                 props.strokeWidth = st.size || 0;
                 props.strokeEnabled = true;
            }
        }
        return props;
    };

    const traverse = (layer, parentId = null, parentGlobalX = 0, parentGlobalY = 0) => {
        // Photoshop's layer.left/top are global coordinates within the PSD document
        const globalX = layer.left || 0;
        const globalY = layer.top || 0;

        // Calculate relative position for Konva group nesting
        const relX = globalX - parentGlobalX;
        const relY = globalY - parentGlobalY;

        // If layer has children, it's a group
        if (layer.children && layer.children.length > 0) {
            const groupId = nanoid();
            const groupNode = {
                id: groupId,
                type: "group",
                name: layer.name || "Group",
                // If nested, use relative x/y. If root, apply global offset + absolute position.
                x: parentId ? relX : offsetX + globalX,
                y: parentId ? relY : offsetY + globalY,
                opacity: layer.opacity != null ? layer.opacity : 1,
                rotation: 0,
                visible: !layer.hidden,
                globalCompositeOperation: mapBlendMode(layer.blendMode),
                locked: false,
                zIndex: globalZIndex++,
                clippingMask: layer.clipping,
                ...extractEffects(layer)
            };
            
            if (parentId) {
                groupNode.parentId = parentId;
            }
            
            nodes.push(groupNode);
            
            // Process children with this group as parent
            layer.children.forEach(child => traverse(child, groupId, globalX, globalY));
            return;
        }

        // Text Layer Handling - Try multiple sources for text data
        let textExtracted = false;
        
        // Robust text detection
        const isTextLayer = layer.text !== undefined || layer.kind === 'text';
        
        if (isTextLayer) {
            try {
                const textData = layer.text || {};
                const textContent = textData.text ? textData.text.replace(/\r/g, '\n') : (layer.name || "Text");
                
                let fontSize = 24;
                let fontFamily = "Arial";
                let fillColor = "#000000";
                
                if (textData.style) {
                    // Use raw fontSize from ag-psd directly
                    const rawFontSize = textData.style.fontSize || fontSize;
                    fontSize = rawFontSize;
                    
                    // Enhanced debug logging
                    console.log('🔍 PSD Text Debug:', {
                        layerName: layer.name,
                        rawFontSize: rawFontSize,
                        usedFontSize: fontSize,
                        expectedIfPoints: Math.round(rawFontSize / 2.97), // What we'd get if dividing
                        textPreview: textContent.substring(0, 30)
                    });
                    
                    fontFamily = textData.style.font?.name || textData.style.fontName || fontFamily;
                    if (textData.style.fillColor) {
                        fillColor = rgbToHex(textData.style.fillColor);
                    }
                }
                
                const textNode = {
                    id: nanoid(),
                    type: "text",
                    name: layer.name || "Text",
                    text: textContent,
                    x: parentId ? relX : offsetX + globalX,
                    y: parentId ? relY : offsetY + globalY,
                    // Set width to allow text to flow, height based on PSD bounds
                    width: Math.max(layer.right - layer.left, 200),  // Minimum 200px width
                    height: layer.bottom - layer.top || 50,
                    w: Math.max(layer.right - layer.left, 200),
                    h: layer.bottom - layer.top || 50,
                    fontSize: fontSize,
                    fill: fillColor,
                    fontFamily: fontFamily,
                    // Prevent scaling on transform - keep fontSize constant
                    scaleX: 1,
                    scaleY: 1,
                    opacity: layer.opacity != null ? layer.opacity : 1,
                    rotation: 0,
                    visible: !layer.hidden,
                    draggable: true,
                    zIndex: globalZIndex++,
                    globalCompositeOperation: mapBlendMode(layer.blendMode),
                    clippingMask: layer.clipping,
                    ...extractEffects(layer)
                };
                
                if (parentId) textNode.parentId = parentId;
                nodes.push(textNode);
                textExtracted = true;
            } catch (err) {
                console.warn("⚠️ Text style extraction failed:", err);
            }
        }
        
        if (textExtracted) return;

        if (layer.adjustment || (layer.kind && layer.kind !== 'pixel' && layer.kind !== 'smartObject' && layer.kind !== 'group')) {
             return;
        }

        let src = null;
        let w = 0;
        let h = 0;

        if (layer.canvas) {
            src = layer.canvas.toDataURL();
            w = layer.canvas.width;
            h = layer.canvas.height;
        } else if (layer.imageData) {
            src = imageDataToDataUrl(layer.imageData);
            w = layer.imageData.width;
            h = layer.imageData.height;
        }

        if (src) {
            const imageNode = {
                id: nanoid(),
                type: "image",
                name: layer.name || "Layer",
                x: parentId ? relX : offsetX + globalX,
                y: parentId ? relY : offsetY + globalY,
                w: w,
                h: h,
                width: w,
                height: h,
                src,
                opacity: layer.opacity != null ? layer.opacity : 1,
                rotation: 0,
                visible: !layer.hidden,
                zIndex: globalZIndex++,
                globalCompositeOperation: mapBlendMode(layer.blendMode),
                clippingMask: layer.clipping,
                ...extractEffects(layer)
            };
            
            if (parentId) imageNode.parentId = parentId;
            nodes.push(imageNode);
        }
    };
    
    if (psd.children && psd.children.length > 0) {
        // PSD layers are top-to-bottom. We need to render them bottom-to-top (Painter's Algorithm).
        // So we iterate in reverse: Bottom Layer (Background) -> Top Layer (Content).
        // This ensures the Background is pushed first (Back) and Content is pushed last (Front).
        psd.children.forEach(child => traverse(child, null, 0, 0));
    } else if (psd.canvas) {
         // Single layer or flat file
         nodes.push({
            id: nanoid(),
            type: "image", 
            name: file.name,
            x: offsetX, 
            y: offsetY, 
            w: psd.width, 
            h: psd.height,
            width: psd.width,
            height: psd.height,
            src: psd.canvas.toDataURL(), 
            opacity: 1, 
            rotation: 0, 
            visible: true
        });
    }

    // Return object with nodes and metadata properly structured
    return {
      nodes: nodes,
      width: psd.width,
      height: psd.height
    };

  } catch (err) {
    console.error("PSD Logic Error:", err);
    throw new Error("Failed to parse PSD: " + err.message);
  }
}
