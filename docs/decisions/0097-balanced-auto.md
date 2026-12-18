# 0097 – Balance Auto rows and check previously unseen motifs

2026-12-18 · Base a881cef · Development pilot

## Decision

Preserve Solid as the regular editor default. The optional Auto worker uses I, with H, G and F available as separate read-only requests. The selector is excluded from saved recipes. Existing projects keep their actual stone lists.

Use H's complete composition as the starting point. For each eligible component, assign local ink samples to the closest stone in units of its pitch. Combine a move toward the centroid with a repulsive force on tight pairs. Use an opposing pair of same-size neighbours to share displacement, even out steps and avoid introducing a kink. Try two passes in opposite orders, with moves capped at 0.54 mm from H before rounding to 0.001 mm.

Preserve size, colour, count and identity. Skip locked components, equivalent repetitions, accents, single ovals, components under five or over 3,000 stones and points close to terminals. Recheck the mask, openings, adjacent components and minimum bridge. Protect existing tight visible gaps. Reject an increase in isolated count, excessive losses of support or a worse combined grade. Allow up to 0.008 additional rhythm cost and 0.008 additional reflection cost when combined error improves. These are development parameters. The exact final cut checks remain unchanged.

## Evaluation

The bank contains 20 new synthetic SVGs in five groups. Freeze the first two in each group for development and the other two for evaluation. Freeze the third in each group for trial cutting. Source hashes, widths, split and profile are in frozenI.json. Bank digest 7ca40bb621a682b168777d0c02d435eca9c63245ebf457c39157f8410ac68572. Compare H and I against the same Solid results. Require identical Solid coordinates in the two runs. Keep 1 percentage point as the threshold. Compare only valid pairs and report export failures separately.

| Set | H and I exports each | Solid exports | I vs H higher / tied / lower | I vs Solid higher / tied / lower |
| --- | ---: | ---: | ---: | ---: |
| Development | 10/10 | 10/10 | 3 / 7 / 0 | 8 / 2 / 0 |
| Held out | 8/10 | 10/10 | 3 / 5 / 0 | 7 / 0 / 1 |
| Private reconstructions | 8/8 | 8/8 | 5 / 3 / 0 | 8 / 0 / 0 |

I changed five of eight valid held-out placements. The median gain was 0.44 pp against H and 7.95 pp against Solid. I404 lost 0.28 pp against H, within the tie band. I304 kept H, 1.70 pp below Solid. Of 4,930 stones in the eight shared cases, the number with a visible gap below 1.2 mm fell from 154 to 100. This diagnostic is separate from manufacturing clearance.

Two multi-colour cases failed before I's adjustment. I503 produced five small accent regions with empty choices. I504 exhausted compatible choices at a component boundary. Separate diagnostics at 225 mm still failed. Neither width nor scoring was changed to recover these results. Retain the failed trial in the kit list. Future work should resolve adjacent colour regions jointly and flag details too small to cut. Do not silently drop fragments.

A separate local study used eight reconstructed silhouettes with 680 to 1,649 original stones each. The engine received only the bitmap and width as artwork input. Median symmetric mean nearest-centre distance was 1.850 mm for Solid, 1.703 mm for H and 1.633 mm for I. All eight moved closer to the original coordinates than H. Reconstruction can favour this metric. No reference assets or coordinates are distributed.

## Reproduction

Run at repository root. Optional local reference jobs can be supplied as a final JSON path on both commands. Keep private output outside the checkout.

```sh
node --import tsx scripts/evaluation/stageI.ts > /tmp/auto-i.json
node --import tsx scripts/evaluation/reportG.ts /tmp/auto-i.json /tmp/auto-i
```

All twelve negative controls must stop. The held-out sample is small, synthetic and now known. A new blind trial with unseen user uploads, physical trials and browser performance checks remain necessary before a default change.
