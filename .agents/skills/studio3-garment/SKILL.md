---
name: studio3-garment
description: Prepare or evaluate calibrated GLB garments, Blender cloth and offline fabric finishes in Rhinestone Studio 3.
---

## Fit and surface checks

* Run `npm run studio3:models` from the repository. The GLB node names used for sleeve and front/back projection are part of the calibration. Preserve them, UVs, normals and the source licence when preparing a new asset. Use a new output path for comparisons.
* Check `app/studio3/preview/fit.ts` with `space.ts`. Work surface Y grows down, model Y up. Reflect X once for a rear view. A supplied photo uses its own registration. The preview is approximate and the cut engine only sees flat mm values.
* For generated cloth, use Blender in background mode with factory settings. Recheck attachment of crystals and foil at rest, on the hem, on sleeves and when moving. Test both left and right rotations, zoom and PNG output with network blocked. Compare the project JSON before and after.
* Run `npx vitest run studio3GroundProjection studio3Turntable studio3Tailoring`. Compare lit fibre direction in closeup and look for moiré at full length. Check memory after switching garment and closing the dialog. Record any dependence on a specific GPU.
