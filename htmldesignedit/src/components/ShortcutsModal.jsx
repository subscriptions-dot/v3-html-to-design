import React from 'react';
import { Icons } from '../icons/IconStore';

export default function ShortcutsModal({ onClose }) {
  const shortcutGroups = [
    {
      title: "Tools",
      items: [
        { key: "V", desc: "Move Tool" },
        { key: "M", desc: "Marquee Select" },
        { key: "L", desc: "Lasso Select" },
        { key: "C", desc: "Crop Tool" },
        { key: "I", desc: "Eyedropper" },
        { key: "B", desc: "Brush Tool" },
        { key: "E", desc: "Eraser Tool" },
        { key: "T", desc: "Type Tool" },
        { key: "U", desc: "Shape / Pen / Arrow" },
        { key: "H", desc: "Hand Tool" },
        { key: "Z", desc: "Zoom Tool" },
      ]
    },
    {
      title: "File & Edit",
      items: [
        { key: "Ctrl + D", desc: "Duplicate Layer" },
        { key: "Delete", desc: "Delete Layer" },
        { key: "Ctrl + Z", desc: "Undo" },
        { key: "Ctrl + Shift + Z", desc: "Redo" },
        { key: "Ctrl + S", desc: "Save PSD" },
      ]
    },
    {
      title: "View",
      items: [
        { key: "Space + Drag", desc: "Pan Canvas" },
        { key: "Alt + Wheel", desc: "Zoom In/Out" },
        { key: "Ctrl + 0", desc: "Fit to Screen" },
        { key: "Ctrl + R", desc: "Toggle Rulers" },
        { key: "Ctrl + ;", desc: "Toggle Guides" },
        { key: "Alt + ;", desc: "Lock Guides" },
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
        width: '600px',
        maxHeight: '80vh',
        borderRadius: '8px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        border: '1px solid #3a3a3a'
      }} onClick={e => e.stopPropagation()}>
        
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid #3a3a3a',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: '#2a2a2a'
        }}>
          <h2 style={{ margin: 0, color: '#e8eaed', fontSize: '16px' }}>Keyboard Shortcuts</h2>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', color: '#9aa0a6', fontSize: '20px', cursor: 'pointer'
          }}>×</button>
        </div>

        {/* Content */}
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
                fontSize: '13px', 
                textTransform: 'uppercase', 
                margin: '0 0 10px 0',
                borderBottom: '1px solid #3a3a3a',
                paddingBottom: '5px'
              }}>
                {group.title}
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {group.items.map(item => (
                  <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                    <span style={{ color: '#e8eaed' }}>{item.desc}</span>
                    <span style={{ 
                      color: '#9aa0a6', 
                      backgroundColor: '#3a3a3a', 
                      padding: '2px 6px', 
                      borderRadius: '4px',
                      fontFamily: 'monospace',
                      fontSize: '11px'
                    }}>{item.key}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
