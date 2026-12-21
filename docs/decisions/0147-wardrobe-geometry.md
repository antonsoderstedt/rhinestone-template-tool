# 0147 · Share garment measurements across design, preview and production

## Decision

Keep model IDs, garment families and size groups in `src/lib/rhinestone-engine/garment/wardrobeModels.ts`. Both the offline editor and the project validator use this catalogue. The validator accepts the new bottom and accessory families only with their matching model IDs. Existing projects retain the original front, back, garment and zone conventions.

The wardrobe supplies one set of flat outlines in millimetres. Each face can use a placement, free positioning, or an all-over distribution. Free positioning translates the origin and offsets every existing layer by the inverse amount so its position on the fabric stays the same. Insertion checks for usable fabric before placing a motif. A user can still move it anywhere. All-over takes the same outlines and excludes openings such as the space between trouser legs. Production and the fitting room check the complete calibrated hole against these outlines. Check the seams, hardware and actual fit on the garment before cutting.

An optional measurement describes the highlighted design area from edge to edge, excluding the handles on a tote. Width and height are stored per model and size, shared by both faces. Measured dimensions adjust the artwork and guides while the user's designs keep their physical dimensions. Changing an all-over design after measuring requires explicitly applying a new distribution. Uploaded photos retain the existing manual calibration workflow.

Keep the original locally stored photographs and meshes. Additional cuts use layered textile illustrations, with tessellated front and back meshes generated from their patterns. Fabric beyond the intended stone field can appear in the model, for example a bag handle, zipper or visor. The 3D view is a qualitative preview subject to the limitations in [0144](0144-garment-preview.md). No remote assets or model downloads are required.

## Verification

Run the wardrobe, fitting, studio vault and worker sync tests. Exercise keyboard navigation, audience and category filters, a child size, a measured tote, All-over, side changes, undo, local save, import and the production summary. Compare a saved project's measurements and stone positions after import. Preview both sides in 3D before returning to the canvas.
