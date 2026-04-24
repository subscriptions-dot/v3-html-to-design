import React, { useEffect, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { showToast } from './toastService';

const STORAGE_KEY = 'lumixai_actions';

/**
 * ActionsPanel — Photoshop-style macros. Record a sequence of layer operations,
 * save them, and replay on any selection later.
 *
 * Supported action types (can be extended):
 *  - transform (x, y, w, h, rotation, scaleX/Y, opacity)
 *  - addFilter / setLayerEffect
 *  - blendMode, lockTransparency, fillOpacity
 *  - addAdjustmentLayer
 *
 * Implementation: diff-based. During recording we snapshot the selected node
 * before each edit, then when user stops we diff vs final state. On playback,
 * we apply the diff to whichever layer is selected.
 */
export default function ActionsPanel() {
  const theme = useEditorStore(s => s.theme);
  const isDark = theme === 'dark';
  const updateNode = useEditorStore(s => s.updateNode);

  const [actions, setActions] = useState([]); // [{ id, name, steps: [{ patch }] }]
  const [recording, setRecording] = useState(false);
  const [recordName, setRecordName] = useState('New Action');
  const [recordedSteps, setRecordedSteps] = useState([]);
  const [startSnapshot, setStartSnapshot] = useState(null);

  // Load from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setActions(JSON.parse(raw));
    } catch {/* noop */}
  }, []);

  const persist = (next) => {
    setActions(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {/* noop */}
  };

  const selectedNode = useEditorStore(s => {
    if (s.selectedIds.length === 1) return s.nodes.find(n => n.id === s.selectedIds[0]);
    return null;
  });

  // ── Recording ──────────────────────────────────────────
  const startRecording = () => {
    if (!selectedNode) {
      showToast('Select a layer first to record actions', 'warning');
      return;
    }
    setStartSnapshot(structuredClone(selectedNode));
    setRecordedSteps([]);
    setRecording(true);
    showToast(`Recording started on "${selectedNode.name || selectedNode.type}"`, 'info');
  };

  const stopRecording = () => {
    if (!selectedNode || !startSnapshot) {
      setRecording(false);
      return;
    }
    // Diff end state vs start snapshot
    const diff = {};
    const TRACKED = [
      'x', 'y', 'w', 'h', 'width', 'height',
      'rotation', 'scaleX', 'scaleY', 'opacity', 'fillOpacity',
      'blendMode', 'fill', 'stroke', 'strokeWidth',
      'fontSize', 'fontFamily', 'fontWeight', 'letterSpacing', 'lineHeight',
      'filters', 'layerEffects',
      'locked', 'lockTransparency',
    ];
    TRACKED.forEach(k => {
      if (JSON.stringify(selectedNode[k]) !== JSON.stringify(startSnapshot[k])) {
        diff[k] = selectedNode[k];
      }
    });
    if (Object.keys(diff).length === 0) {
      showToast('No changes detected — action not saved', 'warning');
      setRecording(false);
      setStartSnapshot(null);
      return;
    }

    const newAction = {
      id: `act_${Date.now()}`,
      name: recordName || 'Action',
      steps: [{ patch: diff }],
      createdAt: new Date().toISOString(),
    };
    persist([...actions, newAction]);
    setRecording(false);
    setStartSnapshot(null);
    setRecordedSteps([]);
    setRecordName('New Action');
    showToast(`Action "${newAction.name}" saved (${Object.keys(diff).length} properties)`, 'success');
  };

  // ── Playback ───────────────────────────────────────────
  const playAction = (action) => {
    const { selectedIds, nodes } = useEditorStore.getState();
    if (!selectedIds.length) {
      showToast('Select layer(s) to apply action', 'warning');
      return;
    }
    let applied = 0;
    selectedIds.forEach(id => {
      const node = nodes.find(n => n.id === id);
      if (!node) return;
      action.steps.forEach(step => {
        updateNode(id, step.patch, { withHistory: false });
      });
      applied++;
    });
    useEditorStore.getState().pushHistory();
    showToast(`Applied "${action.name}" to ${applied} layer(s)`, 'success');
  };

  const deleteAction = (id) => {
    persist(actions.filter(a => a.id !== id));
  };

  const renameAction = (id, newName) => {
    persist(actions.map(a => a.id === id ? { ...a, name: newName } : a));
  };

  const exportActions = () => {
    const blob = new Blob([JSON.stringify(actions, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lumixai-actions.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importActions = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        if (Array.isArray(imported)) {
          persist([...actions, ...imported]);
          showToast(`Imported ${imported.length} actions`, 'success');
        }
      } catch {
        showToast('Invalid actions file', 'error');
      }
    };
    reader.readAsText(file);
  };

  const styles = {
    panel: {
      height: '100%', overflowY: 'auto',
      background: isDark ? '#1c2128' : '#fff',
      color: isDark ? '#e8edf5' : '#1f2a38',
      padding: 10, fontSize: 12,
    },
    btn: (primary) => ({
      padding: '6px 12px', borderRadius: 5, fontSize: 11, fontWeight: 600, cursor: 'pointer',
      border: primary ? 'none' : '1px solid #2f3f55',
      background: primary ? '#2d8fff' : (isDark ? '#131c28' : '#f0f4f8'),
      color: primary ? '#fff' : (isDark ? '#e8edf5' : '#1f2a38'),
    }),
  };

  return (
    <div style={styles.panel}>
      <div style={{ fontSize: 11, color: '#6b7f96', marginBottom: 10 }}>
        <i className="ri-recycle-line" style={{ marginRight: 6 }} />
        Record a sequence of edits, save as an action, and replay on any layer. Think Photoshop macros.
      </div>

      {/* Recording controls */}
      <div style={{ padding: 10, borderRadius: 6, border: `1px solid ${recording ? '#ef4444' : '#2f3f55'}`, background: isDark ? '#131c28' : '#f0f4f8', marginBottom: 12 }}>
        {!recording ? (
          <>
            <input
              type="text"
              value={recordName}
              onChange={e => setRecordName(e.target.value)}
              placeholder="Action name..."
              style={{ width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid #2f3f55', background: isDark ? '#0f1826' : '#fff', color: 'inherit', fontSize: 11, marginBottom: 6, outline: 'none', boxSizing: 'border-box' }}
            />
            <button onClick={startRecording} style={{ ...styles.btn(true), width: '100%' }}>
              <i className="ri-record-circle-line" style={{ marginRight: 6 }} /> Start Recording
            </button>
            <div style={{ fontSize: 10, color: '#6b7f96', marginTop: 6, textAlign: 'center' }}>
              Tip: Select a layer, make edits, then stop to save.
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 12, color: '#ef4444', fontWeight: 700, textAlign: 'center', marginBottom: 6 }}>
              <i className="ri-record-circle-fill" style={{ animation: 'pulse 1s infinite', marginRight: 6 }} />
              RECORDING: {recordName}
            </div>
            <button onClick={stopRecording} style={{ ...styles.btn(false), width: '100%', borderColor: '#ef4444', color: '#ef4444' }}>
              <i className="ri-stop-circle-line" style={{ marginRight: 6 }} /> Stop & Save
            </button>
          </>
        )}
      </div>

      {/* Saved actions list */}
      <div style={{ fontSize: 10, fontWeight: 700, color: '#6b7f96', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 }}>
        Saved Actions ({actions.length})
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {actions.map(action => (
          <div key={action.id} style={{
            padding: '8px 10px', borderRadius: 5,
            background: isDark ? '#131c28' : '#f0f4f8',
            border: '1px solid #2f3f55',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <button
              onClick={() => playAction(action)}
              title="Play action"
              style={{ background: 'transparent', border: 'none', color: '#22c55e', cursor: 'pointer', fontSize: 14 }}
            >
              <i className="ri-play-fill" />
            </button>
            <span style={{ flex: 1, fontSize: 11, fontWeight: 600 }}>{action.name}</span>
            <span style={{ fontSize: 9, color: '#6b7f96' }}>
              {action.steps[0]?.patch ? `${Object.keys(action.steps[0].patch).length} props` : '—'}
            </span>
            <button
              onClick={() => {
                const n = prompt('Rename action:', action.name);
                if (n && n.trim()) renameAction(action.id, n.trim());
              }}
              style={{ background: 'transparent', border: 'none', color: '#a3b3c8', cursor: 'pointer', fontSize: 11 }}
            >
              <i className="ri-edit-line" />
            </button>
            <button
              onClick={() => deleteAction(action.id)}
              style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 11 }}
            >
              <i className="ri-delete-bin-line" />
            </button>
          </div>
        ))}
        {actions.length === 0 && (
          <div style={{ fontSize: 11, color: '#6b7f96', textAlign: 'center', padding: 20 }}>
            No actions yet. Record one to get started.
          </div>
        )}
      </div>

      {/* Import/Export */}
      <div style={{ marginTop: 16, display: 'flex', gap: 6 }}>
        <button onClick={exportActions} disabled={!actions.length} style={{ ...styles.btn(false), flex: 1, opacity: actions.length ? 1 : 0.5 }}>
          <i className="ri-download-2-line" /> Export
        </button>
        <label style={{ ...styles.btn(false), flex: 1, textAlign: 'center' }}>
          <i className="ri-upload-2-line" /> Import
          <input type="file" accept="application/json" style={{ display: 'none' }} onChange={e => importActions(e.target.files?.[0])} />
        </label>
      </div>

      <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
    </div>
  );
}
