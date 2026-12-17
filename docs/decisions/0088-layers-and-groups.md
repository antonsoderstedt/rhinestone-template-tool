# 0088 – Layers, hiding and groups of parts

Status: accepted (2026-12-17). Builds on 0022 (design parts) and `docs/PLAN_CRICUT_CANVAS.md`, phase 2.

## Decision

- A `DesignPart` may be `hidden` (kept and listed, but not drawn, snapped to, exported or counted: `partsStones` leaves it out, so
  every consumer follows), and may carry a `groupId` and `groupName`.
- Parts with one `groupId` are one layer: moving one member moves the others by the same distance, lock and hide go for all,
  Remove takes the whole group (and does nothing while a member is locked). Members are kept next to each other in the array;
  `MOVE_LAYER` swaps a layer (part or group) with its neighbour. Array order is the order of the list (last = top).
- All of it goes through the parts history, so the one Undo/Redo covers it. Renaming is not an undo step.
- Saved in the project file as optional `locked`, `hidden`, `groupId`, `groupName` on each part (locked was not saved before).
- The piece being made (the "working piece") is listed as "Current piece", can be picked but not yet hidden or grouped; that
  arrives with phase 6 (live objects).

## Not decided here

Dragging rows to reorder (Up/Down buttons for now), nested groups, hiding the working piece.
