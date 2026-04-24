import { describe, it, expect } from 'vitest';
import MoveTool from '../tools/MoveTool';

describe('MoveTool text hit testing', () => {
  it('uses fallback text width when width is missing', () => {
    const tool = new MoveTool();
    const textLayer = {
      id: 'text-1',
      type: 'text',
      x: 100,
      y: 80,
      text: 'Type here...',
      fontSize: 24,
      lineHeight: 1.2,
      visible: true,
      locked: false,
    };

    expect(tool.selectionEngine.isPointInNode(110, 92, textLayer, [textLayer])).toBe(true);
    expect(tool.selectionEngine.isPointInNode(20, 20, textLayer, [textLayer])).toBe(false);
  });

  it('auto-selects text layer even without persisted width/height', () => {
    const tool = new MoveTool();
    const textLayer = {
      id: 'text-2',
      type: 'text',
      x: 50,
      y: 40,
      text: 'Hello world',
      fontSize: 20,
      lineHeight: 1.2,
      visible: true,
      locked: false,
    };

    const result = tool.handlePointerDown({
      x: 64,
      y: 54,
      nodes: [textLayer],
      selectedIds: [],
      shiftKey: false,
    });

    expect(result.targetId).toBe('text-2');
    expect(result.selectionAction).toEqual({
      type: 'replace-selection',
      targetId: 'text-2',
    });
  });
});
