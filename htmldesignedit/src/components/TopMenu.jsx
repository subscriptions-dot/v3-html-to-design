import React, { useEffect, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import NewProjectDialog from './NewProjectDialog';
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
import { Input } from './ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Undo2, Redo2, Share2 } from 'lucide-react';

const MenuBtn = ({ label, items }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button
        variant="ghost"
        size="sm"
        className="menu-btn h-7 px-2.5 text-xs font-medium text-foreground/90 hover:bg-accent/25"
        aria-haspopup="true"
      >
        {label}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={2}>
      {items.map((item, i) => {
        if (item.divider) return <DropdownMenuSeparator key={i} />;
        if (item.sub) {
          return (
            <DropdownMenuSub key={i}>
              <DropdownMenuSubTrigger>{item.label}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {item.sub.map((sub, si) =>
                  sub.divider ? (
                    <DropdownMenuSeparator key={si} />
                  ) : (
                    <DropdownMenuCheckboxItem
                      key={si}
                      checked={!!sub.checked}
                      onSelect={sub.action}
                    >
                      {sub.label}
                      {sub.shortcut && <DropdownMenuShortcut>{sub.shortcut}</DropdownMenuShortcut>}
                    </DropdownMenuCheckboxItem>
                  )
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          );
        }
        if (item.checked !== undefined) {
          return (
            <DropdownMenuCheckboxItem key={i} checked={item.checked} onSelect={item.action}>
              {item.label}
              {item.shortcut && <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut>}
            </DropdownMenuCheckboxItem>
          );
        }
        return (
          <DropdownMenuItem key={i} onSelect={item.action} disabled={item.disabled}>
            {item.label}
            {item.shortcut && <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut>}
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuContent>
  </DropdownMenu>
);

export default function TopMenu({
  onImport,
  onExport,
  panelVisibility = {},
  onTogglePanel = () => {},
  onOpenAdjustment = () => {},
  onOpenQuickActions = () => {},
  onAICommand = () => {},
}) {
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [workspace, setWorkspace] = useState('Essentials');

  const handleWorkspaceChange = (val) => {
    setWorkspace(val);
    // Essentials: hide rulers/grid, show basic panels
    // Advanced: show rulers, grid, guides
    // AI: focus AI panel
    if (val === 'Essentials') {
      if (store().rulersEnabled) store().toggleRulers();
      if (store().gridEnabled) store().toggleGrid();
      onTogglePanel && onTogglePanel('__workspace_essentials');
    } else if (val === 'Advanced') {
      if (!store().rulersEnabled) store().toggleRulers();
      if (!store().smartGuidesEnabled) store().toggleSmartGuides();
    } else if (val === 'AI') {
      window.dispatchEvent(new CustomEvent('focus-ai-panel'));
    }
  };

  // Store Selectors
  const rulersEnabled = useEditorStore(s => s.rulersEnabled);
  const rulerMode = useEditorStore(s => s.rulerMode);
  const rulerUnit = useEditorStore(s => s.rulerUnit);
  const guidesEnabled = useEditorStore(s => s.guidesEnabled);
  const guidesLocked = useEditorStore(s => s.guidesLocked);
  const smartGuidesEnabled = useEditorStore(s => s.smartGuidesEnabled);
  const gridEnabled = useEditorStore(s => s.gridEnabled);
  const snapEnabled = useEditorStore(s => s.snapEnabled);
  const gridStyle = useEditorStore(s => s.gridStyle);
  const gridInFront = useEditorStore(s => s.gridInFront);

  // History Selectors
  const hPtr = useEditorStore(s => s.hPtr);
  const historyLength = useEditorStore(s => s.history ? s.history.length : 0);
  const canUndo = hPtr >= 0;
  const canRedo = hPtr < historyLength - 1;

  useEffect(() => {
    const isEditableTarget = (target) => {
      if (!target) return false;
      const tag = target.tagName;
      return target.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };
    const onKeyDown = (e) => {
      if (isEditableTarget(e.target)) return;
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;
      if (isCtrlOrCmd && e.key.toLowerCase() === 'n') { e.preventDefault(); setNewDialogOpen(true); return; }
      if (e.key === 'F6') { e.preventDefault(); onTogglePanel('toolbar'); return; }
      if (e.key === 'F7') { e.preventDefault(); onTogglePanel('layers'); return; }
      if (e.key === 'F8') { e.preventDefault(); onTogglePanel('properties'); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onTogglePanel]);

  const handleAISubmit = (e) => {
    e.preventDefault();
    const prompt = String(aiPrompt || '').trim();
    if (!prompt) return;
    onAICommand(prompt);
    setAiPrompt('');
  };

  // Reusable helpers
  const store = () => useEditorStore.getState();
  const act = (fn) => () => { fn(); };

  return (
    <div className="top-menu-bar">
      <div className="app-logo">
        <div className="logo-icon" aria-hidden="true">
          <i className="ri-image-circle-ai-line" />
        </div>
        <span className="logo-text">LumixAI</span>
      </div>

      <div className="menu-list" role="menubar">
        <MenuBtn label="File" items={[
          { label: 'New', shortcut: 'Ctrl+N', action: () => setNewDialogOpen(true) },
          { label: 'Open', shortcut: 'Ctrl+O', action: onImport },
          { label: 'Open Recent', sub: (() => {
            try {
              const recent = JSON.parse(localStorage.getItem('lumixai_recent_files') || '[]');
              if (recent.length === 0) return [{ label: 'No recent files', disabled: true }];
              return [
                ...recent.slice(0, 8).map(f => ({ label: f.name || f, action: () => {} })),
                { divider: true },
                { label: 'Clear Recent', action: act(() => { localStorage.removeItem('lumixai_recent_files'); }) }
              ];
            } catch { return [{ label: 'No recent files', disabled: true }]; }
          })() },
          { label: 'Open Project (.json)', action: act(() => {
            const input = document.createElement('input');
            input.type = 'file'; input.accept = '.json';
            input.onchange = async (e) => {
              const file = e.target.files[0];
              if (file) { try { await store().importProjectFromFile(file); } catch (err) { alert('Error: ' + err.message); } }
            };
            input.click();
          })},
          { divider: true },
          { label: 'Save Project', shortcut: 'Ctrl+S', action: act(() => store().exportProjectToFile()) },
          { label: 'Save as PDF', action: act(() => onExport('pdf')) },
          { label: 'Save as Illustrator (.ai)', action: act(() => onExport('ai')) },
          { label: 'Save as PSD', action: act(() => onExport('psd')) },
          { divider: true },
          { label: 'Export as PNG', action: act(() => onExport('png')) },
          { label: 'Export as JPG', action: act(() => onExport('jpg')) },
          { label: 'Export as SVG', action: act(() => onExport('svg')) },
          { label: 'Export as PDF', action: act(() => onExport('pdf')) },
          { divider: true },
          { label: 'Print...', shortcut: 'Ctrl+P', action: act(() => window.print()) },
        ]} />

        <MenuBtn label="Edit" items={[
          { label: 'Undo', shortcut: 'Ctrl+Z', action: act(() => store().undo()), disabled: !canUndo },
          { label: 'Redo', shortcut: 'Ctrl+Shift+Z', action: act(() => store().redo()), disabled: !canRedo },
          { divider: true },
          { label: 'Cut', shortcut: 'Ctrl+X', action: act(() => store().cut()) },
          { label: 'Copy', shortcut: 'Ctrl+C', action: act(() => store().copy()) },
          { label: 'Paste', shortcut: 'Ctrl+V', action: act(() => store().paste()) },
          { label: 'Paste in Place', shortcut: 'Ctrl+Shift+V', action: act(() => store().pasteInPlace()) },
          { label: 'Duplicate', action: act(() => store().duplicate()) },
          { divider: true },
          { label: 'Transform', sub: [
            { label: 'Flip Horizontal', action: act(() => { store().selectedIds.forEach(id => store().flipHorizontal(id)); }) },
            { label: 'Flip Vertical', action: act(() => { store().selectedIds.forEach(id => store().flipVertical(id)); }) },
            { divider: true },
            { label: 'Rotate 90° CW', action: act(() => { const s = store(); s.selectedIds.forEach(id => s.updateNode(id, { rotation: ((s.nodes.find(n=>n.id===id)?.rotation||0) + 90) % 360 }, {withHistory:true})); }) },
            { label: 'Rotate 90° CCW', action: act(() => { const s = store(); s.selectedIds.forEach(id => s.updateNode(id, { rotation: ((s.nodes.find(n=>n.id===id)?.rotation||0) - 90 + 360) % 360 }, {withHistory:true})); }) },
          ]},
          { divider: true },
          { label: 'Preferences...', action: act(() => window.dispatchEvent(new CustomEvent('open-preferences'))) },
        ]} />

        <MenuBtn label="Image" items={[
          { label: 'Image Size', action: act(() => window.dispatchEvent(new CustomEvent('open-image-size-dialog'))) },
          { label: 'Canvas Size', action: act(() => window.dispatchEvent(new CustomEvent('open-canvas-size-dialog'))) },
          { divider: true },
          { label: 'Adjustments', sub: [
            { label: 'Brightness/Contrast', action: act(() => onOpenAdjustment('Brightness/Contrast')) },
            { label: 'Levels', action: act(() => onOpenAdjustment('Levels')) },
            { label: 'Curves', action: act(() => onOpenAdjustment('Curves')) },
            { label: 'Hue/Saturation', action: act(() => onOpenAdjustment('Hue/Saturation')) },
            { label: 'Color Balance', action: act(() => onOpenAdjustment('Color Balance')) },
            { label: 'Vibrance', action: act(() => onOpenAdjustment('Vibrance')) },
          ]},
        ]} />

        <MenuBtn label="Layer" items={[
          { label: 'Delete', action: act(() => { const s = store(); s.selectedIds.forEach((id) => s.removeNode(id)); }) },
          { label: 'Duplicate', action: act(() => { const s = store(); s.selectedIds.forEach((id) => s.duplicateLayer(id)); }) },
          { divider: true },
          { label: 'Group Layers', shortcut: 'Ctrl+G', action: act(() => { const s = store(); if (s.selectedIds.length >= 2) s.createGroup(s.selectedIds); }) },
          { label: 'Ungroup Layers', shortcut: 'Ctrl+Shift+G', action: act(() => { const s = store(); s.selectedIds.map(id => s.nodes.find(n => n.id === id)).filter(n => n?.type === 'group').forEach(g => s.ungroupLayers(g.id)); }) },
          { divider: true },
          { label: 'Create Clipping Mask', shortcut: 'Ctrl+Alt+G', action: act(() => { const s = store(); if (s.selectedIds.length === 1) s.createClippingMask(s.selectedIds[0]); }) },
          { label: 'Merge Down', shortcut: 'Ctrl+E', action: act(() => { window.dispatchEvent(new CustomEvent('editor-merge-down')); }) },
        ]} />

        <MenuBtn label="Select" items={[
          { label: 'All', shortcut: 'Ctrl+A', action: act(() => store().selectAll()) },
          { label: 'Deselect', shortcut: 'Ctrl+D', action: act(() => store().clearSelection()) },
          { divider: true },
          { label: 'Remove Background', action: act(() => store().removeBackground()) },
        ]} />

        <MenuBtn label="Filter" items={[
          { label: 'Blur', sub: [
            { label: 'Gaussian Blur', action: act(() => onOpenAdjustment('Gaussian Blur')) },
            { label: 'Motion Blur',   action: act(() => onOpenAdjustment('Motion Blur')) },
          ]},
          { label: 'Sharpen', sub: [
            { label: 'Unsharp Mask', action: act(() => onOpenAdjustment('Unsharp Mask')) },
          ]},
          { label: 'Noise', sub: [
            { label: 'Add Noise', action: act(() => onOpenAdjustment('Add Noise')) },
          ]},
          { label: 'Stylize', sub: [
            { label: 'Oil Paint', action: act(() => onOpenAdjustment('Oil Paint')) },
          ]},
        ]} />

        <MenuBtn label="View" items={[
          { label: 'Zoom In', shortcut: 'Ctrl +', action: act(() => { const v = store().view; store().setView({ scale: Math.min(10, v.scale * 1.2), x: v.x, y: v.y }); }) },
          { label: 'Zoom Out', shortcut: 'Ctrl -', action: act(() => { const v = store().view; store().setView({ scale: Math.max(0.05, v.scale / 1.2), x: v.x, y: v.y }); }) },
          { label: 'Fit Artboard in Window', shortcut: 'Ctrl+0', action: act(() => store().setZoom(1)) },
          { divider: true },
          { label: 'Panels', sub: [
            { label: 'Toolbar',    checked: panelVisibility.toolbar    !== false, action: () => onTogglePanel('toolbar') },
            { label: 'Layers',     checked: panelVisibility.layers     !== false, action: () => onTogglePanel('layers'),     shortcut: 'F7' },
            { label: 'Properties', checked: panelVisibility.properties !== false, action: () => onTogglePanel('properties'), shortcut: 'F8' },
            { label: 'Templates',  checked: panelVisibility.templates  !== false, action: () => onTogglePanel('templates') },
            { divider: true },
            { label: 'Hide All Panels', shortcut: '`', action: () => { onTogglePanel('toolbar'); onTogglePanel('layers'); onTogglePanel('properties'); } },
          ]},
          { divider: true },
          { label: 'Rulers', sub: [
            { label: 'Show Rulers', shortcut: 'Ctrl+R', checked: rulersEnabled, action: act(() => store().toggleRulers()) },
            { label: 'Units: px', checked: rulerUnit === 'px', action: act(() => store().setRulerUnit('px')) },
            { label: 'Units: mm', checked: rulerUnit === 'mm', action: act(() => store().setRulerUnit('mm')) },
            { label: 'Units: in', checked: rulerUnit === 'in', action: act(() => store().setRulerUnit('in')) },
          ]},
          { label: 'Grid', sub: [
            { label: 'Show Grid', checked: gridEnabled, action: act(() => store().toggleGrid()) },
            { label: 'Snap to Grid', checked: snapEnabled && gridEnabled, action: act(() => store().toggleSnap()) },
            { label: 'Grid Style: Lines', checked: gridStyle === 'lines', action: act(() => store().setGridStyle('lines')) },
            { label: 'Grid Style: Dots', checked: gridStyle === 'dots', action: act(() => store().setGridStyle('dots')) },
          ]},
          { label: 'Guides', sub: [
            { label: 'Show Guides', shortcut: 'Ctrl+;', checked: guidesEnabled, action: act(() => store().toggleGuides()) },
            { label: 'Lock Guides', checked: guidesLocked, action: act(() => store().toggleGuidesLock()) },
            { label: 'Smart Guides', checked: smartGuidesEnabled, action: act(() => store().toggleSmartGuides()) },
            { label: 'Clear Guides', action: act(() => store().clearGuides()) },
          ]},
        ]} />

        <MenuBtn label="Window" items={[
          { label: 'Templates',  checked: panelVisibility.templates  !== false, action: () => onTogglePanel('templates') },
          { label: 'Toolbar',    checked: panelVisibility.toolbar    !== false, action: () => onTogglePanel('toolbar') },
          { label: 'Layers',     checked: panelVisibility.layers     !== false, action: () => onTogglePanel('layers'),     shortcut: 'F7' },
          { label: 'Properties', checked: panelVisibility.properties !== false, action: () => onTogglePanel('properties'), shortcut: 'F8' },
        ]} />

        <MenuBtn label="Help" items={[
          { label: 'Quick Actions', shortcut: 'Ctrl+K', action: onOpenQuickActions },
          { label: 'Keyboard Shortcuts', shortcut: 'Ctrl+/', action: act(() => onTogglePanel('shortcuts')) },
          { label: 'About', action: act(() => alert('LumixAI Studio v1.0')) },
        ]} />
      </div>

      <div className="top-right-actions">
        <div className="workspace-pill" title="Workspace">
          <span className="workspace-label">Workspace:</span>
          <Select value={workspace} onValueChange={handleWorkspaceChange}>
            <SelectTrigger
              className="workspace-select h-7 min-w-[124px] border-border/80 bg-background/80 px-2 text-xs focus:ring-1 focus:ring-ring"
              aria-label="Workspace mode"
            >
              <SelectValue placeholder="Workspace" />
            </SelectTrigger>
            <SelectContent className="z-[100000]">
              <SelectItem value="Essentials">Essentials</SelectItem>
              <SelectItem value="Advanced">Advanced</SelectItem>
              <SelectItem value="AI">AI</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-7 border-border/80 bg-card/70 text-xs text-foreground hover:bg-accent/20"
          onClick={() => {
            const url = window.location.href;
            if (navigator.share) {
              navigator.share({ title: 'LumixAI Studio', url });
            } else {
              navigator.clipboard?.writeText(url);
              import('../components/toastService').then(m => m.showToast('Link copied!', 'success'));
            }
          }}
        >
          <Share2 className="h-3 w-3 mr-1" /> Share
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => store().undo()}
          disabled={!canUndo}
          title={`Undo (Ctrl+Z)`}
          className="h-7 w-7 text-[#e2ebf5]"
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => store().redo()}
          disabled={!canRedo}
          title={`Redo (Ctrl+Shift+Z)`}
          className="h-7 w-7 text-[#e2ebf5]"
        >
          <Redo2 className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="avatar-pill h-7 w-7 rounded-full border-primary/60 bg-primary/15 text-[11px] font-semibold text-primary hover:bg-primary/20"
          title="Account"
          aria-label="Account"
        >
          JD
        </Button>
      </div>

      {newDialogOpen && <NewProjectDialog onClose={() => setNewDialogOpen(false)} />}
    </div>
  );
}
