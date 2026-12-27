# 0179 · Procedural artwork for Crystal in Studio 3

## Context

A designer may specify a single curve, combine several shapes or draw a guide directly on a measured garment. A design needs to survive a change of palette, position, density or stone size. Cutter dimensions, minimum bridge widths and collision checks have to remain under local control.

## Decision

A drawing describes bounded parts in a 0–100 design frame. The editor resolves each target to a measured centre, width, height and optional guide in millimetres. It supplies the permitted hole sizes, gap, seed, colour, fade direction and per-part allowance. The pure `paint` function in `src/lib/rhinestone-engine/studio3/paint.ts` rebuilds one part from this information. A model has no direct control over cut diameters or individual hole centres.

A free path or loop interpolates the designer's points. A measured guide can carry a continuous seam, a parallel stroke, repeated ornaments or a field of stones. A flower has separate petals and a centre, while a butterfly has four wing panels and a body. Their decorative lines contribute to the stone pattern. Only closed contours enter the vinyl geometry. A void returns just the exclusion contours.

Use the shared Studio 3 physical spacing index for all accepted stones across a part, including every repeat and all sizes. Seeded variation in the artwork, fade and size selection uses independent streams. Exact user control points and guide positions take precedence over decorative variation.

## Responsibilities and limits

- The engine emits world coordinates. A target area's measured garment outline, seam and pocket masks, existing artwork, other parts and any reflected copies still need checks by the composing editor.
- The editor decides the global budget, applies exclusions, validates the complete scene and guards locked artwork before approval. The existing cut preflight and physical calibration remain required.
- Closed rings are polygons. Open decorative strokes do not supply a closed vinyl shape. A mask changes the placement of other parts only when the composing editor applies it.
- A small allowance reduces the number of samples across the design. Fades and clearance checks can lower the final count. Real seams may differ from model estimates.

## Verification

`tests/studio3CrystalPaint.test.ts` covers all primitives, translated and rotated frames, guided strokes, curved fields, repeated ornaments, different physical diameters, collision reserves, output caps, fades and closed masks. See the [engine specification](../RHINESTONE_ENGINE_SPEC.md) for the placement rules.
