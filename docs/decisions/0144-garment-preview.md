# 0144 · Photo and moving garment previews

Local test branch, 2026-12-21

## Decision

Offer Foto & 3D on the current canvas. The editor snapshots the visible stone centres, size profiles and mapped colours. The fitting room owns the view, temporary positions, selected garment, lighting and motion state. Changing these settings, saving a PNG or closing the dialog cannot edit project layers, calibrations or cut plans. Only the existing production workflow emits cutting SVG files.

A photographed garment uses the same measured origin as the editor. The Canvas 2D preview estimates light and local slopes from the source image, adds shadows and renders individual crown facets. An alpha mask identifies empty regions on transparent images. For an opaque user photo the outer image edges are the only automatic mask. If a measured polygon is present we check its seam allowance independently. Substituting another garment centres the design without resizing stones. When a project has artwork on only one face, selecting the empty reverse previews the design there temporarily.

The browser loads the Three.js renderer on the first 3D request. The local wardrobe includes two parametric denim cuts and scaled variants of the two supplied T-shirt and hoodie GLB meshes. Use the actual front or back triangle at each stone position, including raised pocket surfaces. A separate sleeve translation compensates for the angle between the flat photo and the hanging mesh while preserving distances in the artwork. Both faces of a two-sided project are present when orbiting the original model. Custom photos stay planar. Browsers without WebGL 2 can use the photo view.

The position-based cloth solver advances at fixed 1/120 s intervals during playback. Its constraints model gravity, wind, bending and stretching of a garment pinned at the top. Jeans have separate leg sections. A common displacement field moves fabric, seams and individual crystal mounts. Rendering is on demand when paused. PNG snapshots render the current pose at a long edge of at least 2048 pixels and restore the viewport synchronously. Switching views or closing the dialog cancels work and releases WebGL resources.

## Limits

This is a qualitative hanging-garment preview. It does not predict fit, collisions with a body, cloth self-contact, or the response of a measured physical textile. Reflections, colours, projected placements and sleeve seams are estimates. Check actual garment measurements and perform a material test before production. A missed stone is reported and stays in the design. The preview never corrects or approves a cut plan.

## Verification

Run the repository build, type check, lint and test suite. The fabric, jeans and simulation tests cover front and back projection, model scaling, sleeve coverage, seams, photo bounds, lighting, fixed timesteps, stability and reset. In Chrome open the local studio with the query tool=fitting. Try both faces, a close-up and full view, other garment variants, an uploaded or practice photo, light changes, rotation, motion, pause, recovery after context loss and PNG downloads. Return to the canvas to check the original design. The launcher and rollback are described in [0143](0143-local-design.md).
