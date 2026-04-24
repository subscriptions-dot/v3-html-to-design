import React, { useMemo, useRef, useEffect } from 'react';
import { Group } from 'react-konva';
import { applyFiltersToNode, applyLayerEffects } from '../../utils/canvas/filterUtils';

// Generic Shape Node with Caching Support (for Rect, Circle, etc.)
const GenericShapeNode = ({
  n,
  ShapeComponent,
  shapeProps,
  onSelect,
  onDragEnd,
  onTransformEnd,
  draggableOverride,
  clipFunc,
}) => {
  const nodeRef = useRef(null);

  // Calculate Filters & Effects
  const { filters, filterConfig } = useMemo(
    () => applyFiltersToNode(n.filters),
    [n.filters],
  );
  const effectProps = useMemo(
    () => applyLayerEffects(n.layerEffects),
    [n.layerEffects],
  );

  // Split effects: Shadow on Group, Stroke on Shape
  // Also apply direct shadow properties from node (e.g. from PSD import)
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

  const strokeColor = effectProps.stroke || n.stroke;
  const strokeWidth = effectProps.strokeWidth || n.strokeWidth;
  const internalProps = {};
  // Only apply stroke if stroke color exists (not null) AND strokeWidth > 0
  if (strokeColor && strokeWidth && strokeWidth > 0) {
    internalProps.stroke = strokeColor;
    internalProps.strokeWidth = strokeWidth;
  }

  // Caching for Filters (Debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (nodeRef.current) {
        if (filters && filters.length > 0) {
          nodeRef.current.cache({
            pixelRatio: 2,
          });
        } else {
          nodeRef.current.clearCache();
        }
        nodeRef.current.getLayer()?.batchDraw();
      }
    }, 100); // 100ms debounce
    return () => clearTimeout(timer);
  }, [
    filters,
    filterConfig,
    n.w,
    n.h,
    n.width,
    n.height,
    n.radius,
    internalProps,
  ]);

  const isDraggable =
    draggableOverride !== undefined ? draggableOverride : !n.locked;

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
      <ShapeComponent
        ref={nodeRef}
        {...shapeProps}
        filters={filters}
        {...filterConfig}
        {...internalProps}
      />
    </Group>
  );
};

export default GenericShapeNode;
