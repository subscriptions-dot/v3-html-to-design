# Move Tool Package

This zip includes:

- `src/tools/SelectionEngine.js`
- `src/tools/MoveTool.js`
- `src/examples/useCanvasEvents.example.js`

## What this gives you

- Auto-select layer/group
- Topmost object picking
- Empty-area marquee
- Shift multi-select
- Drag selected nodes
- Locked/hidden ignore
- Drag threshold
- Clean separation between selection logic and interaction logic

## Important integration notes

1. Remove drag-init logic from any `selectIfAllowed` / `onClick` handler.
2. Decide drag mode only on pointer/mouse down.
3. Point hit testing expects `nodes` in topmost-first order.
4. Marquee finalization can use accurate Konva bounds via:
   `getNodeRectInArtboardSpace(stage.findOne(...), stage)`
5. If your store does not support `setSelected(idsArray)`, add a `setSelectedIds(ids)` action.

## Not included

This is a clean skeleton, not a guarantee of drop-in compatibility with your current store/actions.
You still need to merge it into your project properly.
