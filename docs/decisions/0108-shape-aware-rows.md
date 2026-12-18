# ADR 0108 – Infer row geometry from uploaded silhouettes

Phase Q comparison for Artwork.

## Context

The three P hearts have deliberately constructed outlines. An upload supplies arbitrary paths or pixels, so replacing its silhouette with a gallery drawing could erase the original proportions and details. A broad region can also contain skeleton endpoints unrelated to a tip.

## Decision

Measure the visible region mask in millimetres. Use its boundary to estimate axes of reflection, sustained curvature, sharp extrema and straight runs. Propose offset contours, concentric rings, directed rows and mirrored halves of an existing fill. Use actual measured features for each component. Keep the P area plan as a candidate and reject changes that violate inventory, protected openings, cross-component clearance or quality bounds.

Keep Q opt-in under Stone rows. Store the mode with the project and run it in the comparison worker. Keep the previous upload default, historical comparisons and the authored gallery paths unchanged. Indicate in the main panel when the output retains P.

## Consequences

The analyser estimates local geometry, not object identity. A circle has many axes and only two representatives are reported. Slight asymmetry may be below mask resolution. A part with holes, locks or repeated geometry keeps the existing planning path. Dense or complex cases may exceed the analysis budget. An unchanged placement is a valid outcome. Symmetry and sampling statistics are evidence for visual review. They do not measure artistic quality or replace physical calibration.
