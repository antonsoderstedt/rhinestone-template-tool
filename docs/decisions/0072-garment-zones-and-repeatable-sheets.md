# ADR 0072: Garment zones and repeatable sheets

**Status:** proposed (plan; nothing built yet) · **Date:** 2026-11-28

## Why

Rhinestone Studio can cover a rectangle ("Cover an area", with common sizes such as back pocket 130 x 140) and show a design on a tee, a hoodie
or a tote. It cannot show a design on jeans or joggers, the zones are plain rectangles (a back pocket is a pentagon, a jeans leg tapers), and it
has nothing for covering a large area with sheets the way the owner works.

## How the owner works

Cut a sheet in Magic Flock on a Cricut Maker (12 x 12 in mat) -> brush stones into the holes -> lift them with hotfix transfer tape -> press the
sheet on the garment. **The flock template is reusable**: it is cut once and every press is a new load of stones. To cover a whole pair of
jeans, the same sheet is pressed again and again, one at a time, edge to edge. Source notes (web search 2026-11-28): a design larger than the
press is pressed one section at a time; the tape is cut a little larger than the design; thick seams need a press pillow; plastic buttons
melt. **No source describes how to make the joins between sheets invisible**, so that part is ours and untried.

## Decisions

1. **A sheet is a first-class thing**: a square design about 290 x 290 mm (default; the usable cutting area of a 12 x 12 mat is a little under 12 in,
   to be checked on the owner's machine; settable per design), cut once and pressed many times.
2. **Repeatable by construction.** Stones keep half the minimum distance from the sheet's edge, so any sheet next to any other (rotated,
   mirrored, in any order) has the right distance across the join. Grid, offset rows and diagonal are made to **repeat exactly**: the pitch is
   adjusted a little so a whole number of stones fits the sheet (and an even number of rows for offset rows). Scatter needs only the margin.
   A **seam check** tells the person the shortest distance across a join and shows a 3 x 3 preview of the sheet repeated.
3. **Sheets to choose from**: a set of ready sheets (dense, medium, sparse x grid, offset rows, diagonal, scatter) and the person's own, each with
   its spacing and stone size. The engine already has the patterns and a margin option (`allOver`: grid, hex, diagonal, scatter, fade).
4. **A fade (dense to sparse) is not repeatable**: it is one-off, for a zone of its own (a pocket, the side of a joggers pocket, a corner). The studio
   says so and does not offer it as a repeating sheet.
5. **Garments with real parts and shapes** (jeans: back pocket, front pocket, side, waistband; joggers; then the tee, hoodie and tote that exist):
   each zone is a shape in mm per garment size (standard measures first, own measures as an option), with "avoid" areas (seams, buttons,
   zipper, pocket edges) where no stone is placed. The garment view shows the sheets laid out on the garment, numbered in pressing order.
6. **Counts**: stones per sheet, sheets per zone and per garment size run, and packs (gross = 144) with a spare margin.
7. **Own garment photo** (the owner uploads one and marks a zone) instead of bundled product photos: photos and templates from sellers must
   not be bundled (licence rule, as for the papercraft templates).

## Order of work (engine first, tests before UI, each its own PR)

1. Zone shapes and garments in the engine (pure, mm), with standard measures; fill a shape with the existing patterns, honouring the avoid areas.
2. Repeatable sheets (exact repeat, margin, seam check) and the ready set.
3. The garment view: shapes, laid-out sheets, order, counts.
4. Own photo, mirroring left/right, per-sheet cutting file with registration marks.

## Not known

- Whether a pressed join looks invisible on real denim (a hand-laid edge is rarely exact to the millimetre; the margin rule is meant to
  forgive about a millimetre or two, which is a guess until it is tried).
- The real usable cutting area of the owner's 12 x 12 mat and the exact width of the owner's tape.
- Whether to repeat one sheet looks too regular for scatter; turning and mirroring the sheet is the planned remedy.
