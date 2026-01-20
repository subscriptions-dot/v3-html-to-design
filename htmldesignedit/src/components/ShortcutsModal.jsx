import React from 'react';

export default function ShortcutsModal({ onClose }) {
  const shortcutGroups = [
    {
      title: "Tools",
      items: [
        { key: "V", desc: "Move Tool" },
        { key: "M", desc: "Marquee Select" },
        { key: "L", desc: "Lasso Select" },
        { key: "W", desc: "Magic Wand" },
        { key: "C", desc: "Crop Tool" },
        { key: "I", desc: "Eyedropper" },
        { key: "S", desc: "Clone Stamp" },
        { key: "B", desc: "Brush Tool" },
        { key: "E", desc: "Eraser Tool" },
        { key: "G", desc: "Gradient Tool" },
        { key: "P", desc: "Pen Tool" },
        { key: "T", desc: "Type Tool" },
        { key: "U", desc: "Shape Tools" },
        { key: "H", desc: "Hand Tool" },
        { key: "Z", desc: "Zoom Tool" },
      ]
    },
    {
      title: "File & Edit",
      items: [
        { key: "Ctrl + C", desc: "Copy" },
        { key: "Ctrl + V", desc: "Paste" },
        { key: "Ctrl + D", desc: "Duplicate Layer" },
        { key: "Delete", desc: "Delete Layer" },
        { key: "Ctrl + Z", desc: "Undo" },
        { key: "Ctrl + Shift + Z", desc: "Redo" },
        { key: "Ctrl + S", desc: "Save Project" },
      ]
    },
    {
      title: "View & Navigation",
      items: [
        { key: "Space + Drag", desc: "Pan Canvas" },
        { key: "Alt + Scroll", desc: "Zoom In/Out" },
        { key: "Ctrl + 0", desc: "Fit to Screen" },
        { key: "Ctrl + R", desc: "Toggle Rulers" },
        { key: "Ctrl + ;", desc: "Toggle Guides" },
        { key: "Ctrl + Alt + ;", desc: "Lock Guides" },
      ]
    },
    {
      title: "Colors & Brushes",
      items: [
        { key: "D", desc: "Default Colors (B/W)" },
        { key: "X", desc: "Swap FG/BG Colors" },
        { key: "[", desc: "Decrease Brush Size" },
        { key: "]", desc: "Increase Brush Size" },
      ]
    }
  ];

  return (
    <div style={{
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.7)',
      zIndex: 1000,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: '"Open Sans", sans-serif'
    }} onClick={onClose}>
      <div style={{
        backgroundColor: '#252525',
        width: '700px',
        maxHeight: '85vh',
        borderRadius: '8px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        border: '1px solid #3a3a3a'
      }} onClick={e => e.stopPropagation()}>
        
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid #3a3a3a',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: '#2a2a2a'
        }}>
          <h2 style={{ margin: 0, color: '#e8eaed', fontSize: '16px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <i className="ri-keyboard-box-line" />
            Keyboard Shortcuts
          </h2>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', color: '#9aa0a6', fontSize: '20px', cursor: 'pointer'
          }}>×</button>
        </div>

        <div style={{ 
          padding: '20px', 
          overflowY: 'auto',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '20px'
        }}>
          {shortcutGroups.map(group => (
            <div key={group.title}>
              <h3 style={{ 
                color: '#8ab4f8', 
                fontSize: '12px', 
                textTransform: 'uppercase', 
                margin: '0 0 10px 0',
                borderBottom: '1px solid #3a3a3a',
                paddingBottom: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}>
                {group.title === 'Tools' && <i className="ri-tools-line" />}
                {group.title === 'File & Edit' && <i className="ri-file-edit-line" />}
                {group.title === 'View & Navigation' && <i className="ri-eye-line" />}
                {group.title === 'Colors & Brushes' && <i className="ri-palette-line" />}
                {group.title}
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {group.items.map(item => (
                  <div key={item.key} style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    fontSize: '12px',
                    padding: '4px 0'
                  }}>
                    <span style={{ color: '#e8eaed' }}>{item.desc}</span>
                    <span style={{ 
                      color: '#9aa0a6', 
                      backgroundColor: '#333', 
                      padding: '2px 8px', 
                      borderRadius: '4px',
                      fontFamily: 'monospace',
                      fontSize: '11px',
                      border: '1px solid #444'
                    }}>{item.key}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div style={{
          padding: '12px 20px',
          borderTop: '1px solid #3a3a3a',
          backgroundColor: '#2a2a2a',
          fontSize: '11px',
          color: '#666',
          textAlign: 'center'
        }}>
          Press <span style={{ color: '#8ab4f8' }}>?</span> anytime to show this help
        </div>
      </div>
    </div>
  );
}
