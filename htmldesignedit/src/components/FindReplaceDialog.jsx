import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditorStore } from '../store/editorStore';

/**
 * FindReplaceDialog — search and replace text across all text layers.
 * Hotkey: Ctrl/Cmd+F (bind in App or UnifiedHeader).
 */
export default function FindReplaceDialog({ open, onClose }) {
  const nodes = useEditorStore(s => s.nodes);
  const updateNode = useEditorStore(s => s.updateNode);
  const setSelected = useEditorStore(s => s.setSelected);
  const theme = useEditorStore(s => s.theme);
  const isDark = theme === 'dark';

  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [current, setCurrent] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  const matches = useMemo(() => {
    if (!find.trim()) return [];
    const flags = `g${matchCase ? '' : 'i'}`;
    let pattern;
    try {
      const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      pattern = new RegExp(wholeWord ? `\\b${escaped}\\b` : escaped, flags);
    } catch {
      return [];
    }
    return nodes.filter(n => n.type === 'text' && pattern.test(n.text || ''));
  }, [find, matchCase, wholeWord, nodes]);

  useEffect(() => { setCurrent(0); }, [find, matchCase, wholeWord]);

  const goToMatch = (idx) => {
    if (!matches.length) return;
    const clamped = ((idx % matches.length) + matches.length) % matches.length;
    setCurrent(clamped);
    setSelected(matches[clamped].id);
  };
  const next = () => goToMatch(current + 1);
  const prev = () => goToMatch(current - 1);

  const replaceOne = () => {
    if (!matches[current]) return;
    const n = matches[current];
    const flags = matchCase ? '' : 'i';
    const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(wholeWord ? `\\b${escaped}\\b` : escaped, flags);
    updateNode(n.id, { text: (n.text || '').replace(pattern, replace) });
  };

  const replaceAll = () => {
    const flags = `g${matchCase ? '' : 'i'}`;
    const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(wholeWord ? `\\b${escaped}\\b` : escaped, flags);
    matches.forEach(n => {
      updateNode(n.id, { text: (n.text || '').replace(pattern, replace) });
    });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'Enter') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, current, matches.length]);

  if (!open) return null;

  const inputStyle = {
    width: '100%', padding: '6px 10px', borderRadius: 5,
    background: isDark ? '#131c28' : '#f0f4f8',
    border: '1px solid #2f3f55', color: isDark ? '#e8edf5' : '#1f2a38',
    fontSize: 12, outline: 'none', boxSizing: 'border-box',
  };

  return (
    <div
      style={{
        position: 'fixed', top: 60, right: 20, zIndex: 13000,
        width: 320, padding: 12,
        background: isDark ? '#1a2535' : '#ffffff',
        color: isDark ? '#e8edf5' : '#1f2a38',
        border: '1px solid #2f3f55', borderRadius: 8,
        boxShadow: '0 10px 40px rgba(0,0,0,0.4)',
      }}
      onClick={e => e.stopPropagation()}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 12, fontWeight: 700 }}>
          <i className="ri-search-2-line" style={{ marginRight: 6 }} /> Find & Replace
        </span>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#a3b3c8', cursor: 'pointer', fontSize: 14 }}>
          <i className="ri-close-line" />
        </button>
      </div>

      <input
        ref={inputRef}
        value={find}
        onChange={e => setFind(e.target.value)}
        placeholder="Find..."
        style={{ ...inputStyle, marginBottom: 6 }}
      />
      <input
        value={replace}
        onChange={e => setReplace(e.target.value)}
        placeholder="Replace with..."
        style={{ ...inputStyle, marginBottom: 8 }}
      />

      {/* Options */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 8, fontSize: 11, color: '#a3b3c8' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <input type="checkbox" checked={matchCase} onChange={e => setMatchCase(e.target.checked)} />
          Match case
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <input type="checkbox" checked={wholeWord} onChange={e => setWholeWord(e.target.checked)} />
          Whole word
        </label>
      </div>

      {/* Match counter + navigation */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, fontSize: 11 }}>
        <span style={{ color: '#6b7f96' }}>
          {matches.length > 0 ? `${current + 1} of ${matches.length} layers` : 'No matches'}
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button onClick={prev} disabled={!matches.length} style={{ background: 'transparent', border: '1px solid #2f3f55', color: matches.length ? '#e8edf5' : '#3a4d67', borderRadius: 4, padding: '2px 8px', cursor: matches.length ? 'pointer' : 'not-allowed' }}><i className="ri-arrow-up-s-line" /></button>
          <button onClick={next} disabled={!matches.length} style={{ background: 'transparent', border: '1px solid #2f3f55', color: matches.length ? '#e8edf5' : '#3a4d67', borderRadius: 4, padding: '2px 8px', cursor: matches.length ? 'pointer' : 'not-allowed' }}><i className="ri-arrow-down-s-line" /></button>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <button
          onClick={replaceOne}
          disabled={!matches.length}
          style={{
            padding: '6px 10px', borderRadius: 5,
            border: '1px solid #2f3f55',
            background: isDark ? '#131c28' : '#f0f4f8',
            color: matches.length ? '#e8edf5' : '#3a4d67',
            fontSize: 11, fontWeight: 600, cursor: matches.length ? 'pointer' : 'not-allowed',
          }}
        >Replace</button>
        <button
          onClick={replaceAll}
          disabled={!matches.length}
          style={{
            padding: '6px 10px', borderRadius: 5,
            border: 'none', background: matches.length ? '#2d8fff' : '#3a4d67',
            color: '#fff', fontSize: 11, fontWeight: 700,
            cursor: matches.length ? 'pointer' : 'not-allowed',
          }}
        >Replace All ({matches.length})</button>
      </div>
    </div>
  );
}
