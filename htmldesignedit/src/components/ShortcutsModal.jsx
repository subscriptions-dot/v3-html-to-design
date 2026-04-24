import React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { ScrollArea } from './ui/scroll-area';

export default function ShortcutsModal({ onClose }) {
  const shortcutGroups = [
    {
      title: "Tools",
      icon: "ri-tools-line",
      items: [
        { key: "V", desc: "Move / Select Tool" },
        { key: "M", desc: "Marquee Select" },
        { key: "L", desc: "Lasso Select (freehand)" },
        { key: "L (polygon mode)", desc: "Polygon Select" },
        { key: "C", desc: "Crop Tool" },
        { key: "I", desc: "Eyedropper" },
        { key: "S", desc: "Clone Stamp (Alt+Click = set source)" },
        { key: "J", desc: "Healing Brush (Alt+Click = set source)" },
        { key: "B", desc: "Brush Tool" },
        { key: "E", desc: "Eraser Tool" },
        { key: "G", desc: "Gradient Tool (Linear/Radial in Gradient tab)" },
        { key: "P", desc: "Pen Tool" },
        { key: "T", desc: "Type Tool" },
        { key: "U", desc: "Shape Tools (Rect, Circle, Polygon, Star, Arrow)" },
        { key: "H", desc: "Hand Tool" },
        { key: "Z", desc: "Zoom Tool" },
      ]
    },
    {
      title: "File & Edit",
      icon: "ri-file-edit-line",
      items: [
        { key: "Ctrl/Cmd + N", desc: "New Document" },
        { key: "Ctrl/Cmd + O", desc: "Open / Import" },
        { key: "Ctrl/Cmd + S", desc: "Save Project" },
        { key: "Ctrl + C", desc: "Copy" },
        { key: "Ctrl + X", desc: "Cut" },
        { key: "Ctrl + V", desc: "Paste" },
        { key: "Ctrl + Shift + V", desc: "Paste in Place" },
        { key: "Ctrl + D", desc: "Duplicate Layer" },
        { key: "Ctrl/Cmd + A", desc: "Select All" },
        { key: "Delete", desc: "Delete Layer" },
        { key: "Ctrl + Z", desc: "Undo" },
        { key: "Ctrl + Shift + Z", desc: "Redo" },
        { key: "Ctrl/Cmd + E", desc: "Merge Down" },
        { key: "Ctrl/Cmd + G", desc: "Group Layers" },
        { key: "Ctrl/Cmd + Shift + G", desc: "Ungroup Layers" },
        { key: "Ctrl/Cmd + ] / [", desc: "Bring Forward / Send Backward" },
        { key: "Shift + Ctrl/Cmd + ] / [", desc: "Bring To Front / Send To Back" },
      ]
    },
    {
      title: "View & Navigation",
      icon: "ri-eye-line",
      items: [
        { key: "Space + Drag", desc: "Pan Canvas" },
        { key: "Scroll", desc: "Zoom In/Out" },
        { key: "Ctrl/Cmd + 0", desc: "Fit to Screen" },
        { key: "Ctrl + R", desc: "Toggle Rulers" },
        { key: "Ctrl + ;", desc: "Toggle Guides" },
        { key: "F7", desc: "Toggle Layers Panel" },
        { key: "F8", desc: "Toggle Properties Panel" },
        { key: "Ctrl/Cmd + K", desc: "Quick Actions Palette" },
        { key: "Ctrl/Cmd + /", desc: "Keyboard Shortcuts" },
        { key: "` (backtick)", desc: "Hide/Show All Panels" },
        { key: "Esc", desc: "Exit Crop / Cancel Tool / Exit Mask Edit" },
        { key: "Enter", desc: "Apply Crop" },
      ]
    },
    {
      title: "Mask Editing",
      icon: "ri-contrast-2-line",
      items: [
        { key: "Click mask thumbnail", desc: "Enter mask paint mode" },
        { key: "B (in mask mode)", desc: "Paint mask (white = reveal, black = hide)" },
        { key: "D (in mask mode)", desc: "Set foreground to white" },
        { key: "X (in mask mode)", desc: "Swap white/black" },
        { key: "Esc (in mask mode)", desc: "Exit mask editing" },
      ]
    },
    {
      title: "Colors & Brushes",
      icon: "ri-palette-line",
      items: [
        { key: "D", desc: "Default Colors (Black/White)" },
        { key: "X", desc: "Swap Foreground/Background Colors" },
        { key: "[", desc: "Decrease Brush Size" },
        { key: "]", desc: "Increase Brush Size" },
        { key: "Alt+Click (Clone/Heal)", desc: "Set clone/heal source point" },
      ]
    }
  ];

  return (
    <Dialog open={true} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-[700px] max-h-[85vh] p-0 flex flex-col gap-0 border-border bg-card">
        <DialogHeader className="p-4 border-b border-border bg-muted/50 pb-4">
          <DialogTitle className="flex items-center gap-2 text-base font-medium">
            <i className="ri-keyboard-box-line" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription className="sr-only">
            List of keyboard shortcuts for tools, editing, navigation, and color controls.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 p-5">
          <div className="grid grid-cols-2 gap-6 pb-2">
            {shortcutGroups.map(group => (
              <div key={group.title}>
                <h3 className="text-xs text-primary uppercase mb-3 border-b border-border pb-2 flex items-center gap-1.5 font-semibold">
                  <i className={group.icon} />
                  {group.title}
                </h3>
                <div className="flex flex-col gap-1.5">
                  {group.items.map(item => (
                    <div key={item.key} className="flex justify-between items-center text-xs py-1">
                      <span className="text-foreground">{item.desc}</span>
                      <span className="text-muted-foreground bg-muted px-2 py-0.5 rounded border border-border font-mono text-[10px]">
                        {item.key}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="p-3 border-t border-border bg-muted/50 text-[11px] text-muted-foreground text-center">
          Press <span className="text-primary font-medium">?</span> or <span className="text-primary font-medium">Ctrl/Cmd + /</span> to show this help
        </div>
      </DialogContent>
    </Dialog>
  );
}
