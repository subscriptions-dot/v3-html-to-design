import React from 'react';
import { useEditorStore } from '../../store/editorStore';

const CanvasContextMenu = ({
  contextMenu,
  onClose,
  selectedIds,
  nodes,
  onUpdateNode,
  onRemoveNode,
  onCopy,
  onPaste,
  onPushHistory,
  onDuplicateLayer,
}) => {
  if (!contextMenu) return null;

  return (
    <div
      style={{
        position: "absolute",
        left: contextMenu.x,
        top: contextMenu.y,
        backgroundColor: "#2a2a2a",
        border: "1px solid #3a3a3a",
        borderRadius: "6px",
        padding: "4px 0",
        zIndex: 10000,
        boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
        minWidth: "160px",
        fontFamily: '"Open Sans", sans-serif',
      }}
      onClick={onClose}
    >
      <div
        style={{
          padding: "8px 16px",
          cursor: "pointer",
          color: "#e8eaed",
          fontSize: "12px",
        }}
        onClick={() => {
          onCopy();
          onClose();
        }}
        onMouseEnter={(e) => (e.target.style.backgroundColor = "#3a3a3a")}
        onMouseLeave={(e) =>
          (e.target.style.backgroundColor = "transparent")
        }
      >
        <i className="ri-file-copy-line" style={{ marginRight: 8 }} />
        Copy
      </div>
      <div
        style={{
          padding: "8px 16px",
          cursor: "pointer",
          color: "#e8eaed",
          fontSize: "12px",
        }}
        onClick={() => {
          onPaste();
          onClose();
        }}
        onMouseEnter={(e) => (e.target.style.backgroundColor = "#3a3a3a")}
        onMouseLeave={(e) =>
          (e.target.style.backgroundColor = "transparent")
        }
      >
        <i className="ri-clipboard-line" style={{ marginRight: 8 }} />
        Paste
      </div>
      <div
        style={{ height: 1, backgroundColor: "#3a3a3a", margin: "4px 0" }}
      />
      <div
        style={{
          padding: "8px 16px",
          cursor: "pointer",
          color: "#e8eaed",
          fontSize: "12px",
        }}
        onClick={() => {
          if (selectedIds.length > 0) {
            const node = nodes.find((n) => n.id === selectedIds[0]);
            if (node)
              onUpdateNode(
                node.id,
                { scaleX: (node.scaleX || 1) * -1 },
                { withHistory: true },
              );
          }
          onClose();
        }}
        onMouseEnter={(e) => (e.target.style.backgroundColor = "#3a3a3a")}
        onMouseLeave={(e) =>
          (e.target.style.backgroundColor = "transparent")
        }
      >
        <i
          className="ri-arrow-left-right-line"
          style={{ marginRight: 8 }}
        />
        Flip Horizontal
      </div>
      <div
        style={{
          padding: "8px 16px",
          cursor: "pointer",
          color: "#e8eaed",
          fontSize: "12px",
        }}
        onClick={() => {
          if (selectedIds.length > 0) {
            const node = nodes.find((n) => n.id === selectedIds[0]);
            if (node)
              onUpdateNode(
                node.id,
                { scaleY: (node.scaleY || 1) * -1 },
                { withHistory: true },
              );
          }
          onClose();
        }}
        onMouseEnter={(e) => (e.target.style.backgroundColor = "#3a3a3a")}
        onMouseLeave={(e) =>
          (e.target.style.backgroundColor = "transparent")
        }
      >
        <i className="ri-arrow-up-down-line" style={{ marginRight: 8 }} />
        Flip Vertical
      </div>
      <div
        style={{ height: 1, backgroundColor: "#3a3a3a", margin: "4px 0" }}
      />
      <div
        style={{
          padding: "8px 16px",
          cursor: "pointer",
          color: "#e8eaed",
          fontSize: "12px",
        }}
        onClick={() => {
          if (selectedIds.length > 0) {
             onDuplicateLayer(selectedIds[0]);
          }
          onClose();
        }}
        onMouseEnter={(e) => (e.target.style.backgroundColor = "#3a3a3a")}
        onMouseLeave={(e) =>
          (e.target.style.backgroundColor = "transparent")
        }
      >
        <i className="ri-file-copy-2-line" style={{ marginRight: 8 }} />
        Duplicate
      </div>
      <div
        style={{
          padding: "8px 16px",
          cursor: "pointer",
          color: "#ff6b6b",
          fontSize: "12px",
        }}
        onClick={() => {
          if (selectedIds.length > 0) {
            selectedIds.forEach((id) => onRemoveNode(id));
            // Setting selected to null should be handled by parent or store update?
            // Assuming parent handles selection clearing or store update handles it.
            // But here we might need a callback to clear selection.
             // We can pass a callback for selection clearing if needed, but removeNode usually handles node removal.
             // We might need to call onPushHistory?
             onPushHistory();
          }
          onClose();
        }}
        onMouseEnter={(e) => (e.target.style.backgroundColor = "#3a3a3a")}
        onMouseLeave={(e) =>
          (e.target.style.backgroundColor = "transparent")
        }
      >
        <i className="ri-delete-bin-line" style={{ marginRight: 8 }} />
        Delete
      </div>
    </div>
  );
};

export default CanvasContextMenu;
