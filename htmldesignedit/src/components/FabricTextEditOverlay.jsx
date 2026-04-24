import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useEditorStore } from '../store/editorStore';
import { getBaseTextStyle } from '../utils/text/richTextRuns';
import {
  buildTextVisualMetrics,
  measurePlainTextBounds,
} from '../utils/text/textBounds';

export default function FabricTextEditOverlay({
  node,
  screenX,
  screenY,
  screenWidth,
  screenHeight,
  viewScale,
  onCommit,
  onCancel,
}) {
  const editorRef = useRef(null);
  const updateNode = useEditorStore((s) => s.updateNode);
  const baseStyle = useMemo(() => getBaseTextStyle(node), [node]);
  const isPointText = (node?.wrap || 'none') === 'none';
  const plainBounds = useMemo(
    () => measurePlainTextBounds(node),
    [node],
  );
  const scaledLineHeight = Math.max(
    1,
    (node?.fontSize || 16) * (node?.lineHeight || 1.2) * viewScale,
  );
  const visualMetrics = useMemo(
    () => buildTextVisualMetrics({
      node,
      visualX: screenX / Math.max(1, viewScale),
      visualY: screenY / Math.max(1, viewScale),
      boxWidth: isPointText
        ? Math.max(1, (plainBounds?.width || screenWidth / Math.max(1, viewScale)) + 16)
        : screenWidth / Math.max(1, viewScale),
      boxHeight: Math.max(
        scaledLineHeight / Math.max(1, viewScale),
        (plainBounds?.height || scaledLineHeight / Math.max(1, viewScale)) + 4,
        screenHeight / Math.max(1, viewScale),
      ),
    }),
    [isPointText, node, plainBounds, scaledLineHeight, screenHeight, screenWidth, screenX, screenY, viewScale],
  );

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || !node) return;
    editor.focus({ preventScroll: true });
    editor.scrollLeft = 0;
    editor.scrollTop = 0;
    const start = node._editingSelectionStart ?? String(node.text || '').length;
    const end = node._editingSelectionEnd ?? start;
    editor.setSelectionRange(start, end);
  }, [
    node?.id,
    node?.text,
    node?._editingSelectionStart,
    node?._editingSelectionEnd,
  ]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const stopKeyPropagation = (event) => {
      event.stopPropagation();
    };
    editor.addEventListener('keydown', stopKeyPropagation);
    editor.addEventListener('keypress', stopKeyPropagation);
    editor.addEventListener('keyup', stopKeyPropagation);
    return () => {
      editor.removeEventListener('keydown', stopKeyPropagation);
      editor.removeEventListener('keypress', stopKeyPropagation);
      editor.removeEventListener('keyup', stopKeyPropagation);
    };
  }, [node?.id]);

  // Debug bounds logging removed to reduce console noise during editing.


  const syncSelection = () => {
    const editor = editorRef.current;
    if (!editor || !node?.id) return;
    updateNode(
      node.id,
      {
        _editingSelectionStart: editor.selectionStart,
        _editingSelectionEnd: editor.selectionEnd,
      },
      { withHistory: false },
    );
  };

  const handleChange = (e) => {
    if (!node?.id) return;
    const nextText = e.target.value;
    const start = e.target.selectionStart ?? nextText.length;
    const end = e.target.selectionEnd ?? start;
    updateNode(
      node.id,
      {
        text: nextText,
        richRuns: undefined,
        _editingTypingStyle: undefined,
        _editingSelectionStart: start,
        _editingSelectionEnd: end,
      },
      { withHistory: false },
    );
  };

  const handlePaste = (e) => {
    e.stopPropagation();
  };

  const toggleTextStyle = (type) => {
    if (type === 'bold') {
      const isBold = Number(baseStyle.fontWeight || 400) >= 600;
      updateNode(node.id, {
        fontWeight: isBold ? 400 : 700,
        fontStyle: baseStyle.fontStyle === 'italic'
          ? `${isBold ? '' : 'bold '}italic`.trim()
          : isBold ? 'normal' : 'bold',
      }, { withHistory: false });
      return;
    }

    if (type === 'italic') {
      const isItalic = baseStyle.fontStyle === 'italic';
      updateNode(node.id, {
        fontStyle: isItalic ? (Number(baseStyle.fontWeight || 400) >= 600 ? 'bold' : 'normal') : (Number(baseStyle.fontWeight || 400) >= 600 ? 'bold italic' : 'italic'),
      }, { withHistory: false });
      return;
    }

    if (type === 'underline') {
      updateNode(node.id, {
        textDecoration: baseStyle.textDecoration === 'underline' ? '' : 'underline',
      }, { withHistory: false });
    }
  };

  return (
    <textarea
      ref={editorRef}
      className="fabric-text-edit-overlay"
      spellCheck={false}
      data-text-editor-id={node?.id}
      data-view-scale={viewScale}
      value={String(node?.text || '')}
      onChange={handleChange}
      onPaste={handlePaste}
      onKeyUp={syncSelection}
      onMouseUp={syncSelection}
      onSelect={syncSelection}
      onBlur={() => {}}
      onKeyDown={(e) => {
        e.stopPropagation();
        if ((e.metaKey || e.ctrlKey) && !e.altKey) {
          const lower = e.key.toLowerCase();
          if (lower === 'b') {
            e.preventDefault();
            toggleTextStyle('bold');
            return;
          }
          if (lower === 'i') {
            e.preventDefault();
            toggleTextStyle('italic');
            return;
          }
          if (lower === 'u') {
            e.preventDefault();
            toggleTextStyle('underline');
            return;
          }
          // Cmd/Ctrl + Shift + < / > : decrease/increase font size by 2pt
          if (e.shiftKey && (e.key === ',' || e.key === '<')) {
            e.preventDefault();
            const current = Number(baseStyle.fontSize || node?.fontSize || 16);
            const next = Math.max(4, current - 2);
            updateNode(node.id, { fontSize: next, richRuns: undefined }, { withHistory: false });
            return;
          }
          if (e.shiftKey && (e.key === '.' || e.key === '>')) {
            e.preventDefault();
            const current = Number(baseStyle.fontSize || node?.fontSize || 16);
            const next = Math.min(1000, current + 2);
            updateNode(node.id, { fontSize: next, richRuns: undefined }, { withHistory: false });
            return;
          }
          // Cmd/Ctrl + A : select all text in current text layer
          if (lower === 'a') {
            e.preventDefault();
            const editor = editorRef.current;
            if (editor) editor.setSelectionRange(0, String(node?.text || '').length);
            syncSelection();
            return;
          }
        }

        if (e.key === 'Escape') {
          e.preventDefault();
          onCancel?.();
          return;
        }
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          onCommit?.();
          return;
        }
      }}
      style={{
        position: 'absolute',
        left: visualMetrics.renderX * viewScale,
        top: visualMetrics.renderY * viewScale,
        width: Math.max(isPointText ? 120 : 24, visualMetrics.boxWidth * viewScale),
        height: Math.max(scaledLineHeight, visualMetrics.boxHeight * viewScale),
        zIndex: 1000,
        fontFamily: node?.fontFamily || 'Inter',
        fontSize: Math.max(1, (node?.fontSize || 16) * viewScale),
        fontWeight: baseStyle.fontWeight,
        fontStyle: baseStyle.fontStyle,
        color: node?.fill || '#000000',
        textAlign: node?.align || 'left',
        lineHeight: (node?.lineHeight || 1.2),
        letterSpacing: ((node?.letterSpacing || 0) + (node?.kerning || 0)) * viewScale,
        transform: `rotate(${node?.rotation || 0}deg)`,
        transformOrigin: 'top left',
        background: 'transparent',
        border: 0,
        outline: 'none',
        boxShadow: 'none',
        overflow: 'visible',
        padding: 0,
        margin: 0,
        boxSizing: 'border-box',
        whiteSpace: isPointText ? 'pre' : 'pre-wrap',
        overflowWrap: isPointText ? 'normal' : 'break-word',
        wordBreak: 'normal',
        caretColor: node?.fill || '#000000',
        display: 'block',
        minWidth: '1px',
        minHeight: `${Math.max(scaledLineHeight, 1)}px`,
        resize: 'none',
        borderRadius: 0,
        appearance: 'none',
        textIndent: 0,
      }}
      wrap={isPointText ? 'off' : 'soft'}
    />
  );
}
