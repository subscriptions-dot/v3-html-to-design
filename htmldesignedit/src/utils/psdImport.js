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
      skipCompositeImageData: true  // This ensures we get layers, not flattened image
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

    const traverse = (layer, parentId = null) => {
        // REMOVED: if (layer.hidden) return; 
        // We now import hidden layers but set visible: false
        
        // If layer has children, it's a group
        if (layer.children && layer.children.length > 0) {
            // Create a proper group node for ALL groups
            // We removed the regex check because some users want "Layer 1" groups to stay groups
            const groupId = nanoid();
            const groupNode = {
                id: groupId,
                type: "group",
                name: layer.name || "Group",
                x: offsetX + (layer.left || 0),
                y: offsetY + (layer.top || 0),
                opacity: layer.opacity != null ? layer.opacity : 1,
                rotation: 0,
                visible: !layer.hidden, // Preserve visibility from PSD
                globalCompositeOperation: mapBlendMode(layer.blendMode),
                locked: false,
                ...extractEffects(layer)
            };
            
            if (parentId) {
                groupNode.parentId = parentId;
            }
            
            nodes.push(groupNode);
            
            // Process children with this group as parent
            layer.children.forEach(child => traverse(child, groupId));
            return;
        }

        // Text Layer Handling
        if (layer.text && layer.text.text) {
            try {
                // Extract basic text properties
                const textData = layer.text;
                // ag-psd text style handling - simplistic approach
                // Check direct style or font info
                const fontSize = textData.style?.fontSize || 24;
                const fillColor = textData.style?.fillColor;
                const fill = rgbToHex(fillColor);
                
                const textNode = {
                    id: nanoid(),
                    type: "text",
                    name: layer.name || "Text",
                    text: textData.text.replace(/\r/g, '\n'), // PSD uses CR often
                    x: offsetX + (layer.left || 0),
                    y: offsetY + (layer.top || 0),
                    fontSize: fontSize,
                    fill: fill,
                    fontFamily: textData.style?.font?.name || "Arial",
                    align: 'left',
                    opacity: layer.opacity != null ? layer.opacity : 1,
                    rotation: 0,
                    visible: !layer.hidden,
                    draggable: true,
                    globalCompositeOperation: mapBlendMode(layer.blendMode),
                    ...extractEffects(layer)
                };
                
                if (parentId) textNode.parentId = parentId;
                
                console.log(`  📝 Imported Text: "${textNode.text.substring(0, 20)}..."`);
                nodes.push(textNode);
                return; // Stop processing this layer (don't make it an image)
            } catch (err) {
                console.warn("⚠️ Text import failed, falling back to image:", err);
            }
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
                x: offsetX + (layer.left || 0),
                y: offsetY + (layer.top || 0),
                w: w,
                h: h,
                src,
                opacity: layer.opacity != null ? layer.opacity : 1,
                rotation: 0,
                visible: !layer.hidden,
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
        // FIX: Don't pass 'traverse' directly to forEach, or index will be passed as parentId!
        // Process in REVERSE order so background layer ends up at bottom (first in array)
        // PSD stores layers top-to-bottom, we need them bottom-to-top for our layer panel
        const reversedChildren = [...psd.children].reverse();
        reversedChildren.forEach(child => traverse(child, null));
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
