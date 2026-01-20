import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import NewProjectDialog from './NewProjectDialog';

export default function TopMenu({ onImport, onExport, panelVisibility = {}, onTogglePanel = () => {}, onOpenAdjustment = () => {} }) {
  const [activeMenu, setActiveMenu] = useState(null);
  const [activeSub, setActiveSub] = useState(null); // Track active submenu
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  
  // Store Selectors
  const rulersEnabled = useEditorStore(s => s.rulersEnabled);
  const guidesEnabled = useEditorStore(s => s.guidesEnabled);
  const guidesLocked = useEditorStore(s => s.guidesLocked);
  
  const toggleMenu = (menu) => {
    setActiveMenu(activeMenu === menu ? null : menu);
    setActiveSub(null);
  };

  const menuItems = {
    File: [
      { label: 'New', shortcut: 'Alt+Ctrl+N', action: () => setNewDialogOpen(true) },
      { label: 'Open', shortcut: 'Ctrl+O', action: onImport }, 
      { divider: true },
      { label: 'Save as PSD', shortcut: 'Ctrl+S', action: () => console.log('Save') },
      { divider: true },
      { label: 'Export as PNG', action: () => onExport && onExport('png') },
      { label: 'Export as JPG', action: () => onExport && onExport('jpg') },
      { label: 'Export as SVG', action: () => onExport && onExport('svg') },
      { label: 'Export as PDF', action: () => onExport && onExport('pdf') },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', action: useEditorStore.getState().undo },
      { label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: useEditorStore.getState().redo },
      { divider: true },
      { label: 'Cut', shortcut: 'Ctrl+X' },
      { label: 'Copy', shortcut: 'Ctrl+C' },
      { label: 'Paste', shortcut: 'Ctrl+V' }
    ],
    Image: [
      { label: 'Image Size' }, 
      { label: 'Canvas Size' }, 
      { divider: true },
      { label: 'Adjustments', sub: [
          { label: 'Brightness/Contrast', action: () => onOpenAdjustment('Brightness/Contrast') },
          { label: 'Levels', action: () => onOpenAdjustment('Levels') },
          { label: 'Curves', action: () => onOpenAdjustment('Curves') },
          { label: 'Hue/Saturation', action: () => onOpenAdjustment('Hue/Saturation') },
          { label: 'Color Balance', action: () => onOpenAdjustment('Color Balance') },
          { label: 'Vibrance', action: () => onOpenAdjustment('Vibrance') },
          { divider: true },
          { label: 'Invert' },
          { label: 'Desaturate' }
      ]}
    ],
    Layer: [{ label: 'New' }, { label: 'Delete' }, { label: 'Duplicate' }],
    Select: [{ label: 'All' }, { label: 'Deselect' }],
    Filter: [
      { label: 'Last Filter', shortcut: '⌘ F' },
      { divider: true }, 
      { label: 'Blur', sub: [{ label: 'Gaussian Blur' }, { label: 'Motion Blur' }] },
      { label: 'Sharpen', sub: [{ label: 'Unsharp Mask' }] },
      { label: 'Noise', sub: [{ label: 'Add Noise' }] },
      { label: 'Distort', sub: [{ label: 'Liquify' }] },
      { label: 'Stylize', sub: [{ label: 'Oil Paint' }] },
    ],
    View: [
       // ... existing view items ...
       { label: 'Zoom In', shortcut: 'Ctrl++', action: () => {} },
       { label: 'Zoom Out', shortcut: 'Ctrl+-', action: () => {} },
       { label: 'Fit Area', shortcut: 'Ctrl+0', action: () => {} },
       { divider: true },
       { label: 'Rulers', shortcut: 'Ctrl+R', checked: rulersEnabled, action: () => useEditorStore.getState().setRulersEnabled(!rulersEnabled) },
       { label: 'Guides', shortcut: 'Ctrl+;', checked: guidesEnabled, action: () => useEditorStore.getState().setGuidesEnabled(!guidesEnabled) },
    ],
    Window: [
      { label: 'Toolbar', checked: panelVisibility.toolbar !== false, action: () => onTogglePanel('toolbar') },
      { label: 'Layers', checked: panelVisibility.layers !== false, action: () => onTogglePanel('layers') },
      { label: 'Properties', checked: panelVisibility.properties !== false, action: () => onTogglePanel('properties') },
    ],
    Help: [
      { label: 'Keyboard Shortcuts', shortcut: 'Ctrl+/', action: () => onTogglePanel('shortcuts') },
      { label: 'About', action: () => alert("HTML Design Editor v1.0") }
    ]
  };

  return (
    <div className="top-menu-bar">
      <div className="app-logo">
        <div className="logo-icon">W</div>
        <span className="logo-text">WebCanvas</span>
      </div>
      
      <div className="menu-list">
        {Object.entries(menuItems).map(([name, items]) => (
          <div key={name} className="menu-item-wrap">
            <button 
              className={`menu-btn ${activeMenu === name ? 'active' : ''}`}
              onClick={() => toggleMenu(name)}
            >
              {name}
            </button>
            
            {activeMenu === name && (
              <div className="menu-dropdown">
                {items.map((item, i) => (
                  item.divider ? (
                    <div key={i} className="menu-divider" />
                  ) : (
                    <div 
                      key={i} 
                      className="dropdown-item"
                      onMouseEnter={() => setActiveSub(item.label)} 
                      onClick={(e) => {
                        if (item.sub) return; // Don't close if has sub
                        if (item.action) item.action();
                        setActiveMenu(null);
                        setActiveSub(null);
                      }}
                    >
                      <span className="item-check" style={{ width: 20, display: 'inline-block', textAlign: 'center' }}>
                        {item.checked ? '✓' : ''}
                      </span>
                      <span className="item-label">{item.label}</span>
                      {item.shortcut && <span className="item-shortcut">{item.shortcut}</span>}
                      {item.sub && <span className="item-arrow">▶</span>}
                      
                      {/* SubMenu Rendering */}
                      {item.sub && activeSub === item.label && (
                          <div className="menu-dropdown submenu" style={{
                              position: 'absolute', left: '100%', top: -4, marginLeft: 0
                          }}>
                              {item.sub.map((subItem, si) => (
                                  <div key={si} className="dropdown-item"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (subItem.action) subItem.action();
                                        setActiveMenu(null);
                                        setActiveSub(null);
                                    }}
                                  >
                                      <span className="item-label" style={{paddingLeft: 20}}>{subItem.label}</span>
                                  </div>
                              ))}
                          </div>
                      )}
                    </div>
                  )
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      
      <div className="top-right-actions">
        <button className="top-action-btn">Account</button> 
        <button className="top-action-btn highlight">Share</button>
      </div>
      
      {/* New Project Dialog */}
      {newDialogOpen && <NewProjectDialog onClose={() => setNewDialogOpen(false)} />}
    </div>
  );
}
