import re

with open('/Volumes/Extenal-HDD/Software/htmldesigneditzip/htmldesignedit/src/hooks/useCanvasEvents.js', 'r') as f:
    content = f.read()

fixes_applied = 0

# ── 1. Fix import ─────────────────────────────────────────────────────────────
old = 'import { MoveTool } from "../tools/MoveTool";'
new = 'import MoveTool from "../tools/MoveTool";'
if old in content:
    content = content.replace(old, new); print("OK: import"); fixes_applied += 1
else:
    print("MISS: import - checking...")
    if 'MoveTool' in content:
        print("  MoveTool already imported differently")

# ── 2. Fix moveToolRef init ───────────────────────────────────────────────────
old = '  const moveToolRef = useRef(new MoveTool());'
new = '  const moveToolRef = useRef(new MoveTool({ settings: { dragThreshold: 3 } }));'
if old in content:
    content = content.replace(old, new); print("OK: moveToolRef init"); fixes_applied += 1
else:
    print("MISS: moveToolRef init")

# ── 3. Add applySelectionAction after textToolRef ────────────────────────────
old = '  const textToolRef = useRef(new TextTool());'
new = '''  const textToolRef = useRef(new TextTool());

  // Selection action dispatcher
  const applySelectionAction = (action) => {
    if (!action) return;
    switch (action.type) {
      case 'replace-selection': setSelected(action.targetId); break;
      case 'toggle-selection':  toggleSelection(action.targetId, true); break;
      case 'keep-selection':    break;
      case 'clear-selection':   setSelected(null); break;
      case 'replace-many':
        if (!action.targetIds?.length) setSelected(null);
        else setSelected(action.targetIds);
        break;
      case 'add-many':
        if (action.targetIds?.length) action.targetIds.forEach(id => toggleSelection(id, true));
        break;
      default: break;
    }
  };'''
if old in content:
    content = content.replace(old, new); print("OK: applySelectionAction"); fixes_applied += 1
else:
    print("MISS: applySelectionAction")

with open('/Volumes/Extenal-HDD/Software/htmldesigneditzip/htmldesignedit/src/hooks/useCanvasEvents.js', 'w') as f:
    f.write(content)

print(f"Phase 1 done: {fixes_applied} fixes applied")
