# 0090 – Compare closed rows with Solid after editor spacing

Accepted for local comparison on 2026-12-18. Stages A and B only.

## Why

Identical translated rings can receive different stone counts from the distance-field generator.
A test of the generator alone can miss later edits to the layout. Counting stones alone can
miss uneven spacing even when the point count is unchanged.

## Decision

Keep Solid as the default. The opt-in flag on createArtworkTemplate and generateSvgArtwork
is for the comparison runner. Run the existing layer painter and retain analytic geometry for
native circular and elliptical strokes transformed by a similarity. Reject interacting bounds,
ambiguous identity, unsupported settings and failed candidate checks as a whole. A failed
candidate leaves Solid unchanged. Never mix a partial ring with a lattice.

Use a separate parser path for already placed stones. Reuse local SVG paint rules and curve
sampling. Preserve imported dimensions independently of the size label. Report near centres
out to 10% of the median diameter. Only remove matching stones inside the narrow import
tolerance, default 0.01 mm. Keep colour or diameter conflicts for inspection. Refuse compact
library uploads with unresolved conflicts because the compact format cannot store a review.
The old test expecting red to erase blue was replaced by a conflict assertion. A concave
heart previously accepted by a bounding-box check now has a rejection test of its own.

## Reproduce

From the checkout after npm ci, run the following commands.

```sh
npm run --silent compare:placement > placement.json
npm run --silent compare:placement -- --html > placement.html
npm test -- tests/placementPilot.test.ts
```

The two reports contain the same 12 jobs. Input hashes and the exact ordered final tuple
hashes (x, y, hole diameter, size) are frozen from 428b9eb. A changed input or unexpected
Solid placement fails the run. Review any baseline replacement independently. The offline
view embeds only the fixed local test results. No customer bundle or remote assets are used.

## Evidence and limits

| Job | Solid | Pilot after spacing |
| --- | --- | --- |
| T01 | 25 and 24 | 33 and 33 |
| T02 | 60 and 60 | 36 + 30 on each |
| T03 | 91 and 89 | 39 + 33 + 27 on each |
| T04 | 47 | 47 on the original oval |
| T05–T08 | Eight width and size configurations | Identical coordinates and sizes |

On the local sample of 2,663 SVG files the count of distinct colours matches the independent
inventory for all 439 multicolour cases. The new reader recovers 7 previously empty files.
Two files have no recognised stones in either inventory or new reader. All 27 count differences
have a close-pair warning. Counts cannot verify exact colour assignment, physical size or
manufacturability. The collection is external and stays out of Git.

The pilot does not infer circles from arbitrary paths, reconstruct partially hidden strokes,
solve junctions, or generate multiple offset ellipses. Open paths retain their existing polyline
and endpoint semantics. A full graph of neighbours, semantic openings and editable locks is
outside this comparison. The spacing lock rejects changes made by the final pass. It does not
persist across project edits. Mandatory mix is an explicit generation option, without a new UI.
No calibration or physical cutting was performed.
