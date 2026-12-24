# 0153 · One placement for vinyl and stones

## Decision

Keep each source editable in its own studio. A saved combination references an HTV project and placement and a verified Rhinestone handoff. Store the garment, side, zone, measurements, vinyl width, assembly offset and relative placement in millimetres. Show the assembly as worn. Account for the outside radius of the outermost stones when setting the gap. Mirror only vinyl cut geometry.

Read the source revisions again before export. Reject stale handoffs, excluded or empty art, collisions and assemblies which cannot fit. A width change in the layout scales the vinyl independently of the source revision. Keep the checked stone sheets at their original scale. Write colour-separated vinyl cuts, verified stone SVGs, placement instructions, a scale drawing and machine-readable positions together. Distinguish the target face from the side where a stone pattern was designed.

Include measured garment plans and layout references in local recents and in workspace backup version 3. Read versions 1 and 2 as well. A portable plan omits the private fitting photo. A restored layout still needs the corresponding source work and a valid local handoff before production. Recheck or reselect sources after a transfer. Do not copy the handoff cache to other devices or equate a backup with a machine approval.

## Verification

Exercise jointProject, workspaceBackup, planTransfer, materials and studio2-fields. Reopen a saved assembly and measure the position of a 180 mm mirrored name and a bow 8 mm away using the exported files. Verify a hidden outline, rotation, source edits, independent resizing, small vector coordinates, instructions in both languages, backup and restore.
