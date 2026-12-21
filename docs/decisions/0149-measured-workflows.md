# 0149 · Use measured previews and recoverable projects in the companion studios

## Decision

In HTV, draw the first lettering preview with the same local font geometry that becomes an editable layer. Clamp its size to the current print area. Drag, scale and rotate in a stable canvas view and commit once on release. Centre snapping can be overridden with Alt. Escape cancels the gesture. Grouping vector contours preserves the world coordinates and placement of visible, unlocked vectors. It remains a single undo step.

Keep a recovery copy of a nonempty edited HTV document in the current browser. For documents over 500,000 characters, validation failures or storage errors, keep the previous copy and advise saving a file. Loading a design alone does not overwrite that recovery copy. Papercraft uses its existing validated snapshot for a portable project. Open it as a new copy after confirming unsaved changes. Search and favourites use the local model catalogue.

In the garment tool, make one measured plan the source for layout, press instructions, material counts and preview. Starter dimensions are examples. A personal measurement changes the selected panel and the corresponding entry in a size run. Store named copies locally and reopen them by ID from the workspace. Recompute with the current machine calibration. Personal photos remain outside saved plans.

The template and seam check use the calibrated hole diameter. The fabric swatch and the photo overlay use physical stone diameter. The PNG is a visual aid. Only the SVG carries the cut sheet. The nine-panel check reuses one SVG path with the same alternating rotation as the placement engine.

## Verification

Run the HTV reducer and geometry tests, measured plan and sheet tests, then the three browser flows in `e2e/studio-workflows.spec.ts` alongside existing HTV, garment and papercraft tests. Physical calibration and a test cut are separate checks.
