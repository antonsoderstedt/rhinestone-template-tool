# ADR 0076: Two stone sizes in one solid fill

**Status:** accepted and built (2026-11-30) · **Date:** 2026-11-30

## Why

With one stone size a design is a compromise: a stone big enough to look good in the middle of a letter is too big for its thin strokes and its corners, and a stone small enough for the detail looks fussy in a wide area.
Commercial templates use small stones along the outline and in thin parts and large ones inside. Every stone in the data model already has its own size and hole diameter, so the export and the canvas needed no change.

## Decision

The solid look has a setting, "Smaller stones along the edge" (off by default; `edgeStoneSize` in the artwork settings, in `createArtworkTemplate` and in the project file). The chosen stone size is the large one; the edge stone is a smaller size (default two steps down: SS10 gets SS6, SS12 SS8; SS6 has nothing smaller, so the setting is not offered).

`layoutMixedSolid` (`artwork/mixedFill.ts`):

1. **Large stones** where there is room for a cluster: the shape with a band cut off along its edge (one minimum distance between a small and a large stone, plus half a small hole) is laid out as an ordinary solid fill with the large stone (edge row, honeycomb, relaxation). A large stone with fewer than three large neighbours is left out (three passes), so no lone stones and no thin rows: those are better as small stones.
2. **Small stones**: a clean edge row along the outline (laid exactly as without large stones, and never moved), and a fill of everything else, which is the shape with a disk cut out round each large stone. A small stone in the fill is at least half a small hole inside the cut-out, so it is a whole minimum distance from every large stone.
3. A last check drops any stone closer than the material allows for its two sizes. The minimum distance for a pair is `getMinimumCenterDistance` of the two hole radii, as in the collision rules.

Thin script gets small stones only (the owner's wordmark with SS10 and SS6: 306 small stones and no large ones, about as many as a plain SS6 fill). The setting is ignored for the other looks and when the edge stone is not smaller.

Elsewhere: the artwork layer's stones carry their own size (`Occupancy` checks each pair with its own minimum), the export file and the canvas draw each stone with its own hole, the stone estimate already counts per size, and the test patch takes the size with most stones.
The setting (and "keep the exact spacing", which was missing) is saved in the project file.

## Changed 2026-12-04: two rows of small stones

The owner found the two-size result messy: one small row, then a ragged band of loose small stones between it and the large ones. Now two clean rows of small stones follow the outline (`edgeRows`, default 2) and the large stones start one minimum distance inside the second row, so the band between them is closed. On a narrow shape that would leave less than 75 % of the large stones that one row allows, one row is used, as before. A group of fewer than 10 large stones, or one that never reaches 1.2 pitches into the room the large stones have, is left to the small stones. Checked by drawing heart, star, cloud, drop, paw, butterfly and ring in all four looks. Not solved: on a narrow ring-shaped band the large stones still come in patches among small ones (the honeycomb does not follow the curve); a try with concentric rows of large stones changed nothing.

## Changed 2026-12-04 (later): fall back to small stones when it would look uneven

Measured on 20 gallery shapes plus the owner's lips icon: loose small stones in the fill, divided by the number of large stones, is 0.51 or less on compact shapes (heavy words 0.59 to 0.70) and 0.76 or more on a ring (0.84), the lips icon (0.81), a note (0.85) and a crescent (0.76). Above 0.73 (`MAX_LOOSE_SMALL_PER_LARGE`) `layoutMixedSolidDetailed` returns an ordinary solid fill with the small stone and says so in the artwork warnings. The threshold sits between 0.70 (SMOOCH in a heavy font) and 0.76, so it is tight; if a real design lands in between, move it and add the design to the measurement.

## Not done

The auto size on upload (ADR 0075) still works out the size for one stone, and the advice box analyses the stone size chosen; with two sizes the detail only has to be wider than the small stone, so the advice is on the safe side. A mix with a third size, a choice of the size per layer, and the other generators (text, grid) are not built.
