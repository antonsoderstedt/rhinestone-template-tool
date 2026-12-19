# ADR 0115 – Give sustained heavy lines priority through intersections

## Context

W recovered chart 53, but a grid crossing the curve had nearly the same visual density as the curve. Point landmarks alone could not convey the line weight over an entire path.

## Decision

Use an optional geometric refinement after W. Infer relative widths on medial branches, continue similarly weighted lines through junctions and compare the resulting rows against the incoming placement. Share the W extraction settings in editor and comparison. Leave the default mode and earlier trials unchanged.

## Consequences

The refinement makes no semantic object classification. It can miss equally wide lines with different meanings. The 70 existing cases changed only at chart 53. Nine of ten additional SS10 drawings with varied line weights changed. Two equal-width controls stayed the same. Five of eight inventory retests changed. Across all 90 attempts per mode the area baseline yielded 59 exports and W and X each yielded 89. Minimum measured hole clearance among 237 files was 0.511 mm. The additional drawings were designed to exercise this heuristic. No independent preference or physical production claim is made.
