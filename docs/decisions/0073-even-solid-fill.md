# ADR 0073: An even solid fill for artwork

**Status:** accepted and built (2026-11-30) · **Date:** 2026-11-30

## Why

The solid look of artwork put every row along the outline, like the rings of an onion, and a straight lattice in what was left. Where rows from the two
sides of a band met, the rows were out of step: broken lines, uneven gaps and a ragged join with the lattice (seen on the owner's lips artwork, SS6, 450 stones).

## Decision

Solid now works like a commercial template: **one clean row along the outline** (also round holes), and the inside a **honeycomb**.

1. `layoutRows` makes the edge row (`SOLID_EDGE_ROWS = 1`) and a first lattice for the rest.
2. `relaxFill` (`artwork/relax.ts`) pushes the fill stones apart like discs that cannot overlap, from the positions of the last round (deterministic, no random numbers), and
   keeps each one inside the shape. The edge row never moves. Holes bigger than the honeycomb leaves get a stone; a crowded stone is dropped; nothing ends up closer
   than the material's minimum.
3. `rows` (a few rows) and `outline` are unchanged.

Tried and rejected: two or three fixed edge rows (the band then has too little room, so the narrow parts look worse); the old all-rows onion.

## Measured

On the lips artwork (SS6, 90.8 mm, standard spacing): closest-neighbour distance varied by 0.058 mm (standard deviation) before and 0.014 mm after; 448 stones before, 475
after. About 0.1 to 0.4 s for 2000 to 4000 stones. Tests (`tests/relaxFill.test.ts`) compare with the old layout on the lips: more stones in a honeycomb, a smaller spread,
at least 97 % of the stones; and that `relaxFill` itself makes a difference (taking the pushing out makes the test fail).

## Second round: strips beside the edge row and thin parts (same day)

Looking at the owner's lips at SS6 showed the first version still left **strips of nothing** between the edge row and the honeycomb (the stones were only pushed apart
as far as the pitch, so room that was left over stayed as a gap beside the walls). Now the stones push each other apart a little further than the pitch (`SPREAD = 1.1`),
so the leftover room is shared by every row. Measured: the share of edge stones with no fill stone within 1.25 pitches fell to less than half (test; it fails with `SPREAD = 1`).

**Thin parts** (strokes of lettering, narrow bands): a part whose middle is less than `inset + pitch/2` deep cannot hold two rows. There the edge-row stones are not fixed:
they move like the fill, may lie as close to the edge as the middle of the part is deep (so a line thinner than a stone gets one row down its middle), and holes are
searched cell by cell (a coarse grid skipped a stroke 1 mm wide). `overhang` is now on by default for solid. Measured on the script wordmark (SS6 at 120 mm): ridge points more than
1.3 pitches from a stone went from 4 of 235 to 0.

Tried and dropped: a pull towards the middle of the two neighbours along a stroke (no measurable change).

## Not done

- The edge row is spaced along the outline, not pushed, so there can be a slightly wider gap between it and the first row inside where the honeycomb does not line up with the curve.
- No choice of "old style" in the studio; the old rows are still there as `rows`.

## A choice: keep the exact spacing

The spread of 1.1 means the stones can sit up to 10 % further apart than the spacing chosen. Some users want exactly the chosen spacing, so the solid look has a checkbox, "Keep the exact spacing" (`exactSpacing` on `createArtworkTemplate`, `spread: 1` on `relaxFill`). It is off by default. With it on, no stone is pushed further from another than the pitch, so the fill is a little denser and the empty strip beside the edge row can come back. The hard floor (no stone closer than the material allows) is the same either way.

