# ADR 0083: Papercraft model editor (Edit view)

**Status:** accepted and built, first version (2026-12-03) · Papercraft; the owner asked for it on 2026-12-03 after pausing it on 2026-11-28

## Decision

Papercraft gets an **Edit** view next to 3D model, Pattern, Pages and Build. It shows any model (built in, imported, made from parts or from shapes) as a solid with a dot on every corner, and changes the shape by hand, like Pepakura Designer:

- **Select**: click a corner (Shift adds more) or a face (its corners are selected).
- **Move**: drag a coloured arrow (x red, y green, z blue) at the middle of the selection, in whole millimetres, or type a step and press X−, X+, Y−, Y+, Z−, Z+.
- **Split edge**: select the two corners of an edge; a new corner appears in the middle of the edge in every face along it, so the model stays closed. Move it to make a ridge.
- **Join corners**: the two corners of an edge become one, in the middle; the faces that had both lose one corner. This takes detail away.
- **Pull out face**: the selected face is replaced by walls and a new top, `distance` millimetres along its normal (negative pushes in), the top at `scale` percent of the face. The corners of the new top are selected, so the next drag moves the whole top.
- **Symmetric**: a move is mirrored left to right across the middle of the model; a corner on the middle plane only slides along it.
- **Undo and redo** (buttons, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z), 50 steps.

### Where it lives

- Engine: `src/lib/papercraft-engine/mesh/edit.ts`. Pure functions on `RawMesh`, every one returning a new mesh: `meshOfSolid`, `moveVertices`, `moveVerticesSymmetric`, `mirrorPartners`, `splitEdge`, `collapseEdge`, `extrudeFace` (on top of `extrudeFaces`), and the helpers `verticesNear`, `faceNear`. Tests in `tests/papercraftModelEdit.test.ts` (closed after every edit, volumes, mirror, the pattern still unfolds).
- State: two actions, `EDIT_MESH` (the new mesh replaces what the model was made from; the size follows the mesh so an edit never rescales it) and `RESTORE_SOURCE` (undo and redo put back the source and the size as they were). The history lives in `useModelEdit`, not in the saved design.
- App: `EditView3D.tsx` (the 3D view, handles), `EditBar.tsx` (the toolbar), `useModelEdit.ts` (selection, history, each edit).

### Choices worth knowing

- **An edit turns the model into a plain mesh.** A built-in model or a recipe (parts, shapes, a template) cannot describe an edit any more, so the recipe is dropped; the model is saved, shared and synced as a mesh like an imported one. Undo brings the recipe back.
- **The selection is kept as places, not numbers.** The studio builds the solid again after every edit, and that merges flat faces and drops corners that no face uses, so corner numbers change. The selection holds the places of the corners (and of the middle of the face) and finds them again after each rebuild (`verticesNear`, `faceNear`). A corner that is gone is dropped from the selection.
- **At most 1,500 corners** are shown for editing (every corner is a clickable dot); a heavier model asks to be simplified first.
- Edges are not drawn as things to click. A click on a face asks which edge of that face the click was at (`nearestEdge`, within a little more than a corner dot's size): at an edge it selects the edge's two corners, further in it selects the face. An edge can still be chosen by its two corners.

## Added after the first version (all 2026-12-03)

- Scale a selection (`scaleVertices`): a percent about the selection's middle, two or more corners; in symmetric mode the mirror partners are scaled too and the plane is kept.
- Turn a selection (`rotateVertices`): degrees about X, Y or Z through the selection's middle; not in symmetric mode (a turn would break the symmetry).
- Delete a face (`deleteFace`) or the selected corners (`deleteVertices`, with every face that uses them): the model gets an opening. The last face cannot be deleted.
- Add a face (`addFace`): three or more selected corners, put in order around their middle and turned the opposite way to the edges the neighbouring faces already have, so an opening can be closed. A face that already exists, corners on a line and fewer than three corners are refused.
- Mirror a half model into a whole one (`mirrorHalf`): across the flat side with the most corners on one plane; corners on the plane are shared and set exactly on it.
- Pick an edge with a click (`nearestEdge`): a click at the edge of a face selects its two corners, further in it selects the face.
- Box select (`screenPointsInRect`): a switch in the toolbar; a drag draws a rectangle and selects every corner whose place on the screen is inside it, also those at the back; Shift adds; the view does not turn while it is on.
- Raise a peak on a face (`peakFace`): the face is split into triangles around a new corner in its middle, pulled out along the normal by the Pull out number (negative: a dent). This is how a face is subdivided without the studio merging it flat again: the new corner must leave the plane. The new corner is selected and can be moved at once.
- Free drag in a plane (`viewPlane`, `planeMove` in `partsDrag.ts`): a white square at the middle of the selection moves it on the plane that faces the camera, in whole millimetres.

## Not built

Subdividing a face into smaller faces that stay flat (the studio merges flat faces again, so only a split that moves a corner out of the plane lasts; `peakFace` is that case). A plain grid subdivision of a flat face is not built.

## Not verified

Checked in the app (select, pull out, split and move, undo, the pattern follows) and by an end-to-end test. Not tried with a long edit session on a heavy model, on a phone, or cutting an edited model on the machine.
