import React from 'react';
import { useEditorStore } from '../store/editorStore';

const FONTS = [
  'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New',
  'Verdana', 'Trebuchet MS', 'Impact', 'Comic Sans MS', 'Palatino',
  'Garamond', 'Bookman', 'Tahoma', 'Open Sans', 'Roboto', 'Lato',
  'Montserrat', 'Poppins', 'Inter', 'Playfair Display'
];

const FONT_SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72, 96, 128];

export default function TextFormattingPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  if (!selectedNode || selectedNode.type !== 'text') {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        color: '#9aa0a6',
        fontFamily: '"Open Sans", sans-serif',
        fontSize: '12px'
      }}>
        Select a text layer to format
      </div>
    );
  }

  const updateText = (props) => {
    updateNode(selectedNode.id, props, { withHistory: true });
  };

  const fontSize = selectedNode.fontSize || 16;
  const fontFamily = selectedNode.fontFamily || 'Arial';
  const align = selectedNode.align || 'left';
  const fontStyle = selectedNode.fontStyle || '';
  const isBold = fontStyle.includes('bold');
  const isItalic = fontStyle.includes('italic');

  const toggleBold = () => {
    let newStyle = fontStyle.replace('bold', '').trim();
    if (!isBold) newStyle = newStyle ? `bold ${newStyle}` : 'bold';
    updateText({ fontStyle: newStyle });
  };

  const toggleItalic = () => {
    let newStyle = fontStyle.replace('italic', '').trim();
    if (!isItalic) newStyle = newStyle ? `${newStyle} italic` : 'italic';
    updateText({ fontStyle: newStyle });
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      backgroundColor: '#252525',
      fontFamily: '"Open Sans", sans-serif',
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div style={{
        padding: '10px 12px',
        borderBottom: '1px solid #3a3a3a',
        fontWeight: 600,
        fontSize: 11,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        color: '#9aa0a6'
      }}>
        TEXT FORMATTING
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        
        {/* Font Family */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Font Family</div>
          <select
            value={fontFamily}
            onChange={(e) => updateText({ fontFamily: e.target.value })}
            style={{
              width: '100%',
              padding: '8px',
              backgroundColor: '#3a3a3a',
              border: '1px solid #4a4a4a',
              borderRadius: '4px',
              color: '#e8eaed',
              fontSize: '12px',
              cursor: 'pointer',
              outline: 'none',
              fontFamily: '"Open Sans", sans-serif'
            }}
          >
            {FONTS.map(font => (
              <option key={font} value={font} style={{ fontFamily: font }}>
                {font}
              </option>
            ))}
          </select>
        </div>

        {/* Font Size */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Font Size</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <select
              value={fontSize}
              onChange={(e) => updateText({ fontSize: parseInt(e.target.value) })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              {FONT_SIZES.map(size => (
                <option key={size} value={size}>{size}px</option>
              ))}
            </select>
            <input
              type="number"
              value={fontSize}
              onChange={(e) => updateText({ fontSize: parseInt(e.target.value) || 16 })}
              style={{
                width: '70px',
                padding: '8px',
                backgroundColor: '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                outline: 'none'
              }}
            />
          </div>
        </div>

        {/* Text Style (Bold/Italic) */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Text Style</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={toggleBold}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: isBold ? '#1a73e8' : '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '14px',
                fontWeight: 'bold',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
            >
              B
            </button>
            <button
              onClick={toggleItalic}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: isItalic ? '#1a73e8' : '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '14px',
                fontStyle: 'italic',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
            >
              I
            </button>
          </div>
        </div>

        {/* Text Alignment */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Text Alignment</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => updateText({ align: 'left' })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: align === 'left' ? '#1a73e8' : '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                cursor: 'pointer',
                transition: 'background 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Align Left"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <rect x="2" y="3" width="10" height="1.5"/>
                <rect x="2" y="7" width="12" height="1.5"/>
                <rect x="2" y="11" width="8" height="1.5"/>
              </svg>
            </button>
            <button
              onClick={() => updateText({ align: 'center' })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: align === 'center' ? '#1a73e8' : '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                cursor: 'pointer',
                transition: 'background 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Align Center"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <rect x="3" y="3" width="10" height="1.5"/>
                <rect x="2" y="7" width="12" height="1.5"/>
                <rect x="4" y="11" width="8" height="1.5"/>
              </svg>
            </button>
            <button
              onClick={() => updateText({ align: 'right' })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: align === 'right' ? '#1a73e8' : '#3a3a3a',
                border: '1px solid #4a4a4a',
                borderRadius: '4px',
                color: '#e8eaed',
                fontSize: '12px',
                cursor: 'pointer',
                transition: 'background 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Align Right"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <rect x="4" y="3" width="10" height="1.5"/>
                <rect x="2" y="7" width="12" height="1.5"/>
                <rect x="6" y="11" width="8" height="1.5"/>
              </svg>
            </button>
          </div>
        </div>

        {/* Letter Spacing */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 11, color: '#9aa0a6' }}>Letter Spacing</span>
            <span style={{ fontSize: 11, color: '#1a73e8' }}>
              {(selectedNode.letterSpacing || 0).toFixed(1)}px
            </span>
          </div>
          <input
            type="range"
            min="-5"
            max="20"
            step="0.5"
            value={selectedNode.letterSpacing || 0}
            onChange={(e) => updateText({ letterSpacing: parseFloat(e.target.value) })}
            style={{
              width: '100%',
              cursor: 'pointer'
            }}
          />
        </div>

        {/* Line Height */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 11, color: '#9aa0a6' }}>Line Height</span>
            <span style={{ fontSize: 11, color: '#1a73e8' }}>
              {(selectedNode.lineHeight || 1.2).toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min="0.5"
            max="3"
            step="0.1"
            value={selectedNode.lineHeight || 1.2}
            onChange={(e) => updateText({ lineHeight: parseFloat(e.target.value) })}
            style={{
              width: '100%',
              cursor: 'pointer'
            }}
          />
        </div>

        {/* Text Color */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Text Color</div>
          <input
            type="color"
            value={selectedNode.fill || '#000000'}
            onChange={(e) => updateText({ fill: e.target.value })}
            style={{
              width: '100%',
              height: 40,
              cursor: 'pointer',
              border: '1px solid #4a4a4a',
              borderRadius: 4,
              backgroundColor: '#3a3a3a'
            }}
          />
        </div>

        {/* Edit Text Content */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: '#9aa0a6', marginBottom: 6 }}>Text Content</div>
          <textarea
            value={selectedNode.text || ''}
            onChange={(e) => updateText({ text: e.target.value })}
            style={{
              width: '100%',
              minHeight: '80px',
              padding: '8px',
              backgroundColor: '#3a3a3a',
              border: '1px solid #4a4a4a',
              borderRadius: '4px',
              color: '#e8eaed',
              fontSize: '12px',
              fontFamily: fontFamily,
              resize: 'vertical',
              outline: 'none'
            }}
          />
        </div>

      </div>
    </div>
  );
}
