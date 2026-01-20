import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';

// Preset templates organized by category
const TEMPLATES = {
  Social: [
    { name: 'FB Page Cover', width: 1640, height: 664, unit: 'px' },
    { name: 'FB Event Image', width: 1920, height: 1080, unit: 'px' },
    { name: 'FB Group Header', width: 1640, height: 856, unit: 'px' },
    { name: 'Instagram', width: 1080, height: 1080, unit: 'px' },
    { name: 'Insta Story', width: 1080, height: 1920, unit: 'px' },
    { name: 'Insta Portrait', width: 1080, height: 1350, unit: 'px' },
    { name: 'Youtube Thumbnail', width: 1280, height: 720, unit: 'px' },
    { name: 'Youtube Profile', width: 800, height: 800, unit: 'px' },
    { name: 'Youtube Cover', width: 2560, height: 1440, unit: 'px' },
    { name: 'Twitter Profile', width: 400, height: 400, unit: 'px' },
    { name: 'Twitter Header', width: 1500, height: 500, unit: 'px' },
  ],
  Print: [
    { name: 'A3', width: 297, height: 420, unit: 'mm' },
    { name: 'A4', width: 210, height: 297, unit: 'mm' },
    { name: 'A5', width: 148, height: 210, unit: 'mm' },
    { name: 'A6', width: 105, height: 148, unit: 'mm' },
    { name: 'B3', width: 353, height: 500, unit: 'mm' },
    { name: 'B4', width: 250, height: 353, unit: 'mm' },
    { name: 'B5', width: 176, height: 250, unit: 'mm' },
    { name: 'Letter', width: 8.5, height: 11, unit: 'in' },
    { name: 'Ledger', width: 11, height: 17, unit: 'in' },
    { name: 'Business Card', width: 3.5, height: 2, unit: 'in' },
  ],
  Photo: [
    { name: 'Wallet', width: 2, height: 3, unit: 'in' },
    { name: 'Enprint', width: 3.5, height: 5, unit: 'in' },
    { name: '5 x 7 in', width: 5, height: 7, unit: 'in' },
    { name: '8 x 12 in', width: 8, height: 12, unit: 'in' },
    { name: '12 x 18 in', width: 12, height: 18, unit: 'in' },
    { name: '16 x 24 in', width: 16, height: 24, unit: 'in' },
    { name: '20 x 30 in', width: 20, height: 30, unit: 'in' },
    { name: '24 x 36 in', width: 24, height: 36, unit: 'in' },
  ],
  Screen: [
    { name: 'HD', width: 1920, height: 1080, unit: 'px' },
    { name: '4K UHD', width: 3840, height: 2160, unit: 'px' },
    { name: '1080p', width: 1920, height: 1080, unit: 'px' },
    { name: '720p', width: 1280, height: 720, unit: 'px' },
  ],
  Mobile: [
    { name: 'iPhone 14 Pro', width: 1179, height: 2556, unit: 'px' },
    { name: 'iPad Pro', width: 2048, height: 2732, unit: 'px' },
    { name: 'Android', width: 1080, height: 1920, unit: 'px' },
  ],
  Ads: [
    { name: 'Small Square', width: 200, height: 200, unit: 'px' },
    { name: 'Square', width: 250, height: 250, unit: 'px' },
    { name: 'Medium Rect', width: 300, height: 250, unit: 'px' },
    { name: 'Large Rect', width: 336, height: 280, unit: 'px' },
    { name: 'Mobile Leaderboard', width: 320, height: 50, unit: 'px' },
    { name: 'Large Mobile', width: 320, height: 100, unit: 'px' },
    { name: 'Banner', width: 468, height: 60, unit: 'px' },
    { name: 'Leaderboard', width: 728, height: 90, unit: 'px' },
    { name: 'Large Leaderboard', width: 970, height: 90, unit: 'px' },
    { name: 'Billboard', width: 970, height: 250, unit: 'px' },
    { name: 'Vertical Rect', width: 240, height: 400, unit: 'px' },
    { name: 'Skyscraper', width: 120, height: 600, unit: 'px' },
  ],
};

// Convert units to pixels for canvas
const convertToPixels = (value, unit, dpi = 72) => {
  if (unit === 'px') return value;
  if (unit === 'in') return Math.round(value * dpi);
  if (unit === 'mm') return Math.round((value / 25.4) * dpi);
  return value;
};

export default function NewProjectDialog({ onClose }) {
  const [activeTab, setActiveTab] = useState('Social');
  const [name, setName] = useState('New Project');
  const [width, setWidth] = useState(1640);
  const [height, setHeight] = useState(664);
  const [dpi, setDpi] = useState(72);
  const [background, setBackground] = useState('#ffffff');
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  
  const { createNewProject } = useEditorStore();

  const handleTemplateClick = (template) => {
    setSelectedTemplate(template.name);
    const w = convertToPixels(template.width, template.unit, dpi);
    const h = convertToPixels(template.height, template.unit, dpi);
    setWidth(w);
    setHeight(h);
    setName(template.name);
  };

  const handleCreate = () => {
    createNewProject(width, height, background, name);
    onClose();
  };

  const tabs = ['Social', 'Print', 'Photo', 'Screen', 'Mobile', 'Ads'];

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          zIndex: 9998,
        }}
      />

      {/* Dialog */}
      <div
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '90vw',
          maxWidth: 900,
          height: '80vh',
          maxHeight: 600,
          background: '#2a2a2a',
          borderRadius: 8,
          boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          zIndex: 9999,
          display: 'flex',
          overflow: 'hidden',
        }}
      >
        {/* Left Panel - Templates */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', borderRight: '1px solid #3a3a3a' }}>
          {/* Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid #3a3a3a', background: '#222' }}>
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  flex: 1,
                  padding: '10px 8px',
                  background: activeTab === tab ? '#3a3a3a' : 'transparent',
                  border: 'none',
                  color: activeTab === tab ? '#fff' : '#999',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 500,
                  transition: 'all 0.2s',
                }}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Template Grid */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
              {TEMPLATES[activeTab].map((template) => {
                const aspectRatio = template.width / template.height;
                const isWide = aspectRatio > 1.5;
                const isTall = aspectRatio < 0.7;
                const maxSize = 120;
                let boxWidth = maxSize;
                let boxHeight = maxSize;

                if (isWide) {
                  boxHeight = maxSize / aspectRatio;
                } else if (isTall) {
                  boxWidth = maxSize * aspectRatio;
                } else {
                  boxWidth = aspectRatio >= 1 ? maxSize : maxSize * aspectRatio;
                  boxHeight = aspectRatio <= 1 ? maxSize : maxSize / aspectRatio;
                }

                return (
                  <div
                    key={template.name}
                    onClick={() => handleTemplateClick(template)}
                    style={{
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        width: boxWidth,
                        height: boxHeight,
                        border: selectedTemplate === template.name ? '2px solid #1a73e8' : '1px solid #555',
                        background: '#1a1a1a',
                        borderRadius: 4,
                        transition: 'all 0.2s',
                      }}
                    />
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 11, color: '#ddd', fontWeight: 500 }}>{template.name}</div>
                      <div style={{ fontSize: 10, color: '#888' }}>
                        {template.width} x {template.height} {template.unit}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Panel - Settings */}
        <div style={{ width: 300, padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: '#fff' }}>New Project</h3>

          {/* Name */}
          <div>
            <label style={{ display: 'block', fontSize: 11, color: '#999', marginBottom: 4 }}>Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 10px',
                background: '#1a1a1a',
                border: '1px solid #3a3a3a',
                borderRadius: 4,
                color: '#fff',
                fontSize: 13,
              }}
            />
          </div>

          {/* Dimensions */}
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 11, color: '#999', marginBottom: 4 }}>Width</label>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  background: '#1a1a1a',
                  border: '1px solid #3a3a3a',
                  borderRadius: 4,
                  color: '#fff',
                  fontSize: 13,
                }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 11, color: '#999', marginBottom: 4 }}>Height</label>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  background: '#1a1a1a',
                  border: '1px solid #3a3a3a',
                  borderRadius: 4,
                  color: '#fff',
                  fontSize: 13,
                }}
              />
            </div>
          </div>

          {/* Units */}
          <div>
            <label style={{ display: 'block', fontSize: 11, color: '#999', marginBottom: 4 }}>Units</label>
            <select
              style={{
                width: '100%',
                padding: '8px 10px',
                background: '#1a1a1a',
                border: '1px solid #3a3a3a',
                borderRadius: 4,
                color: '#fff',
                fontSize: 13,
              }}
            >
              <option>Pixels</option>
            </select>
          </div>

          {/* DPI */}
          <div>
            <label style={{ display: 'block', fontSize: 11, color: '#999', marginBottom: 4 }}>DPI</label>
            <select
              value={dpi}
              onChange={(e) => setDpi(Number(e.target.value))}
              style={{
                width: '100%',
                padding: '8px 10px',
                background: '#1a1a1a',
                border: '1px solid #3a3a3a',
                borderRadius: 4,
                color: '#fff',
                fontSize: 13,
              }}
            >
              <option value={72}>72</option>
              <option value={150}>150</option>
              <option value={300}>300</option>
            </select>
          </div>

          {/* Background */}
          <div>
            <label style={{ display: 'block', fontSize: 11, color: '#999', marginBottom: 4 }}>Background</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  background: '#1a1a1a',
                  border: '1px solid #3a3a3a',
                  borderRadius: 4,
                  color: '#fff',
                  fontSize: 13,
                }}
              >
                <option value="#ffffff">White</option>
                <option value="#000000">Black</option>
                <option value="transparent">Transparent</option>
              </select>
              <input
                type="color"
                value={background === 'transparent' ? '#ffffff' : background}
                onChange={(e) => setBackground(e.target.value)}
                style={{ width: 40, height: 36, border: '1px solid #3a3a3a', borderRadius: 4, cursor: 'pointer' }}
              />
            </div>
          </div>

          {/* Create Button */}
          <button
            onClick={handleCreate}
            style={{
              marginTop: 'auto',
              padding: '10px 20px',
              background: '#1a73e8',
              border: 'none',
              borderRadius: 4,
              color: '#fff',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background 0.2s',
            }}
            onMouseEnter={(e) => (e.target.style.background = '#1557b0')}
            onMouseLeave={(e) => (e.target.style.background = '#1a73e8')}
          >
            Create
          </button>
        </div>
      </div>
    </>
  );
}
