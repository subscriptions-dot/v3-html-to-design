import React, { useMemo, useRef, useEffect } from 'react';
import { Group, Rect, Text, TextPath } from 'react-konva';
import { applyFiltersToNode, applyLayerEffects } from '../../utils/canvas/filterUtils';
import { useEditorStore } from '../../store/editorStore';
import {
  buildTextBoundsPatch,
  buildTextVisualMetrics,
  measurePlainTextBounds,
  measureTextBounds,
} from '../../utils/text/textBounds';
import { resolveTextFontStyle } from '../../utils/text/richTextRuns';

/**
 * Build an SVG path string for built-in "warp" shapes.
 * Supported: 'arc', 'wave', 'flag', 'circle', 'custom' (uses n.textPath)
 */
function buildTextPathData(n) {
  if (n.textPath && typeof n.textPath === 'string') return n.textPath;
  const w = Math.max(20, n.w || n.width || 200);
  const h = Math.max(10, n.h || n.height || 100);
  const warp = n.textWarp || 'arc';
  switch (warp) {
    case 'circle': {
      const r = Math.min(w, h) / 2 - 2;
      const cx = w / 2, cy = h / 2;
      // Full circle, clockwise from left
      return `M ${cx - r},${cy} a ${r},${r} 0 1,1 ${2 * r},0 a ${r},${r} 0 1,1 ${-2 * r},0`;
    }
    case 'wave': {
      const half = h / 2;
      return `M 0,${half} Q ${w / 4},0 ${w / 2},${half} T ${w},${half}`;
    }
    case 'flag': {
      return `M 0,${h * 0.3} Q ${w / 2},0 ${w},${h * 0.3}`;
    }
    case 'valley': {
      return `M 0,${h * 0.2} Q ${w / 2},${h} ${w},${h * 0.2}`;
    }
    case 'arc':
    default: {
      // Arch over top — start low-left, curve up, end low-right
      return `M 0,${h * 0.8} Q ${w / 2},0 ${w},${h * 0.8}`;
    }
  }
}


const TextNode = ({
  n,
  onSelect,
  onDragEnd,
  onTransformEnd,
  draggableOverride,
  clipFunc,
  formattedText,
  resolvedDynamic,
  baselineShift,
  scriptScale,
  scriptOffset,
  scaleX,
  scaleY,
  renderWidth,
  renderHeight,
  renderAlign,
  renderX,
  renderY,
  richRunsRender,
  opacity,
}) => {
  const textRef = useRef(null);

  // Filters & Effects
  const { filters, filterConfig } = useMemo(
    () => applyFiltersToNode(n.filters),
    [n.filters],
  );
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

  const isDraggable = draggableOverride !== undefined ? draggableOverride : !n.locked;
  const resolvedFontStyle = resolveTextFontStyle(n);
  const textPadding = Math.max(0, Number(n.padding || 0), Number(n.paragraphIndentLeft || 0));
  const visualMetrics = buildTextVisualMetrics({
    node: {
      ...n,
      fontSize: Math.max(1, (resolvedDynamic.fontSize || 16) * scriptScale),
      richTextEnabled: !!richRunsRender,
    },
    visualX: renderX,
    visualY: renderY,
    boxWidth: renderWidth,
    boxHeight: renderHeight,
  });

  const updateNode = useEditorStore((s) => s.updateNode);
  useEffect(() => {
    // Only sync if NOT in edit mode to avoid flickering/loops during typing
    // (ContentEditable handles its own sizing during edit)
    if (textRef.current && opacity !== 0) {
      const isPointText = (n.wrap || 'none') === 'none';
      const currentRect = isPointText
        ? null
        : textRef.current.getClientRect({
            skipTransform: true,
            skipShadow: true,
          });
      const fallbackRect = n.richTextEnabled
        ? measureTextBounds(n)
        : measurePlainTextBounds(n);
      const rect = (currentRect?.width || currentRect?.height) ? currentRect : fallbackRect;
      if (!rect) return;

      const nextPatch = buildTextBoundsPatch(n, rect);
      if (!nextPatch) return;

      const measuredWidth = nextPatch.textBounds.width;
      const measuredHeight = nextPatch.textBounds.height;
      const measuredX = nextPatch.textBounds.x;
      const measuredY = nextPatch.textBounds.y;
      const currentWidth = Math.ceil((n.width || n.w || 0));
      const currentHeight = Math.ceil((n.height || n.h || 0));
      const currentBounds = n.textBounds || null;

      const boundsChanged =
        !currentBounds ||
        Math.abs((currentBounds.width || 0) - measuredWidth) > 1 ||
        Math.abs((currentBounds.height || 0) - measuredHeight) > 1 ||
        Math.abs((currentBounds.x || 0) - measuredX) > 1 ||
        Math.abs((currentBounds.y || 0) - measuredY) > 1;

      if (
        boundsChanged ||
        Math.abs(measuredWidth - currentWidth) > 1 ||
        Math.abs(measuredHeight - currentHeight) > 1
      ) {
        // Use requestAnimationFrame to avoid "cannot update during render" warnings
        window.requestAnimationFrame(() => {
          updateNode(n.id, nextPatch, { withHistory: false });
        });
      }
    }
  }, [
    n.text,
    n.fontSize,
    n.fontFamily,
    n.fontStyle,
    n.fontWeight,
    n.lineHeight,
    n.letterSpacing,
    n.richRuns,
    formattedText,
    updateNode,
    n.id,
    n.padding,
    n.wrap,
    n.align,
    opacity,
  ]);

  // Intelligent Caching for Text (prevents heavy recalculation of glyphs + filters)
  const view = useEditorStore((s) => s.view);
  useEffect(() => {
    const timer = setTimeout(() => {
      const ratio = (window.devicePixelRatio || 1) * view.scale;
      if (textRef.current) {
        // Clear previous cache first to avoid memory issues or ghosting
        textRef.current.clearCache();
        
        // Cache if we have filters or rich runs (which are heavy to render)
        if ((filters && filters.length > 0) || richRunsRender) {
          textRef.current.cache({
            offset: 20,
            pixelRatio: Math.max(ratio, 2), // Ensure at least 2x for sharpness
          });
        }
        textRef.current.getLayer()?.batchDraw();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [filters, filterConfig, n.text, n.fontSize, n.width, n.height, formattedText, richRunsRender, view.scale]);

  return (
    <Group
      id={`node-${n.id}`}
      x={visualMetrics.boxX}
      y={visualMetrics.boxY}
      rotation={n.rotation || 0}
      opacity={opacity !== undefined ? opacity : (n.opacity ?? 1)}
      draggable={isDraggable}
      onClick={onSelect}
      onTap={onSelect}
      onDblClick={(e) => onSelect(e, true)}
      onDblTap={(e) => onSelect(e, true)}
      onDragEnd={onDragEnd}
      onTransformEnd={onTransformEnd}
      clipFunc={clipFunc}
      {...groupProps}
    >
      <Rect
        x={0}
        y={0}
        width={visualMetrics.boxWidth}
        height={visualMetrics.boxHeight}
        fill="rgba(0,0,0,0)"
        listening={!n.locked}
      />
      {n.onPath || n.textWarp ? (
        <TextPath
          ref={textRef}
          data={buildTextPathData(n)}
          text={formattedText || n.text || ''}
          fontSize={Math.max(1, (resolvedDynamic.fontSize || 16) * scriptScale)}
          fontFamily={n.fontFamily || "Inter"}
          fontStyle={resolvedFontStyle}
          fontWeight={n.fontWeight || 400}
          fill={n.fill || "#000000"}
          letterSpacing={(resolvedDynamic.letterSpacing || 0) + (n.kerning || 0)}
          align={renderAlign || 'left'}
          textBaseline={n.textBaseline || 'alphabetic'}
          stroke={effectProps.stroke || n.stroke}
          strokeWidth={effectProps.strokeWidth || n.strokeWidth}
          fillAfterStrokeEnabled={true}
          scaleX={scaleX}
          scaleY={scaleY}
          filters={filters}
          {...filterConfig}
          listening={!n.locked}
        />
      ) : richRunsRender ? (
        <Group ref={textRef}>
          {richRunsRender}
        </Group>
      ) : (
        <Text

          ref={textRef}
          x={visualMetrics.textX}
          y={visualMetrics.textY}
          text={formattedText}
          fontSize={Math.max(1, (resolvedDynamic.fontSize || 16) * scriptScale)}
          fontFamily={n.fontFamily || "Inter"}
          fontStyle={resolvedFontStyle}
          fontWeight={n.fontWeight || 400}
          fill={n.fill || "#000000"}
          align={renderAlign || "left"}
          verticalAlign={n.verticalAlign || "top"}
          width={visualMetrics.boxWidth}
          height={visualMetrics.boxHeight}
          padding={textPadding}
          lineHeight={resolvedDynamic.lineHeight || 1.2}
          wrap={n.wrap || "none"}
          ellipsis={n.ellipsis || false}
          letterSpacing={(resolvedDynamic.letterSpacing || 0) + (n.kerning || 0)}
          stroke={effectProps.stroke || n.stroke}
          strokeWidth={effectProps.strokeWidth || n.strokeWidth}
          fillAfterStrokeEnabled={true}
          textDecoration={n.textDecoration || ""}
          offsetX={0}
          offsetY={0} // Fixed: Do not double-apply scriptOffset/baselineShift here if already in renderY
          scaleX={scaleX}
          scaleY={scaleY}
          filters={filters}
          {...filterConfig}
          listening={!n.locked}
        />
      )}
    </Group>
  );
};

export default React.memo(TextNode);
