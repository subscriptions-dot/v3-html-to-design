import Konva from 'konva';
import {
  getBaseTextStyle,
  normalizeRichRuns,
  resolveTextFontStyle,
} from './richTextRuns';

let sharedMeasureCanvas = null;

const getMeasureContext = () => {
  if (typeof document === 'undefined') return null;
  if (!sharedMeasureCanvas) {
    sharedMeasureCanvas = document.createElement('canvas');
  }
  return sharedMeasureCanvas.getContext?.('2d') || null;
};

const getApproximateFontMetrics = (fontSize) => {
  const safeFontSize = Math.max(1, Number(fontSize || 16));
  return {
    ascent: safeFontSize * 0.8,
    descent: safeFontSize * 0.2,
  };
};

const measureFontMetrics = (config) => {
  const context = getMeasureContext();
  const fallback = getApproximateFontMetrics(config.fontSize);
  if (!context) return fallback;

  try {
    const fontStyle = resolveTextFontStyle(config);
    const fontTokens = [];
    if (fontStyle.includes('italic')) fontTokens.push('italic');
    if (fontStyle.includes('bold') || Number(config.fontWeight || 0) >= 600) {
      fontTokens.push('700');
    }
    fontTokens.push(`${Math.max(1, Number(config.fontSize || 16))}px`);
    fontTokens.push(config.fontFamily || 'Inter');
    context.font = fontTokens.join(' ');
    const metrics = context.measureText(String(config.text || 'Hg'));
    const ascent = Number(metrics.actualBoundingBoxAscent || 0);
    const descent = Number(metrics.actualBoundingBoxDescent || 0);
    if (ascent > 0 || descent > 0) {
      return {
        ascent: ascent || fallback.ascent,
        descent: descent || fallback.descent,
      };
    }
  } catch (error) {
    return fallback;
  }

  return fallback;
};

/**
 * Accurately measures text dimensions using Konva's internal logic.
 * This ensures that the bounds used for hit-testing and editing overlays
 * exactly match what is rendered on the canvas.
 */
const createMeasureTextNode = (config) => {
  const approximateBounds = () => {
    const text = String(config.text || '');
    const lines = text.split('\n');
    const fontSize = Number(config.fontSize || 16);
    const lineHeight = Number(config.lineHeight || 1.2);
    const letterSpacing = Number(config.letterSpacing || 0);
    const maxChars = Math.max(1, ...lines.map((line) => line.length));
    const width = config.width
      ? Number(config.width)
      : Math.max(
          0,
          maxChars * fontSize * 0.6 + Math.max(0, maxChars - 1) * letterSpacing,
        );
    const height = Math.max(1, lines.length * fontSize * lineHeight);
    return { x: 0, y: 0, width, height };
  };

  try {
    const measureNode = new Konva.Text({
      text: config.text || '',
      fontSize: config.fontSize || 16,
      fontFamily: config.fontFamily || 'Inter',
      fontStyle: resolveTextFontStyle(config),
      fontWeight: config.fontWeight || 400,
      lineHeight: config.lineHeight || 1.2,
      letterSpacing: config.letterSpacing || 0,
      width: config.width,
      padding: config.padding || 0,
      align: config.align || 'left',
      verticalAlign: config.verticalAlign || 'top',
      wrap: config.wrap || 'none',
      textDecoration: config.textDecoration || '',
    });

    const rect = measureNode.getClientRect({
      skipTransform: true,
      skipShadow: true,
    });
    const bounds = {
      x: rect?.x || 0,
      y: rect?.y || 0,
      width: Math.max(0, rect?.width || measureNode.width() || 0),
      height: Math.max(0, rect?.height || measureNode.height() || 0),
    };
    measureNode.destroy();
    return bounds;
  } catch (error) {
    return approximateBounds();
  }
};

export const normalizeTextMetrics = (node) => {
  const fontSize = Math.max(1, Number(node?.fontSize || 16));
  const lineHeight = Math.max(0.1, Number(node?.lineHeight || 1.2));
  const letterSpacing = Number(node?.letterSpacing || 0) + Number(node?.kerning || 0);
  const wrap = node?.wrap || 'none';
  const isPointText = wrap === 'none';
  const width = !isPointText
    ? Math.max(1, Number(node?.width || node?.w || 200))
    : undefined;

  return {
    text: String(node?.text || ''),
    fontSize,
    fontFamily: node?.fontFamily || 'Inter',
    fontStyle: resolveTextFontStyle(node),
    fontWeight: Number(node?.fontWeight || 400),
    lineHeight,
    letterSpacing,
    width,
    padding: Math.max(0, Number(node?.padding || 0), Number(node?.paragraphIndentLeft || 0)),
    align: node?.align || 'left',
    verticalAlign: node?.verticalAlign || 'top',
    wrap,
    textDecoration: node?.textDecoration || '',
  };
};

export const buildTextBoundsPatch = (node, measuredBounds = null) => {
  if (!node || node.type !== 'text') return null;
  const bounds = measuredBounds || measureTextBounds(node);
  if (!bounds) return null;

  const width = Math.max(1, Math.ceil(bounds.width || 0));
  const height = Math.max(1, Math.ceil(bounds.height || 0));
  const patch = {
    textBounds: {
      x: Math.round(bounds.x || 0),
      y: Math.round(bounds.y || 0),
      width,
      height,
    },
  };

  if ((node.wrap || 'none') === 'none') {
    patch.width = Math.max(10, width);
    patch.height = Math.max(10, height);
    patch.w = patch.width;
    patch.h = patch.height;
  } else {
    patch.height = Math.max(10, height);
    patch.h = patch.height;
    if (!(node.width || node.w)) {
      patch.width = Math.max(10, width);
      patch.w = patch.width;
    }
  }

  return patch;
};

export const buildTextVisualMetrics = ({
  node,
  visualX = Number(node?.x || 0),
  visualY = Number(node?.y || 0),
  boxWidth = Number(node?.width || node?.w || 10),
  boxHeight = Number(node?.height || node?.h || 10),
} = {}) => {
  const isPointText = (node?.wrap || 'none') === 'none';
  const isPlainText =
    !(node?.onPath || node?.textWarp) &&
    !(node?.richTextEnabled && Array.isArray(node?.richRuns) && node.richRuns.length > 0);
  const fontSize = Math.max(1, Number(node?.fontSize || 16));
  const strokeBleed = Math.max(0, Number(node?.strokeWidth || 0) * 2);
  const glyphBleed = isPointText && isPlainText
    ? Math.ceil(Math.max(6, fontSize * 0.18, strokeBleed))
    : 0;

  const contentWidth = Math.max(1, Number(boxWidth || 1));
  const contentHeight = Math.max(1, Number(boxHeight || 1));

  return {
    glyphBleedX: glyphBleed,
    glyphBleedY: glyphBleed,
    visualX,
    visualY,
    renderX: visualX,
    renderY: visualY,
    boxX: visualX - glyphBleed,
    boxY: visualY - glyphBleed,
    boxWidth: contentWidth + glyphBleed * 2,
    boxHeight: contentHeight + glyphBleed * 2,
    contentWidth,
    contentHeight,
    textX: glyphBleed,
    textY: glyphBleed,
    textPadding: 0,
  };
};

export const buildRichTextLayout = (node) => {
  const runs = normalizeRichRuns(node);
  const base = getBaseTextStyle(node);
  const defaultLineHeightPx = Math.max(1, base.fontSize * base.lineHeight);
  const lines = [];
  let currentLine = {
    chunks: [],
    width: 0,
    height: defaultLineHeightPx,
    ascent: 0,
    descent: 0,
  };

  const commitLine = () => {
    lines.push(currentLine);
    currentLine = {
      chunks: [],
      width: 0,
      height: defaultLineHeightPx,
      ascent: 0,
      descent: 0,
    };
  };

  runs.forEach((run, runIndex) => {
    const style = {
      ...base,
      ...run,
      fontStyle: resolveTextFontStyle(run),
      fontWeight: Number(run.fontWeight || base.fontWeight || 400),
      fontSize: Number(run.fontSize || base.fontSize || 16),
      lineHeight: Number(run.lineHeight || base.lineHeight || 1.2),
      letterSpacing: Number(run.letterSpacing || 0) + Number(node?.kerning || 0),
    };
    const lineHeightPx = Math.max(1, style.fontSize * style.lineHeight);
    const parts = String(run?.text || '').split('\n');

    parts.forEach((part, partIndex) => {
      if (part.length > 0) {
        const bounds = createMeasureTextNode({
          text: part,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
          textDecoration: style.textDecoration,
        });
        const metrics = measureFontMetrics({
          text: part,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
        });

        currentLine.chunks.push({
          key: `${node?.id || 'text'}-rich-${runIndex}-${partIndex}-${currentLine.chunks.length}`,
          width: bounds.width,
          height: Math.max(bounds.height, lineHeightPx),
          ascent: metrics.ascent,
          descent: metrics.descent,
          text: part,
          fill: style.fill,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          textDecoration: style.textDecoration,
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
        });

        currentLine.width += bounds.width;
        currentLine.height = Math.max(
          currentLine.height,
          Math.max(bounds.height, lineHeightPx),
        );
        currentLine.ascent = Math.max(
          currentLine.ascent || 0,
          metrics.ascent + Math.max(0, lineHeightPx - (metrics.ascent + metrics.descent)) / 2,
        );
        currentLine.descent = Math.max(
          currentLine.descent || 0,
          metrics.descent + Math.max(0, lineHeightPx - (metrics.ascent + metrics.descent)) / 2,
        );
      } else {
        currentLine.height = Math.max(currentLine.height, lineHeightPx);
        const fallbackMetrics = getApproximateFontMetrics(style.fontSize);
        currentLine.ascent = Math.max(
          currentLine.ascent || 0,
          fallbackMetrics.ascent + Math.max(0, lineHeightPx - (fallbackMetrics.ascent + fallbackMetrics.descent)) / 2,
        );
        currentLine.descent = Math.max(
          currentLine.descent || 0,
          fallbackMetrics.descent + Math.max(0, lineHeightPx - (fallbackMetrics.ascent + fallbackMetrics.descent)) / 2,
        );
      }

      if (partIndex < parts.length - 1) {
        commitLine();
      }
    });
  });

  commitLine();

  const maxWidth = lines.reduce(
    (acc, line) => Math.max(acc, line.width),
    0,
  );
  const explicitWidth = Number(node?.width || node?.w || 0);
  const containerWidth =
    (node?.wrap || 'none') !== 'none' && explicitWidth > 0
      ? explicitWidth
      : maxWidth;
  const align = node?.align === 'justify' ? 'left' : (node?.align || 'left');
  let cursorY = 0;
  const chunks = [];

  lines.forEach((line, lineIndex) => {
    let lineOffsetX = 0;
    if (align === 'center') {
      lineOffsetX = Math.max(0, (containerWidth - line.width) / 2);
    } else if (align === 'right') {
      lineOffsetX = Math.max(0, containerWidth - line.width);
    }

    let cursorX = lineOffsetX;
    const fallbackAscent = Math.max(1, line.height * 0.8);
    const baselineY = cursorY + Math.max(line.ascent || 0, fallbackAscent);
    line.chunks.forEach((chunk, chunkIndex) => {
      chunks.push({
        ...chunk,
        key: `${chunk.key}-${lineIndex}-${chunkIndex}`,
        x: cursorX,
        y: baselineY - (chunk.ascent || getApproximateFontMetrics(chunk.fontSize).ascent),
      });
      cursorX += chunk.width;
    });

    cursorY += line.height;
  });

  return {
    chunks,
    width: Math.max(0, containerWidth),
    height: Math.max(0, cursorY || defaultLineHeightPx),
  };
};

export const getPointTextAlignedX = (anchorX, width, align = 'left') => {
  const safeAnchorX = Number(anchorX || 0);
  const safeWidth = Math.max(0, Number(width || 0));
  if (align === 'center') return safeAnchorX - safeWidth / 2;
  if (align === 'right') return safeAnchorX - safeWidth;
  return safeAnchorX;
};

export const measureTextBounds = (node) => {
  if (!node || node.type !== 'text') return null;

  const hasRichRuns = Array.isArray(node.richRuns) && node.richRuns.length > 0;
  if (hasRichRuns && (node.wrap || 'none') === 'none') {
    const richBounds = buildRichTextLayout(node);
    return {
      x: 0,
      y: 0,
      width: richBounds.width,
      height: richBounds.height,
    };
  }

  return createMeasureTextNode({
    ...normalizeTextMetrics(node),
  });
};

export const measurePlainTextBounds = (node) => (
  measureTextBounds({
    ...node,
    richRuns: undefined,
    _editingTypingStyle: undefined,
  })
);
