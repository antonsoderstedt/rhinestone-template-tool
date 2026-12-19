# ADR 0120 — Measurements and review before cutting

## Context

The same motif could acquire different hole diameters in the editor, comparison and export. A calibration for a different size could also be treated as sufficient. A switch of stock reused an alternative calculated for a different row plan. A local substitution could collide with another part's stone IDs.

## Decision

Use the approved hole table for the selected material and sizes. Invalidate approval on changes to the saved table and exclude profiles awaiting recheck. Keep calibrated hole size, visual stone diameter and original page width distinct. Never rewrite a fixed template hole. For generated candidates allow bounded redistribution only if all IDs and clearances survive. A failed fit remains subject to export checks.

A comparison request includes measurements, stock, method, width, material and source options. Switching stock rebuilds the plan. The preview can transfer an explicit selection to editable geometry. Give colliding IDs deterministic, part-specific replacements. Editing a short straight line is local, with locked endpoints and preview. Preserve protected openings during a permitted recompute. Changed widths require unlocking pinned geometry.

Use the same production plan for comparison and split export. Partition by colour and size before cutting and include padding in fit tests. An independent strict reader checks the trial SVG. No files are sent to a cutter.

## Evaluation and rollback

Use 12df8c5 as the control, 60 previous examples plus six mixed repeats, and twelve separate icon families reserved before changing the layout. Record unavailable cases. The new families are additional software controls. Human preference, licensing and actual cut quality remain separate checks. Keep default row selection unchanged pending human review.

Reopen backup copies in an isolated profile before any rollback. Leave newer projects and the original libraries intact. Do not write to the real database or publish from this branch.
