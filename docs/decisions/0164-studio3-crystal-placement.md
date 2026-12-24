# 0164 · Studio 3 radial placement, mixed sizes and vinyl outlines

## Decision

Extend Studio 3’s existing fill selector and project vocabulary with `rings`, `spiral`, `fadeRadial` and `infill`. Retain every previous identifier and algorithm. The same pure functions drive preview, opening a project, and preflight. Keep the point coordinates, cut diameters and margins in millimetres.

The first two styles distribute by chord distance. Ring counts use the largest full circle that clears all boundaries around the field centre. The seeded fade scales by both field dimensions. Interstitial fill reserves a square gap for each smaller hole, preserving the material bridge all the way around it. All four methods reject obstacles, account for cutouts and adapt their pitch to the layer budget. Details and reference counts are in [the engine specification](../RHINESTONE_ENGINE_SPEC.md#studio-3-radial-fills-interstitial-stones-and-vinyl-outlines-adr-0164).

## Editing and validation

A vinyl outline becomes a new ordinary contour layer in one undo step. Use the source's local coordinate system and transfer its rotation, flip and pair once. The layout stays editable and the source remains intact. Later edits to either layer are independent. Small counters can disappear during expansion. Check the actual transformed holes against the original vinyl before committing. Refuse to create the contour from hidden or locked work, or when a locked automatic garment fill would need to make room.

Calculate the minimum edge clearance on demand using spatial bins. Derive a search bound from the closest adjacent input pair and a subdivision of the bounding rectangle into fewer cells than points. The selected layer's counts and circumference include any mirror copy. The measurements help compare layouts before exporting. The existing project-wide collision checks, per-sheet verification and physical calibration requirements still apply.

## Verification

- `tests/studio3Placement.test.ts` covers repeatability, obstacles, cutouts, mixed sizes, budgets, complete radial fields and spacing measurements on 40,000 holes.
- `tests/studio3PlacementScene.test.ts` checks reopening, mixed stock, mirror transforms, letter counters, safe insertion, undo and the reference circle through serialized SVG.
- `tests/studio3PlacementInspector.test.ts` exercises fill selection, variants, locked-layer measurements and explicit outline insertion or refusal.
