# 0193 · Studio 3 trial mat controls

## Decision

Keep absolute placement on a 290 mm square mat with 5 mm margins as the initial Studio 3 export. Expose Studio 2's other flock height and padding choices plus opt-in whole-group packing under Skärark. These settings apply to the current export session. Vinyl retains its existing mirrored export and size checks.

The planner translates complete groups in millimetres. One canvas group is one indivisible unit per garment side. Assigning several units the same number attaches them for packing. Only ungrouped and unattached mirrored pairs can be separated, by explicit opt-in. A requested attachment that would be split across mats blocks export. Colours and stone sizes always produce separate files.

Each packed group in each file becomes a separate transfer for the existing clearance checks. The planner reverses the translation of every serialized circle before checking the complete garment. The guide records transfer bounds, centres on the garment and centres relative to the top left of the exported SVG viewBox. Numbered boxes and transfer labels exist solely in the review. The file contains no added cut geometry.

Antal och kopior uses the material calculation's quantity and reuse choice. Optional duplicate cuts in the ZIP reuse the exact verified SVG bytes. When flock is reused only vinyl requires additional files. The series retains one shared placement guide. The archive builder limits additional data to 48 million characters and the series to 4,000 files to bound synchronous compression. Larger jobs can repeat one verified set in the cutting program.

## Verification

See `tests/studio3Mat.test.ts`, `tests/studio3MatPanel.test.tsx`, `tests/studio3EngineCut.test.ts` and `tests/studio3Production.test.ts`. Trial status and the owner's physical calibration and test cut remain unchanged.
