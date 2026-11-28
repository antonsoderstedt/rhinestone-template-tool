# ADR 0071: Packaging templates (boxes, trays, tubes)

**Status:** accepted · **Date:** 2026-11-28 · follows ADR 0058 (own models from parts)

## Why

"Build your own model" had five ready templates (a box with a lid, a pencil cup, a house, a tower, a tiered cake). The owner wants templates
for packaging: boxes and trays in many shapes, whose size follows a few numbers.

## Decision

Eight new parametric templates in the group `packaging` (`ParametricTemplate.group`; a template without a group is a shape), built from the
parts that already exist, so nothing in the unfolding changed:

| Template | Made of |
|---|---|
| Round box with a lid | cylinder + larger cylinder as lid; 3 sides is a triangle box, 6 a hexagon box |
| Tray or open box | one box open at the top (low is a tray, tall is a gift bag) |
| Sliding box | a tray, and a sleeve open at both ends standing next to it, larger by the "room" value all round |
| Bucket or tapering box | a frustum turned upside down so the wide end is the opening; 4 sides is a popcorn box |
| Box with a sloped lid | box + frustum lid |
| Round box with a pointed lid | cylinder + cone lid |
| Tube with two caps | tube open at both ends + two caps, one on the tube, one next to it |
| Cone | a cone open at the base |

A lid is a separate shell 4 mm larger than the box and starts where the box ends, as in the existing box with a lid. The studio lists the
shapes and the packaging under separate headings. Swedish texts are in `sv.json`.

## What this is not

These are **boxes unfolded by the same engine as every model**: each fold is a glued edge with a tab, and lids and sleeves are separate
shells. They are not die-cut packaging patterns with tuck flaps, locking bottoms or dust flaps (a pillow box, a gable box, a tuck-end box).
Those need folds that overlap, which the model-to-pattern engine does not make. They would be a separate "dieline" generator that draws
the flat pattern directly. Not built.

## Tests

`tests/papercraftBuilder.test.ts` ("packaging"): the eight ids, a lid is wider than what it covers and starts where the box ends, a sleeve is
larger than its tray and stands beside it, a bucket is wider at the top and has no lid on the opening, and every template unfolds from its
defaults to parts that fit an A4 page. In the running studio each template was clicked and unfolded (parts, faces and edges to glue
checked) and the bucket was looked at in the 3D view.

Not tried: cutting or folding any of them on paper (needs the owner), and whether the 4 mm lid and the 3 mm sleeve room fit for real
cardstock.
