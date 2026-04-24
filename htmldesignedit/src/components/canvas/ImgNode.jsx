import React, { useMemo, useRef, useEffect, useState } from 'react';
import { Group, Image as KonvaImage, Rect } from 'react-konva';
import useImage from 'use-image';
import { useEditorStore } from '../../store/editorStore';
import { applyFiltersToNode, applyLayerEffects } from '../../utils/canvas/filterUtils';

// Apply layer mask to image and return composited data URL
const applyMaskToImage = (imgSrc, maskSrc, w, h, callback) => {
  if (!imgSrc || !maskSrc) {
    callback(imgSrc);
    return;
  }
  
  const img = new window.Image();
  const maskImg = new window.Image();
  img.crossOrigin = 'anonymous';
  maskImg.crossOrigin = 'anonymous';
  
  let loaded = 0;
  let failed = false;
  
  const onFail = (err) => {
    if (failed) return;
    failed = true;
    console.error('applyMaskToImage load failed:', err);
    callback(imgSrc); // Fallback to original image
  };

  const onLoad = () => {
    if (failed) return;
    loaded++;
    if (loaded < 2) return;
    
    try {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Could not get context');
      
      ctx.drawImage(img, 0, 0, w, h);
      
      const maskC = document.createElement('canvas');
      maskC.width = w;
      maskC.height = h;
      const mCtx = maskC.getContext('2d');
      if (!mCtx) throw new Error('Could not get mask context');
      
      mCtx.drawImage(maskImg, 0, 0, w, h);
      
      const maskData = mCtx.getImageData(0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      
      const data = imgData.data;
      const mData = maskData.data;
      
      for (let i = 0; i < data.length; i += 4) {
        // Use the red channel (first channel of mask) as alpha
        data[i + 3] = Math.round((data[i + 3] * mData[i]) / 255);
      }
      
      ctx.putImageData(imgData, 0, 0);
      callback(c.toDataURL('image/png'));
    } catch (err) {
      console.error('applyMaskToImage processing error:', err);
      callback(imgSrc);
    }
  };
  
  img.onload = onLoad;
  img.onerror = onFail;
  maskImg.onload = onLoad;
  maskImg.onerror = onFail;
  
  img.src = imgSrc;
  maskImg.src = maskSrc;
};

// Separate component for Image to use hooks correctly
const ImgNode = ({
  n,
  onSelect,
  onDragEnd,
  onTransformEnd,
  draggableOverride,
  clipFunc,
}) => {
  const hasMask = !!(n.layerMask?.src && n.layerMask?.enabled !== false);
  const activeMaskLayerId = useEditorStore((s) => s.activeMaskLayerId);
  const activeTool = useEditorStore((s) => s.activeTool);
  const [maskedSrc, setMaskedSrc] = useState(null);
  const sourceSrc = n.src || n.imageSrc;
  const cachedMaskedSrc = hasMask ? n.layerMask?.compositedSrc : null;

  // Recompute masked image when mask changes
  useEffect(() => {
    let cancelled = false;
    if (!hasMask) { 
      setMaskedSrc(null); 
      return undefined; 
    }

    if (cachedMaskedSrc) {
      setMaskedSrc(cachedMaskedSrc);
      return undefined;
    }
    
    const w = Math.max(1, Math.round(n.w || n.width || 1));
    const h = Math.max(1, Math.round(n.h || n.height || 1));
    setMaskedSrc(null);
    applyMaskToImage(sourceSrc, n.layerMask.src, w, h, (result) => {
      if (!cancelled) setMaskedSrc(result);
    });
    return () => {
      cancelled = true;
    };
  }, [cachedMaskedSrc, sourceSrc, n.layerMask?.src, n.layerMask?.enabled, n.layerMask?.updatedAt, n.w, n.h, hasMask]);

  const displaySrc = hasMask ? (cachedMaskedSrc || maskedSrc || sourceSrc) : sourceSrc;
  const [img] = useImage(displaySrc, 'anonymous');
  const imageRef = useRef(null);
  const imageRenderKey = `${n.id}-${hasMask ? 'mask' : 'plain'}-${n.layerMask?.updatedAt || 0}-${cachedMaskedSrc ? 'cached' : 'computed'}`;
  const livePreviewCanvas = (
    hasMask &&
    activeMaskLayerId === n.id &&
    activeTool === 'brush' &&
    typeof window !== 'undefined' &&
    window.simpleMaskPainter?.previewCanvas
  ) ? window.simpleMaskPainter.previewCanvas : null;
  
  // Apply filters
  const { filters, filterConfig } = useMemo(
    () => applyFiltersToNode(n.filters),
    [n.filters],
  );

  // Apply layer effects
  const effectProps = useMemo(
    () => applyLayerEffects(n.layerEffects),
    [n.layerEffects],
  );

  const groupProps = {
    shadowColor: effectProps.shadowColor || n.shadowColor,
    shadowBlur: effectProps.shadowBlur || n.shadowBlur,
    shadowOffsetX: effectProps.shadowOffsetX || n.shadowOffsetX,
    shadowOffsetY: effectProps.shadowOffsetY || n.shadowOffsetY,
    shadowOpacity: effectProps.shadowOpacity || n.shadowOpacity,
    shadowEnabled: !!(
      effectProps.shadowColor ||
      n.shadowEnabled ||
      n.shadowColor
    ),
  };

  const imageProps = {
    stroke: effectProps.stroke || n.stroke,
    strokeWidth: effectProps.strokeWidth || n.strokeWidth || 0,
    strokeEnabled: !!(
      (effectProps.stroke || n.stroke) &&
      (effectProps.strokeWidth || n.strokeWidth)
    ),
  };

  const isDraggable =
    draggableOverride !== undefined ? draggableOverride : !n.locked;

  // Calculate crop properties for Konva
  const cropProps = {};
  if (
    !hasMask && (
    n.cropX !== undefined ||
    n.cropY !== undefined ||
    n.cropWidth ||
    n.cropHeight)
  ) {
    cropProps.crop = {
      x: n.cropX || 0,
      y: n.cropY || 0,
      width: n.cropWidth || (img ? img.naturalWidth : 0) || (img ? img.width : 0),
      height: n.cropHeight || (img ? img.naturalHeight : 0) || (img ? img.height : 0),
    };
  }

  // Apply caching for performance when filters are active
  useEffect(() => {
    if (imageRef.current) {
      // Small timeout to ensure image is loaded and props are applied
      const timer = setTimeout(() => {
        if (imageRef.current) {
          if (filters && filters.length > 0) {
            imageRef.current.cache();
          } else {
            imageRef.current.clearCache();
          }
          imageRef.current.getLayer()?.batchDraw();
        }
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [img, filters, filterConfig, n.w, n.h, n.width, n.height]);

  return (
    <Group
      id={`node-${n.id}`}
      x={n.x}
      y={n.y}
      rotation={n.rotation || 0}
      opacity={n.opacity ?? 1}
      draggable={isDraggable}
      onClick={onSelect}
      onTap={onSelect}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
      clipFunc={clipFunc}
      {...groupProps}
    >
      <KonvaImage
        key={imageRenderKey}
        ref={imageRef}
        image={img}
        width={n.w || n.width}
        height={n.h || n.height}
        filters={filters}
        {...filterConfig}
        {...imageProps}
        {...cropProps}
      />
      {livePreviewCanvas && (
        <KonvaImage
          image={livePreviewCanvas}
          width={n.w || n.width}
          height={n.h || n.height}
          opacity={0.95}
          listening={false}
          perfectDrawEnabled={false}
          shadowEnabled={false}
        />
      )}
      {n.colorTint && (
        <Rect
          x={0}
          y={0}
          width={n.w || n.width}
          height={n.h || n.height}
          fill={n.colorTint}
          opacity={n.tintOpacity ?? 0.5}
          listening={false}
        />
      )}
    </Group>
  );
};

export default ImgNode;
