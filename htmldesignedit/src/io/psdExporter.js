import { writePsd } from "ag-psd";
import { logger } from "../utils/logger";

/**
 * Export the current stage nodes to a PSD file.
 * @param {Object} stage - The Konva stage instance (for pixel extraction).
 * @param {Array} nodes - The flattened node list from the store.
 * @param {Object} page - The page dimensions/background.
 * @returns {Promise<Blob>} The generated PSD blob.
 */
export async function exportStageToPSD(stage, nodes, page) {
    if (!stage) throw new Error("Stage not initialized");
    logger.info("Starting PSD export...");

    // 1. Build Tree Structure from flat nodes
    const nodeMap = new Map();
    const rootNodes = [];

    // Initialize map
    nodes.forEach(n => {
        nodeMap.set(n.id, { ...n, children: [] });
    });

    // Build hierarchy
    nodes.forEach(n => {
        const node = nodeMap.get(n.id);
        if (n.parentId && nodeMap.has(n.parentId)) {
            nodeMap.get(n.parentId).children.push(node);
        } else {
            rootNodes.push(node);
        }
    });

    // Removed dataUrlToCanvas helper


    // Helper: Get pixel data for a node from Konva
    const getNodePixelData = async (nodeId, width, height) => {
        const konvaNode = stage.findOne(`#node-${nodeId}`);
        if (!konvaNode) {
             logger.warn(`Konva node not found for export: ${nodeId}`);
             return null;
        }

        try {
            // High quality export using direct canvas rendering
            const canvas = konvaNode.toCanvas({
                pixelRatio: 1,
            });
            return canvas;
        } catch (e) {
            logger.warn(`Failed to rasterize node ${nodeId}:`, e);
            return null;
        }
    };

    // Recursive Layer Builder
    const processNode = async (node) => {
        // Common Layer Settings
        const common = {
            name: node.name || node.type,
            opacity: node.opacity !== undefined ? node.opacity : 1,
            hidden: !node.visible,
            left: Math.round(node.x || 0),
            top: Math.round(node.y || 0),
            blendMode: node.blendMode || 'normal',
        };

        // GROUP
        if (node.type === "group" || (node.children && node.children.length > 0 && node.type !== 'layer')) {
             const children = [];
             // Process children in reverse order (top to bottom) for PSD? 
             // ag-psd writes children array: index 0 is bottom, last index is top.
             // Our nodes are usually sorted bottom-to-top in the array.
             // So we should preserve order.
             for (const child of node.children) {
                 const layer = await processNode(child);
                 if (layer) children.push(layer);
             }
             
             return {
                 ...common,
                 children: children,
                 opened: true, // Expand group by default
             };
        }

        // TEXT
        if (node.type === "text") {
            // Attempt to export as editable text
            // ag-psd text support is basic. 
            return {
                ...common,
                text: {
                    text: node.text || "",
                    font: { 
                         name: node.fontFamily || "Arial",
                         // mapping generic names might be needed
                    }, 
                    fontSize: node.fontSize || 24,
                    color: hexToRgb(node.fill || "#000000"),
                }
            };
        }

        // IMAGE / SHAPE / OTHERS -> Rasterize
        // Images: could export original source if available to avoid re-compression?
        // But transforms (crop, filter) might be applied. Safer to use canvas rasterization.
        const canvas = await getNodePixelData(node.id, node.width, node.height);
        if (canvas) {
            return {
                ...common,
                canvas: canvas, // ag-psd accepts canvas
            };
        }

        return null;
    };

    const psdChildren = [];
    
    // Background layer (optional)
    if (page.background && page.background !== 'transparent') {
         const bgCanvas = document.createElement("canvas");
         bgCanvas.width = page.width;
         bgCanvas.height = page.height;
         const ctx = bgCanvas.getContext("2d");
         ctx.fillStyle = page.background;
         ctx.fillRect(0, 0, page.width, page.height);
         
         psdChildren.push({
             name: "Background",
             canvas: bgCanvas,
             left: 0, 
             top: 0,
         });
    }

    // Process Root Nodes
    for (const node of rootNodes) {
        const layer = await processNode(node);
        if (layer) psdChildren.push(layer);
    }

    // Generate PSD
    const psd = {
        width: Math.round(page.width),
        height: Math.round(page.height),
        children: psdChildren,
    };

    const buffer = writePsd(psd);
    return new Blob([buffer], { type: "application/x-photoshop" });
}

// Utility: Hex to RGB 
function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
}
