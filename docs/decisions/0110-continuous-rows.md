# ADR 0110 – Evaluate connected runs after local row planning

## Context

R can give one stone good opposite neighbours even when the row breaks at the next stone. In symmetric artwork the independently planned halves can also expose a continuous centre column.

## Decision

Keep R available as a baseline. Derive chains from the completed placement, including links across region boundaries. Use overlapping five-stone windows so the test follows the same edges through successive turns. Refine interior positions with a bounded adjustment and compare with a staggered centre on eligible single-size fills. Keep size counts, rim anchors and mirror matches. The existing editor and worker use the same setting.

## Consequences

The refinement adds bounded work for eligible fills. Straight grids tend to score highly on chain participation. A short intentional curve can score poorly. Keep this measure separate from local rhythm, symmetry, seam coverage and visual review.

Across ten drawings in four stock or input configurations S changed 21 of 40 placements. Participation improved in 20 and stayed constant in 20. Mean participation across cases was 90.9% in R, 94.8% in S and 96.9% in the current area fill. Mean local rhythm loss was 0.0307, 0.0276 and 0.0296 respectively. These development cases influenced the algorithm. They cannot establish performance on unseen customer designs.
