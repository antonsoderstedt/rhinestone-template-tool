# ADR 0101 • Whole-drawing composition in Auto M

## Context

L protects local landmarks, but independent component decisions can give equal weight to an outline and its internal strokes. Rows on adjacent shapes can also start in different directions. We want to see the decisions on the drawing and measure changes against the corresponding L style and Solid.

## Decision

Construct a shared plan from the union of visible paint masks before selecting size assignments. A four-connected flood identifies exterior background. Interior voids and short empty runs bounded by ink in horizontal or vertical scans form a separate distance field. The latter includes open slots narrower than 2.35 small pitches. Do not treat an area covered by another colour as a hole. Use a sparse subset of empty disks for the inspection overlay only.

Classify the dominant exterior lines as primary, internal edges and small components as secondary and deep interiors as fill. Consider a lighter secondary line when whole compatible size assignments allow it. Retain the requested mix, keep primary methods and avoid changing repeated or locked components. Skip the preference for maximum coverage. All measured M jobs retained the size counts of L.

After earlier passes have established landmarks, first regularise continuing primary lines and then secondary and interior rows. Exclude landmark neighbours from movement. Check potential adjustments against the ink, the reserved areas and nearby stones. Use the centroid and principal axis of the whole drawing to compare shared directions and row offsets for existing fill runs. The selected phase maximises combined gain across eligible parts. Keep the existing layout for components that fail coverage, worst distance, isolation, symmetry or rhythm checks. Recheck cross-component clearance after simultaneous changes. Revert to the incoming L placements for that assignment on conflict. Keep the existing whole-template validation and proof checks.

The first development attempt replaced complete interiors with a new lattice. That approach lost coverage near the rim on the six new inputs. Moving existing runs together retains count and preserves the outline. The geometry is heuristic. Enclosed symbols may be classified as secondary even when a human would visually prioritise them. A sampled void overlay cannot guarantee that an entire channel remains readable.

In the editor M is available through the existing optional Auto pilot. Keep Solid as the regular default. L and K use the same style as M, including after switching styles. The role view is a diagnostic display and has no effect on cut layers. Preserve historical projects and frozen lists.

## Measurements

Use SS6 and SS10 with free size choice and Balanced. Re-run the 40 previous inputs and eight local studies. Check point lists and proof counts for L and Solid against the archive. Add six synthetic designs with 18 preselected clear points. Never pass the annotations to the placement worker. Keep the local reference jobs, coordinates and all generated results outside version control.

- On 46 synthetic jobs M and L both passed every proof. Solid stopped on L106 after rounding. For the 45 valid M and Solid pairs, M had higher shape overlap on 41, tied on three and lost on one (I304).
- For M and L all 46 shape differences were under one percentage point. Median paired changes were +0.09 pp in shape overlap and +0.23 pp in regular steps. Eight jobs gained at least one point in regular steps. None lost a point. These proxies do not establish visual preference.
- 39 jobs had at least one M stone without a same-size, same-colour L counterpart within 0.10 mm. Ten jobs used shared fill alignment. All 18 new empty points remained free in both versions. None of the 23 old tip distances changed by 0.10 mm or more.
- Median symmetric centre distance to eight private reconstructions was 1.850 mm for Solid, 1.638 mm for L and 1.619 mm for M. These are development studies, not new blind trials.

## Reproduction

Run at repository root. Supply the same optional local reference JSON as a final argument to each command for private studies. The shared L and M renderer selects the frozen bank from the input methods.

```sh
node --import tsx scripts/evaluation/stageM.ts > /tmp/auto-m.json
node --import tsx scripts/evaluation/reportL.ts /tmp/auto-m.json /tmp/auto-m
```

The report runs 12 negative controls per style. The physical kit contains 15 M jobs plus three calibration cards. Browser performance qualification, independent reviews and physical trials remain open.
