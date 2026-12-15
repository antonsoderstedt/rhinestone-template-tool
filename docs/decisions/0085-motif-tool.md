# 0085. Motif tool: shapes repeated over an area

Date: 2026-12-12. Status: accepted.

## Context

The pattern library (0084) covers dots, lines, borders and fades. What people also put on jeans and tops is shapes: hearts, stars, butterflies, flowers, bows, moons (the trend and Y2K looks). Each one is a few dozen stones in the shape of the motif, repeated over the area.

## Decision

- New all-over pattern `motifs` (`allOver/motifs.ts`). Ten motifs (heart, star, sparkle, butterfly, flower, moon, bow, lightning, gem, circle) are defined as outlines in unit coordinates, each fitting a circle of radius 0.5 so it can be turned freely.
- A motif's stones are placed along its outlines, `pitch` apart (a sharp outline gets a stone at every corner, so star tips and bow corners are kept; a smooth one gets equal steps of arc length). `filled` adds the inside with the offset fill used by the shape tool. Stones closer than the cut minimum are dropped.
- Copies are laid out in a grid, offset rows or scattered (Poisson disc), with optional random tilt and size variation. Several motifs can be chosen; each copy picks one with the seeded random generator. The same seed gives the same result.
- Every stone carries `metadata.motif`, the index of its copy. `fillZone` (jeans pockets and other garment zones) keeps a copy whole or drops it whole: one stone that fails the edge or avoid test takes its copy with it, so a zone never gets half a heart.
- Motifs get no accent stones (leaving stones out would break the shapes).
- The library has 12 motif presets. Their size is a multiple of the standard spacing of the stone size, so a heart is the same size at every density and SS6/SS8/SS10 give the same look; density changes how many stones a heart has.
- `AllOverStyle` gains `motifs`, `motifLayout`, `motifSizeMm`, `motifGapMm`, `motifFill`, `motifTiltDeg` and `motifSizeJitter`; project files validate them and drop bad values.

## Consequences

- Still pure and deterministic, millimetres only, collision checks untouched; export is unchanged (every stone a `<circle>`).
- A motif smaller than 3.5 spacings is enlarged to that, so it always has stones enough to read as a shape.
- Not done: your own motifs from an uploaded outline, an animal print, seamless tiling.

## Update 2026-12-12: legibility and animal prints

Seen in the app, a motif with about 10 stones did not read as a shape. Motifs now have their own spacing (1.4, 1.7 and 2.3 holes for tight, standard and open, `MOTIF_DENSITY_FACTORS`) and are sized in those units (a heart is about 14 holes across, 20 to 30 stones). The heart is two halves with a stone at the cleft and the point; butterfly wings and flower petals were moved apart so no stones bunch up. Three more shapes (`rosette`, a leopard spot; `blob`, an uneven spot; `scale`, a snake scale) and an "Animal print" library group (leopard, cow, dalmatian, giraffe, snake, and zebra as big waves) use the same engine path.

## Update 2026-12-13: trend packs

Four more shapes (`clover`, `crown`, `cross`, `drop`) and a "Trend packs" library group of eight mixes: Grunge, Disco, Royal, Boho, Lucky clovers, Raindrops, Crosses and Night sky. A shape can have a `fillOnly` outline (used by the heart and the drop) so `filled` works when the visible edge is made of open parts.

## Update 2026-12-13: star signs, paisley and leopard rings

Sixteen more motif shapes, 33 in all:

- The twelve star signs (aries … pisces), drawn as open strokes (arcs, lines and splines) so they come out as a single row of stones like the commercial templates. They are thin, so a "filled" look adds no stones to them.
- `paisley` (teardrop with a curled tail and an inner outline), `ringdot` (a ring with a dot), `sunburst` (eight rays) and `leopard` (an uneven ring with a second ring inside), for bandana and leopard prints.
- `MOTIF_SIZE_SCALE` makes the small ones (ring, sunburst) a fraction of the motif size, so a bandana mix has big paisleys and small fillers.
- A new library group "Zodiac and bandana": Zodiac signs, Zodiac and stars, Bandana paisley, Paisley rows, Leopard rings.
- The Text tool has a "Star signs" row that puts a sign's name in the text box, so it can be tried in every font of the style gallery.

Shapes only: the engine algorithm is unchanged (still pure, deterministic, minimum centre distance enforced).

## Update 2026-12-13: thick star signs and the complete bandana

- The star signs are marked as strokes. In `outline` they are one row of stones (the script look of the d.bleu tights); in `filled` every stroke becomes two rows half a spacing to each side of the line (the block look of the Etsy templates), with mitred corners. The `Zodiac signs` preset uses `filled`. Cancer, Taurus, Capricorn, Libra, Pisces and Aquarius were redrawn after the references.
- A new motif layout, `bandana`, makes one whole bandana in the biggest square of the area instead of repeating shapes: a frame of three dotted rows, a band of paisleys and small rings turning round the edge with a sunburst in each corner, an inner frame, and in the field a medallion with four big paisleys turning round it and rings between. Preset `Complete bandana`. The shapes chosen are ignored by this layout.

## Update 2026-12-14: the bandana gets drops and flowers

Between the paisleys of the band the `bandana` layout now alternates a small flower, a ring with a dot and a drop turned along the band, and the field has a small flower on each of the four lines between the big paisleys. Not done: the stepped corners of the inner frame and the double row of paisleys of the Etsy field.

## Update 2026-12-14: a star sign with its name

When the text is exactly the name of a star sign (outline text) a checkbox, "Put the sign's symbol above the name", puts the sign's symbol, drawn as two rows of stones, centred above the text (`addZodiacSymbolAbove`): the symbol is 45 % of the text width (14 to 40 stone spacings), three spacings above the text, which moves down to make room. Saved in the project as `signSymbolAbove`. Not done for the rhinestone-font and letter-stencil text modes.

## Update 2026-12-14: stepped corners on the bandana

The inner frame of the complete bandana now has a step in each corner (`steppedSquareRows`, step = max(2 rows, 0.3 band)): the line turns in one step and back to the edge, so the corner cell is bigger and the frame looks stair-stepped as on the printed bandanas. The corner sunbursts sit in the bigger cell and the band paisleys start after it (so each is a little smaller, span / 3.9, to keep three to a side). Not done: the second, denser paisley row of the printed field.

## Update 2026-12-14: the all-over bandana paisley (first reference: the SS6 38 cm template)

"Bandana paisley field" no longer scatters a few paisleys. It follows a printed all-over template: a new motif `paisleyrich` (a thin outer line, the body two rows thick, a thick teardrop inside) and the layout `paisleyfield`, which repeats one tile (`PAISLEY_TILE`, positions measured off the printed template: five paisleys turned every way and nine rings of different sizes) over the area, cut by its edges. The tile is `sizeMm` wide (preset: 60 stone spacings, the printed one is about 190 mm at SS6). The preset uses `motifFill: 'filled'`, which draws strokes two rows thick. New `Part.single`: a closed outline that stays one row and is never filled inside (the rings and the outer line). Not done: the tile does not wrap, so a cut paisley at one edge is not completed by the opposite edge (the shapes are cut, as on the print, but two sheets side by side are not a seamless repeat).

Follow-up the same day: the first tile had shapes lying on top of each other (a paisley over the next, a ring over a tail). The tile was tuned with a script that measures the distance between the stones of different shapes (with the neighbouring tiles) at two spacings and moves rings away and moves or shrinks paisleys until every pair is at least 2.4 spacings apart; a test keeps it at 2 or more.

Whole shapes. The layout `paisleywhole` (preset "Bandana paisley, whole shapes") is the same field as `paisleyfield`, except that a shape the area's edge would cut is left out altogether, so every paisley and ring is complete and nothing is moved. The tile is never bigger than the area, so there is always room for some shapes; the sheet gets airier near the edges instead of ending in half shapes. The old preset (cut at the edge, as on the print) stays.

Seamless repeat. The layout `paisleyseamless` (preset "Bandana paisley, seamless repeat") fits a whole number of tiles in each direction (the tile is rounded to the nearest whole count and stretched a little, up to about a third at most for a small area; the shapes keep their proportions). What leaves the right edge therefore comes in at the left one, and the same for top and bottom, so two sheets side by side or one above the other have no seam; a sheet twice as wide is exactly the same sheet twice (tested). A shape cut by the edge is completed by the sheet next to it. Not done: the double paisley row.
