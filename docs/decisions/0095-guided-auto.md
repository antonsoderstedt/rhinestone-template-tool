# 0095 – Guided Auto and read-only F comparison

2026-12-18 · Base ab0eff0 · Development trial

## Scope

Auto in this branch uses the guided planner. The normal editor still uses Solid. Requesting the F view runs the previous planner in the worker against the same source, width, pair and selection policy. The request flag is included in the cache key and removed before project creation. A comparison cannot replace the right-hand proposal, redefine a lock or change the export. Saving and reopening a frozen list still bypasses computation. The rollout controls of ADR 0094 remain in effect.

## Geometry

- Close open subpaths for SVG paint only. Preserve stroke topology, fill rule and counters. Scope this to the guided importer to keep Solid and F comparable.
- For thin strokes, try split junctions and a slightly longer pitch alongside the original path. Avoid forcing shallow crossings. Penalise breaks and empty lanes. For coverage below 90%, try an additional contour candidate and require both higher coverage and lower combined cost.
- Score the consistency of steps on opposite sides of a stone relative to the intended pitches. Use reflected neighbours only where the sampled mask has approximate vertical symmetry. Prefer the transformed copy of repeated shapes. If another paint layer clips the copy, allow an independent fit within the visible component.
- Balance free fill stones near boundary rows and size transitions, with displacements capped at 0.18 mm before rounding. Reject increases in local energy, clearance failures and unhelpful global changes. Use 0.22 times the row penalty and 0.08 times the reflection penalty alongside geometric error. Prioritise severe gaps above 1.95 normalised error units, then compare combined costs with a continuous penalty for gaps above 1. These weights are development choices.
- Before freezing a proposal, try a 0.003 mm offset at numerically marginal bridges. Do not shift user locks. When colours conflict, retry with 0.35 and then 0.75 mm additional separation per side. Require unchanged component count and colour assignments. Revalidate each proposal independently. A failed optional candidate cannot suppress valid singles or satisfy an explicit pair. Preserve the final exact space and SVG checks.

## Measured outcomes

These are development data. G was built using failures from the F bank. The F manifest and standalone blind study remain unchanged. A replay of Solid and F matched all 60 historical results apart from timings.

| Measure | Solid | F | G |
| --- | ---: | ---: | ---: |
| Synthetic jobs with verified exports | 48/60 | 43/60 | 60/60 |
| Valid outputs on 12 reconstructed silhouettes | 12 | 12 | 12 |
| Median centre distance to library references in mm | 1.81 | 1.79 | 1.79 |

With the ADR 0094 overlap measure and one-point tie margin, G versus Solid had 38 higher, 8 similar and 2 lower scores on 48 comparable jobs. Median change was +4.83 points. F306 and F308 regressed by 3.5 and 4.8 points respectively. G versus F had 19 higher and 24 similar scores on 43 comparable jobs. Median change was +0.02 points. Eighteen layouts were identical to F. Total stones in those 43 pairs increased from 15,752 to 17,374. More coverage can mean additional material and visual clutter.

The optional local study uses six motif templates and six A/S glyphs from three typefaces. Convert the packed library centres to a 3.65 mm median nearest-neighbour step. Render 2.26 mm radius disks at five samples per mm, blur and threshold to approximate the lost artwork. Only the reconstructed raster enters placement. Compare with the original positions using the average of both directed mean nearest-centre distances in the same frame. The report shows positions at a common illustrative diameter. No one-to-one assignment, provenance or commercial quality is implied. Local templates, captured data and derived assets stay out of version control.

The three reconstructions where G improved overlap by at least one point over F were the dog, Atletico A and Blessed S. All three used more stones and moved farther from the reference centres. Use the independent visual protocol to assess rhythm and balance. No promotion to default on the strength of these results.

## Reproduce

Run in a new directory outside the repository. The optional library study requires the local packed index. Without the index the 60 synthetic cases are fully reproducible.

```sh
out=$(mktemp -d)
node --import tsx scripts/evaluation/run.ts > "$out/f.json"
node --import tsx scripts/evaluation/stageG.ts "$out/f.json" > "$out/g.json"
node --import tsx scripts/evaluation/reportG.ts "$out/g.json" "$out"
```

For the additional local comparison, run the following with the same temporary directory and the index path in LIBRARY_INDEX.

```sh
node --import tsx scripts/evaluation/reconstruct.ts "$LIBRARY_INDEX" > "$out/library.json"
node --import tsx scripts/evaluation/stageG.ts "$out/f.json" "$out/library.json" > "$out/g-all.json"
node --import tsx scripts/evaluation/reportG.ts "$out/g-all.json" "$out" "$out/library.json"
```

## Verification and release

Local Chrome checks covered switching between Solid and F on the heart fixture, F failing on NORD while G remained exportable, synchronised comparison zoom and a 390 px viewport. The optional local font catalogue was absent during the editor check. SVG paths do not depend on it. The physical kit contains three trial cards and all 12 preselected G jobs. The material profile is still unqualified. A blind review, new independent inputs, paired operator timings, device benchmarks and physical verification remain necessary before release.
