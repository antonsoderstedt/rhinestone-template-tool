# 0096 – Auto H row choice and open space

2026-12-18 · Base d59424e · Development trial

## Scope

H is the editable proposal inside Auto on this branch. Regular Artwork still uses Solid. F and G can be requested as read-only baselines in the same worker with independent cache keys. The request selector is removed from project recipes. The reference does not change the export or the frozen list.

## Decision

Start from G's selected components. Keep explicit locks, same-colour repeated geometry, accents, tiny parts and components above 3,000 stones unchanged. Qualify changes per component, then against every other selected component. Keep the existing size set and the global export checks. The edit pass is conservative and can leave the entire G proposal unchanged.

- On a single stroke, simplify the proposed centreline by at most 5.2% of pitch capped at 0.22 mm. Fit one or two centred rails by arc length. Check actual chord spacing, including closed seams. Keep the original field, counters and source paths intact.
- For single-size fills compare inset contours and, where appropriate, aligned grids. For free fill allow omission of isolated extras surrounded on opposite sides by fixed rows. Protect endpoints and check both general coverage and interior support for single-size row replacements.
- Adjust edges by up to 0.32 mm before rounding. Use local depth, opposite neighbours and pitch. Also try the normal alone, to avoid tangential compression. On this pass protect the smaller of the original separation and 99.2% of mean pitch between neighbours. Use original coordinates when evaluating previous neighbours so a row can move together.
- Compare step consistency, shape error, symmetry, edge depth, count and extreme gaps. Limit removal to 28% per component. Reject candidates with more isolated stones, using a local connection radius of 1.28 times mean pitch. These are development heuristics. The count check cannot guarantee an individual junction remains visually continuous.

## Reproduction

Run in the repository with dependencies installed. Keep private library studies and their generated results outside the repository. For a local study, append a private Job array with reference centres as the last argument to both commands.

```sh
node --import tsx scripts/evaluation/stageH.ts > /tmp/auto-h.json
node --import tsx scripts/evaluation/reportG.ts /tmp/auto-h.json /tmp/auto-h
```

The renderer accepts either G or H runs. The bank digest, historical F review and trial restrictions are unchanged. The H report uses the same overlap and one percentage point threshold as G. The 1.2 mm visual diagnostic counts each stone once if its visible edge is closer than that to any other visible stone. This threshold is independent of the minimum clearance between cut holes. The reference study measures symmetric mean nearest-centre distance per motif. It is separate from the locked bank.

## Development results

Using the previous G run for the unchanged baselines, H passed digital export on 60/60 jobs. G also passed all 60. Solid returned 48 results and missed 12 text jobs at import. All 12 deliberate negative controls were blocked.

| H compared with | Pairs | Higher | Within 1 pp | Lower | Median change |
| --- | ---: | ---: | ---: | ---: | ---: |
| G | 60 | 37 | 23 | 0 | +1.32 pp |
| Solid | 48 | 46 | 1 | 1 | +6.66 pp |

57 jobs changed. 13 used at least one new row layout. Stone count declined from 27,323 to 27,150 and close visible neighbours from 3,648 to 1,891. A preliminary trial stranded a stone in a faceted outline. The isolation check retained G there. One rolled band still trails Solid by 1.91 pp. A small reduction of about 0.2 pp versus G on a curved S is inside the tie threshold.

For 12 separately reconstructed private silhouettes, the median reference distances were 1.809 mm for Solid, 1.793 mm for G and 1.719 mm for H. All twelve moved closer to the reference than G. No private inputs or generated study files are included here.

These cases informed development. They cannot establish generalisation or visual preference. Independent tests, browser performance qualification and trial cuts remain open.
