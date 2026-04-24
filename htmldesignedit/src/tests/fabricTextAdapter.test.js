import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createFabricTextObject,
  normalizeRichRuns,
  richRunsToFabricStyles,
} from '../utils/text/fabricTextAdapter';

describe('fabricTextAdapter', () => {
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => new Proxy({
      measureText: (text) => ({ width: String(text || '').length * 12 }),
      canvas: document.createElement('canvas'),
    }, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return vi.fn();
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    }));
  });

  it('keeps valid rich runs and maps per-character styles', () => {
    const node = {
      type: 'text',
      text: 'Hi All',
      fill: '#111111',
      fontFamily: 'Inter',
      fontSize: 24,
      richRuns: [
        {
          text: 'Hi',
          fill: '#ff0000',
          fontFamily: 'Inter',
          fontSize: 24,
          fontWeight: 700,
          fontStyle: 'bold',
        },
        {
          text: ' All',
          fill: '#0000ff',
          fontFamily: 'Arial',
          fontSize: 36,
          fontStyle: 'italic',
          textDecoration: 'underline',
        },
      ],
    };

    expect(normalizeRichRuns(node)).toHaveLength(2);

    const styles = richRunsToFabricStyles(node);
    expect(styles[0][0].fill).toBe('#ff0000');
    expect(styles[0][0].fontWeight).toBe(700);
    expect(styles[0][3].fill).toBe('#0000ff');
    expect(styles[0][3].fontFamily).toBe('Arial');
    expect(styles[0][3].fontSize).toBe(36);
    expect(styles[0][3].underline).toBe(true);
  });

  it('creates Fabric IText for point text and Textbox for paragraph text', () => {
    const point = createFabricTextObject({
      type: 'text',
      text: 'Point',
      wrap: 'none',
      fontSize: 24,
    });
    const paragraph = createFabricTextObject({
      type: 'text',
      text: 'Paragraph',
      wrap: 'word',
      width: 240,
      fontSize: 24,
    });

    expect(point.type).toBe('i-text');
    expect(paragraph.type).toBe('textbox');
    expect(paragraph.width).toBe(240);
  });
});
