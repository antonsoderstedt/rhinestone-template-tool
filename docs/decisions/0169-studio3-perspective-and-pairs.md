# 0169 · Perspective copies and two independent image layers in Studio 3

## Decision

Use a local copy to correct perspective on a flat photographed design. Four normalized corners define a convex quadrilateral. Inverse projection maps the destination pixel centres into the original with bilinear interpolation and premultiplied alpha. The longest source edge is capped at 4,096 pixels. A second edit reads the same source file again to avoid repeated resampling.

Optional measurements in millimetres set the rectangle's aspect ratio and initial raster width. When measurements are absent, opposite edge lengths provide an estimate. Perspective correction cannot compensate for folds, lens distortion or uneven fabric. Display the original and the copy before use. Inspect the corrected image for dots independently before downsampling. If a previously detected pattern changes count or disappears, require explicit acknowledgement. When measured dot positions would violate spacing or size limits, omit that scale and tell the user why. Keep all normal scale choices and the original detector intact.

Only the user can save a copy to Inspiration. The original file remains unchanged. Temporary copies and measurements live in the panel. A copy saved to Inspiration contains the corrected PNG only. The user can save the original separately. Failed or cancelled replacements keep the prior converted result and settings. Compare each Inspiration edit against the last known version inside its IndexedDB write transaction to reject stale changes from another tab.

Two distinct images can be staged without touching the project. Review the pair as a row or stack, place the bounding boxes 10 mm apart and recheck hole clearances. The preview can combine both point sets. Insertion sends two independent proposals with a single layout flag on the first and a single add action. No raw images, functions or preview bitmap enter the project. Resizing an ordinary image reruns its chosen conversion. A detected dot pattern keeps its calibrated positions. Suggested sizes for the active area or one sheet are estimates. Final placement and undo belong to the editor, which verifies the complete garment and its other layers.

## Verification

- `tests/studio3IdeasPlusPerspective.test.ts` covers inverse mapping, invalid corners, measured scales, original data, spacing and resize offers.
- `tests/studio3IdeasPlusPanel.test.ts` covers replacement failures and cancellation, changed-count confirmation, duplicate sources, explicit insertion and reordering.
- `e2e/ideasPlus.spec.ts` exercises local storage, stale tabs, a corrected copy, two sources, insertion and undo with synthetic files.
