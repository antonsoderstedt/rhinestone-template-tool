# 0158 · Studio 3 placement and trial sheets

## Decision

Studio 3 owns an isolated placement API in `src/lib/rhinestone-engine/studio3`. Points are local SVG coordinates in millimetres. A layer transform produces the final centres before export. Preserve the cut diameter separately from the visible stone diameter. Obstacles and generated centres share a spatial index so a second colour or size cannot bypass the minimum bridge.

Reuse the material profile, even-odd fabric mask, seeded fill generator and closed-loop offsets. Sample strokes by distance along the curve. Fit double strokes to their individual track lengths. Reducing the number of samples can avoid repeated chord conflicts on tight curves. The final disk check remains mandatory for every candidate.

## Production boundary

The bridge in `studio2/studio3Cut.ts` checks the entire visible design through the existing planner before splitting each mat by stock. Maintain absolute centres in the original coordinate system, with a padded viewBox for each file. Treat every file as its own transfer when rechecking seams. Read back every serialized circle and verify the combined design before returning any files.

Studio 3 supplies no machine measurements. Every SVG is labelled `PROV` with an uncalibrated override. The operator still needs to check actual dimensions, registration, hole fit and transfer on the intended material.

## Vinyl preflight

Export writes independent vinyl paths for each colour on each face. Overlapping pieces on one sheet can cut into another piece or retrace the same edge. The shared scene preflight marks conflicting layers before export. This keeps their editable geometry intact for manual correction. A global horizontal reflection at export preserves the relative geometry already checked in the scene.

Use even-odd polygon intersection to preserve letter counters. A separate line check catches shared edges with no overlapping area, including reversed edges and partial straight segments. Sort the intervals along each line and check how far previous cuts extend. Different colours and garment sides remain independent.

## Verification

`tests/studio3Engine.test.ts` covers reproducibility, chord fitting, size-aware distances, obstacles, margins and budgets. `tests/studio3EngineCut.test.ts` covers stock separation, multiple mats, physical coordinates, invalid inputs and atomic rejection.

`tests/studio3Vinyl.test.ts` covers shared and mirrored cuts, rotated pieces, nested letter counters, colour separation, hidden and opposite-side layers, and rejection of conflicting vinyl exports.
