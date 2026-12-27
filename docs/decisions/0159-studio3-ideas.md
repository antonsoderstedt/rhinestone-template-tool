# 0159 · Studio 3 idea proposals and image references

## Decision

Start with the output the designer wants. Keep exact lettering, editable motif recipes, direct image conversion and Draw Things illustrations as four visible choices. A proposal never modifies a project. Inserting a proposal or replacing the selected layer is an explicit user action handled by the editor.

Use the existing Studio 2 recipe parser, motif builder and pattern catalog. Split lettering from the motif before interpreting placement and preserve the spelling locally. Reject unrecognized subjects with an option to carry the description into free illustration. Optional Ollama suggestions may shape styling within the supported families. Store a mirrored pair in the placement field so the editor mirrors the layer only once.

Keep uploaded images in component memory. Preserve the aspect ratio for direct conversion and prepare a separate padded reference specifically for Draw Things. Offer either path after upload. After generation, show the reference and result independently and let the designer adjust stone settings without a second inference. Use the existing raster artwork sampler for fills. Sample closed paths from imageTrace with the Studio 3 brush and minimum spacing checks for fine ink contours. Tracing follows the ink boundary so lines narrower than a stone can still contribute to the design. Retain each hole diameter and translate centres into layer-local coordinates in mm. Preview bitmaps stay separate from cut data.

Limit model calls to the local same-origin bridge. Cancel in-flight work when the input or mode changes. Searching the browser catalog never submits the query to a model. Load optional private geometry from the local installation only and decode visible rows as needed. Persist only favorite IDs in the browser.

Measure stroke and gap widths to suggest garment size, one-sheet size and a larger alternative. Fine artwork starts with the Studio 3 detail sampler. The designer can inspect a magnified preview, change the threshold, invert, trace a contour or fill the shape. Sheet estimates are advisory. The cut planner validates the final layout.

Inspect uploaded images up to 4096 pixels on the longest side for existing dot artwork before creating the 1024-pixel working raster. Preserve a separate source thumbnail. For detected dots use one calibrated hole per recovered centre and no thinning. Offer exact positions, a compact option with bounded and disclosed movement when useful, and a larger scale. The black preview shows white circles at the physical stone diameter. The editable layer retains the calibrated hole diameter. The original-scale option matches the apparent dot-to-artwork ratio when the material clearance allows it. A user can still choose to resample the artwork explicitly.

For private catalogue templates, preserve imported hole diameters and validate each style. If a close pair would require excessive expansion, label an adjusted copy and show the exact omission count before insertion. Keep the source unchanged. Reject invalid diameters. This adjustment applies only to catalogue templates.

## Verification

- `tests/studio3Ideas.test.ts` checks exact spelling, layers, edits, model boundaries, imported hole diameters, real engine templates and portrait proportions.
- `tests/studio3IdeasPanel.test.ts` exercises preview before insertion, selection replacement, stale response cancellation, upload reuse, inspiration strength and favorite persistence.
- `tests/studio3IdeasDots.test.ts` checks both polarities, calibrated diameters, unmodified source data, exact proportions, compact layout, visual weight and clearance.
- Review fit, counts and clearance in the editor once a proposal has been inserted. Physical cut validation remains a separate step.
