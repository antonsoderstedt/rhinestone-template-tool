# 0160 · Studio 3 garment coordinates and optical preview

## Decision

Use one flat millimetre frame per selected model, size and face. The origin sits at the top centre of the drawing sheet and Y increases downwards. Reuse the Studio 2 wardrobe outlines, openings, measured scaling and illustrated placements. Retain original photographic pocket anchors and move edge guides inside the fabric, including the horizontal offset on the back of the hoodie. The free zone is the bounding rectangle. The silhouette determines printable material inside that rectangle.

The editor and the mockup use the same illustration, local photo sheet crop and dye transform. Map a supplied raster image to the measured design face, so it must be cropped to the same boundaries. Keep estimates for other areas of the garment. If the private pack is unavailable, display the calibrated silhouette and identify an illustrated preview.

Render visible optical stone diameters and even-odd vinyl paths in their worn orientation. The photo view uses the Studio 2 fabric lighting model. Load Three.js on demand for the selected face. Reuse the parametric denim meshes and the triangulated wardrobe patterns. The photographic tops include their hood and sleeve folds using a curved relief. Project crystals onto triangles and map vinyl by physical XY coordinates. Keep a planar fallback on WebGL failure and dispose of the scene when leaving 3D.

The preview can save a PNG of the current view with a long edge of 2560 pixels. Lighting, folds and colours are estimates. Orbit is limited to the selected side and the relief cannot predict fit. Clipped vinyl and missed stones remain in the project. The preview has no production export path and cannot modify project geometry or approve cuts.

## Verification

Run the Studio 3 ground tests with the wardrobe, photo, 3D and projection suites. Exercise both sides, detailed zoom, lighting, rotation, PNG downloads, alternate materials, local photos, missing assets and WebGL fallback in a browser. Keep physical calibration and material tests separate.
