import React, { useEffect, useRef } from 'react';
import { Image as KonvaImage, Group } from 'react-konva';

// Component to show live mask painting preview
export default function MaskPaintingPreview({ 
  maskPaintingHandler, 
  layerNode, 
  isActive 
}) {
  const imageRef = useRef(null);
  const animFrameRef = useRef(null);

  useEffect(() => {
    if (!isActive || !maskPaintingHandler?.canvas) {
      return;
    }

    // Force Konva to redraw the canvas content on every frame
    const updatePreview = () => {
      if (maskPaintingHandler.isDrawing && imageRef.current) {
        // Redraw only if drawing to save energy
        const layer = imageRef.current.getLayer();
        if (layer) layer.batchDraw();
      }
      animFrameRef.current = requestAnimationFrame(updatePreview);
    };

    updatePreview();

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [isActive, maskPaintingHandler]);

  if (!isActive || !layerNode || !maskPaintingHandler?.canvas) return null;

  return (
    <Group
      x={layerNode.x || 0}
      y={layerNode.y || 0}
      opacity={0.8}
      listening={false}
    >
      <KonvaImage
        ref={imageRef}
        image={maskPaintingHandler.canvas}
        width={layerNode.w || layerNode.width}
        height={layerNode.h || layerNode.height}
        globalCompositeOperation="source-over"
      />
    </Group>
  );
}
