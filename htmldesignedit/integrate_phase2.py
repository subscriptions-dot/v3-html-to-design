with open('/Volumes/Extenal-HDD/Software/htmldesigneditzip/htmldesignedit/src/hooks/useCanvasEvents.js', 'r') as f:
    lines = f.readlines()

content = ''.join(lines)

# ── mousedown block (lines 789-869, 0-indexed 788-868) ───────────────────────
NEW_MOUSEDOWN = """    if (activeTool === 'select' || activeTool === 'move') {
        // nodes reversed = topmost first for SelectionEngine hit testing
        const allNodes = [...useEditorStore.getState().nodes].reverse();
        const latestSelectedIds = useEditorStore.getState().selectedIds;
        const { autoSelectMode } = useEditorStore.getState();

        const result = moveToolRef.current.handlePointerDown({
          x: ptr.x, y: ptr.y,
          nodes: allNodes,
          selectedIds: latestSelectedIds,
          shiftKey: !!e.evt?.shiftKey,
          autoSelectMode,
        });

        applySelectionAction(result.selectionAction);

        if (result.type === 'object-hit' && result.targetId) {
          const freshNodes = useEditorStore.getState().nodes;
          const freshSel   = useEditorStore.getState().selectedIds;
          moveToolRef.current.primeMoveSelection({
            targetId: result.targetId,
            selectedIds: freshSel,
            nodes: freshNodes,
          });
          setMarquee(null);
          return;
        }

        if (result.type === 'empty-hit') {
          setMarquee(result.marqueeRect || null);
        }
        return;
    }
"""

# Find start of the block
start_marker = "    if (activeTool === 'select' || activeTool === 'move') {\n        const stage = stageRef.current;\n"
end_marker = "        setMarquee(initRect);\n        return;\n    }\n"

start_idx = content.find(start_marker)
end_idx   = content.find(end_marker, start_idx)

if start_idx == -1:
    print("MISS: mousedown start not found")
elif end_idx == -1:
    print("MISS: mousedown end not found")
else:
    end_idx += len(end_marker)
    content = content[:start_idx] + NEW_MOUSEDOWN + content[end_idx:]
    print(f"OK: mousedown replaced (chars {start_idx}-{end_idx})")

# ── mousemove block ───────────────────────────────────────────────────────────
NEW_MOUSEMOVE = """    // MOVE TOOL STATE MACHINE
    if ((activeTool === 'select' || activeTool === 'move') && isMouseDownRef.current) {
        const result = moveToolRef.current.handlePointerMove({ x: ptr.x, y: ptr.y });
        if (result.type === 'move-drag' && result.updates) {
            if (Object.keys(result.updates).length) updateMultipleNodes(result.updates);
            return;
        }
        if (result.type === 'marquee-drag') {
            setMarquee(result.marqueeRect || null);
            return;
        }
    }

    // Marquee for non-select tools
    if (marquee && activeTool !== 'select' && activeTool !== 'move') {
        setMarquee({
            x: Math.min(startPos.current.x, ptr.x), y: Math.min(startPos.current.y, ptr.y),
            width: Math.abs(ptr.x - startPos.current.x), height: Math.abs(ptr.y - startPos.current.y)
        });
    }
"""

old_mm_start = "    // MOVE TOOL STATE MACHINE\n    if ((activeTool === 'select' || activeTool === 'move') && isMouseDownRef.current) {"
old_mm_start2 = "    // ── MOVE TOOL STATE MACHINE ────────────────────────────────────────────\n    if ((activeTool === 'select' || activeTool === 'move') && isMouseDownRef.current) {"

# Find the mousemove block
mm_markers = [
    "    // ── MOVE TOOL STATE MACHINE",
    "    // Move/Select tool drag OR marquee",
    "    // Move/Select tool drag\n    if ((activeTool === 'select' || activeTool === 'move') && isMouseDown)",
]
mm_end_marker = "    // Marquee for non-select tools (marquee tool etc.)\n    if (marquee && activeTool !== 'select' && activeTool !== 'move') {"
mm_end_marker2 = "    // Marquee for non-select tools\n    if (marquee && activeTool !== 'select' && activeTool !== 'move') {"

mm_start = -1
for m in mm_markers:
    idx = content.find(m)
    if idx != -1:
        mm_start = idx
        print(f"  Found mousemove start: {m[:50]}")
        break

mm_end = content.find(mm_end_marker, mm_start) if mm_start != -1 else -1
if mm_end == -1 and mm_start != -1:
    mm_end = content.find(mm_end_marker2, mm_start)

if mm_start == -1:
    print("MISS: mousemove start not found")
elif mm_end == -1:
    print("MISS: mousemove end not found")
else:
    # Find end of the marquee block (closing brace + next section)
    # We need to find the end of the "Marquee for non-select tools" block
    after_mm = content[mm_end:]
    # Find the closing brace of the marquee if block
    brace_count = 0
    end_pos = 0
    in_block = False
    for i, ch in enumerate(after_mm):
        if ch == '{':
            brace_count += 1
            in_block = True
        elif ch == '}':
            brace_count -= 1
            if in_block and brace_count == 0:
                end_pos = i + 1
                break
    
    mm_end_full = mm_end + end_pos
    content = content[:mm_start] + NEW_MOUSEMOVE + content[mm_end_full:]
    print(f"OK: mousemove replaced")

# ── mouseup: replace shouldFinalizeMove block ─────────────────────────────────
NEW_MOUSEUP = """    if (activeTool === 'select' || activeTool === 'move') {
      const latestNodes = useEditorStore.getState().nodes;
      const { autoSelectMode } = useEditorStore.getState();
      const result = moveToolRef.current.handlePointerUp({
        x: ptr?.x || 0, y: ptr?.y || 0,
        nodes: latestNodes,
        shiftKey: !!e?.evt?.shiftKey,
        autoSelectMode,
        getNodeRect: (node) => {
          const stage = stageRef.current;
          if (!stage) return null;
          const konvaNode = stage.findOne(`#node-${node.id}`);
          if (!konvaNode) return null;
          return getNodeRectInArtboardSpace(konvaNode, stage);
        },
      });
      if (result.type === 'move-end') {
        if (result.shouldCommitHistory) pushHistory();
        setMarquee(null);
        return;
      }
      if (result.type === 'marquee-end') {
        applySelectionAction(result.selectionAction);
        setMarquee(null);
        return;
      }
      setMarquee(null);
      return;
    }
"""

old_up1 = "    const shouldFinalizeMove = activeTool === \"select\" || activeTool === \"move\";\n\n    if (shouldFinalizeMove) {\n      const wasDragging = moveToolRef.current.handleMouseUp();\n      if (wasDragging) pushHistory();\n      dragInitiatedOnLayer.current = null;\n    }"

if old_up1 in content:
    content = content.replace(old_up1, NEW_MOUSEUP.rstrip())
    print("OK: mouseup replaced")
else:
    print("MISS: mouseup block not found")

# ── Fix marquee finalization: remove interactionRef usage ─────────────────────
old_mf = "    // Marquee finalization (for non-move tools like marquee selection tool)\n    if (marquee) {"
old_mf2 = "    // Marquee finalization\n    const finalMarquee = interactionRef.current.mode === 'drag-marquee'"

if old_mf in content:
    print("OK: marquee finalization already clean")
elif old_mf2 in content:
    # Find and replace the complex finalMarquee block
    mf_start = content.find(old_mf2)
    # Replace up to "if (finalMarquee) {"
    old_header = "    // Marquee finalization\n    const finalMarquee = interactionRef.current.mode === 'drag-marquee'\n      ? interactionRef.current.marqueeRect\n      : marquee;\n    // Reset interaction state\n    interactionRef.current = { mode: 'none', pointerStart: null, dragTargetId: null, marqueeRect: null };\n\n    if (finalMarquee) {"
    new_header = "    // Marquee finalization (non-move tools)\n    if (marquee) {"
    if old_header in content:
        content = content.replace(old_header, new_header)
        # Also fix references to finalMarquee -> marquee
        content = content.replace("const { x, y, width, height } = finalMarquee;", "const { x, y, width, height } = marquee;")
        print("OK: marquee finalization fixed")
    else:
        print("MISS: marquee finalization header not found")

with open('/Volumes/Extenal-HDD/Software/htmldesigneditzip/htmldesignedit/src/hooks/useCanvasEvents.js', 'w') as f:
    f.write(content)

print("Phase 2 done")
