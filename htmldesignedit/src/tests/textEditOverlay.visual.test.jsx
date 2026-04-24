import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FabricTextEditOverlay from '../components/FabricTextEditOverlay';

afterEach(() => {
  cleanup();
});

describe('text edit overlay visual origin', () => {
  it('places 120px italic point text editor at the same visible origin with no padding drift', () => {
    const node = {
      id: 'visual-origin-text',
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
      letterSpacing: 0,
      width: 360,
      height: 154,
      fill: '#ff0000',
    };

    const viewScale = 1.25;
    render(
      <FabricTextEditOverlay
        node={node}
        screenX={node.x * viewScale}
        screenY={node.y * viewScale}
        screenWidth={node.width * viewScale}
        screenHeight={node.height * viewScale}
        viewScale={viewScale}
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const editor = document.querySelector('[data-text-editor-id="visual-origin-text"]');
    expect(editor).toBeTruthy();
    expect(editor.style.left).toBe(`${node.x * viewScale}px`);
    expect(editor.style.top).toBe(`${node.y * viewScale}px`);
    expect(editor.style.padding).toBe('0px');
    expect(editor.style.fontSize).toBe(`${node.fontSize * viewScale}px`);
    expect(editor.style.fontStyle).toBe('italic');
    expect(editor.style.transformOrigin).toBe('top left');
  });
});
