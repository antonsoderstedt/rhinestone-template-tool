# 0089 – Combine (Unite, Subtract, Intersect, Exclude) works on outlines before the stones are filled

Status: accepted (2026-12-17). Phase 5 of `docs/PLAN_CRICUT_CANVAS.md`.

## Decision

- An **outline** is a list of closed rings in mm (even-odd rule: a ring inside a ring is a hole). `combineOutlines` in
  `src/lib/rhinestone-engine/combine/outlineBoolean.ts` combines outlines with the Clipper library (already used for offsets),
  at 0.001 mm resolution, and returns the rings rounded and in a fixed order, so the result is deterministic.
- Operations, with shapes taken bottom layer first:
  - **weld / unite**: everything together as one outline. Same outline for both; Cricut's Weld is Unite for our purposes, there is
    no attach/flatten difference to model. The editor offers both names so people find the one they know.
  - **subtract**: the first shape minus all the others.
  - **intersect**: only where all the shapes overlap. If nothing is left the editor changes nothing.
  - **exclude**: the overlaps are cut out, the rest kept (XOR).
- Stones are **never combined**. The combined outline is filled again with `fillOutline` (the same fill as the Artwork tool,
  hexagonal packing, edge inset of half a hole), so the collision floor and the material's minimum gap hold by construction and
  nothing is thinned out by hand.
- A `DesignPart` may carry its `outline` and `fill` (stone size, spacing). Only parts with an outline can be combined. Shapes
  (square, circle, triangle, hexagon, star, heart) are the first source of outlines (`ADD_SHAPE`); the result of a Combine is a
  shape too, so it can be combined again. Resizing or turning a shape moves its *outline* and fills it again, so the stone spacing is
  kept (parts without an outline still spread their stones, ADR 0088 / phase 4).
- Outlines are saved with the part in the project file (`outline`, `fill`, both optional).

## Update (phase 6, first part)

Text and Artwork get their outlines without becoming live objects: `createOutlineTextOutlinesAsync` returns the closed letter outlines
where the text sits (same layout, size and curve as the Text tool; fonts made of lines, like the built-in stroke font, have none)
and `outlineOfShapes` unites the placed shapes of the Artwork tool. The Layers panel has "Text as shape" and "Artwork as shape",
which add that outline as a part (`ADD_OUTLINE`) filled with the tool's stone size and spacing. The tool's own piece stays as it
is, so it can be cleared or kept. The fill of the part is the standard outline fill, not the text tool's glyph layout, so the stone
pattern of a letter can differ from the Text tool's.

Re-editing: a shape made from the Text tool keeps `source` (the tool's settings and where its top-left was in the tool's own
coordinates). "Edit text" (`EDIT_PART_SOURCE`) removes the shape (one undo step), loads the settings into the Text tool and sets the
working offset so the live text lands where the shape was. This is deliberately not a full "live object": the shape is still frozen
once added, the link is dropped when it is resized or turned, and Artwork is not covered (its file would double the project size).

## Not decided here

Imported SVG templates and picture uploads; keeping a tool's own layout for combined text; Weld-with-a-bridge for letters; combining the piece still being made; per-ring (compound path) editing.
