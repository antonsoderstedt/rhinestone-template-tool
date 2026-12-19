# 0124 · Read back the SVG before offering a production download

Accepted on the test branch for phases 0–2.

## Context

A valid layout can produce a different set of holes once the exporter rounds the radii and centres. A 5.283 mm hole has a radius of 2.6415 mm. Three decimals alter that radius. A split download also has to account for every stone and preserve registration across the cut sheets. Reopening a measured template by guessing the nearest stock size can give a different label.

## Decision

The editor supplies six decimal places and passes the exact SVG string to verifyCutSheets before exposing the preview and download actions. The checker reads millimetre bounds, hole geometry, identifiers, size and colour directly from the file and matches them against the source. It runs the normal template importer on the same bytes and accounts for its translation to the upper-left centre. Explicit stock labels are retained when the declared diameter agrees with the physical circle. Unidentified diameters remain flagged. The reader is restricted to the editor's SVG output. Files outside the importer's size and complexity limits cannot be approved by this route.

Each split export must cover the original stones once across all sheets. A spatial grid checks all pairs close enough to violate the minimum bridge on each sheet or collide as stones after registration. The largest possible violating centre distance sets the grid cell size. We reuse the Auto trial assumption of **0.2 mm possible shift per sheet**. In the worst direction two separate sheets can move toward each other, consuming 0.4 mm of visible edge clearance. This is a provisional scenario for comparison. Actual movement depends on tools, substrate and placement. Measure it on registered test cuts before relying on the result.

The active approval must match the material and every hole. A marked uncalibrated test file still goes through geometry checks and returns production false. The existing acknowledgement in ADR 0007 remains required. Alternative pattern sizes and small test patches receive separate checks. The Auto trial ZIP remains marked PROV, with an explicit false production flag in the manifest. Its verifier still checks file membership, mirroring and world coordinates, then checks each local SVG through the same independent reader and importer.

## Scope and evidence

This is digital verification for rhinestone SVG. It does not certify the physical cut, the actual measured stone diameter, or the PDF, EPS and DXF encoders. Geometry on the canvas is unchanged. See tests/productionSvg.test.ts, tests/autoStudio.test.ts and tests/independentCurveAudit.test.ts. Cases include malformed files, missing layers, altered sizes, post-rounding conflicts, unapproved profiles, mirrored sheets and all six nominal stock sizes.
