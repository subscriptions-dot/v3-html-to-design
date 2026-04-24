import { describe, expect, it } from 'vitest';
import {
  buildTextBoundsPatch,
  buildRichTextLayout,
  buildTextVisualMetrics,
  getPointTextAlignedX,
  normalizeTextMetrics,
} from '../utils/text/textBounds';
import TextTool from '../tools/TextTool';

describe('point text alignment anchoring', () => {
  it('keeps left-aligned point text anchored from its insertion point', () => {
    expect(getPointTextAlignedX(120, 80, 'left')).toBe(120);
  });

  it('centers point text around its insertion point', () => {
    expect(getPointTextAlignedX(120, 80, 'center')).toBe(80);
  });

  it('right-aligns point text against its insertion point', () => {
    expect(getPointTextAlignedX(120, 80, 'right')).toBe(40);
  });

  it('keeps mixed-size point text chunks on the same baseline', () => {
    const layout = buildRichTextLayout({
      type: 'text',
      text: 'DF',
      wrap: 'none',
      richRuns: [
        {
          text: 'D',
          fontSize: 40,
          fontFamily: 'Inter',
          fill: '#000000',
        },
        {
          text: 'F',
          fontSize: 80,
          fontFamily: 'Inter',
          fill: '#000000',
        },
      ],
    });

    expect(layout.chunks).toHaveLength(2);
    const [small, large] = layout.chunks;
    expect(Math.round((small.y + small.ascent) * 1000)).toBe(
      Math.round((large.y + large.ascent) * 1000),
    );
  });

  it('uses paragraph left indent as layout padding for measurement', () => {
    const metrics = normalizeTextMetrics({
      type: 'text',
      text: 'Indented',
      wrap: 'word',
      width: 240,
      fontSize: 24,
      paragraphIndentLeft: 32,
    });

    expect(metrics.padding).toBe(32);
    expect(metrics.width).toBe(240);
  });

  it('normalizes measured point text bounds into committed layer dimensions', () => {
    const patch = buildTextBoundsPatch(
      { type: 'text', text: 'Point', wrap: 'none' },
      { x: 0, y: 0, width: 88.2, height: 31.4 },
    );

    expect(patch.width).toBe(89);
    expect(patch.height).toBe(32);
    expect(patch.w).toBe(89);
    expect(patch.h).toBe(32);
    expect(patch.textBounds).toEqual({ x: 0, y: 0, width: 89, height: 32 });
  });

  it('places the text caret near the clicked glyph instead of always at the end', () => {
    const tool = new TextTool();
    const caret = tool.getCaretIndexAtPoint(26, 8, {
      type: 'text',
      text: 'ABCD',
      x: 0,
      y: 0,
      fontSize: 20,
      lineHeight: 1,
      fontFamily: 'Inter',
      wrap: 'none',
      align: 'left',
    }, () => ({ x: 0, y: 0, width: 80, height: 24 }));

    expect(caret).toBeGreaterThan(0);
    expect(caret).toBeLessThan(4);
  });

  it('keeps large italic point text visual origin stable across edit overlay metrics', () => {
    const node = {
      id: 'text-origin',
      type: 'text',
      text: 'Pankaj',
      x: 240,
      y: 180,
      wrap: 'none',
      fontFamily: 'Inter',
      fontSize: 128,
      fontWeight: 500,
      fontStyle: 'italic',
      lineHeight: 1.2,
      width: 360,
      height: 154,
    };

    const canvasMetrics = buildTextVisualMetrics({
      node,
      visualX: node.x,
      visualY: node.y,
      boxWidth: node.width,
      boxHeight: node.height,
    });
    const editMetrics = buildTextVisualMetrics({
      node,
      visualX: canvasMetrics.visualX,
      visualY: canvasMetrics.visualY,
      boxWidth: canvasMetrics.contentWidth,
      boxHeight: canvasMetrics.contentHeight,
    });

    expect(canvasMetrics.glyphBleedX).toBeGreaterThan(0);
    expect(canvasMetrics.visualX).toBe(node.x);
    expect(canvasMetrics.visualY).toBe(node.y);
    expect(canvasMetrics.renderX).toBe(node.x);
    expect(canvasMetrics.renderY).toBe(node.y);
    expect(canvasMetrics.boxX + canvasMetrics.textX).toBe(node.x);
    expect(canvasMetrics.boxY + canvasMetrics.textY).toBe(node.y);
    expect(editMetrics.renderX).toBe(canvasMetrics.renderX);
    expect(editMetrics.renderY).toBe(canvasMetrics.renderY);
    expect(editMetrics.boxX + editMetrics.textX).toBe(canvasMetrics.visualX);
    expect(editMetrics.boxY + editMetrics.textY).toBe(canvasMetrics.visualY);
    expect(editMetrics.visualX).toBe(canvasMetrics.visualX);
    expect(editMetrics.visualY).toBe(canvasMetrics.visualY);
  });
});
