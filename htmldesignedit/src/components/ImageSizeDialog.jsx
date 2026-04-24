import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../store/editorStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog';
import { Button } from './ui/button';
import { Label } from './ui/label';

export default function ImageSizeDialog({ onClose }) {
  const { nodes, selectedIds, updateNode, pushHistory } = useEditorStore();
  const node = selectedIds.length === 1 ? nodes.find(n => n.id === selectedIds[0]) : null;

  const origW = node?.w || node?.width || 0;
  const origH = node?.h || node?.height || 0;

  const [w, setW] = useState(Math.round(origW));
  const [h, setH] = useState(Math.round(origH));
  const [constrain, setConstrain] = useState(true);

  const handleWChange = (val) => {
    const nw = Math.max(1, parseInt(val) || 1);
    setW(nw);
    if (constrain && origW > 0) setH(Math.round(nw * origH / origW));
  };

  const handleHChange = (val) => {
    const nh = Math.max(1, parseInt(val) || 1);
    setH(nh);
    if (constrain && origH > 0) setW(Math.round(nh * origW / origH));
  };

  const handleApply = () => {
    if (!node) return;
    updateNode(node.id, { w, h, width: w, height: h }, { withHistory: true });
    onClose();
  };

  const inputStyle = {
    width: '100%', padding: '6px 8px', borderRadius: 6,
    border: '1px solid #2f3f55', background: '#131c28',
    color: '#e8edf5', fontSize: 13, outline: 'none'
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-[320px] bg-[#1a2535] border-[#2f3f55] text-[#e8edf5]">
        <DialogHeader>
          <DialogTitle className="text-sm">Image Size</DialogTitle>
        </DialogHeader>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '8px 0' }}>
          {!node && <p style={{ fontSize: 12, color: '#6b7f96' }}>Select an image layer first.</p>}
          {node && <>
            <div>
              <Label style={{ fontSize: 11, color: '#6b7f96', marginBottom: 4, display: 'block' }}>Width (px)</Label>
              <input type="number" min="1" max="10000" value={w} onChange={e => handleWChange(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <Label style={{ fontSize: 11, color: '#6b7f96', marginBottom: 4, display: 'block' }}>Height (px)</Label>
              <input type="number" min="1" max="10000" value={h} onChange={e => handleHChange(e.target.value)} style={inputStyle} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#a3b3c8', cursor: 'pointer' }}>
              <input type="checkbox" checked={constrain} onChange={e => setConstrain(e.target.checked)} />
              Constrain Proportions
            </label>
            <div style={{ fontSize: 11, color: '#4a6080' }}>
              Original: {Math.round(origW)} × {Math.round(origH)} px
            </div>
          </>}
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} className="border-[#2f3f55] bg-transparent text-[#a3b3c8]">Cancel</Button>
          <Button size="sm" onClick={handleApply} disabled={!node} className="bg-[#2d8fff] text-white">Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
