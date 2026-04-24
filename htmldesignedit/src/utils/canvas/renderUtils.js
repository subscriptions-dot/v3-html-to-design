import { useEditorStore } from '../../store/editorStore';

export const getNodeRectInArtboardSpace = (node, stage) => {
  if (!node || !stage) return null;
  // Get bounds relative to the layer the node belongs to
  // This avoids stage-level transforms (zoom/pan) being baked into the selection rect
  const layer = node.getLayer();
  const rect = node.getClientRect({
    relativeTo: layer || stage,
    skipShadow: true,
  });
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  return rect;
};

export const captureArtboardImageData = async (stage, options = {}) => {
  if (!stage) return null;
  const state = useEditorStore.getState();
  const page = state.page;
  const forceSelectedLayerOnly = !!options.forceSelectedLayerOnly;
  const preferredLayerId =
    options.selectedLayerId || state.selectedIds?.[0] || null;
  const preferredLayer =
    preferredLayerId &&
    state.nodes.find((n) => n.id === preferredLayerId && n.type === "image");

  // Device selection should prefer the currently selected image layer unless explicitly sampling all.
  if ((!state.selectionSampleAllLayers || forceSelectedLayerOnly) && preferredLayer) {
    const imageNode = stage.findOne(`#node-${preferredLayer.id}`);
    if (imageNode) {
      const localCanvas = imageNode.toCanvas({ pixelRatio: 1 });
      const nodeRect = getNodeRectInArtboardSpace(imageNode, stage);
      if (
        !localCanvas ||
        !nodeRect ||
        nodeRect.width <= 0 ||
        nodeRect.height <= 0
      )
        return null;

      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = page.width;
      pageCanvas.height = page.height;
      const pageCtx = pageCanvas.getContext("2d");
      if (!pageCtx) return null;
      pageCtx.clearRect(0, 0, page.width, page.height);
      pageCtx.drawImage(
        localCanvas,
        nodeRect.x,
        nodeRect.y,
        nodeRect.width,
        nodeRect.height,
      );
      return pageCtx.getImageData(0, 0, page.width, page.height);
    }
  }

  const sourceNode = state.selectionSampleAllLayers && !forceSelectedLayerOnly
    ? stage
    : stage.findOne("Layer");
  if (!sourceNode) return null;

  const dataURL = sourceNode.toDataURL({
    x: 0,
    y: 0,
    width: page.width,
    height: page.height,
    pixelRatio: 1,
  });

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = page.width;
      canvas.height = page.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, page.width, page.height);
      resolve(ctx.getImageData(0, 0, page.width, page.height));
    };
    img.onerror = () => resolve(null);
    img.src = dataURL;
  });
};
