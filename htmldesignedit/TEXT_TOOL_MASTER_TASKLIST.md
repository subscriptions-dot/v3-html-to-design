# Text Tool Master Task List (Photoshop-style)

Goal: bring text workflow close to Photoshop/Illustrator for point text, paragraph text, area type, editing, formatting, and layout controls.

## 1) Current Status Snapshot

### Already implemented (partially)
- [x] Point text creation on click (`Text` tool)
- [x] Paragraph text creation on drag box
- [x] Basic area-type creation from closed shape bounds
- [x] Double-click to enter text edit mode
- [x] Basic text formatting:
  - [x] Font family
  - [x] Font size
  - [x] Bold / Italic
  - [x] Underline / Strikethrough toggle
  - [x] Fill color
  - [x] Alignment (left/center/right)
  - [x] Line height + letter spacing
- [x] Layer move/transform
- [x] Basic copy/paste and export pipeline support

### Known gaps/bugs
- [ ] Dev server stability in user environment (process keeps stopping)
- [ ] Text edit UX not Photoshop-equivalent yet
- [ ] Area type is bounds-based, not true path-constrained flow
- [ ] Paragraph controls missing full Photoshop parity (advanced justify variants and typography rules)
- [ ] Character controls missing full set (all caps/small caps/superscript/subscript, baseline shift, kerning/tracking precision)
- [ ] Vertical text mode not implemented as full proper writing engine (currently basic)
- [ ] Dynamic Text (auto reflow + box behavior) not implemented as feature set

---

## 2) Must-Have Features (from your requirement)

## A. Add Text Modes
- [x] `Horizontal Type` tool
- [x] `Vertical Type` tool (basic toggle)
- [x] Point Text:
  - [x] Click to place insertion point
  - [x] Type without box wrapping
  - [x] Return/Enter inserts line break
- [x] Paragraph Text:
  - [x] Drag to create text frame
  - [x] Text wraps inside frame
  - [x] Frame resize with reflow (basic)
- [x] Area Type:
  - [x] Click closed path/shape
  - [x] Text fills shape area (shape clip + bounds flow)
  - [x] Reflow on shape/frame resize (basic via source bounds)

## B. Edit Text
- [x] Single-click select text layer
- [x] Double-click enter edit mode
- [x] Caret placement by click
- [x] Selection by drag over characters
- [ ] Select all/word/line shortcuts
- [ ] Commit edit:
  - [x] Enter (configurable mode)
  - [x] toolbar commit button
- [x] Cancel edit:
  - [x] Esc
  - [x] revert unsaved text

## C. Character Formatting
- [x] Font family picker with search
- [ ] Font style (regular/italic/bold/bold italic)
- [x] Font size preset + manual input
- [x] Tracking (letter spacing)
- [x] Kerning (pair/manual/metrics) (basic global)
- [x] Leading (line spacing)
- [x] Baseline shift (basic)
- [x] Horizontal scale / Vertical scale (basic)
- [ ] Faux bold / faux italic (optional fallback)
- [x] Underline / strikethrough
- [x] All caps / small caps (basic)
- [x] Superscript / subscript (basic)
- [x] Anti-alias options (Sharp/Strong/Smooth/etc) (UI + state)
- [ ] Per-range styling support (not only whole layer)

## D. Paragraph Formatting
- [x] Align left / center / right
- [ ] Justify:
  - [ ] last line left
  - [ ] last line center
  - [ ] last line right
  - [x] justify all (basic)
- [x] Indent:
  - [x] left indent (basic)
  - [x] right indent (basic)
  - [x] first line indent (basic)
- [x] Paragraph spacing:
  - [x] space before (basic)
  - [x] space after (basic)
- [x] Hyphenation toggle and controls (toggle basic)
- [x] Bulleted list (basic)
- [x] Numbered list (basic)

## E. Dynamic Text / Smart Reflow
- [x] Convert to dynamic text frame
- [x] Auto-resize and reflow text to fit box (basic font-fit engine)
- [x] Word spacing control (basic)
- [x] Line spacing control (basic)
- [x] Frame shape options:
  - [x] Block
  - [x] Circle (clip mode)
  - [x] Arch (basic approximation)
  - [x] Bow (basic approximation)

## F. Resize Behavior
- [ ] Resize selected characters (change font size only)
- [ ] Resize text layer/frame (transform handles)
- [ ] Maintain center with Alt/Option
- [ ] Non-proportional behavior with Shift (configurable)
- [ ] Skew/transform controls (Ctrl/Cmd drag equivalent)

## G. Move / Copy / Paste
- [x] Move tool moves selected text layers
- [x] Arrow key nudge
- [x] Shift+Arrow larger step
- [x] Copy/paste text inside same text frame
- [x] Copy/paste whole text layer between documents (project files)
- [x] Import pasted plain text from external source

## H. Color
- [x] Text color for full layer
- [ ] Text color for selected character range
- [x] Live preview color picker
- [x] Save swatches/recent colors (basic recent set)

## I. Convert Operations
- [x] Convert Point Text -> Paragraph Text
- [x] Convert Paragraph Text -> Point Text
- [x] Convert Text -> Dynamic Text
- [x] Convert Dynamic Text -> static paragraph text

## J. Text on Path / Shape (Advanced)
- [ ] True path text (baseline follows path)
- [ ] Start/end offset controls
- [ ] Flip side of path
- [ ] Path align options

## K. Vertical Type (Full)
- [x] True vertical writing direction (basic simulated)
- [ ] Vertical paragraph layout
- [ ] Vertical align + justify behavior
- [x] Horizontal/vertical switch preserving content (basic)

## L. Layer/Panel UX
- [ ] Type icon in layer panel
- [ ] Character panel
- [ ] Paragraph panel
- [ ] Properties panel sync
- [ ] Rich hints/tooltips and keyboard shortcuts

## M. Export/Import Fidelity
- [ ] SVG export with wrapping and alignment fidelity
- [ ] PDF export text fidelity
- [ ] JSON project save/load for all new text properties
- [ ] PSD import mapping improvement for text attributes

---

## 3) Engineering Task Breakdown

## Phase 0 - Stabilization (P0)
- [ ] Fix local dev run reliability (`npm run dev`) for your machine
- [ ] Add error boundary for editor boot failures
- [ ] Add runtime logging category for text engine
- [ ] Add quick smoke test script for text flows

## Phase 1 - Core Editing Engine (P0)
- [ ] Create text model schema in store:
  - [x] `textType` (`point|paragraph|area|path|dynamic`) (basic usage)
  - [x] `direction` (`horizontal|vertical`) (basic usage)
  - [x] paragraph props (`justify`, indents, spacing, hyphenation) (basic usage)
  - [ ] character props (`kerning`, baselineShift, caps, script, aaMode)
- [ ] Replace temporary textarea overlay with robust editor overlay:
  - [ ] auto-size behavior for point text
  - [ ] frame-bounded behavior for paragraph/area
  - [ ] caret/selection preservation
- [ ] Clean commit/cancel semantics

## Phase 2 - Paragraph + Character Controls (P0)
- [x] Extend `TextFormattingPanel` UI
- [x] Add Paragraph panel controls (basic)
- [x] Add full Character controls (basic set; per-range and OpenType pending)
- [ ] Implement update actions in store with history support
- [ ] Ensure transform handles match text frame behavior

## Phase 3 - Area Type + Path Type (P1)
- [x] True area fill algorithm for closed shapes (clip-based)
- [x] Text clipping/flow inside arbitrary path (basic clip from path points)
- [ ] Path text baseline and offsets
- [x] Reflow when path/shape changes (basic via source bounds)

## Phase 4 - Dynamic Text (P1)
- [x] Dynamic text mode toggle
- [x] Auto reflow engine (word + line spacing constraints) (basic)
- [x] Shape presets (block/circle/arch/bow) (basic)
- [x] Live resize with stable layout (basic fit-on-render)

## Phase 5 - Vertical Type (P1)
- [ ] Vertical caret and layout support
- [ ] Vertical paragraph wrapping
- [ ] Vertical align/justify mapping

## Phase 6 - Lists + Advanced Typography (P2)
- [ ] Bullets and numbering engine
- [ ] OpenType features where font supports
- [ ] Better kerning metrics fallback

## Phase 7 - Fidelity + QA (P0/P1)
- [ ] JSON schema migration for old projects
- [ ] Export fidelity tests (SVG/PDF)
- [ ] Regression tests:
  - [ ] point text edit/save
  - [ ] paragraph reflow
  - [ ] area type
  - [ ] color range formatting
  - [ ] convert between text modes

---

## 4) Acceptance Criteria (Definition of Done)

- [ ] Point text never auto-wraps unless explicit line break
- [ ] Paragraph text always wraps inside frame and reflows on resize
- [ ] Area type truly follows shape/path boundaries (not only rectangle bounds)
- [ ] Double-click editing shows full content, no clipping
- [ ] Character + Paragraph panels mirror Photoshop-equivalent controls
- [ ] Commit/cancel behavior predictable and lossless
- [ ] Layer panel + properties remain synced after undo/redo
- [ ] Exported output visually close to canvas for text layout

---

## 5) Recommended Execution Order (No Miss Plan)

1. Stabilize runtime + text edit overlay (P0)
2. Finalize point/paragraph behavior and conversion tools (P0)
3. Add full paragraph controls + justify + indents + spacing (P0)
4. Add advanced character controls (P0/P1)
5. Implement true area/path text engine (P1)
6. Add dynamic text + shape presets (P1)
7. Add vertical type parity (P1)
8. Harden export/import fidelity + full QA (P0/P1)

---

## 6) File Targets for Implementation

- `src/components/CanvasStage.jsx`
- `src/components/TextFormattingPanel.jsx`
- `src/components/TopOptionsBar.jsx`
- `src/store/editorStore.js`
- `src/tools/TextTool.js`
- `src/io/exporters.js`
- `src/io/svgExporter.js`
- `src/utils/psdImport.js`
