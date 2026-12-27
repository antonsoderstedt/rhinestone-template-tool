# 0145 · Keep stone settings and placement checks consistent across Studio tools

Local design branch, 2026-12-21. Extends [0143](0143-local-design.md) and [0144](0144-garment-preview.md).

## Decision

The form and AI image each own their active recipe. Parse explicit instructions locally in both the editor and the launcher. Preserve technical settings across translation, generation, save, reopen, reference reuse, conversion and import. A manual change overrides only that setting in a fresh description. Two pictured subjects occupy one raster frame. A constructed pair still needs at least 86 mm. Report input errors separately from busy, interrupted, unavailable and timed-out model requests. Remote pages never call a model. They show how to open the Mac studio.

New image imports use the foreground aspect ratio and one scale for both axes. Preserve the existing mask algorithm for saved layers. For a new nearly opaque image with a near-uniform black or white border, composite small transparent defects against the border colour before storage. Empty masks stop. Uniform and low-contrast sources require a decision. A proposed spacing change must meet the requested count and clearance. If the count is too high, the user must apply an adjustment or explicitly accept that count. Recalculate approval on edits. Store the limit and actual count at import. Later edits still require production verification.

Atelier insertion, duplication and paste check actual edited holes before recording history. A movable copy can shift horizontally as a unit to a clear position. Changing an editable profile previews the resulting bounds and collisions without changing imported exact holes. Replacement shows the effect of restoring a recipe.

A collection transfer uses a separate versioned JSON file. Designs are included by default. AI pictures and descriptions, private references and personal style each require explicit opt-in on export and restore. Validate the schema, limits, identifiers and decoded images before writing one transaction. Preserve existing entries on ID collision. Replacing the sole style record requires a separate choice. Applying a style changes only visual attributes. A project may contain an imported motif image or garment photo. Project sync strips garment photos. Neither sync nor a project file transfers the atelier database.

In the fitting room, map each side independently. Check the physical hole against the measured area before draping. Display stones at their visual diameter. Describe missed panels and limits by side, zone, layer and stone, and distinguish repeated names by layer number from the bottom. The projection only accepts a match on the intended garment section. Preserve the selected side and size through garment changes. An empty side can explicitly borrow a motif. Save transparent garment photos as PNG and keep opaque photos as JPEG. Pan in screen coordinates. Expose one current value with units per accessible slider and keep the visual readout separate. Share and release material textures once per scene.

## Verification and release

- Run the full Vitest suite, type check, lint and production build. Exercise the local launcher with cloud disabled in an isolated browser. Verify a real model image, save, reopen and compare trial SVG geometry. Model imagery varies, so validate the physical recipe and inspect the mask.
- Stage a public and a private build in separate fresh directories using `scripts/deploy-private.sh --stage=/absolute/path` and the optional `--with-libs` flag. Compare the 3D module and both GLBs to the assets generated for the same build. Check the GLB header, mesh and binary chunk. Fail if a model is omitted, swapped or the module is damaged.
- Run `e2e/studio2-atelier.spec.ts` against each local package. The browser tests substitute deterministic model replies and use the packaged editor, real geometry, GLBs, PNG downloads and SVG writer. The read-only fitting view and trial export grant no physical calibration. A real material cut and an assistive technology session are separate checks.
