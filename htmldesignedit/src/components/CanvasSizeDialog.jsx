import React, { useMemo, useState } from 'react';
import { useEditorStore } from '../store/editorStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog';
import { Button } from './ui/button';
import { Label } from './ui/label';

const ANCHORS = [
  ['top-left','top','top-right'],
  ['left','center','right'],
  ['bottom-left','bottom','bottom-right'],
];

// ── Canva-style preset library ────────────────────────────────────────
const PRESET_GROUPS = [
  {
    group: 'Social Media',
    icon: 'ri-instagram-line',
    items: [
      { id: 'ig-post',     label: 'Instagram Post',        w: 1080, h: 1080 },
      { id: 'ig-portrait', label: 'Instagram Portrait',    w: 1080, h: 1350 },
      { id: 'ig-story',    label: 'Instagram Story / Reel',w: 1080, h: 1920 },
      { id: 'fb-post',     label: 'Facebook Post',         w: 1200, h: 630  },
      { id: 'fb-cover',    label: 'Facebook Cover',        w: 1640, h: 859  },
      { id: 'li-post',     label: 'LinkedIn Post',         w: 1200, h: 1200 },
      { id: 'li-banner',   label: 'LinkedIn Banner',       w: 1584, h: 396  },
      { id: 'x-post',      label: 'X (Twitter) Post',      w: 1600, h: 900  },
      { id: 'yt-thumb',    label: 'YouTube Thumbnail',     w: 1280, h: 720  },
      { id: 'pin',         label: 'Pinterest Pin',         w: 1000, h: 1500 },
      { id: 'tiktok',      label: 'TikTok Video',          w: 1080, h: 1920 },
    ],
  },
  {
    group: 'Print',
    icon: 'ri-printer-line',
    items: [
      { id: 'a4-p',  label: 'A4 Portrait (300dpi)',  w: 2480, h: 3508 },
      { id: 'a4-l',  label: 'A4 Landscape (300dpi)', w: 3508, h: 2480 },
      { id: 'letter',label: 'US Letter (300dpi)',    w: 2550, h: 3300 },
      { id: 'bcard', label: 'Business Card',         w: 1050, h: 600  },
      { id: 'poster',label: 'Poster 18×24',          w: 5400, h: 7200 },
    ],
  },
  {
    group: 'Web & Ads',
    icon: 'ri-global-line',
    items: [
      { id: 'hd',       label: 'HD (720p)',          w: 1280, h: 720  },
      { id: 'fhd',      label: 'Full HD (1080p)',    w: 1920, h: 1080 },
      { id: '4k',       label: '4K UHD',             w: 3840, h: 2160 },
      { id: 'gads-lg',  label: 'Google Ad (LG Rect)',w: 336,  h: 280  },
      { id: 'gads-sb',  label: 'Google Ad (Skyscraper)', w: 300, h: 600 },
      { id: 'gads-lb',  label: 'Google Ad (Leaderboard)',w: 728, h: 90 },
    ],
  },
  {
    group: 'Custom',
    icon: 'ri-ruler-line',
    items: [
      { id: 'sq-500',   label: 'Square 500',  w: 500,  h: 500  },
      { id: 'sq-1000',  label: 'Square 1000', w: 1000, h: 1000 },
      { id: 'sq-2000',  label: 'Square 2000', w: 2000, h: 2000 },
    ],
  },
];

export default function CanvasSizeDialog({ onClose }) {
  const page = useEditorStore(s => s.page);
  const setPage = useEditorStore(s => s.setPage);
  const updateNode = useEditorStore(s => s.updateNode);
  const pushHistory = useEditorStore(s => s.pushHistory);

  const [w, setW] = useState(page.width);
  const [h, setH] = useState(page.height);
  const [anchor, setAnchor] = useState('center');
  const [bg, setBg] = useState(page.background || '#ffffff');
  const [mode, setMode] = useState('resize'); // 'resize' | 'smart'
  const [activeGroup, setActiveGroup] = useState('Social Media');
  const [search, setSearch] = useState('');

  const allPresets = useMemo(() => PRESET_GROUPS.flatMap(g => g.items.map(i => ({ ...i, _group: g.group }))), []);
  const filteredPresets = useMemo(() => {
    const source = search.trim()
      ? allPresets.filter(p => p.label.toLowerCase().includes(search.toLowerCase()))
      : allPresets.filter(p => p._group === activeGroup);
    return source;
  }, [search, activeGroup, allPresets]);

  const pickPreset = (p) => {
    setW(p.w);
    setH(p.h);
  };

  /**
   * Apply size change.
   * mode === 'resize'  → extend/crop canvas, move content by anchor
   * mode === 'smart'   → scale all content proportionally (Canva "Magic Resize")
   */
  const handleApply = () => {
    const { nodes: currentNodes } = useEditorStore.getState();

    if (mode === 'smart' && (w !== page.width || h !== page.height)) {
      // Scale content to fit new size proportionally (cover-style, preserve aspect)
      const scaleX = w / page.width;
      const scaleY = h / page.height;
      currentNodes.forEach(n => {
        if (n.parentId) return; // Only root-level; groups scale via their children
        const patch = {
          x: (n.x || 0) * scaleX,
          y: (n.y || 0) * scaleY,
        };
        if (n.w != null)  patch.w = (n.w || 0) * scaleX;
        if (n.h != null)  patch.h = (n.h || 0) * scaleY;
        if (n.width != null)  patch.width = (n.width || 0) * scaleX;
        if (n.height != null) patch.height = (n.height || 0) * scaleY;
        if (n.fontSize) patch.fontSize = (n.fontSize || 16) * Math.min(scaleX, scaleY);
        updateNode(n.id, patch);
      });
    } else {
      // Classic resize: reposition using anchor
      const dw = w - page.width;
      const dh = h - page.height;
      let ox, oy;
      if (anchor.includes('right'))     ox = 0;
      else if (anchor.includes('left')) ox = dw;
      else ox = dw / 2;
      if (anchor.includes('bottom'))    oy = 0;
      else if (anchor.includes('top'))  oy = dh;
      else oy = dh / 2;
      currentNodes.forEach(n => {
        if (!n.parentId) updateNode(n.id, { x: (n.x || 0) + ox, y: (n.y || 0) + oy });
      });
    }

    setPage({ width: w, height: h, background: bg });
    pushHistory();
    onClose();
  };

  const inputStyle = {
    width: '100%', padding: '6px 8px', borderRadius: 6,
    border: '1px solid #2f3f55', background: '#131c28',
    color: '#e8edf5', fontSize: 13, outline: 'none',
  };

  const modeBtn = (k, label, icon) => (
    <button
      onClick={() => setMode(k)}
      style={{
        flex: 1, padding: '8px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600,
        border: `1px solid ${mode === k ? '#2d8fff' : '#2f3f55'}`,
        background: mode === k ? 'rgba(45,143,255,0.15)' : '#131c28',
        color: mode === k ? '#2d8fff' : '#a3b3c8',
        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
        transition: 'all 0.15s',
      }}
    >
      <i className={icon} /> {label}
    </button>
  );

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-[640px] bg-[#1a2535] border-[#2f3f55] text-[#e8edf5]">
        <DialogHeader>
          <DialogTitle className="text-sm flex items-center gap-2">
            <i className="ri-aspect-ratio-line" /> Canvas Size & Magic Resize
          </DialogTitle>
        </DialogHeader>

        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 16, padding: '8px 0' }}>
          {/* ── Left: presets list ─────────────────────────────── */}
          <div style={{ borderRight: '1px solid #2a3a50', paddingRight: 12 }}>
            <div style={{ marginBottom: 8 }}>
              <input
                placeholder="Search presets..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ ...inputStyle, padding: '5px 8px', fontSize: 11 }}
              />
            </div>
            {!search.trim() && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 8 }}>
                {PRESET_GROUPS.map(g => (
                  <button
                    key={g.group}
                    onClick={() => setActiveGroup(g.group)}
                    style={{
                      textAlign: 'left', padding: '5px 8px', borderRadius: 5, border: 'none',
                      background: activeGroup === g.group ? '#1e2d42' : 'transparent',
                      color: activeGroup === g.group ? '#2d8fff' : '#a3b3c8',
                      cursor: 'pointer', fontSize: 11, fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: 6,
                    }}
                  >
                    <i className={g.icon} /> {g.group}
                  </button>
                ))}
              </div>
            )}

            <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3 }}>
              {filteredPresets.map(p => {
                const active = w === p.w && h === p.h;
                return (
                  <button
                    key={p.id}
                    onClick={() => pickPreset(p)}
                    style={{
                      textAlign: 'left', padding: '6px 8px', borderRadius: 5, border: 'none',
                      background: active ? 'rgba(45,143,255,0.15)' : 'transparent',
                      color: active ? '#2d8fff' : '#e8edf5',
                      cursor: 'pointer', fontSize: 11,
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6,
                      borderLeft: active ? '2px solid #2d8fff' : '2px solid transparent',
                    }}
                  >
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.label}</span>
                    <span style={{ fontSize: 9, color: active ? '#2d8fff' : '#5a7090', fontFamily: 'monospace', flexShrink: 0 }}>
                      {p.w}×{p.h}
                    </span>
                  </button>
                );
              })}
              {filteredPresets.length === 0 && (
                <div style={{ fontSize: 11, color: '#5a7090', padding: '10px 8px', textAlign: 'center' }}>No matches</div>
              )}
            </div>
          </div>

          {/* ── Right: size + options ──────────────────────────── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10 }}>
              {modeBtn('resize', 'Resize Canvas', 'ri-expand-diagonal-line')}
              {modeBtn('smart',  'Magic Resize',  'ri-magic-line')}
            </div>

            <div style={{ fontSize: 10, color: '#5a7090', lineHeight: 1.4 }}>
              {mode === 'resize'
                ? 'Change canvas size. Content stays at current scale and is placed by anchor.'
                : 'Scale all layers proportionally to match new size — perfect for reusing designs across platforms.'}
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <Label style={{ fontSize: 11, color: '#6b7f96', marginBottom: 4, display: 'block' }}>Width (px)</Label>
                <input type="number" min="1" max="10000" value={w} onChange={e => setW(Math.max(1, parseInt(e.target.value) || 1))} style={inputStyle} />
              </div>
              <div style={{ flex: 1 }}>
                <Label style={{ fontSize: 11, color: '#6b7f96', marginBottom: 4, display: 'block' }}>Height (px)</Label>
                <input type="number" min="1" max="10000" value={h} onChange={e => setH(Math.max(1, parseInt(e.target.value) || 1))} style={inputStyle} />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 2 }}>
                <button
                  onClick={() => { const t = w; setW(h); setH(t); }}
                  title="Swap width & height"
                  style={{
                    width: 30, height: 30, borderRadius: 6, border: '1px solid #2f3f55',
                    background: '#131c28', color: '#a3b3c8', cursor: 'pointer'
                  }}
                >
                  <i className="ri-swap-line" />
                </button>
              </div>
            </div>

            <div style={{ fontSize: 11, color: '#4a6080' }}>
              Current: {page.width} × {page.height} px &nbsp;→&nbsp;
              <span style={{ color: w !== page.width || h !== page.height ? '#2d8fff' : '#4a6080', fontWeight: 600 }}>
                {w} × {h} px
              </span>
            </div>

            {mode === 'resize' && (
              <div>
                <Label style={{ fontSize: 11, color: '#6b7f96', marginBottom: 6, display: 'block' }}>Anchor (content position)</Label>
                <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(3,28px)', gap: 3 }}>
                  {ANCHORS.flat().map(pos => (
                    <button
                      key={pos}
                      onClick={() => setAnchor(pos)}
                      style={{
                        width: 28, height: 28, borderRadius: 4, border: 'none',
                        background: anchor === pos ? '#2d8fff' : '#2a3a50',
                        cursor: 'pointer',
                      }}
                      title={pos}
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <Label style={{ fontSize: 11, color: '#6b7f96', marginBottom: 4, display: 'block' }}>Background Color</Label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="color" value={bg} onChange={e => setBg(e.target.value)}
                  style={{ width: 32, height: 32, border: 'none', borderRadius: 4, cursor: 'pointer', background: 'none' }} />
                <input type="text" value={bg} onChange={e => setBg(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} className="border-[#2f3f55] bg-transparent text-[#a3b3c8]">Cancel</Button>
          <Button size="sm" onClick={handleApply} className="bg-[#2d8fff] text-white">
            <i className={mode === 'smart' ? 'ri-magic-line' : 'ri-check-line'} style={{ marginRight: 4 }} />
            {mode === 'smart' ? 'Magic Resize' : 'Apply'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
