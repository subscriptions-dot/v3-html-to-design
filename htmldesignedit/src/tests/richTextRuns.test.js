import { describe, expect, it } from 'vitest';
import {
  buildTextStyleUpdate,
  replaceTextRange,
} from '../utils/text/richTextRuns';

describe('rich text run updates', () => {
  it('applies inline styles only to the selected range while editing', () => {
    const node = {
      type: 'text',
      text: 'DFDVFDG',
      _isEditing: true,
      _editingSelectionStart: 2,
      _editingSelectionEnd: 5,
      richRuns: [
        {
          text: 'DFDVFDG',
          fill: '#000000',
          fontFamily: 'Inter',
          fontSize: 64,
          fontWeight: 400,
          fontStyle: 'normal',
          textDecoration: '',
          lineHeight: 1.2,
          letterSpacing: 0,
        },
      ],
    };

    const patch = buildTextStyleUpdate(node, { fontWeight: 700, fontStyle: 'bold' });

    expect(patch.richRuns).toHaveLength(3);
    expect(patch.richRuns[0].text).toBe('DF');
    expect(patch.richRuns[1].text).toBe('DVF');
    expect(patch.richRuns[1].fontWeight).toBe(700);
    expect(patch.richRuns[2].text).toBe('DG');
    expect(patch.richRuns[2].fontWeight).toBe(400);
  });

  it('replaces the selected text instead of appending duplicate text', () => {
    const node = {
      type: 'text',
      text: 'PANKA',
      _isEditing: true,
      _editingTypingStyle: {
        fill: '#000000',
        fontFamily: 'Inter',
        fontSize: 24,
        fontWeight: 400,
        fontStyle: 'normal',
        lineHeight: 1.2,
        letterSpacing: 0,
      },
      richRuns: [
        {
          text: 'PANKA',
          fill: '#000000',
          fontFamily: 'Inter',
          fontSize: 24,
          fontWeight: 400,
          fontStyle: 'normal',
          textDecoration: '',
          lineHeight: 1.2,
          letterSpacing: 0,
        },
      ],
    };

    const patch = replaceTextRange(node, 5, 5, 'J');

    expect(patch.text).toBe('PANKAJ');
    expect(patch.richRuns.map((run) => run.text).join('')).toBe('PANKAJ');
  });
});
