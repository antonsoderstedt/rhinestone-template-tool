# ADR 0106 – Share the gallery row planner with uploaded drawings

Accepted for the Artwork editor.

## Context

The gallery supplies centre lines for two drawing roles. A customer upload can supply paths, filled areas, pixels or a mixture. Inferring the roles from the order of arbitrary SVG elements would make placement depend on the authoring application.

## Decision

Infer guides from visible geometry and pass them to the same deterministic fitting and clearance code as the gallery. Preserve explicit gallery guides and the original area engine. Store the choice with editable sources, carry image and layer settings into comparison, and preserve the original engine when loading older files. Use curve rows on fresh imports. Require the exact requested stock in both the editor and export.

## Consequences

Two-weight vector drawings can reproduce the authored rows. Raster data has already lost the original paths and needs an estimate. A solid region may turn into a contour with an inset support row. The maker can switch to area placement for dense graphics. A single uniform path may be unsuitable for a mandatory mix. Return a visible failure if no valid placement meets the requested sizes. Existing physical calibration requirements still apply.
