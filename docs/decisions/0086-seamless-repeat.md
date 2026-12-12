# 0086. Seamless repeat for lattice patterns

Date: 2026-12-13. Status: accepted.

## Context

A magnetic template or mat is a sheet; a garment or a big print is covered with several. With a pattern made for one sheet, the stones at the edge of one sheet and the next do not line up, so the seam shows.

## Decision

- `AllOverStyle.seamless` (lattice patterns only: grid, offset rows, diamond dots, diagonal; `allOver/seamless.ts`). The sheet becomes a whole number of repeats wide and tall, no bigger than the area asked for, and carries no margin of its own.
- Grid: a stone in the middle of every cell, so half a spacing to each edge.
- Offset patterns ("brick"): even rows sit a quarter spacing from the left edge and odd rows three quarters, so the stone that would sit on the seam belongs to one sheet only; the number of rows is even so rows alternate across a top/bottom seam. This leaves a quarter spacing to one edge, so a spacing of at least two stone widths is needed (otherwise the stone would not stay inside the sheet). Under that the option is unavailable, not silently wrong.
- Accent stones are not applied (they would differ from sheet to sheet). Scatter, fades, lines, borders, rings and motifs have no repeat and ignore the flag; so does a garment zone.
- The Grid tool shows the checkbox for a rectangle area, the sheet size it gives, and a button that sets the area to that size.

## Consequences

- Tests lay 3 x 3 copies of the sheet and check that every stone of the middle copy, seam stones included, has its nearest neighbour exactly one spacing away, in SS6, SS8 and SS10.
- The sheet size is rounded to a millionth of a millimetre and fitting twice gives the same sheet.
- Not done: seamless motifs, seamless lines at an angle.
