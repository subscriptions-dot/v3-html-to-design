import React, { useMemo, useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../store/editorStore';
import { 
  Sparkles, 
  Eraser, 
  Wand2, 
  Type, 
  Crop, 
  Layers, 
  Lock, 
  Unlock, 
  Eye, 
  EyeOff,
  Group,
  Ungroup,
  MoreHorizontal,
  ChevronRight,
  Move,
  Bold,
  Italic,
  Baseline,
  Settings2,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignLeft,
  AlignRight,
  ArrowUpToLine,
  ArrowDownToLine,
  GripHorizontal,
  X,
  Check,
  Plus,
  Image as ImageIcon,
  MousePointer2,
  Undo2,
  Contrast,
  Maximize2
} from 'lucide-react';

const TaskbarDivider = ({ isDark }) => (
  <div style={{ width: '1px', height: '20px', backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)', margin: '0 8px' }} />
);

const TaskbarActionButton = ({ icon: Icon, label, onClick, primary = false, isDark, title, danger = false }) => (
  <button
    onClick={onClick}
    title={title || label}
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '6px 12px',
      borderRadius: '8px',
      border: 'none',
      backgroundColor: primary ? '#3b82f6' : 'transparent',
      color: primary ? '#fff' : (danger ? '#ef4444' : (isDark ? '#e8eaed' : '#333')),
      fontSize: '11px',
      fontWeight: '600',
      cursor: 'pointer',
      transition: 'all 0.15s cubic-bezier(0.4, 0, 0.2, 1)',
      whiteSpace: 'nowrap'
    }}
    className="taskbar-btn"
  >
    {Icon && <Icon size={14} strokeWidth={2.5} />}
    {label && <span>{label}</span>}
  </button>
);

export default function ContextualTaskbar() {
  const store = useEditorStore();
  const { 
    selectedIds, nodes, updateNode, removeBackground, setManualCutoutTool,
    activeTool, setActiveTool, view, theme, activeMaskLayerId, 
    showTaskbar, setShowTaskbar, alignNodes, addNodes
  } = store;

  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const taskbarRef = useRef(null);

  const isDark = theme === 'dark';

  const selection = useMemo(() => {
    const selectedNodes = nodes.filter(n => selectedIds.includes(n.id));
    if (selectedNodes.length === 0) return null;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    selectedNodes.forEach(n => {
      const x = n.x || 0;
      const y = n.y || 0;
      const w = n.w || n.width || 0;
      const h = n.h || n.height || 0;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    });

    return {
      x: minX, y: minY, w: maxX - minX, h: maxY - minY,
      count: selectedNodes.length,
      primary: selectedNodes[0],
      type: selectedNodes.length === 1 ? selectedNodes[0].type : 'multiple'
    };
  }, [selectedIds, nodes]);

  // Handle Dragging
  const handleDragStart = (e) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - dragOffset.x, y: e.clientY - dragOffset.y };

    const handleMouseMove = (mmE) => {
      setDragOffset({ x: mmE.clientX - dragStartRef.current.x, y: mmE.clientY - dragStartRef.current.y });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Hide taskbar when text is selected or being edited (FloatingTextToolbar handles this now)
  const isEditingText = nodes.some(n => n._isEditing && n.type === 'text');
  const isTextSelected = selectedIds.length === 1 && nodes.find(n => n.id === selectedIds[0])?.type === 'text';
  if (!showTaskbar || isEditingText || isTextSelected) return null;

  // Positioning Logic
  let left = '50%', top = 'auto', bottom = '80px', transform = `translateX(-50%) translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`;

  if (selection && !isPinned) {
    const stageX = (selection.x * view.scale) + view.x;
    const stageY = (selection.y * view.scale) + view.y;
    const stageW = selection.w * view.scale;
    const stageH = selection.h * view.scale;
    const viewportH = window.innerHeight;
    
    const prefersTop = (stageY + stageH + 60) > viewportH;
    left = stageX + stageW / 2;
    top = prefersTop ? (stageY - 60) : (stageY + stageH + 20);
    bottom = 'auto';
    transform = `translateX(-50%) translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`;
  } else if (!isPinned) {
      // Default floating bottom center
      left = '50%';
      bottom = '40px';
      top = 'auto';
  }

  const containerStyle = {
    position: 'fixed',
    left, top, bottom, transform,
    zIndex: 9999,
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    padding: '6px 8px',
    backgroundColor: isDark ? 'rgba(18, 18, 22, 0.85)' : 'rgba(255, 255, 255, 0.9)',
    backdropFilter: 'blur(24px) saturate(180%)',
    borderRadius: '14px',
    border: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.1)'}`,
    boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
    pointerEvents: 'auto',
    userSelect: 'none',
    transition: isDragging ? 'none' : 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)'
  };

  const renderPayload = () => {
    // A. MASK EDIT MODE
    if (activeMaskLayerId) {
      return (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 8px' }}>
             <span style={{ fontSize: 9, fontWeight: 800, color: '#3b82f6', letterSpacing: 1 }}>MASKING MODE</span>
             <div style={{ height: 16, width: 1, background: 'rgba(255,255,255,0.1)' }} />
          </div>
          <TaskbarActionButton isDark={isDark} icon={Eraser} label="Erase" primary={store.manualCutoutTool === 'erase'} onClick={() => setManualCutoutTool('erase')} />
          <TaskbarActionButton isDark={isDark} icon={Plus} label="Restore" primary={store.manualCutoutTool === 'restore'} onClick={() => setManualCutoutTool('restore')} />
          <TaskbarDivider isDark={isDark} />
          <TaskbarActionButton isDark={isDark} icon={Contrast} label="Invert" onClick={() => {
             const node = nodes.find(n => n.id === activeMaskLayerId);
             if (node) updateNode(node.id, { maskInverted: !node.maskInverted });
          }} />
          <TaskbarActionButton isDark={isDark} icon={Check} label="Done" primary onClick={() => store.setActiveMaskLayerId(null)} />
        </>
      );
    }

    // B. CROP MODE
    if (activeTool === 'crop') {
       return (
         <>
            <TaskbarActionButton isDark={isDark} icon={Check} label="Apply Crop" primary onClick={() => window.dispatchEvent(new CustomEvent('apply-crop'))} />
            <TaskbarActionButton isDark={isDark} icon={X} label="Cancel" danger onClick={() => setActiveTool('select')} />
         </>
       );
    }

    // C. NO SELECTION (Import / Create / Generate)
    if (!selection) {
      return (
        <>
          <TaskbarActionButton isDark={isDark} icon={Plus} label="New Layer" onClick={() => store.addShapeLayer('rect')} />
          <TaskbarActionButton isDark={isDark} icon={ImageIcon} label="Import Image" onClick={() => taskbarRef.current.querySelector('#taskbar-image-input')?.click()} />
          <TaskbarActionButton isDark={isDark} icon={Type} label="Add Text" onClick={() => store.addTextLayer()} />
          <TaskbarDivider isDark={isDark} />
          <TaskbarActionButton isDark={isDark} icon={Sparkles} label="AI Generate" primary onClick={() => window.dispatchEvent(new CustomEvent('open-ai-panel'))} />
          <input 
            id="taskbar-image-input" 
            type="file" 
            accept="image/*" 
            style={{ display: 'none' }} 
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                 // We will dispatch a custom event that App.jsx can listen to, or pass down a handler
                 window.dispatchEvent(new CustomEvent('taskbar-import-image', { detail: file }));
              }
            }}
          />
        </>
      );
    }

    // D. IMAGE SELECTION
    if (selection.type === 'image') {
      return (
        <>
          <TaskbarActionButton isDark={isDark} icon={Sparkles} label="Remove Background" primary onClick={() => removeBackground(selection.primary.id)} />
          <TaskbarActionButton isDark={isDark} icon={Maximize2} label={selection.primary.layerMask ? "Edit Mask" : "Add Mask"} onClick={() => {
             if (!selection.primary.layerMask) store.addLayerMask(selection.primary.id);
             store.setActiveMaskLayerId(selection.primary.id);
          }} />
          <TaskbarDivider isDark={isDark} />
          <TaskbarActionButton isDark={isDark} icon={Crop} label="Crop Image" onClick={() => setActiveTool('crop')} />
          <TaskbarActionButton isDark={isDark} icon={Undo2} label="Reset" onClick={() => updateNode(selection.primary.id, { rotation: 0, x: 0, y: 0 })} />
        </>
      );
    }

    // E. VECTOR SELECTION
    if (selection.type === 'rect' || selection.type === 'circle') {
       return (
         <>
            <TaskbarActionButton isDark={isDark} icon={Settings2} label="Appearance" onClick={() => window.dispatchEvent(new CustomEvent('focus-properties-panel'))} />
            <TaskbarDivider isDark={isDark} />
            <TaskbarActionButton isDark={isDark} icon={AlignLeft} onClick={() => alignNodes('left', true)} title="Align Left" />
            <TaskbarActionButton isDark={isDark} icon={AlignCenterHorizontal} onClick={() => alignNodes('center-h', true)} title="Align Center X" />
            <TaskbarActionButton isDark={isDark} icon={AlignRight} onClick={() => alignNodes('right', true)} title="Align Right" />
         </>
       );
    }

    // F. TEXT SELECTION
    if (selection.type === 'text') {
       return (
          <>
            <TaskbarActionButton isDark={isDark} icon={Type} label="Edit Content" primary onClick={() => updateNode(selection.primary.id, { _isEditing: true })} />
            <TaskbarDivider isDark={isDark} />
            <TaskbarActionButton isDark={isDark} icon={Bold} title="Bold" onClick={() => updateNode(selection.primary.id, { fontStyle: selection.primary.fontStyle === 'bold' ? 'normal' : 'bold' })} />
            <TaskbarActionButton isDark={isDark} icon={Italic} title="Italic" onClick={() => updateNode(selection.primary.id, { fontStyle: selection.primary.fontStyle === 'italic' ? 'normal' : 'italic' })} />
          </>
       );
    }

    // G. MULTIPLE SELECTION
    if (selection.type === 'multiple') {
       return (
         <>
            <TaskbarActionButton isDark={isDark} icon={Group} label={`Group ${selection.count} items`} primary onClick={() => store.createGroup(selectedIds)} />
            <TaskbarDivider isDark={isDark} />
            <TaskbarActionButton isDark={isDark} icon={AlignCenterHorizontal} onClick={() => alignNodes('center-h')} title="Align Horizontal" />
            <TaskbarActionButton isDark={isDark} icon={AlignCenterVertical} onClick={() => alignNodes('center-v')} title="Align Vertical" />
         </>
       );
    }

    return null;
  };

  return (
    <div 
      ref={taskbarRef}
      style={containerStyle} 
      className="contextual-taskbar pro-bar animate-in fade-in zoom-in-95 duration-300"
    >
      <div 
        onMouseDown={handleDragStart}
        style={{ cursor: 'grab', padding: '6px', opacity: 0.4, display: 'flex', alignItems: 'center' }}
      >
        <GripHorizontal size={14} />
      </div>

      {renderPayload()}

      <TaskbarDivider isDark={isDark} />

      <button 
        onClick={() => setIsPinned(!isPinned)}
        style={{ background: 'transparent', border: 'none', color: isPinned ? '#3b82f6' : 'rgba(255,255,255,0.4)', cursor: 'pointer', padding: '4px' }}
        title={isPinned ? "Unpin from position" : "Pin position"}
      >
        <MoreHorizontal size={14} />
      </button>

      <button 
        onClick={() => setShowTaskbar(false)}
        style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.4)', cursor: 'pointer', padding: '4px' }}
        title="Hide Taskbar (Alt+T)"
      >
        <X size={14} />
      </button>

      <style dangerouslySetInnerHTML={{ __html: `
        .taskbar-btn:hover { background-color: ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)'} !important; }
        .taskbar-btn:active { transform: scale(0.95); }
      `}} />
    </div>
  );
}
