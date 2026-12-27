# 0188. Keep manual drawing controls with the visible Studio 3 artwork

## Context

The Studio 3 brush could produce a gesture but omitted several Studio 2 drawing tools. An offline user needs to make and revise a seam on the actual garment, including protected rivets, without a prompt or a running model.

## Decision

Keep the existing stroke and dot layer formats and add validated, optional drawing metadata. Store only bounded points, protected disks, shape and physical options. Express guides relative to the layer centre, inverse-transform dragged handles through rotation and reflection, and preserve the original trace when the user accepts a fitted shape. Plain open strokes remain compatible with lettering. A displaced mirror line moves with the artwork. Standard pairs follow the garment centre.

Preview and acceptance use one geometry function. The drawing workspace keeps pending seam handles separate from the project until confirmation. Discard a cancelled pointer gesture and reject updates to a changed, hidden or locked source. A dot batch may append to the exact active unmodified layer only. An erase keeps gaps in drawing coordinates. The user can restore them later. Group translation uses the same project transformation while dragging and on release.

## Verification

Run the Studio 3 drawing geometry and layer tests. Check three-point placement, handle dragging, guard painting, a row count change, individual stone accumulation and a narrow viewport in a browser. Review physical clearances on a real garment and test cut before production.

## Canvas guides

Keep the grid, rulers and magnetic alignment independently switchable for the life of the tab. The grid starts hidden so the garment is visible. It shares the rulers' origin and zoom scale, with five cells per labelled interval. Display switches leave the design, history and exports unchanged. The keyboard button opens the shortcut list. With the canvas focused, G, L, M and ? control these aids. Holding Alt while dragging temporarily suspends alignment.

Cache projected hole and vinyl bounds once per move. Use the visible, unlocked group on the current side as the moving box. A linked reflection follows the pointer while the primary layer receives the opposite horizontal displacement. Prefer a nearby garment placement centre, then align each axis to the nearest matching centre, edge or equal gap between neighbours. Convert the on-screen tolerance into millimetres before comparison. These are placement aids. Collision and export checks still evaluate the resulting project.

Run `tests/studio3CanvasGuides.test.ts`. In the browser, verify the grid and ruler toggles, guide visibility during Alt press and release, side changes and access to the keyboard dialog on a narrow screen.
