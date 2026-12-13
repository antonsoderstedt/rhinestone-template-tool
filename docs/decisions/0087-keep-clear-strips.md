# 0087. Strips kept clear along the sides (seams, hems, straps)

Date: 2026-12-13. Status: accepted.

## Context

A pattern over a leg, a sleeve or a bag should leave the seam, the hem or the strap free of stones: they are sewn through, folded or rubbed there. Until now only the zone's own edge clearance (a few millimetres) existed.

## Decision

- `AllOverStyle.keepClearLeftMm`, `keepClearRightMm`, `keepClearTopMm`, `keepClearBottomMm`: no stone centre is within that distance of that side of the area (measured from the area's corner, as the zone edge clearance is). Zero or missing means none; project files accept 0 to 500 mm and drop other values.
- The rest of the pattern does not move: stones are removed, not re-laid, so the picture is the same as without the strips (tested).
- Motifs: a copy with any stone in a strip is left out whole (no half hearts along a seam), the same rule as at a zone edge.
- In a garment zone the strips are measured on the zone's box, after a sideways or flipped fade has been turned back, and stones taken out count with the edge.
- A seamless sheet (ADR 0086) ignores the strips: its own quarter or half spacing to the edge is what makes it repeat.
- Grid tool: four numbers (left, right, top, bottom, mm) under "Keep clear along the sides".

## Consequences

- Pure and deterministic; the hole clearance to the edge is unchanged.
- Not done: strips along a slanted edge of a zone (a tapered leg's sides), and a strip that is the seam allowance of an imported sewing pattern.
