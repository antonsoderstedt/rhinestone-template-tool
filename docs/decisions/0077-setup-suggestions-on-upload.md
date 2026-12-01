# ADR 0077: The tool picks the setup for an uploaded artwork

**Status:** accepted and built (2026-12-01) · **Date:** 2026-12-01 · Plan item 1.2 in `docs/PLAN_10_OF_10.md`

## Why

ADR 0075 made the tool choose a size on upload. The look (outline, rows, solid) and, since ADR 0076, the use of two stone sizes were still left to the user, who had to hunt among settings to get a good first result.

## Decision

On upload the tool chooses the size (ADR 0075) **and** the setup, from measurements (`artwork/recommend.ts`, `recommendSetup`), made on the artwork at the size it will be made:

- **Two sizes** (solid look, smaller edge stone two steps down: SS10 gets SS6) when the artwork is deep enough for a cluster of large stones inside the small row: its deepest point is at least the depth of the first large row plus 1.5 pitches (about 11 mm for SS10 with SS6, that is shapes with parts about 22 mm wide). Measured: the heart (34 mm deep), the lips (16) and the two-colour badge (16.7) qualify; the script wordmark (6–9), thin letters (5), nested rings (6.5) and the arc badge (10) do not.
- **Outline** only when nearly all of the artwork (more than half) is thinner than the smallest stone, so there is no smaller stone to turn to. Measured on the wordmark made 40 mm wide with SS6.
- Otherwise an ordinary **solid** fill with the chosen stone.

The Look control now has four choices (Outline, Rows, Solid, Two sizes), each with a picture made by the same generator, and the one the tool chose is marked "Recommended". Two sizes is the solid look with an edge stone: it is kept in the state as the look plus `edgeStoneSize` (`setupFromState`, `setupUpdates` in `artworkCore.ts`), so saved projects are unchanged. The choice is applied on upload and is one click to change. The pictures do not depend on what the tool is set to at the moment (a plain look is always one size, "two sizes" always the default edge stone).

`defaultEdgeStoneSize` (two steps down, as far down as there is; null for SS6) is shared by the control, the pictures and the recommendation.

## Not done

Ranking by the empty-place measure of ADR 0073 (it did not tell fills apart on real artwork), and picking the density from the artwork. Pictures are made for SVG artwork only, not for pictures (as before).
