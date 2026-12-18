# Plan: a canvas that works like Cricut Design Space

Owner request (2026-12-17): objects that can be moved with the mouse and deleted; not locked to the right-hand panel; pick a
shape, adjust it, add another object and move them around; undo everywhere; layers that can be named and grouped; the
Combine functions (Weld, Unite, Subtract, Intersect, Exclude); a layout that looks like Cricut so people know where things are.

## Where we are (verified in the code, 2026-12-17)

- A design is one *working piece* (the live generator of the active tool) plus frozen *parts* (ADR 0022).
- Parts can be dragged by their stones (with snapping), renamed, turned, mirrored, duplicated, aligned and removed from a list that
  is hidden while the Select tool is active. Undo for parts is separate (`UNDO_PARTS`), the stone edits have their own history.
- The working piece cannot be dragged as a whole. A click on its stones in the Select tool converts it to editable and selects
  single stones; Delete removes stones, not the object.
- No layer panel, no groups, no box of handles to resize or rotate, no top toolbar. Tool settings fill the right panel.

## Phases (each one is shipped on its own, in this order, because they touch the same canvas code)

1. **Objects you can touch.** The working piece becomes an object like the parts. A click on any object selects it (a box with
   its size appears); drag moves it; Delete or Backspace removes it; arrow keys nudge; Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z undo and
   redo everything, settings included. Double click edits the stones inside (today's behaviour).
2. **Layers (done 2026-12-17, ADR 0088).** A Layers panel on the right (as Cricut): every object a row with name (double click to rename), eye, lock, order
   (drag), group and ungroup. Selecting a row selects the object on the canvas and the other way round.
3. **Cricut layout (first part done 2026-12-17: the bar for the picked object).** Left toolbar (New object, Shapes, Text, Upload, Grid, Stencils, Pen), a top bar for the selected object
   (Size, Rotate, Flip, Arrange, Align, Combine), settings of a tool in a drawer on the left instead of the right panel, canvas
   in the middle. Labels in the same words Cricut uses (Swedish too).
4. **Resize and rotate by handles (done 2026-12-17 for kept parts and groups).** Corner handles scale the object (stone spacing follows, minimum distance kept), a rotate
   handle turns it, W and H fields in the top bar with a lock for the proportions.
5. **Combine (first version done 2026-12-17, ADR 0089, shapes only).** Weld, Unite, Subtract, Intersect and Exclude on shape outlines (shapes, text and imported outlines), *before* they
   are filled with stones. Needs a polygon boolean routine in the engine (pure, mm, deterministic) and tests first.
6. **Live objects (first part done 2026-12-17: Text and Artwork can become shapes).** An object keeps its generator (text, shape, grid) so it can be edited again after it is placed, instead of
   being frozen. Replaces the "frozen part" limit in ADR 0022.

## Rules

- Engine code stays pure; collision rules are never switched off when objects are moved or scaled.
- Every phase: verify in the running app, tests, plan ticked, ADR updated, deployed.
- Phase 1 first, because it fixes what is blocking the owner today (cannot move or delete).

## Log

- 2026-12-17, phase 1 (first part, done): the piece being made can be dragged whole with the mouse in every tool but the Pen (in
  Select while it is still generated; double click makes the stones editable); a click on any object picks it and shows a dashed
  box with its size; Delete/Backspace removes the picked object when no single stones are picked (the piece being made is kept
  as a part and removed, so Undo brings it back); one Undo/Redo (keys and the top bar) steps through the most recent change of
  either kind. Not yet: dragging the piece being made is not an undo step, marquee over several objects, nudging objects with
  the arrow keys, Escape to drop the pick.

- 2026-12-17, phase 2 (done): a Layers panel in the right panel (also while Select is active): one row per kept part or group with a
  name (double click to rename), eye (hidden layers are left out of the canvas, snapping and export), lock and Up/Down; click picks
  the object on the canvas and the other way round; Shift or Cmd/Ctrl-click marks rows and Group makes them one layer that moves,
  locks, hides and is removed together (Ungroup splits it); the selection box covers the whole group. Layer state is saved in the
  project file (lock was not before). Not yet: drag to reorder rows, hide/group the piece being made, nested groups.
- 2026-12-17, phase 3 (first part, done): the left tool rail and the right panel already existed, so the missing piece was the bar
  for the picked object: above the canvas, with its name and size, centre (both ways), rotate a quarter turn, flip, bring
  forward / send backward, duplicate, lock, hide and delete (Undo brings it back). A group is ordered, locked, hidden and deleted
  as one; rotate, flip and centre need a single part. The piece being made gets centre and delete. Not yet: W/H and rotation
  fields (phase 4), Combine (phase 5), tool settings in a drawer on the left, the full Cricut wording pass.
- 2026-12-17, phase 4 (done for kept parts and groups): the picked object has four corner handles (drag = scale about its middle,
  drawn live, one undo step on release) and a round handle above it (turn in 15 degree steps, Alt = free). The bar above the canvas
  has W, H (each keeps the proportions) and Rotate fields that apply on Enter. Scaling moves the stone *places*, never the stone
  size, and shrinking stops where two holes would be closer than the material's minimum gap (`minScaleFactor`, floor 25 %, top 800 %).
  A group scales and turns about its common middle. Not yet: the piece still being made has no handles (its size is set in the
  tool's own settings until phase 6), edge handles and independent width/height.
- 2026-12-17, phase 5 (first version, done): engine `combine/outlineBoolean.ts` (Clipper, deterministic, rounded to 0.001 mm,
  tests first) and `combine/fillOutline.ts`; shapes (square, circle, triangle, hexagon, star, heart) are added from the Layers
  panel as parts with an outline; mark two or more shapes (Shift/Cmd-click) and Combine with Weld, Unite, Subtract, Intersect or
  Exclude; the result is a new shape filled again with stones (nothing is thinned out by hand). Resizing/turning a shape moves
  its outline and refills it. Outlines are saved in the project. Not yet: outlines from Text, Artwork and Import (needs the
  generators to hand over their outlines, phase 6), the piece being made cannot be combined, shape size is fixed at 40 mm when
  added (resize with the handles or the W/H fields).
- 2026-12-17, phase 6 (first part, done): "Text as shape" and "Artwork as shape" in the Layers panel turn what the Text and Artwork
  tools show into a shape (outline + fill) that can be moved, resized, combined and layered like the others (ADR 0089 update). The
  original tool piece stays as it is. Not yet: the shape does not stay linked to the tool (to change the text again, add it again),
  fonts made of lines have no outline, picture uploads and imported templates, the piece being made cannot be combined directly.
- 2026-12-17, phase 6 (second part, done): a shape made with "Text as shape" keeps the Text tool's settings and position; "Edit text"
  in the bar above the canvas takes it back to the Text tool in the same place (one undo step) to change the text. Dropped when
  the shape is resized or turned. Not done: Artwork shapes, a permanent link that updates the shape as the tool changes (the
  shape stays frozen once added; this is the smaller, safer step towards replacing ADR 0022's frozen parts).
- 2026-12-17, phase 3 (second part, done): the panel no longer repeats Align/Rotate/Flip/Duplicate/Move/Turn/Spread for every layer; one
  "Selected object" section shows them for the picked object only (the list of layers is the Layers panel). Still to do from the
  layout review: the Cricut wording pass, and the tool settings in a drawer on the left.
- 2026-12-17, phase 3 (wording): "Add to design" is "Add to canvas", "Turn by" is "Rotate by" in the Selected object panel, and Combine
  offers Weld but not Unite (same result here; the engine still has both). Left: the tool settings in a drawer on the left.
- 2026-12-17, phase 3 (layout, done): on a wide screen the settings of the active tool are in a drawer on the left of the canvas
  ("Tool settings", 280 px, closed for Select); the right column keeps Layers and Selected object (Inspect is unchanged). On a phone
  everything is still in the one bottom panel. Still open: collapsing the drawer by hand.
- 2026-12-17, phase 3 (rulers): the rulers along the canvas (mm, adapt to zoom) are on by default, with a Ruler button in the canvas
  toolbar and "mm" in the corner. They already existed but were off and hidden in the Manual tool. Designs that saved them off stay off.
- 2026-12-17, phase 3 (keys, collapse): with an object picked (and no stones), the arrow keys move it (0.5 mm, Shift 5, Alt 0.1; a group
  moves together, a locked one stays) and Escape lets go of it. The tool settings drawer on the left can be folded to a thin strip and opened again.
- 2026-12-17, phase 2 (drag to reorder): a row in Layers can be dragged onto another row and takes its place (a group moves as one; action
  MOVE_LAYER_TO, one Undo). The up/down buttons stay for keyboard use.
- 2026-12-18, phase 3 (drag box on objects): in Select, dragging a box on the canvas marks every kept part (or group) it wholly encloses; one
  enclosed object is simply picked, several are marked (dashed box round each, state `markedLayers`, shared with Shift-click in Layers so Group and
  Combine work on them). Dragging one marked object moves them all, arrow keys nudge them, Delete removes them, Escape lets go; each is one Undo step
  (actions MOVE_PARTS, REMOVE_PARTS, SET_MARKED_LAYERS). Stones of the piece being made are still picked by the same box as before.
- 2026-12-18, phase 3 (Undo for the piece being made): moving the piece being made (drag, arrow keys, the Move right/down fields, Align) is now an
  Undo step (action MOVE_WORKING; the parts history keeps the piece's offset beside each snapshot). Undoing "Add to canvas" also puts the next
  piece back where it stood. Handles for the piece being made are still to do.
- 2026-12-18, phase 3 (handles for the piece being made, one direction at a time, inches, small things): dragging a size or turn handle on
  the piece being made keeps it as a part (name from the tool) and resizes/turns it in one Undo step (action KEEP_WORKING; the tool carries
  on below it, as after "Add to canvas"). Combine is not offered for it: only shapes have an outline to combine, and text/grid pieces never had one.
  Side handles stretch width or height alone from the opposite side (TRANSFORM_OBJECT `scaleX`/`scaleY`/`about`; squeezing never brings
  stones closer than the material allows), and the W/H fields have a proportions lock. The rulers follow the mm/in switch. Holding an arrow
  key is one Undo step, each tap its own. The tool settings drawer stays shut or open the way it was left (`rt-drawer-collapsed`).
- 2026-12-18, phase 3/5/6 (groups of groups, edit artwork, piece as shape): grouping groups keeps the inner groups and Ungroup peels one level
  (ADR 0088 addendum). "Artwork as shape" keeps the Artwork tool's SVG or picture so "Edit artwork" takes it back to the tool (ADR 0089 addendum).
  "Piece as shape" turns the piece being made (an imported template, grid, dots) into a combinable shape (`outlineOfStones`). Old unused
  translation keys removed. Still open: a full live link between shapes and tools (dropped when a shape is resized or turned).
