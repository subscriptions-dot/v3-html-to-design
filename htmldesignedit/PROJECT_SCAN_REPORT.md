# 🔍 LumixAI Studio — Full Project Scan Report
**Date:** 2026-01-24
**Scope:** 101 files / ~32,371 lines of code
**Compared against:** Photoshop, Canva, Illustrator

---

## ✅ FIXES APPLIED IN THIS SESSION

### Phase 2 — UX Polish
1. **LoadingOverlay** — card UI + Cancel button + progress bar.
2. **WelcomeScreen** — Quick Tips card with shortcuts for first-time users.
3. **QuickActionsPalette** — friendly empty state with icon + suggestions.

### Phase 3 — Pro Features
4. **Magic Resize + 30+ social/print/web presets** (`CanvasSizeDialog.jsx`) — Canva killer: Instagram, Facebook, LinkedIn, X, TikTok, Pinterest, YouTube, A4, Business Card, HD, 4K, Google Ads + Magic Resize mode to scale content proportionally.
5. **Text on Path / Text Warp** (`TextNode.jsx`, `TextFormattingPanel.jsx`) — Arc, Wave, Flag, Valley, Circle presets + Custom SVG path. Uses Konva `TextPath`.
6. **Adjustment Layers** (`utils/canvas/adjustmentLayers.js`, `editorStore.addAdjustmentLayer`, `LayerPanel` "Adjust" dropdown) — 8 non-destructive types: Brightness/Contrast, Hue/Saturation, Levels, Curves, Color Balance, Invert, Grayscale, Threshold.
7. **Path / Shape Operations** (`utils/canvas/pathOperations.js`, `editorStore.applyPathOperation`, `LayerPanel` "Shape Ops" dropdown) — Union, Subtract, Intersect, Exclude via canvas rasterization (dependency-free; works on any shape, text, or image).


### Verified already fixed in codebase (no action needed)
- ✅ Lasso / Polygon Select handlers wired in `useCanvasEvents.js`
- ✅ CloneStamp & HealingBrush fully wired with Alt+Click source + toasts
- ✅ Toast position already top-right (ToastContainer.jsx)
- ✅ Radial + Angle + Reflected + Diamond gradients present in `GradientTool.js`
- ✅ Undo history capped at 100 steps (`editorStore.js`)
- ✅ Layer thumbnails render shape/text/group previews (`LayerPanel.jsx`)
- ✅ ShortcutsModal already updated with new tools
- ✅ LayerPanel uses selectors (no full-store subscription)
- ✅ Share button has fallback (navigator.share → clipboard copy)
- ✅ Workspace dropdown actually toggles rulers/grid/panels

### Build status
✓ `vite build` passes in 5.24s, zero errors.


---

## 📊 Summary
| Category | Count |
|---|---|
| 🐞 Real Bugs | 15 |
| 🎨 UI / UX Issues | 15 |
| 🛠️ Missing Features | 27 |
| ⚡ Performance Issues | 10 |
| 🏗️ Architecture / Code Quality | 10 |
| **TOTAL** | **~77** |

---

## 🐞 A. ACTUAL BUGS (Code me broken hai)

| # | Bug | File | Severity |
|---|-----|------|----------|
| B1 | Share button kuch nahi karta (empty handler) | `TopMenu.jsx` | Low |
| B2 | Workspace dropdown (Essentials/Advanced/AI) — koi effect nahi | `TopMenu.jsx` | Low |
| B3 | CloneStampTool — Alt+Click source logic missing, paint broken | `CloneStampTool.js` | 🔴 High |
| B4 | HealingBrushTool — pura code hai par canvas se wired nahi | `HealingBrushTool.js` | 🔴 High |
| B5 | PatchTool — kahin import hi nahi (dead code) | `PatchTool.js` | Medium |
| B6 | Lasso Select — toolbar me enabled but canvas handler nahi | `CanvasStage.jsx` | 🔴 High |
| B7 | Polygon Select — same as above | `CanvasStage.jsx` | 🔴 High |
| B8 | Radial Gradient missing (sirf linear) | `GradientTool.js` | Medium |
| B9 | PenTool — anchor point edit / bezier handle drag broken | `PenTool.js` | 🔴 High |
| B10 | Backend RMBG-2.0 fail, sab u2net pe fallback | `bg_remove/models.py` | Medium |
| B11 | Memory leak (undo history unbounded) — 2h+ session crash | `editorStore.js` | 🔴 High |
| B12 | Canvas flicker on zoom (white flash) | `CanvasStage.jsx` | Medium |
| B13 | Text rendering artifacts on rotation | `CanvasStage.jsx` | Medium |
| B14 | Mask editing preview lag | `MaskEditorModal.jsx` | Medium |
| B15 | 200+ layers pe FPS 30 se niche | `CanvasStage.jsx` | 🔴 High |

---

## 🎨 B. UI / FLOW / UX PROBLEMS

| # | Issue | Where | Why bad |
|---|-------|-------|---------|
| U1 | No onboarding tutorial for first-time user | WelcomeScreen | Confusing |
| U2 | AI prompt stuck in TopMenu (awkward location) | `TopMenu.jsx` | Should be dedicated panel |
| U3 | Layer thumbnails only for images (no shape/text preview) | `LayerPanel.jsx` | PS-level preview needed |
| U4 | Typography hidden, no hint "See TEXT tab" | `Inspector.jsx` | Discoverability |
| U5 | Color swatches only 8 fixed, no custom save | `Toolbar.jsx` | Recent + saved needed |
| U6 | ShortcutsModal outdated (new tools missing) | `ShortcutsModal.jsx` | Discoverability |
| U7 | QuickActions (Cmd+K) fails silently if no layer selected | `QuickActionsPalette.jsx` | "Select layer first" prompt |
| U8 | LoadingOverlay has no cancel for AI ops | `LoadingOverlay.jsx` | UX blocker |
| U9 | Toast position overlaps canvas | `ToastContainer.jsx` | Move to top-right |
| U10 | Minimal tooltips (no shortcut/purpose) | Everywhere | Polish missing |
| U11 | No visual feedback on undo (what changed?) | StatusBar | "Undid: move layer" msg |
| U12 | Only dark theme, no light / system-preference | Theme | Missing option |
| U13 | No customizable workspace (drag/rearrange panels) | ResizableLayout | PS-style missing |
| U14 | RightPanel dual navigation (sidebar+tabs) confusing | `RightPanel.jsx` | Redundant |
| U15 | StatusBar help text generic for some tools | `StatusBar.jsx` | Polish |

---

## 🛠️ C. MISSING FEATURES

### vs Photoshop
- [ ] M1. Adjustment Layers (non-destructive)
- [ ] M2. Smart Objects (linked instances)
- [ ] M3. Complete Layer Effects (Inner Shadow, Glow, Bevel, Stroke, Satin, Overlay)
- [ ] M4. Brush Presets + Pressure sensitivity + Custom brushes
- [ ] M5. History Panel (visual timeline)
- [ ] M6. Advanced Color Picker (HSV/HSL/harmony)
- [ ] M7. Camera Raw / RAW import
- [ ] M8. Neural Filters / Content-Aware Fill
- [ ] M9. Actions / Macros (record + replay)
- [ ] M10. CMYK / Print color mode

### vs Illustrator
- [ ] M11. Vector anchor editing (add/delete/convert + handles)
- [ ] M12. Path operations (Union, Subtract, Intersect, Exclude)
- [ ] M13. Text on Path
- [ ] M14. Text Warp (Arc, Flag, Wave, Fish, Rise)
- [ ] M15. Multiple Artboards
- [ ] M16. Pattern Fill (seamless)
- [ ] M17. Gradient Mesh
- [ ] M18. AI (.ai) format export

### vs Canva
- [ ] M19. Template marketplace (currently TemplatePanel basic)
- [ ] M20. Stock photos / icons / elements library
- [ ] M21. Brand kit (logos, colors, fonts)
- [ ] M22. One-click resize presets (IG → FB → LinkedIn)
- [ ] M23. Magic Resize / Smart duplicate
- [ ] M24. Collaboration (real-time + comments)
- [ ] M25. Animation timeline (GIF/MP4 export)
- [ ] M26. Cloud save / user account
- [ ] M27. Share link (button currently empty)

---

## ⚡ D. PERFORMANCE ISSUES

| # | Issue | File | Impact |
|---|-------|------|--------|
| P1 | Transformer deps include `nodes` (recreate each render) | `CanvasStage.jsx` | High |
| P2 | `renderNode` inline, no memo | `CanvasStage.jsx` | Medium |
| P3 | Grid lines recreated every render | `CanvasStage.jsx` | Medium |
| P4 | ImgNode `applyMaskToImage` not memoized | `ImgNode.jsx` | 🔴 High |
| P5 | LayerPanel full store subscription | `LayerPanel.jsx` | Medium |
| P6 | `resolveDynamicText` creates Konva.Text in loop | `CanvasStage.jsx` | Medium |
| P7 | Undo history unbounded (no 50 limit) | `editorStore.js` | 🔴 High |
| P8 | No image compression on import | `useCanvasEvents.js` | High |
| P9 | No Web Workers (heavy ops on main thread) | Everywhere | Medium |
| P10 | No code splitting (large bundle) | `vite.config.js` | Medium |

---

## 🏗️ E. ARCHITECTURE / CODE QUALITY

| # | Issue | Detail |
|---|-------|--------|
| A1 | `CanvasStage.jsx` = 3,301 lines (monolithic) | Split required |
| A2 | `htmlImport.js` = 3,069 lines | Same |
| A3 | `editorStore.js` = 1,473 lines | Modularize store |
| A4 | `useCanvasEvents.js` = 1,432 lines | Hook is too fat |
| A5 | No TypeScript (zero type safety) | Migrate |
| A6 | Test coverage ~10% | Increase to 50% |
| A7 | No JSDoc on functions | Document |
| A8 | Dead code (PatchTool, EnhancedBrushEngine, IconStore, sam2Client, svgIconHelper, importSvg, maybe UnifiedHeader) | Cleanup |
| A9 | Business logic mixed with UI | Separate |
| A10 | No error tracking (Sentry/etc.) | Add |

---

## 🎯 RECOMMENDED PRIORITY

### 🔥 Phase 1 — Fix broken things (~1 week)
1. Wire Lasso + Polygon Select (B6, B7)
2. Complete CloneStamp + HealingBrush (B3, B4)
3. PenTool anchor editing (B9)
4. Radial gradient (B8)
5. Undo history limit + memory leak (P7, B11)
6. Memoize ImgNode mask canvas (P4)

### 🎨 Phase 2 — UI/UX polish (~1 week)
7. Onboarding tour (U1)
8. Shape/text layer thumbnails (U3)
9. Toast top-right (U9)
10. Rich tooltips + shortcuts (U10)
11. AI cancel button (U8)
12. Light theme (U12)

### 🚀 Phase 3 — Pro features (~2-4 weeks)
13. Adjustment Layers (M1)
14. Smart Objects (M2)
15. Complete Layer Effects (M3)
16. Text on Path (M13)
17. Multiple Artboards (M15)
18. Path operations (M12)
19. Magic Resize (M22)

### 🏗️ Phase 4 — Refactor + Scale (ongoing)
20. Split CanvasStage.jsx (A1)
21. TypeScript migration (A5)
22. Test coverage 50% (A6)
23. Animation timeline (M25)
24. Collaboration (M24)
