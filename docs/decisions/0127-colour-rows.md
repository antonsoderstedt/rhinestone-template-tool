# 0127 · Shared colour rows in Protected Auto

## Decision

Plan touching paint in one physical frame before committing to an arrangement. Leave Lines, earlier recipes and frozen placements unchanged. Use visible active paint only, including user exclusions. Reject a mismatched grid. A shared row may continue across a boundary with different stone colours. An alternative packs larger paint fields first. A distinct ink row can constrain the fill. Existing locked sites, explicit stroke-only paint and the physical silhouette limit the available row intervals. Recompute the count and share the spare length of each available span. Recheck all distances and stock after assembly.

Rank horizontal and vertical proposals at two offsets each with samples inside each visible layer. Give extra weight to weak coverage at shared edges. A valid existing candidate stays unless the estimated loss falls by at least 3 percent. These weights are provisional. A complete layer is mandatory. Reject geometry that omits a requested colour and report palette reduction if extraction found fewer distinct colours. Existing prepared dots bypass filling.

A dark raster outline detected outside the palette is offered only as an explicit extra colour in the comparison. Its full set of anchors takes precedence in this new proposal. Never silently add a fourth stock colour to a three-colour job. When an ink colour is already present, its separate interpretation can rescue a missing result. The selected recipe and the comparison use the same physical frame. Alternative proposals are whole replacements. The editable copy preserves the chosen coordinates. Pending draft changes are written on pagehide as well as by the normal delayed save.

## Limits and verification

This bounded search uses one pitch for new field stones, with mixed-size anchors and a strict final inventory check. Keep the existing size solver when a required pair cannot be supplied by a new proposal. A valid layer count does not prove that every small feature survived segmentation. Stroke detection and mask sampling are approximate. Above the search budget use a complete compatible candidate or report failure. The reported registration allowance of 0.2 mm per sheet is an assumption.

Tests in tests/colourRows.test.ts cover shifted frames, retained ink, gaps, blank paint, stock, exclusions, SVG layers, mirrored reconstruction and consistency between the canvas and review. For the six local colour fixtures, verify the exported single SVG, grouped SVGs and the trial pack reassembled in both orientations. Inspect the result visually before selecting it. Physical cuts and transfer are separate.
