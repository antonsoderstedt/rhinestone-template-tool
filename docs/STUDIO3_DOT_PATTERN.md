# Studio 3 · Recover an existing dot pattern

## When to use it

Use this path for an image of separate filled dots on a contrasting or transparent background. The image may have white dots on black or dark dots on white. The importer measures the centres already in the artwork. A photograph or solid illustration can use the usual portrait, outline and fill treatments instead.

## Recognition

`detectDotPattern(image)` in `src/lib/rhinestone-engine/studio3/dotPattern.ts` reads straight RGBA samples in row-major order. The caller decodes and orients the source. Each dimension must be an integer between 1 and 8192, with up to 16,777,216 samples in total. Keep the original resolution where possible. Reducing an image before analysis can join adjacent dots or erase the smallest ones.

The result contains `widthPx`, `heightPx`, `inverted` (light marks), `points` and `diameter`. These observations are expressed in source samples. The upper-left sample has centre (0.5, 0.5). Detection does not depend on DPI or alter the RGBA buffer.

1. Estimate the background from the most frequent coarse colour on the border. Fall back to a dominant interior colour if the frame occupies very little of the image. Use alpha on a transparent background and the strongest alpha-weighted RGB channel difference elsewhere.
2. Remove weak fringes. For each eight-connected component, estimate a contrast-weighted centre, disk-equivalent diameter and solid core colour. Check the bounds, coverage and filled centre. Treat tiny, weak, clipped or distorted dots with caution.
3. Keep repeated sizes. Flag isolated size outliers and discount them when estimating support. Exclude incidental dots around rejected strokes from the automatic fit. Require 8–40,000 points with at least 65% support for automatic recognition.
4. Use `analyzeDotPattern` for review. An ambiguous or sparse image may still have editable candidates. Invalid dimensions and channels throw. Touching dots, tiny text and compression can still cause errors. Inspect the overlay and correct the count before fitting. A regional rescan uses a padded source, replaces centres only inside the box and rejects a shift across its edge when either estimated disk contains the other centre.

## Colour and size review

The editor scans up to 4096 samples along the long side before making the smaller illustration preview. Grouping proposes up to eight colours and the profile's supported sizes. Normal grouping requires a break in the sorted diameters. Fine grouping is more sensitive and single-size grouping ignores diameter variation. The user can change colour and SS per group. Multiple groups and uncertain observations require explicit review. Changing the observations resets these choices.

A known raster width includes the full source margins. For mixed diameters, compute the minimum uniform scale over relevant pairs using the sum of their radii and the profile gap plus reserve. Report bounds from the outer edges of the actual holes. Reject a known width that would violate spacing. Only a separate compact option may shift individual centres.

## Physical placement

`fitDotPattern(pattern, { ss, d, gap, width?, maxHeight?, compact? })` returns a single size of physical holes. All distances from this point are in millimetres. The editor supplies `d`, the calibrated cutting diameter for the size `ss`. The effective pitch equals `d` plus the larger of the requested and profile edge gaps, plus the Studio 3 rounding reserve. A closest-pair search on all centres determines the safe scale.

| Result | Meaning |
| --- | --- |
| `dots` | One hole per recognised centre, in the same order. The origin is the top-left of the cropped artwork and positive Y runs down. |
| `width`, `height` | Actual outer dimensions including the cutting diameter. Compare both against the working area and allow for separate production margins. |
| `minWidth` | Minimum width at the original relative positions. It equals one hole diameter plus the horizontal centre span times the pitch divided by the closest pair distance. Keep full precision when scaling nearly vertical rows. |
| `faithfulWidth` | Width at which a **cutting hole** matches the typical source dot relative to the design. The lower bound is `minWidth`. |
| `faithfulDiameter` | Typical source dot size at the applied scale. This describes the image. The calibrated cutting diameter remains unchanged. |
| `compact`, `maxMove` | Whether the solver shifted any centre and the largest shift from the uniformly scaled positions, in mm. |

To match a visible stone of diameter `s` instead, take the default fit and use `max(minWidth, d + (minWidth - d) * s / faithfulDiameter)`. A second fit at that width keeps the cutting holes at the calibrated size. Source dots may vary in size, so this gives a representative visual weight.

## Compact fitting and verification

When requested, a smaller target can use limited position changes. For example, pass `width: 274, maxHeight: 274, compact: true` to target a 274 mm square. The solver separates close pairs symmetrically within the target bounds and limits displacement to 65% of a pitch. It tries at most 42 passes per scale. If the target fails, a bounded search increases the size toward the exact fit. The result can exceed the requested dimensions. Report the actual size and shift. This search does not guarantee the globally smallest packing.

Every returned fit uses the shared collision check with rounding reserve. An unsatisfiable request increases the scale or throws. No fit discards recognised points. Run normal production checks again after placement, rotation, material changes or combining layers.

Run `npm test -- tests/studio3DotPattern.test.ts tests/studio3IdeasDots.test.ts`. Synthetic samples cover both polarities, alpha, weighted centres, variable dot sizes, text, noise, diagonal connectivity, hollow marks, exact scaling, compact movement and collisions after rounding to 0.001 mm. Physical validation still depends on the selected cutter, flock and stones.
