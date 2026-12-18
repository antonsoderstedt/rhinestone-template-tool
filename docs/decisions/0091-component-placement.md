# 0091 – Plan complex SVG artwork by visible component

Accepted for comparison on 2026-12-18, after 19017a9. Keep the existing editor default.

## Decision

Use an explicit third option, `pilot: 'complex'`, in the test path. Boolean true retains the
closed-row experiment. A job satisfying that planner still uses it. Other eligible SVG jobs
can choose separate layouts on each connected component. Keep the final editor spacing and
validation steps. If a candidate cannot be assembled safely, restore the original Solid path.
An invalidated locked result raises an error rather than publishing changed coordinates.

## Reproduce

Run in the checkout after npm ci.

```sh
npm run --silent compare:placement -- --complex --html > complex.html
npm run --silent compare:placement -- --complex > complex.json
npm test -- tests/complexPlacement.test.ts
npm run --silent compare:placement > ab.json
```

The two C outputs use the same job list and coordinates. The HTML embeds the JSON, shows
source polylines without executing SVG input, and keeps both views at the same scale. The
first eight cases reuse the A/B fixtures and frozen Solid hashes. Seven new control cases
were frozen with 19017a9 before integration. Input and final placement hashes are checked
on every run. Compare the last command with the frozen A/B report separately.

## Why these choices

- Closed contour rows alone do not express open ends or a shared vertex. Use source paths
  for strokes. A raster skeleton gives cross sections for tapering filled shapes. A shared
  vertex may own a common anchor. A self-crossing in a stroke does not imply a join.
- The drop fixture exposed a scanline precision bug. A boundary vertex between two buckets
  could omit an entire crossing. Only the C path widens the preliminary bucket search. The
  exact half-open crossing test is unchanged. For C, score both layouts against the same
  corrected painted target. The drop comparison includes this input repair.
- Compare complete transformed subpaths including their counters, then validate the
  transformed centres in the receiving region. Similar shapes without an exact match
  receive separate placements. No inference from letter names or test identifiers.
- A single density measure can reward filling intentional openings. Compare on each visible
  component, retain free cores, measure seam losses, and test protected features separately.
  Always review the visual result. A higher area number alone cannot establish design quality.

## Scope and known exceptions

- One visible colour, one size and Standard Solid with default overhang. The two mixed-size
  cases remain controls. Multiple colours, mixed-size redesign and raster sources are deferred.
- Eight-connected foreground, four-connected background. The boundary and skeleton depend
  on grid resolution. Endpoints and junctions in the mask describe topology and can differ
  from source stroke joins. No arbitrary pruning of short branches. Sub-stone fragments can
  be flagged without receiving a stone. T05 has one such cell beside the terminal stone.
- Only simple two-ended bands get variable lanes. Arbitrary branched filled silhouettes use
  general fill candidates. Exact copy matching requires corresponding path order and vertex
  sampling. Different path encodings may be solved independently.
- The T12 crossing is unresolved visually. Preserving the route and both isolated dots costs
  about 1.09 percentage points of sampled area coverage. Inspect the orange rejected positions
  in the map. The lettering probes also contain skipped positions at tight joins. They use
  drawn glyphs, without exercising font shaping, missing glyph substitution or OCR.
- The pilot is bounded by grid and component limits and runs offline. Performance in an
  interactive editor and physical cuts have not been qualified.
