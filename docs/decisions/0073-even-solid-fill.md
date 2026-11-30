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

## Not done

- Very thin strokes (script lettering) still get few stones: that is the existing `overhang` option, not this change.
- The edge row is spaced along the outline, not pushed, so there can be a slightly wider gap between it and the first row inside where the honeycomb does not line up with the curve.
- No choice of "old style" in the studio; the old rows are still there as `rows`.
