# 0139 · Studio 2 object guides and stone edits

## Object placement

The editor keeps physical positions in millimetres. The pointer adapter converts a five-pixel snap tolerance using the current zoom. The pure helpers in `studio2/canvasGeometry.js` use the axis-aligned bounds of the rotated objects. A group moves as one unit. Hidden objects are excluded. Locked objects can provide guides while remaining stationary.

For each axis, the closest eligible edge, centre or equal gap wins. The guide shows both measured gaps when placing an object between neighbours or extending a row. Shift temporarily bypasses snapping. Automatic distribution fixes the two outside objects and splits the free space equally between the intervening edges. A negative gap prompts the user to provide more room or specify a distance. An explicit distance keeps the first object fixed and supports two or more units.

Duplicate repeats the last movement of the current selection. Moving a new copy updates the step relative to its source. The step belongs to the current object instances and expires when the document is replaced. Keyboard actions, pointer gestures and the context menu use the same commands and document history.

## Editable sources

The project stores `stoneEdits20` alongside the source generator or imported point list. Each change records the original normalised position and optional destination, colour, stock size or hidden flag. Drawn rows also record their arc-length fraction and mirrored side. When the source regenerates, each anchor can claim at most one nearby stone. A missing match stays pending. If a changed position or diameter would collide after regeneration, the original generated positions and sizes are shown and the changes remain available for the next layout. The inspector reports pending changes. Production still validates the complete design across layers.

An explicit stock-size change on a fixed-point import sets `sizeOverride20` and remembers the source stock in `sourceSS20`. The original per-hole diameters and mixed sizes stay in the point list for restoration. Regenerating a fill on a parametric motif uses the motif's current silhouette and retains its generator key. The canvas only edits the project. It does not change the cut engine or the SVG writer.

## Verification

Run `npm test -- tests/studio2Canvas.test.ts` for the geometry, collision and project-field checks. Run `npm run studio2:build` before using the browser test with a local app server. `node tests/studio2Canvas.browser.mjs` accepts a loopback `STUDIO2_ORIGIN` and an optional `E2E_CHANNEL` or `STUDIO2_CHROMIUM`. The test uses a fresh browser profile with generated projects. It exercises guides, duplicate, group and lock handling, keyboard navigation, stone changes, undo, local persistence, file reopening, fill and density controls, and a 390-pixel viewport. Physical cutting and touch hardware remain separate checks.
