import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../store/editorStore';
import WebFont from 'webfontloader';

const SYSTEM_FONTS = [
  'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New',
  'Verdana', 'Trebuchet MS', 'Impact', 'Comic Sans MS', 'Palatino'
];

const GOOGLE_FONTS = [
  'Open Sans', 'Roboto', 'Lato', 'Montserrat', 'Poppins', 'Inter', 
  'Playfair Display', 'Oswald', 'Raleway', 'Merriweather', 'Ubuntu',
  'Nunito', 'Rubik', 'Work Sans', 'Quicksand', 'Fira Sans',
  'Josefin Sans', 'Bebas Neue', 'Anton', 'Lobster', 'Pacifico',
  'Dancing Script', 'Comfortaa', 'Righteous', 'Bangers', 'Abril Fatface',
  'Shadows Into Light', 'Indie Flower', 'Caveat', 'Great Vibes',
  'Cinzel', 'Cormorant Garamond', 'Libre Baskerville', 'EB Garamond',
  'Source Sans Pro', 'Source Serif Pro', 'PT Sans', 'PT Serif',
  'Noto Sans', 'Noto Serif', 'Karla', 'Cabin', 'Archivo', 'DM Sans'
];

const ALL_FONTS = [...SYSTEM_FONTS, ...GOOGLE_FONTS];

const FONT_SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72, 96, 128];

const loadedFonts = new Set(SYSTEM_FONTS);

export default function TextFormattingPanel() {
  const { nodes, selectedIds, updateNode } = useEditorStore();
  const theme = useEditorStore((s) => s.theme);
  const isDark = theme === 'dark';
  const selectedNode = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;
  const [fontSearch, setFontSearch] = useState('');
  const [loadingFont, setLoadingFont] = useState(null);

  const loadGoogleFont = (fontName) => {
    if (loadedFonts.has(fontName)) return;
    if (SYSTEM_FONTS.includes(fontName)) return;
    
    setLoadingFont(fontName);
    WebFont.load({
      google: {
        families: [fontName + ':400,700,400italic,700italic']
      },
      active: () => {
        loadedFonts.add(fontName);
        setLoadingFont(null);
      },
      inactive: () => {
        setLoadingFont(null);
      }
    });
  };

  useEffect(() => {
    if (selectedNode?.fontFamily && !loadedFonts.has(selectedNode.fontFamily)) {
      loadGoogleFont(selectedNode.fontFamily);
    }
  }, [selectedNode?.fontFamily]);

  if (!selectedNode || selectedNode.type !== 'text') {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        color: isDark ? '#9aa0a6' : '#666666',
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

  const handleFontChange = (fontName) => {
    loadGoogleFont(fontName);
    updateText({ fontFamily: fontName });
  };

  const filteredFonts = fontSearch
    ? ALL_FONTS.filter(f => f.toLowerCase().includes(fontSearch.toLowerCase()))
    : ALL_FONTS;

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
      backgroundColor: isDark ? '#252525' : '#ffffff',
      fontFamily: '"Open Sans", sans-serif',
      overflow: 'hidden'
    }}>
      {/* Header */}
      <div style={{
        padding: '10px 12px',
        borderBottom: `1px solid ${isDark ? '#3a3a3a' : '#d0d0d0'}`,
        fontWeight: 600,
        fontSize: 11,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
        color: isDark ? '#9aa0a6' : '#666666'
      }}>
        TEXT FORMATTING {loadingFont && <span style={{ color: '#3b82f6', marginLeft: 8 }}>Loading {loadingFont}...</span>}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
        
        {/* Font Family with Search */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666', marginBottom: 6 }}>
            Font Family (Google Fonts)
          </div>
          <input
            type="text"
            placeholder="Search fonts..."
            value={fontSearch}
            onChange={(e) => setFontSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '8px',
              marginBottom: 6,
              backgroundColor: isDark ? '#3a3a3a' : '#f5f5f5',
              border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
              borderRadius: '4px',
              color: isDark ? '#e8eaed' : '#1a1a1a',
              fontSize: '12px',
              outline: 'none'
            }}
          />
          <select
            value={fontFamily}
            onChange={(e) => handleFontChange(e.target.value)}
            style={{
              width: '100%',
              padding: '8px',
              backgroundColor: isDark ? '#3a3a3a' : '#f5f5f5',
              border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
              borderRadius: '4px',
              color: isDark ? '#e8eaed' : '#1a1a1a',
              fontSize: '12px',
              cursor: 'pointer',
              outline: 'none',
              fontFamily: fontFamily
            }}
          >
            {filteredFonts.map(font => (
              <option key={font} value={font} style={{ fontFamily: loadedFonts.has(font) ? font : 'inherit' }}>
                {GOOGLE_FONTS.includes(font) ? `${font} (Google)` : font}
              </option>
            ))}
          </select>
        </div>

        {/* Font Size */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666', marginBottom: 6 }}>Font Size</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <select
              value={fontSize}
              onChange={(e) => updateText({ fontSize: parseInt(e.target.value) })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: isDark ? '#3a3a3a' : '#f5f5f5',
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: isDark ? '#e8eaed' : '#1a1a1a',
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
                backgroundColor: isDark ? '#3a3a3a' : '#f5f5f5',
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: isDark ? '#e8eaed' : '#1a1a1a',
                fontSize: '12px',
                outline: 'none'
              }}
            />
          </div>
        </div>

        {/* Text Style (Bold/Italic/Underline/Strikethrough) */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666', marginBottom: 6 }}>Text Style</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              onClick={toggleBold}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: isBold ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: isBold ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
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
                backgroundColor: isItalic ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: isItalic ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
                fontSize: '14px',
                fontStyle: 'italic',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
            >
              I
            </button>
            <button
              onClick={() => updateText({ textDecoration: selectedNode.textDecoration === 'underline' ? '' : 'underline' })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: selectedNode.textDecoration === 'underline' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: selectedNode.textDecoration === 'underline' ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
                fontSize: '14px',
                textDecoration: 'underline',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
              title="Underline"
            >
              U
            </button>
            <button
              onClick={() => updateText({ textDecoration: selectedNode.textDecoration === 'line-through' ? '' : 'line-through' })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: selectedNode.textDecoration === 'line-through' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: selectedNode.textDecoration === 'line-through' ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
                fontSize: '14px',
                textDecoration: 'line-through',
                cursor: 'pointer',
                transition: 'background 0.2s'
              }}
              title="Strikethrough"
            >
              S
            </button>
          </div>
        </div>

        {/* Text Alignment (Left/Center/Right/Justify) */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666', marginBottom: 6 }}>Text Alignment</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => updateText({ align: 'left' })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: align === 'left' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: align === 'left' ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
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
                backgroundColor: align === 'center' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: align === 'center' ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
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
                backgroundColor: align === 'right' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: align === 'right' ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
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
            <button
              onClick={() => updateText({ align: 'justify' })}
              style={{
                flex: 1,
                padding: '8px',
                backgroundColor: align === 'justify' ? '#3b82f6' : (isDark ? '#3a3a3a' : '#f5f5f5'),
                border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
                borderRadius: '4px',
                color: align === 'justify' ? '#ffffff' : (isDark ? '#e8eaed' : '#1a1a1a'),
                fontSize: '12px',
                cursor: 'pointer',
                transition: 'background 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Justify"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <rect x="2" y="3" width="12" height="1.5"/>
                <rect x="2" y="7" width="12" height="1.5"/>
                <rect x="2" y="11" width="12" height="1.5"/>
              </svg>
            </button>
          </div>
        </div>

        {/* Letter Spacing */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666' }}>Letter Spacing</span>
            <span style={{ fontSize: 11, color: '#3b82f6' }}>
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
            <span style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666' }}>Line Height</span>
            <span style={{ fontSize: 11, color: '#3b82f6' }}>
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
          <div style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666', marginBottom: 6 }}>Text Color</div>
          <input
            type="color"
            value={selectedNode.fill || '#000000'}
            onChange={(e) => updateText({ fill: e.target.value })}
            style={{
              width: '100%',
              height: 40,
              cursor: 'pointer',
              border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
              borderRadius: 4,
              backgroundColor: isDark ? '#3a3a3a' : '#f5f5f5'
            }}
          />
        </div>

        {/* Edit Text Content */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: isDark ? '#9aa0a6' : '#666666', marginBottom: 6 }}>Text Content</div>
          <textarea
            value={selectedNode.text || ''}
            onChange={(e) => updateText({ text: e.target.value })}
            style={{
              width: '100%',
              minHeight: '80px',
              padding: '8px',
              backgroundColor: isDark ? '#3a3a3a' : '#f5f5f5',
              border: `1px solid ${isDark ? '#4a4a4a' : '#d0d0d0'}`,
              borderRadius: '4px',
              color: isDark ? '#e8eaed' : '#1a1a1a',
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
