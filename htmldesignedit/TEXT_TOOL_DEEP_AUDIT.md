# 🔤 Text Tool — Deep Audit & Photoshop-Parity Plan

## 📊 Current State (Code Audit)

### Files Involved (~2,294 lines total)
| File | Lines | Responsibility |
|---|---|---|
| `TextFormattingPanel.jsx` | 787 | Right-panel Text tab — font, size, spacing, decoration, warp |
| `FloatingTextToolbar.jsx` | 783 | Floating toolbar that appears during text editing |
| `FabricTextEditOverlay.jsx` | 442 | Contenteditable overlay for in-place editing |
| `canvas/TextNode.jsx` | 282 | Konva Text render + TextPath warp (just added) |
| `tools/TextTool.js` | ~ | Creates text layer on canvas click/drag |
| `utils/text/richTextRuns.js` | ~ | Per-range style runs (bold word within paragraph, etc.) |
| `utils/text/textBounds.js` | ~ | Measure text for auto-size |
| `utils/text/fabricTextAdapter.js` | ~ | Unused legacy adapter |

### What Works ✅
- Point text (T click), Paragraph text (T drag)
- Font family + size + weight + italic + underline + strikethrough
- Line height, letter spacing (tracking), leading
- All caps, small caps, super/subscript, justify modes
- Color per range (rich runs)
- Stroke + shadow + rotation + opacity
- Text warp (Arc/Wave/Flag/Circle + custom SVG path) — newly added
- Vertical text direction, hyphenation (toggle)
- Paragraph indent, space before/after
- Bullets / numbered lists
- Dynamic text (fit-to-box with shape mode)

### ❌ What's Broken / Missing vs Photoshop

## Category A — Critical Broken Text Workflow Issues

| # | Issue | Severity | Where |
|---|-------|---------|-------|
| T1 | **Text cursor blinks at wrong spot** when layer rotated | 🔴 HIGH | `FabricTextEditOverlay.jsx` |
| T2 | **Can't select individual characters** with mouse while editing — only whole text | 🔴 HIGH | `FabricTextEditOverlay.jsx` |
| T3 | **Bold/Italic toolbar buttons** don't apply to selection (only whole layer) | 🔴 HIGH | `FloatingTextToolbar.jsx` + `richTextRuns.js` |
| T4 | **Font size jumps visually** when typing (re-measure lag) | 🟡 MEDIUM | `TextNode.jsx` |
| T5 | **Enter key behavior inconsistent** — sometimes commits, sometimes newline | 🟡 MEDIUM | `FabricTextEditOverlay.jsx` |
| T6 | **Arabic/RTL support** — no BiDi detection | 🟢 LOW | Everywhere |
| T7 | **Paste rich text** — formatting stripped, only plain text | 🟡 MEDIUM | `FabricTextEditOverlay.jsx` |
| T8 | **Click outside to commit** — sometimes loses selection/text | 🟡 MEDIUM | `FabricTextEditOverlay.jsx` |
| T9 | **Font loading flicker** — Google font loads after render, layout shifts | 🟡 MEDIUM | `TextFormattingPanel.jsx` |
| T10 | **Undo during typing** breaks cursor position | 🟡 MEDIUM | `editorStore.js` |

## Category B — Missing Photoshop Text Features

| # | Missing | vs Photoshop | Priority |
|---|---------|--------------|----------|
| M1 | **Character Panel** as a separate dialog (Cmd+T in PS shows full Character panel) | Yes | High |
| M2 | **Paragraph Panel** (dedicated) — indent, justify, hyphenation rules | Yes | High |
| M3 | **Font Preview Hover** — hovering font name shows preview in dropdown | Yes | Medium |
| M4 | **Variable Fonts** — font-weight slider (100-900) for variable fonts | Yes | Medium |
| M5 | **OpenType features** — ligatures, fractions, swashes, small caps | Yes | Medium |
| M6 | **Glyph Panel** — pick any character from font | Yes | Medium |
| M7 | **Text Styles** (Paragraph/Character styles presets save & apply) | Yes | 🔴 High |
| M8 | **Spell Check** (red underline) | Yes | Low |
| M9 | **Smart Quotes** (auto-convert ' → ' ') | Yes | Low |
| M10 | **Drop Cap** first letter styling | Yes | Low |
| M11 | **Baseline Shift** per range (partial: `baselineShift` state exists, not wired) | Yes | Medium |
| M12 | **Vertical metrics** — ascender/descender/x-height display | Yes | Low |
| M13 | **Text on Closed Path** (typing inside a circle) | Yes | Medium |
| M14 | **Anti-aliasing modes** — Sharp/Smooth/Strong/Crisp (state exists but doesn't affect rendering) | Yes | Medium |
| M15 | **Convert to Shape** — vectorize text to paths | Yes | Medium |
| M16 | **Rasterize Text** — flatten to image | Yes | Medium |
| M17 | **Font Matching** (Match Font from image) | Yes | Low |
| M18 | **Type on Path direction** — flip / reverse | Yes | Medium |
| M19 | **Composite Fonts** (fallback chains for missing glyphs) | Yes | Low |
| M20 | **Underline style** — double, wavy (only single supported) | Yes | Low |
| M21 | **Strikethrough style** options | Yes | Low |
| M22 | **Number formats** — fraction, oldstyle numerals | Yes | Low |
| M23 | **Font Activation via Adobe Fonts** — integrated cloud fonts | Yes | Skip |
| M24 | **Tab stops** for paragraph text | Yes | Low |

## Category C — UX / Workflow Issues

| # | Issue | Impact | Priority |
|---|-------|--------|----------|
| U1 | **Clicking T tool then canvas** — should show "click to place, drag for box" ghost preview | UX polish | Medium |
| U2 | **No visual cue** when typing overflows box (should show overflow indicator `+` like InDesign) | UX | Medium |
| U3 | **Font search** in font picker — no fuzzy search, slow typing | UX | Medium |
| U4 | **Recent fonts** — should show last 5 used fonts at top of picker | UX | High |
| U5 | **Quick format** — Cmd+B = Bold, Cmd+I = Italic during editing (check if wired) | Missing hotkeys | High |
| U6 | **Change case** options — uppercase/lowercase/title case buttons | Low | Low |
| U7 | **Font size shortcuts** — Cmd+Shift+< / > to decrease/increase | Missing | High |
| U8 | **Kerning pair auto-correct** for common pairs (AV, WA) | Pro feature | Low |
| U9 | **Multi-layer text edit** — select multiple text layers and change font once | Missing | High |
| U10 | **Text search for replacement** — Find&Replace done ✓ but doesn't support regex | Partial | Medium |
| U11 | **Auto-sizing behavior** — Point text should grow with typing, Paragraph should wrap | ✅ Already works | — |
| U12 | **Font name input accepts any string** — should validate & fallback gracefully | Minor | Low |

## Category D — Performance / Rendering

| # | Issue | Impact | File |
|---|-------|--------|------|
| P1 | **Text re-render on every keystroke** — no debounce on measure | Lag on long text | TextNode.jsx |
| P2 | **Google Fonts loaded on each font change** — no preload of next likely fonts | Network | TextFormattingPanel.jsx |
| P3 | **richRuns array rebuild** on every char type when styled range exists | Medium CPU | richTextRuns.js |
| P4 | **No text caching** for filter-applied text | Already partial ✓ | TextNode.jsx |
| P5 | **Vertical text** renders char-by-char in loop | Slow for long text | Maybe not implemented correctly |

---

## 🎯 PROPOSED FIX ORDER (Photoshop-level polish)

### 🔥 Phase T1 — Critical Bug Fixes (Most User Pain)
1. Fix text cursor offset on rotated layers (T1)
2. Fix Bold/Italic/Underline buttons to apply to selection (T3)
3. Wire Cmd+B / Cmd+I / Cmd+U hotkeys during editing (U5)
4. Wire Cmd+Shift+< / > for font size (U7)
5. Font size jump fix — debounce measure (T4, P1)
6. Paste rich text support — strip risky HTML, keep basic formatting (T7)

### 🎨 Phase T2 — Essential Missing Features
7. **Recent Fonts** list in font picker (U4)
8. **Text Styles (Paragraph/Character)** save & apply presets (M7)
9. **Font Preview on Hover** in dropdown (M3)
10. **Fuzzy font search** with keyboard navigation (U3)
11. **Multi-layer text update** — apply font to all selected text layers (U9)

### 🖋 Phase T3 — Pro Typography
12. **Anti-aliasing** actually affects rendering (M14 — wire to Konva textShadow tricks)
13. **OpenType features** basic set: ligatures, fractions (M5 via CSS font-feature-settings → render via HTML overlay OR pre-measure)
14. **Convert to Shape** button (M15)
15. **Rasterize Text** button (M16)
16. **Glyph Panel** (M6)
17. **Variable fonts weight slider** (M4)
18. **Baseline shift per range** wire-up (M11)

### 🚀 Phase T4 — Advanced / Pro
19. **Text on closed path** (circle text) (M13)
20. **Paragraph Styles panel** (M2)
21. **Character Panel modal** (Cmd+T equivalent) (M1)
22. **Smart Quotes auto-convert** (M9)
23. **Drop Cap** (M10)
24. **Spell check** with basic English dictionary (M8)
25. **Underline/Strikethrough styles** (double, wavy) (M20, M21)
26. **Text change case buttons** (U6)

### ⚡ Phase T5 — Performance
27. Debounce text bounds measurement (P1)
28. Preload next likely Google fonts (P2)
29. Optimize richRuns diff (P3)

---

## 🗺️ Workflow Redesign (How It SHOULD Work — Photoshop Standard)

### T Tool Activation
1. User presses `T` or clicks Type Tool icon.
2. Cursor changes to I-beam.
3. Options bar (top) shows: Font Family, Font Style, Size, Alignment, Color, "Create Warped Text".

### Creating Text
- **Click once** → Point text (auto-sizing, no box)
- **Drag to draw box** → Paragraph text (wraps inside box)
- **Click on existing text layer** → enters edit mode instantly

### Editing Text
- **Double-click text layer** (any tool) → enters edit mode, cursor where clicked
- **Click + drag inside text** → selects text range
- **Triple-click** → selects whole paragraph
- **Cmd+A** → select all text in current layer

### Commit / Cancel
- **Cmd+Return** or **Esc** → commits text
- **Click outside text area** → commits
- **Cancel** button (V tool) → reverts changes

### Character Panel (Cmd+T shows it)
- All character-level: font, size, leading, tracking, kerning, scale, baseline shift, case, language

### Paragraph Panel  
- All paragraph-level: alignment, indents, justify options, spacing, hyphenation, composer

### Floating Toolbar (on canvas, above text)
- Quick access: Font, Size, B/I/U, Color, Alignment

---

## ✅ My Recommendation

**Start with Phase T1 (6 critical fixes)** — quick wins for user pain points.
Then **Phase T2 (5 features)** — biggest UX improvements (Recent Fonts, Text Styles, Preview).

**Ready to start Phase T1?** — will fix cursor rotation, Bold/Italic-per-range, hotkeys, font-size jump, and paste formatting in next batch.
