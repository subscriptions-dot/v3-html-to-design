import React, { useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { 
  Undo2, 
  Redo2, 
  Share2, 
  ChevronDown, 
  Menu as MenuIcon,
  Play,
  Download,
  Ruler,
  Grid3X3,
  Lock,
  RectangleHorizontal,
  Zap
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuCheckboxItem,
} from './ui/dropdown-menu';
import { Button } from './ui/button';
import './UnifiedHeader.css';

const MenuBtn = ({ label, items, icon }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button className="uh-btn">
        {icon && <i className={`ri-${icon}`} />}
        {label}
        <ChevronDown size={10} style={{ opacity: 0.5, marginLeft: 4 }} />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={8} className="z-[10001] min-w-[200px] adobe-menu">
      {items.map((item, i) => {
        if (item.divider) return <DropdownMenuSeparator key={i} className="bg-white/5 mx-1 my-1.5" />;
        if (item.sub) {
          return (
            <DropdownMenuSub key={i}>
              <DropdownMenuSubTrigger className="text-[12px] py-2 px-3">{item.label}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="adobe-menu min-w-[180px]">
                {item.sub.map((sub, si) =>
                  sub.divider ? (
                    <DropdownMenuSeparator key={si} className="bg-white/5 mx-1 my-1.5" />
                  ) : (
                    <DropdownMenuItem
                      key={si}
                      onSelect={sub.action}
                      disabled={sub.disabled}
                      className="text-[12px] py-1.5 px-3 flex justify-between"
                    >
                      {sub.label}
                      {sub.shortcut && <span className="opacity-40 text-[10px] uppercase font-mono ml-4">{sub.shortcut}</span>}
                    </DropdownMenuItem>
                  )
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          );
        }
        if (item.checked !== undefined) {
          return (
            <DropdownMenuCheckboxItem key={i} checked={item.checked} onSelect={item.action} className="text-[12px] py-2 px-3">
              {item.label}
              {item.shortcut && <DropdownMenuShortcut className="text-[10px] opacity-40 uppercase font-mono">{item.shortcut}</DropdownMenuShortcut>}
            </DropdownMenuCheckboxItem>
          );
        }
        return (
          <DropdownMenuItem key={i} onSelect={item.action} disabled={item.disabled} className="text-[12px] py-2 px-3 flex justify-between">
            {item.label}
            {item.shortcut && <span className="opacity-40 text-[10px] uppercase font-mono ml-4">{item.shortcut}</span>}
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuContent>
  </DropdownMenu>
);

export default function UnifiedHeader({ 
  onImport, 
  onExport, 
  onTogglePanel, 
  onOpenQuickActions 
}) {
  const store = useEditorStore();
  const {
    activeTool, selectedIds, nodes, hPtr, history, undo, redo,
    rulersEnabled, toggleRulers, gridEnabled, toggleGrid, snapEnabled, toggleSnap,
    guidesEnabled, toggleGuides, autoSelect, setAutoSelect, autoSelectMode, setAutoSelectMode,
    activeMaskLayerId, setActiveMaskLayerId, manualCutoutTool, setManualCutoutTool,
    updateLayerMaskSrc, alignNodes, setActiveTool
  } = store;

  const canUndo = hPtr >= 0;
  const canRedo = history && hPtr < history.length - 1;
  const handleExport = (fmt) => onExport(fmt);

  return (
    <header className="unified-header adobe-styled">
      <div className="uh-left">
        <div className="uh-logo">
          <Zap size={18} fill="#3b82f6" stroke="#3b82f6" style={{ marginRight: 8 }} />
          <span className="font-bold tracking-tight text-[15px]">LumixAI</span>
        </div>
        
        <div className="uh-divider" />

        <MenuBtn label="File" items={[
          { label: 'New Artboard', shortcut: '⌘N', action: () => window.dispatchEvent(new CustomEvent('editor-new-project')) },
          { label: 'Import Assets...', shortcut: '⌘O', action: onImport },
          { divider: true },
          { label: 'Save Project', shortcut: '⌘S', action: () => store.exportProjectToFile() },
          { divider: true },
          { label: 'Export As...', sub: [
            { label: 'PNG Image', action: () => handleExport('png') },
            { label: 'JPG High Res', action: () => handleExport('jpg') },
            { label: 'Scalable Vector (SVG)', action: () => handleExport('svg') },
            { divider: true },
            { label: 'Adobe PDF (Print)', action: () => handleExport('pdf') },
            { label: 'Adobe Photoshop (PSD)', action: () => handleExport('psd') },
            { label: 'Adobe Illustrator (AI)', action: () => handleExport('ai') },
          ]},
        ]} />

        <MenuBtn label="Edit" items={[
          { label: 'Undo', shortcut: '⌘Z', action: undo, disabled: !canUndo },
          { label: 'Redo', shortcut: '⇧⌘Z', action: redo, disabled: !canRedo },
          { divider: true },
          { label: 'Cut', shortcut: '⌘X', action: () => store.cut() },
          { label: 'Copy', shortcut: '⌘C', action: () => store.copy() },
          { label: 'Paste', shortcut: '⌘V', action: () => store.paste() },
          { label: 'Paste in Place', shortcut: '⇧⌘V', action: () => store.pasteInPlace() },
          { divider: true },
          { label: 'Duplicate', shortcut: '⌘D', action: () => store.duplicate() },
        ]} />

        <MenuBtn label="Image" items={[
          { label: 'AI Remove Background', action: () => selectedIds.length && store.removeBackground(selectedIds[0]), disabled: !selectedIds.length },
          { label: 'AI Super Resolution (2x)', disabled: true },
          { divider: true },
          { label: 'Adjustments', sub: [
            { label: 'Brightness/Contrast', action: () => window.dispatchEvent(new CustomEvent('open-adjustment', { detail: 'Brightness/Contrast' })) },
            { label: 'Hue/Saturation', action: () => window.dispatchEvent(new CustomEvent('open-adjustment', { detail: 'Hue/Saturation' })) },
            { label: 'Black & White', action: () => window.dispatchEvent(new CustomEvent('open-adjustment', { detail: 'B&W' })) },
          ]},
          { divider: true },
          { label: 'Canvas Size...', action: () => onTogglePanel('properties') },
        ]} />

        <MenuBtn label="Layer" items={[
          { label: 'New Layer', action: () => store.addRect() },
          { label: 'New Text Layer', action: () => store.addText() },
          { divider: true },
          { label: 'Group Layers', shortcut: '⌘G', action: () => { if (selectedIds.length >= 2) store.createGroup(selectedIds); } },
          { label: 'Ungroup Layers', shortcut: '⇧⌘G', action: () => selectedIds.forEach(id => store.ungroupLayers(id)) },
          { divider: true },
          { label: 'Create Clipping Mask', shortcut: '⌥⌘G', action: () => { if (selectedIds.length === 1) store.toggleClippingMask(selectedIds[0]); } },
          { label: 'Add Layer Mask', action: () => { if (selectedIds.length === 1) store.addLayerMask(selectedIds[0]); } },
          { divider: true },
          { label: 'Arrange', sub: [
            { label: 'Bring to Front', action: () => store.bringToFront(selectedIds) },
            { label: 'Send to Back', action: () => store.sendToBack(selectedIds) }
          ]}
        ]} />

        <MenuBtn label="Type" items={[
          { label: 'Family: Inter', disabled: true },
          { label: 'Size: 16px', disabled: true },
          { divider: true },
          { label: 'Alignment: Left', action: () => store.updateNode(selectedIds[0], { align: 'left' }) },
          { label: 'Alignment: Center', action: () => store.updateNode(selectedIds[0], { align: 'center' }) },
          { label: 'Alignment: Right', action: () => store.updateNode(selectedIds[0], { align: 'right' }) },
        ]} />

        <MenuBtn label="View" items={[
          { label: 'Rulers', checked: rulersEnabled, action: toggleRulers, shortcut: '⌘R' },
          { label: 'Grid', checked: gridEnabled, action: toggleGrid, shortcut: '⌘\'' },
          { label: 'Guides', checked: guidesEnabled, action: toggleGuides, shortcut: '⌘;' },
          { divider: true },
          { label: 'Show Contextual Taskbar', checked: store.showTaskbar, action: () => store.setShowTaskbar(!store.showTaskbar), shortcut: '⌥T' }
        ]} />

        <MenuBtn label="Window" items={[
          { label: 'Workspaces', sub: [ { label: 'Essentials' }, { label: 'AI Painting' }, { label: 'Typography' } ] },
          { divider: true },
          { label: 'Toolbar', checked: store.panelVisibility?.toolbar, action: () => onTogglePanel('toolbar'), shortcut: 'F5' },
          { label: 'Properties', checked: store.panelVisibility?.properties, action: () => onTogglePanel('properties'), shortcut: 'F6' },
          { label: 'Layers', checked: store.panelVisibility?.layers, action: () => onTogglePanel('layers'), shortcut: 'F7' },
          { divider: true },
          { label: 'Keyboard Shortcuts', action: () => onTogglePanel('shortcuts') }
        ]} />

        <MenuBtn label="Help" items={[
          { label: 'Video Tutorials', action: () => {} },
          { label: 'Keyboard Reference', action: () => onTogglePanel('shortcuts') },
          { divider: true },
          { label: 'Copy Error Logs', action: () => {
            const logs = useEditorStore.getState().errorLogs;
            const text = logs.map(l => `[${l.time}] ${l.msg} ${l.detail || ''}`).join('\n');
            navigator.clipboard.writeText(text || "No errors logged.");
            alert("Error logs copied to clipboard! Please paste them into the chat.");
          }},
          { label: 'About LumixAI 2.0', action: () => alert('LumixAI Pro Edition') }
        ]} />
      </div>

      <div className="uh-center">
        <div className="uh-tools-options">
           {activeMaskLayerId ? (
              <div className="mask-options-bar">
                 <span className="mode-badge">MASK MODE</span>
                 <div className="toggle-chip">
                    <button className={manualCutoutTool === 'erase' ? 'active' : ''} onClick={() => setManualCutoutTool('erase')}>Erase</button>
                    <button className={manualCutoutTool === 'restore' ? 'active' : ''} onClick={() => setManualCutoutTool('restore')}>Restore</button>
                 </div>
                 <div className="size-control">
                    <span className="label">Size</span>
                    <input type="range" min="1" max="200" value={store.brushSize} onChange={e => store.setBrushSize(parseInt(e.target.value))} />
                    <span className="val">{store.brushSize}</span>
                 </div>
                 <button className="done-btn" onClick={() => {
                    const painter = window.simpleMaskPainter;
                    if (painter) updateLayerMaskSrc(activeMaskLayerId, painter.getMaskDataURL());
                    setActiveMaskLayerId(null);
                 }}>Done</button>
              </div>
           ) : (
              <div className="default-options-bar">
                 <div className="auto-select-group">
                    <label className="uh-checkbox-container">
                       <input type="checkbox" checked={autoSelect} onChange={e => setAutoSelect(e.target.checked)} />
                       <span>Auto Select</span>
                    </label>
                    <select className="uh-select" style={{ height: '22px', fontSize: '10px' }} value={autoSelectMode} onChange={e => setAutoSelectMode(e.target.value)}>
                       <option value="layer">Layer</option>
                       <option value="group">Group</option>
                    </select>
                 </div>
                 
                 {selectedIds.length > 0 && (
                    <>
                       <div className="v-sep" />
                       <div className="align-quick">
                          <button title="Align Left" onClick={() => alignNodes('left', true)}><i className="ri-align-left" /></button>
                          <button title="Align Horizontal Center" onClick={() => alignNodes('center-h', true)}><i className="ri-align-center" /></button>
                          <button title="Align Right" onClick={() => alignNodes('right', true)}><i className="ri-align-right" /></button>
                          <div className="v-sep" style={{ height: '12px' }} />
                          <button title="Align Top" onClick={() => alignNodes('top', true)}><i className="ri-align-top" /></button>
                          <button title="Align Vertical Center" onClick={() => alignNodes('center-v', true)}><i className="ri-align-vertically" /></button>
                          <button title="Align Bottom" onClick={() => alignNodes('bottom', true)}><i className="ri-align-bottom" /></button>
                       </div>
                    </>
                 )}
              </div>
            )}
         </div>
      </div>

      <div className="uh-right">
        <div className="uh-history-rail">
          <button className="uh-btn-icon" disabled={!canUndo} onClick={undo} title="Undo (Cmd+Z)"><i className="ri-arrow-go-back-line" style={{ fontSize: '16px' }} /></button>
          <button className="uh-btn-icon" disabled={!canRedo} onClick={redo} title="Redo (Cmd+Shift+Z)"><i className="ri-arrow-go-forward-line" style={{ fontSize: '16px' }} /></button>
        </div>
        
        <div className="uh-divider" />

        <div className="uh-status-group" onClick={() => {
           const logs = store.errorLogs;
           if (logs.length === 0) {
              alert("No errors recorded in this session.");
              return;
           }
           const text = logs.map(l => `[${l.time}] ${l.msg}\n${l.detail || ''}`).join('\n---\n');
           navigator.clipboard.writeText(text).then(() => {
              alert(`Copied ${logs.length} session entries to clipboard.`);
           });
        }} title="Click to copy session error logs">
           <div className={`status-dot ${store.isAIProcessing ? 'is-pulse' : 'is-ready'}`} />
           <span className="status-text">{store.isAIProcessing ? 'AI Processing...' : 'Pro Engine Ready'}</span>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" className="uh-btn-primary h-8 gap-2 px-3 shadow-xl shadow-blue-500/10">
              <i className="ri-download-2-line" style={{ fontSize: '14px', fontWeight: 'bold' }} />
              Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="z-[10001] adobe-menu w-48">
            <DropdownMenuItem onSelect={() => handleExport('png')}>Quick Export as PNG</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleExport('jpg')}>High Quality JPG</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleExport('pdf')}>Photoshop PDF</DropdownMenuItem>
            <DropdownMenuSeparator className="bg-white/5" />
            <DropdownMenuItem onSelect={() => handleExport('psd')}>Adobe Photoshop (.psd)</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => handleExport('ai')}>Adobe Illustrator (.svg)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <button className="user-profile-circle">
          <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Lumix" alt="User" />
        </button>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .adobe-styled { background: #1c2128 !important; border-bottom: 1px solid #2d333e !important; }
        .adobe-menu { background: #2d333e !important; border: 1px solid #3a414e !important; color: #e8eaed !important; border-radius: 8px !important; box-shadow: 0 10px 30px rgba(0,0,0,0.5) !important; padding: 4px !important; }
        .adobe-menu [role="menuitem"]:hover, .adobe-menu [role="menuitem"]:focus { background: #3b82f6 !important; color: #ffffff !important; outline: none !important; }
        .mask-options-bar { display: flex; alignItems: center; gap: 12px; }
        .mode-badge { font-size: 9px; font-weight: 900; color: #3b82f6; background: rgba(59, 130, 246, 0.1); padding: 2px 6px; border-radius: 4px; letter-spacing: 0.05em; }
        .done-btn { background: #3b82f6; color: #fff; font-size: 11px; font-weight: 700; padding: 4px 12px; border-radius: 4px; border: none; cursor: pointer; transition: all 0.2s; }
        .done-btn:hover { background: #2563eb; transform: translateY(-1px); }
        .toggle-chip { display: flex; background: #2d333e; border-radius: 6px; padding: 2px; }
        .toggle-chip button { border: none; background: transparent; color: #8899aa; font-size: 10px; font-weight: 600; padding: 4px 10px; border-radius: 4px; cursor: pointer; }
        .toggle-chip button.active { background: #3b82f6; color: #fff; }
        .status-dot { width: 6px; height: 6px; border-radius: 50%; margin-right: 8px; }
        .status-dot.is-ready { background: #10b981; }
        .status-dot.is-pulse { background: #3b82f6; animation: status-pulse 1s infinite alternate; }
        @keyframes status-pulse { from { opacity: 1; transform: scale(1); } to { opacity: 0.5; transform: scale(1.5); } }
        .status-text { font-size: 10px; color: #8899aa; font-weight: 500; }
        .user-profile-circle { width: 30px; height: 30px; border-radius: 50%; border: 1px solid #3a414e; overflow: hidden; margin-left: 8px; cursor: pointer; }
      `}} />
    </header>
  );
}
