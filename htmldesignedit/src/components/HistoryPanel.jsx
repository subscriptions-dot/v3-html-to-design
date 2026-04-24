import React from 'react';
import { useEditorStore } from '../store/editorStore';

/**
 * HistoryPanel — shows a visual timeline of undo/redo steps.
 * Click any step to jump to that state.
 */
export default function HistoryPanel({ onClose }) {
  const history = useEditorStore((s) => s.history) || [];
  const hPtr = useEditorStore((s) => s.hPtr) ?? -1;
  const theme = useEditorStore((s) => s.theme);
  const isDark = theme === 'dark';

  // Jump to an arbitrary history index by calling undo/redo repeatedly.
  const jumpTo = (idx) => {
    const state = useEditorStore.getState();
    if (idx === hPtr) return;
    // Since undo/redo change state, we need to replay diff.
    // Easiest: temporarily set history pointer directly.
    useEditorStore.setState({
      page: history[idx].page,
      nodes: history[idx].nodes.map((n) => ({ ...n })),
      hPtr: idx,
      selectedIds: [],
    });
  };

  const clearHistory = () => {
    // Keep only current state; trim past & future.
    const { history: h, hPtr: p } = useEditorStore.getState();
    if (!h || !h.length) return;
    useEditorStore.setState({ history: [h[p]], hPtr: 0 });
  };

  const styles = {
    panel: {
      background: isDark ? '#1a2535' : '#ffffff',
      color: isDark ? '#e8edf5' : '#1f2a38',
      border: `1px solid ${isDark ? '#2f3f55' : '#d0d9e5'}`,
      borderRadius: 8,
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      fontSize: 12,
    },
    header: {
      padding: '10px 12px',
      borderBottom: `1px solid ${isDark ? '#2f3f55' : '#e8edf5'}`,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    list: { flex: 1, overflowY: 'auto', padding: 4 },
    item: (active) => ({
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '6px 10px',
      borderRadius: 4,
      cursor: 'pointer',
      color: active ? '#fff' : (isDark ? '#a3b3c8' : '#4a5568'),
      background: active ? '#3b82f6' : 'transparent',
      fontSize: 11,
    }),
    future: { opacity: 0.45 },
  };

  return (
    <div style={styles.panel}>
      <div style={styles.header}>
        <span style={{ fontWeight: 700 }}>
          <i className="ri-history-line" style={{ marginRight: 6 }} /> History
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            onClick={clearHistory}
            title="Clear history"
            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 11 }}
          >
            <i className="ri-delete-bin-line" />
          </button>
          {onClose && (
            <button
              onClick={onClose}
              title="Close"
              style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 14 }}
            >
              <i className="ri-close-line" />
            </button>
          )}
        </div>
      </div>

      <div style={styles.list}>
        {history.length === 0 && (
          <div style={{ padding: 18, textAlign: 'center', opacity: 0.6 }}>
            No history yet — start editing!
          </div>
        )}
        {history.map((snap, i) => {
          const active = i === hPtr;
          const isFuture = i > hPtr;
          const label = `Step ${i + 1} — ${snap?.nodes?.length ?? 0} layer${(snap?.nodes?.length ?? 0) === 1 ? '' : 's'}`;
          return (
            <div
              key={i}
              onClick={() => jumpTo(i)}
              style={{ ...styles.item(active), ...(isFuture ? styles.future : {}) }}
            >
              <i className={active ? 'ri-radio-button-line' : 'ri-checkbox-blank-circle-line'} style={{ fontSize: 11 }} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
              <span style={{ fontSize: 9, opacity: 0.6 }}>{i + 1}/{history.length}</span>
            </div>
          );
        })}
      </div>

      <div style={{ padding: '6px 10px', borderTop: `1px solid ${isDark ? '#2f3f55' : '#e8edf5'}`, fontSize: 10, opacity: 0.7, textAlign: 'center' }}>
        Click any step to jump • Max 100 states
      </div>
    </div>
  );
}
