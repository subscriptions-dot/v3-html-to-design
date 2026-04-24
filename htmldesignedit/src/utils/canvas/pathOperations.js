/**
 * Path / Shape Boolean Operations — Union, Subtract, Intersect, Exclude (XOR)
 *
 * Strategy: rasterize each shape node into an alpha mask on a shared canvas,
 * combine the masks per-pixel, then vectorize the result into a new image node.
 *
 * This works for all shape types (rect, circle, star, polygon, path, text, image) since
 * we rasterize via the existing Konva node's drawing. The output is an image layer
 * with an alpha channel that represents the combined region. True vector Boolean
 * requires a library like paper.js or polygon-clipping; this raster approach is
 * dependency-free and produces a correct visual result.
 */

/**
 * Render a single node to a temporary canvas matching the given bounding rect.
 * Returns the alpha mask (Uint8ClampedArray, length = w*h) where 255 = inside shape.
 *
 * We use a greyscale "silhouette" approach: draw the shape in white on transparent,
 * then read back alpha channel.
 */
function rasterizeShapeMask(stage, nodeId, boundingRect) {
  const { x: bx, y: by, width: w, height: h } = boundingRect;
  const W = Math.max(1, Math.ceil(w));
  const H = Math.max(1, Math.ceil(h));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!stage) return null;
  const konvaNode = stage.findOne(`#node-${nodeId}`);
  if (!konvaNode) return null;
  try {
    // Konva .toCanvas() returns a canvas with the node at world coords; we align by offsetting.
    const tmp = konvaNode.toCanvas({ pixelRatio: 1 });
    if (!tmp) return null;
    const nodeRect = konvaNode.getClientRect({ relativeTo: stage });
    const dx = (nodeRect.x - bx);
    const dy = (nodeRect.y - by);
    ctx.drawImage(tmp, dx, dy);
    const data = ctx.getImageData(0, 0, W, H).data;
    const mask = new Uint8ClampedArray(W * H);
    for (let i = 0; i < mask.length; i++) {
      mask[i] = data[i * 4 + 3]; // alpha channel
    }
    return { mask, W, H };
  } catch (err) {
    return null;
  }
}

/**
 * Combine two alpha masks using the given boolean operation.
 * @param {'union'|'subtract'|'intersect'|'exclude'} op
 * @param {Uint8ClampedArray} a
 * @param {Uint8ClampedArray} b
 * @returns {Uint8ClampedArray} combined alpha mask (same length).
 */
function combineMasks(op, a, b) {
  const out = new Uint8ClampedArray(a.length);
  for (let i = 0; i < a.length; i++) {
    const av = a[i], bv = b[i];
    let v;
    switch (op) {
      case 'union':     v = Math.max(av, bv); break;
      case 'subtract':  v = Math.max(0, av - bv); break;
      case 'intersect': v = Math.min(av, bv); break;
      case 'exclude':   v = Math.abs(av - bv); break;
      default:          v = av;
    }
    out[i] = v;
  }
  return out;
}

/**
 * Turn an alpha mask into a PNG dataURL using the color of the first shape.
 */
function maskToDataURL(mask, W, H, color = '#000000') {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const imgData = ctx.createImageData(W, H);
  const r = parseInt(color.slice(1, 3), 16) || 0;
  const g = parseInt(color.slice(3, 5), 16) || 0;
  const b = parseInt(color.slice(5, 7), 16) || 0;
  for (let i = 0; i < mask.length; i++) {
    imgData.data[i * 4]     = r;
    imgData.data[i * 4 + 1] = g;
    imgData.data[i * 4 + 2] = b;
    imgData.data[i * 4 + 3] = mask[i];
  }
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * Apply a Boolean operation to a list of shape nodes.
 * Operations are left-fold: result = A op B op C op ...
 *
 * @param {object} stage    Konva stage ref.current
 * @param {Array}  nodes    All store nodes
 * @param {string[]} ids    Selected node IDs (2+ required)
 * @param {'union'|'subtract'|'intersect'|'exclude'} op
 * @returns {object|null}   { newNode, removedIds } — newNode is an image node to add,
 *                          removedIds are the source shape ids the caller should remove.
 *                          Returns null on failure.
 */
export function applyBooleanOperation(stage, nodes, ids, op = 'union') {
  if (!stage || !Array.isArray(ids) || ids.length < 2) return null;
  const shapeNodes = ids.map(id => nodes.find(n => n.id === id)).filter(Boolean);
  if (shapeNodes.length < 2) return null;

  // Compute union bounding rect (world coords).
  const rects = shapeNodes.map(n => {
    const k = stage.findOne(`#node-${n.id}`);
    return k ? k.getClientRect({ relativeTo: stage }) : null;
  }).filter(Boolean);
  if (rects.length === 0) return null;
  const minX = Math.min(...rects.map(r => r.x));
  const minY = Math.min(...rects.map(r => r.y));
  const maxX = Math.max(...rects.map(r => r.x + r.width));
  const maxY = Math.max(...rects.map(r => r.y + r.height));
  const bounding = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };

  // Rasterize each to mask
  const masks = [];
  for (const n of shapeNodes) {
    const m = rasterizeShapeMask(stage, n.id, bounding);
    if (!m) return null;
    masks.push(m.mask);
  }

  // Fold
  let combined = masks[0];
  for (let i = 1; i < masks.length; i++) {
    combined = combineMasks(op, combined, masks[i]);
  }

  // Use first shape's fill as output color
  const color = shapeNodes[0].fill || shapeNodes[0].stroke || '#000000';
  const dataUrl = maskToDataURL(combined, Math.ceil(bounding.width), Math.ceil(bounding.height), color);

  const newNode = {
    id: `booleanop_${Date.now()}`,
    type: 'image',
    name: `${op.charAt(0).toUpperCase() + op.slice(1)} Result`,
    src: dataUrl,
    imageSrc: dataUrl,
    x: bounding.x,
    y: bounding.y,
    w: Math.ceil(bounding.width),
    h: Math.ceil(bounding.height),
    visible: true,
    opacity: 1,
  };

  return { newNode, removedIds: ids };
}
