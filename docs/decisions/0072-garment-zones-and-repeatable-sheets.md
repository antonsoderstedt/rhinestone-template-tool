# ADR 0072: Garment zones and repeatable sheets

**Status:** accepted; steps 1 to 4 built (2026-11-28/30) · **Date:** 2026-11-28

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

## Step 1 built: zones and filling (engine only, no UI yet)

`src/lib/rhinestone-engine/garment/` (pure, mm, deterministic; tests in `tests/garmentZones.test.ts`):

- **Garments** `jeans` (back pocket, front pocket, side of the leg, front of the leg, waistband) and `joggers` (pocket cascade, side of the leg,
  front of the leg), each zone a polygon with its corner at (0, 0), for sizes XS to XXL. The waistband carries avoid areas (five belt loops, the
  button). **The measures are approximate standard ones, a starting point** (a medium back pocket is 130 x 140 mm, the same numbers as the
  existing "common sizes"); `shapeWithOwnMeasures` stretches a zone to measures the person took, `mirrorShape` flips it for the other side.
- **`fillZone(shape, options)`** makes the pattern over the box round the zone with the existing `createAllOverTemplate` (grid, offset rows,
  diagonal, scatter, fade) and keeps a stone only if it is inside the shape, at least the edge clearance from its edge (the stitching of a
  pocket; default per zone) and outside and at least 2 mm from every avoid area. A hole never reaches an edge, whatever clearance is asked
  for. The fade can start from any of the four sides. It reports the stones, the area, the stones per cm2 and how many were left out.
- Mirroring a zone **refills** the mirrored shape, so a lattice meets the other side a little differently (the counts differ by a percent or
  two). Mirroring the finished design (flipping its stones) is the better way and belongs to step 4.
- Checked by making the tests fail on purpose: leaving out the avoid check, and leaving out the inside check, each fail a test.
- Not done: the fade follows the four sides only, not a diagonal or the line of a seam; the shapes are simplified polygons, not traced from
  a real garment; nothing of this is in the studio yet (step 3).

## Step 2 built: repeatable sheets (engine only, no UI yet)

`src/lib/rhinestone-engine/sheet/repeatableSheet.ts` (tests in `tests/repeatableSheet.test.ts`):

- **`createRepeatableSheet`**: grid, offset rows, diagonal or scatter over a sheet (default 290 x 290 mm, any size up to 620 mm a side), in SS6 to SS16 and any
  density. A fade is refused (it does not repeat). Stones keep `max(half a pitch, hole radius + the least bridge of material)` from every edge, so the
  material round a hole is whole and a copy of the sheet beside it meets it at a legal distance. A lattice is **stretched a little** (never squeezed) to fit
  a whole number of stones; scatter is Poisson-disc over the sheet less its margin.
- **`checkSheetSeam`** (the sheet joined to copies of itself, right, below and the corner) and **`seamAcrossJoin`** (any two sheets, in either order):
  the shortest distance across a join, and how wide the gap is compared with the pitch. **`repeatSheet`** presses a sheet columns x rows (the 3 x 3
  preview and counts). **`READY_SHEETS`**: the four patterns in dense, medium and sparse.
- **How seamless is it? Measured** (SS10, medium, 290 mm; the nearest stone across a join as a multiple of the pitch): **grid 1.06** (practically
  invisible), **offset rows 1.5, diagonal 1.5, scatter 1.8** (a slightly lighter line at each join; every stone is still at a legal distance). A
  perfect hex or diagonal lattice across a join is not possible with a margin of material round the holes (the stones would sit about a quarter
  pitch from the edge, closer than the hole's radius). **Use the grid where the join must not be seen.** Whether even the lighter line shows on real
  denim is not known.
- Not done: turning or mirroring a sheet in a layout (the check works for any two sheets already, as an arrangement of points), sheets of the person's own
  stones, the garment view (step 3).

## Step 3 built: the garment view (`/garment`, "Cover a garment")

- **Engine** (`garment/sheetLayout.ts`, `tests/sheetLayout.test.ts`): `layoutSheetsOnZone` tiles one sheet over the box round a zone, edge to edge, and keeps for every
  press the stones that are inside the shape, clear of its edge and of the avoid areas (the same rule as `fillZone`, now shared as `classifyZonePoint`). Presses are
  numbered row by row, back and forth, so the next one is always beside the last; a sheet with nothing on the zone is skipped. `offsetXMm`/`offsetYMm` slide the grid so
  the person can choose where the joins fall. `countGarment` adds up the parts with how many of each a garment has (a pair of jeans: 2 back pockets, 2 front pockets,
  2 side strips, 2 front legs, 1 waistband), `countSizeRun` a run of sizes, `packsFor` turns stones into whole packs of 144 with a 10 % spare.
- **Page**: choose garment, size, part (own width and height replace the standard measures), the sheet (pattern, spacing, stone size, size, scatter variation); the zone is
  drawn with the stones, the red avoid areas and the dashed sheets with their numbers; counts per part, for the whole garment and for a run; the seam check in words
  (a grid: "hard to see"; the other patterns: "a slightly lighter line may show"). The page says plainly that how the joins look on real fabric is not tried.
- A sheet is **not rotated or mirrored** in a layout yet, and the stones are not shown mirrored for the other leg (step 4). No cutting file yet: the sheet is only counted and shown.
  The tiling starts at the zone's upper left corner; it does not search for the arrangement with the fewest presses (the sliders do that by hand).

## Step 4 built: cutting file, mirror, own photo

- **Cutting file** (`sheet/sheetCuttingFile.ts`): one SVG per SHEET (it is cut once and pressed many times), through the normal export: holes as circles, width and height in
  mm, no `<use>`, no nested svg, no opacity. A **cut line round the sheet** (a `rect` cut shape) makes the flock exactly the sheet's size, so its edge is the reference
  for laying a press against the garment's chalk line or the press before. Marked `uncalibrated-override` (and `-uncalibrated` in the file name) when there is no approved calibration.
- **Registration marks were NOT built as marks.** Small marks need room; the margin round the holes (`max(pitch/2, hole/2 + least bridge)`, about 2 to 3 mm for dense SS10) has to
  stay material, and outside the sheet there is no room on a 12 x 12 mat for a 290 mm sheet. The cut line is the reference instead. If the owner wants marks, the sheet can be made
  a little smaller (say 280) to leave room; to be decided after trying a real press.
- **Mirror**: `mirrorLayout` flips a finished layout across the zone (stones, presses, columns; the numbering is kept so the work goes the same way on both sides) and `mirrorSheet`
  gives the sheet turned over (turn the cut flock over, or cut the mirrored file). The counts are the same by construction. A grid is its own mirror image; a scatter is not.
- **Own photo** (`/garment`, "On your own photo"): a photo chosen in the browser (an object URL, never uploaded or saved) with the part drawn over it: position, width and
  turn by sliders. Nothing from the photo is exported. This avoids bundling seller photos (the licence rule).
- Still not done: the part is placed by sliders, not by clicking the garment's corners (no perspective); a garment is only the two kinds above; the 3 x 3 preview apart from the zone view;
  whether any of it looks right pressed on real denim (needs the owner).
