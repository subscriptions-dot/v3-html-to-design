import { nanoid } from "nanoid";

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
    
    console.log("📄 Starting PSD parse...");
    const arrayBuffer = await file.arrayBuffer();
    
    // CRITICAL: Don't use compositeImageData - we want individual layers!
    // Use skipCompositeImageData to force parsing of individual layers
    const psd = readPsd(arrayBuffer, { 
      useImageData: true,
      skipCompositeImageData: true, // This ensures we get layers, not flattened image
      readThumbnail: true,
      readResourceBlocks: true,
      logMissingFeatures: true,
      readEngineData: true
    });
    
    console.log("✅ PSD parsed:", { 
      width: psd.width, 
      height: psd.height, 
      hasChildren: !!psd.children,
      childCount: psd.children?.length || 0
    });
    
    // Calculate top-left to center the PSD at (x,y)
    // x, y passed in are usually the center of the viewport
    const offsetX = x - (psd.width / 2);
    const offsetY = y - (psd.height / 2);
    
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
        // REMOVED: if (layer.hidden) return; 
        // We now import hidden layers but set visible: false
        
        // Calculate relative position
        // Photoshop's layer.left/top are global coordinates
        // For children of a group, we need to subtract parent's global position
        const globalX = layer.left || 0;
        const globalY = layer.top || 0;
        const relativeX = globalX - parentGlobalX;
        const relativeY = globalY - parentGlobalY;

        // If layer has children, it's a group
        if (layer.children && layer.children.length > 0) {
            const groupId = nanoid();
            const groupNode = {
                id: groupId,
                type: "group",
                name: layer.name || "Group",
                // First level groups are relative to offsetX/Y, nested groups are relative to parent
                x: parentId ? relativeX : offsetX + globalX,
                y: parentId ? relativeY : offsetY + globalY,
                opacity: layer.opacity != null ? layer.opacity : 1,
                rotation: 0,
                visible: !layer.hidden,
                globalCompositeOperation: mapBlendMode(layer.blendMode),
                locked: false,
                zIndex: globalZIndex++,
                ...extractEffects(layer)
            };
            
            if (parentId) {
                groupNode.parentId = parentId;
            }
            
            nodes.push(groupNode);
            
            // Process children with this group as parent
            // Important: Use parent's global coordinates for children's relative calc
            [...layer.children].reverse().forEach(child => traverse(child, groupId, globalX, globalY));
            return;
        }

        // Text Layer Handling - Try multiple sources for text data
        let textExtracted = false;
        
        // Robust text detection - check for layer.text object presence
        if (layer.text) {
            try {
                const textData = layer.text;
                const textContent = textData.text ? textData.text.replace(/\r/g, '\n') : "";
                
                // Extract font/size/color from various possible locations
                let fontSize = 24;
                let fontFamily = "Arial";
                let fillColor = "#000000";
                let fontWeight = "normal";
                let fontStyle = "normal";
                
                // Check style object
                if (textData.style) {
                    fontSize = textData.style.fontSize || fontSize;
                    fontFamily = textData.style.font?.name || textData.style.fontName || fontFamily;
                    if (textData.style.fillColor) {
                        fillColor = rgbToHex(textData.style.fillColor);
                    }
                    if (textData.style.fontStyle) {
                        fontWeight = textData.style.fontStyle.includes('Bold') ? 'bold' : 'normal';
                        fontStyle = textData.style.fontStyle.includes('Italic') ? 'italic' : 'normal';
                    }
                }
                
                // Check engineData (Photoshop stores rich text here)
                if (textData.engineData?.EngineDict?.StyleRun?.RunArray?.[0]?.StyleSheet?.StyleSheetData) {
                    const styleData = textData.engineData.EngineDict.StyleRun.RunArray[0].StyleSheet.StyleSheetData;
                    if (styleData.FontSize) fontSize = Math.round(styleData.FontSize);
                    if (styleData.FillColor?.Values) {
                        const vals = styleData.FillColor.Values;
                        if (vals.length >= 4) {
                            fillColor = rgbToHex({ r: vals[1] * 255, g: vals[2] * 255, b: vals[3] * 255 });
                        }
                    }
                }
                
                // Extract alignment
                let align = 'left';
                if (textData.paragraphStyle?.justification) {
                    const just = textData.paragraphStyle.justification;
                    if (just === 'center') align = 'center';
                    else if (just === 'right') align = 'right';
                }
                
                const textNode = {
                    id: nanoid(),
                    type: "text",
                    name: layer.name || "Text",
                    text: textContent,
                    x: parentId ? relativeX : offsetX + globalX,
                    y: parentId ? relativeY : offsetY + globalY,
                    w: layer.right - layer.left || 200,
                    h: layer.bottom - layer.top || 50,
                    width: layer.right - layer.left || 200,
                    height: layer.bottom - layer.top || 50,
                    fontSize: fontSize,
                    fill: fillColor,
                    fontFamily: fontFamily,
                    fontWeight: fontWeight,
                    fontStyle: fontStyle,
                    align: align,
                    opacity: layer.opacity != null ? layer.opacity : 1,
                    rotation: 0,
                    visible: !layer.hidden,
                    draggable: true,
                    zIndex: globalZIndex++,
                    globalCompositeOperation: mapBlendMode(layer.blendMode),
                    ...extractEffects(layer)
                };
                
                if (parentId) textNode.parentId = parentId;
                
                console.log(`  📝 Imported Text: "${textNode.text.substring(0, 30)}..." (${fontSize}px ${fontFamily})`);
                nodes.push(textNode);
                textExtracted = true;
            } catch (err) {
                console.warn("⚠️ Text style extraction failed:", err);
            }
        }
        
        // If text was successfully extracted, don't create an image
        if (textExtracted) {
            return;
        }

        // Regular layer (not a group)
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
                x: parentId ? relativeX : offsetX + globalX,
                y: parentId ? relativeY : offsetY + globalY,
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
                ...extractEffects(layer)
            };
            
            // Add parentId if this layer is nested
            if (parentId) {
                imageNode.parentId = parentId;
            }
            
            console.log(`  ✅ Layer: ${imageNode.name} (${w}x${h})`);
            nodes.push(imageNode);
        }
    };
    
    if (psd.children && psd.children.length > 0) {
        // PSD layers are stored top-to-bottom in the children array.
        // Our editor stores nodes bottom-to-top (first element is bottom-most).
        // So we reverse the children array before processing.
        [...psd.children].reverse().forEach(child => traverse(child, null));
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

    return nodes;

  } catch (err) {
    console.error("PSD Logic Error:", err);
    throw new Error("Failed to parse PSD: " + err.message);
  }
}
