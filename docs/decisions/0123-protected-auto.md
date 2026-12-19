# 0123 · Protected Auto as an opt-in comparison

## Context

The upload default on main b97fc70 and the pre-trial branch 6597772 is curves. Hybrid combines three methods on one mask. Details can see dark strokes on a separate mask. Comparing only to hybrid or to the classic Solid export would not measure the actual change from the upload default.

## Decision

Keep curves as the default. Add the saved recipe value protected and expose it under Artwork → Auto. The trial uses the same planner in the worker and the normal canvas. The comparison requests additional alternatives for the selected inventory only. Comparisons label a recovered silhouette separately from the original default. Do not silently substitute Classic.

- Recover only empty raster readings. Use the existing guarded alpha fallback for cropped silhouettes. Explicit inversion of a transparent image may retry by thresholding visible contrasting pixels. Preserve layer exclusions. Distinguish frame size, painted bounds and actual stone bounds in mm.
- Assign line, filled or uncertain roles per component using physical depth and the source paint. Keep a separate image of the recovered or uncertain mask for review. Single-stock arrays of isolated dots are kept at their measured centres if every dot fits. A full dark border alone is insufficient to identify a foreground.
- Keep filled regions filled when the observed role is unambiguous. For ambiguous art, present distinct outline and fill alternatives. An illustration's inner dark strokes require the same origin, grid dimensions, cell size, physical scale, layer ownership and inventory. Only complete internal components with sufficient local coverage can replace the original. Never clip a donor to clear a collision.
- Use evidence from two similar marks and a third aligned feature to propose a local vertical axis. Prefer an intact donor pair. Mirroring requires aligned masks, compatible stock, improved fit and a complete result. Leave ambiguous and asymmetric marks alone.
- Carry source and row identities on protected stones. Keep the existing immutable Auto project and editor history. A local exchange is validated on a copy. Respect position, colour, row, pair and opening protections. Failed proposals, stale worker messages and cancellations must leave the active selection intact. Saving the Auto project retains the locks. Applying to the canvas takes a frozen editable copy, not a live constraint solver.
- Compare exact positions including colour, stock and hole diameter without dependence on order or IDs. Do not count identical candidates as distinct evidence. Use the export checks in ADR 0124.

## Evidence and limits

The research examples are development data. They are unsuitable for estimating win rates on unseen art. The launch decision remains separate from this experiment. Keep physical cuts and registration tests outside automated pass counts. Revert to Lines on new jobs to compare or disable this trial. Existing files using protected require a reader that understands that recipe.
