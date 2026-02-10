import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { TEMPLATES, createProjectFromTemplate } from '../utils/templates';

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
    // Validate dimensions
    if (!width || !height || width < 1 || height < 1 || width > 10000 || height > 10000) {
      alert('Canvas dimensions must be between 1 and 10000 pixels.');
      return;
    }
    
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
              {TEMPLATES[activeTab]?.templates?.map((template) => {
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
                    key={template.id}
                    onClick={() => {
                      const config = createProjectFromTemplate(template.id);
                      if (config) {
                        createNewProject(config.width, config.height, config.background);
                        onClose();
                      }
                    }}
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
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '32px'
                      }}
                    >
                      {template.icon}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 11, color: '#ddd', fontWeight: 500 }}>{template.name}</div>
                      <div style={{ fontSize: 10, color: '#888' }}>
                        {template.width} × {template.height} px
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
                min="1"
                max="10000"
                value={width}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 1 && val <= 10000) {
                    setWidth(val);
                  } else if (e.target.value === '') {
                    setWidth(1);
                  }
                }}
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
                min="1"
                max="10000"
                value={height}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val) && val >= 1 && val <= 10000) {
                    setHeight(val);
                  } else if (e.target.value === '') {
                    setHeight(1);
                  }
                }}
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
