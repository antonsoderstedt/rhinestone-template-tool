# 0189 · Manual design from local examples

## Context

Reference images, pattern ideas, layout changes and individual stone corrections should be usable when Crystal is hidden and the local models are unavailable. A Pinterest URL alone does not provide pixels, dimensions, sharing rights or a reproducible production recipe.

## Decision

Use explicit outbound HTTPS links to Pinterest and import only local files selected by the user. The link parser strips query strings and fragments, rejects unrelated domains and credentials, and distinguishes board addresses from optional pin sources. Opening the board section first reads browser storage. On loopback only, if links have never been set, it can read the optional private installation file `public/design-library/studio2/boards.json` via a same-origin request without credentials or redirects. Keep that file out of Git and deployment packages. Its format is an array of objects with `name` and `url`, at most 40 distinct addresses. The browser also supports explicit JSON import and download. Visiting an external board requires a click.

The local inspiration board stores uploaded originals and thumbnails in IndexedDB. Name and tag hints plus thumbnail colour, density and detail suggest a technique. The user can override it, compare two fills on the same geometry, attach the settings to that reference, save a local favourite or place an editable layer. The technique preview and placement call the same Studio 3 engine. This is a visual suggestion. Only the explicit image conversion workflow recovers individual dot coordinates. A card's optional technique and source URL travel with an exported reference. The separate board links, technique favourites and motif collection labels stay local to this browser origin. No model is trained.

For library comparisons, render one of up to three chosen motifs at a time on the same garment using `applyIdeas`, `assemble` and the normal photographic ground. The complete garment has one common physical scale. A close-up uses the trial motif's bounds. Recompute on changes to the project, placement zone, target or item. Only the explicit add or replace action applies a trial. A normal preflight still decides export eligibility.

Catalog browsing uses installation metadata so filtering avoids decoding thousands of templates per keystroke. Dimensions are estimates. Stock hints aggregate by size across colours for a single item. A chosen motif recomputes its actual physical geometry. An explicit size choice uses the material profile. Compact sizing retains centre count and physical diameters. Dragging sends an opaque one-use token scoped to this tab and the current project. The receiving canvas uses its normal coordinate transform and accepts only checked placements. Templates with omitted stones require review on the card first.

## Editing safeguards

- `layout/combine.ts` transforms supported shape and text outlines to world millimetres before Boolean operations. Stacking order determines subtraction and the base layer's material settings. Slice produces the occupied remainders and common region of two overlapping outlines. Place the parts in a row with 5 mm between bounding boxes to avoid coincident cut lines. Flatten keeps individual dot positions, colours and sizes. Hide the sources for recovery. Reject unsupported protected artwork, locked or hidden inputs, mixed materials, incompatible glyphs, empty pieces, moved locked fills and invalid result placement.
- `layout/stoneEdit.ts` reuses the deterministic stone selection and edit functions for a layer, one source stone or a lasso. Mirror copies share their source index. A move is converted back to local coordinates after rotation and reflection. Before and after use the normal scene, including collisions with other layers. A changed project or mark invalidates approval. Parametric artwork gets a separate fixed-dot copy, preserving the hidden original. The project history holds one accepted edit.
- The default trial planner preserves the design's relative positions. In optional group packing mode, `production/Mat.tsx` attaches selected units so their internal distances survive packing. Grouping also lets the user move editable layers together on the canvas.

## Verification

`studio3Pinterest`, `studio3ManualPanel`, `studio3ManualStones` and `studio3CombineLayers` test address validation, profile fields, keyboard navigation, local favourites, garment comparisons, manual preview and approval, pairing, locked and hidden states, transforms, exact coordinates, project reload and trial export. Check a physical cut and material fit separately.
