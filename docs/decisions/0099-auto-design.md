# ADR 0099 • Auto K design alternatives

## Context

J resolved missing proposals on the development bank. Two placements can cover the same area but differ in row rhythm. Small stones allow dense sampling of artwork, while larger stones may expose more crystal surface. Keep these decisions inspectable in the comparison pilot. Solid remains the normal editor default.

## Decision

Use an optional recipe design. The editor sends balanced for a new Auto result and strips the design from historical requests including J. Store the chosen design with the frozen list. Existing projects still open without regeneration. Do not silently restyle edited or locked results.

1. Find opposed neighbours with similar spacing and depth. Skip ambiguous continuations. Redistribute step error over four alternating passes and damp deviations from the local bend. Limit displacement to 0.60 mm from the starting point. Keep the existing spacing tests active.
2. Prioritise the silhouette, counters, terminals and separate accents using distance to edges and local geometry. Preserve anchors in new grid trials. Require nearby replacement stones for the primary row in other alternative trials. Skip repeated groups and locked regions in the design pass. This uses geometric cues and cannot infer semantic importance.
3. For wide components try two phases of staggered rows along the longer bounding-box axis. Retain runs of at least two interior stones. Score whole candidates against coverage, worst distance, isolation, symmetry and rhythm. Keep the original solution if refinement is unsafe or inferior. Expensive alternatives have size limits.
4. Balanced keeps J's initial size choice. Elegant can thin interior accents and space rows farther apart. Maximal täckning can extend existing runs or use closer rows. Both can rank feasible size allocations by nominal visible disk area, subject to quality bounds and requested sizes. The search is finite. Identical results across styles are allowed. A required mix still needs both sizes.

## Comparison

Freeze 28 prior jobs and six new synthetic inputs. Use SS6 and SS10 with free choice. Keep the eight private reconstructions separate. Compare valid pairs, with changes smaller than one percentage point counted as ties. Values below are medians of paired differences on 34 jobs.

| K style | Form vs J higher / tied / lower | Form vs Solid higher / tied / lower | Form vs J (pp) | Regular steps vs J (pp) | Disk area vs J |
| --- | --- | --- | ---: | ---: | ---: |
| Elegant | 3 / 14 / 17 | 25 / 4 / 5 | −1.24 | +2.63 | −11.2% |
| Balanserad | 0 / 34 / 0 | 32 / 1 / 1 | −0.04 | +1.41 | 0.0% |
| Maximal täckning | 2 / 28 / 4 | 31 / 1 / 2 | −0.01 | +1.06 | 0.0% |

A regular step counts a centre with two same-size, same-colour neighbours subtending at least 160 degrees, each within 1.4 pitches and differing by at most 8% of the shorter step. This exploratory measure was added after generation. A grid can score highly even when a row fails to follow a curve. Inspect the images. I102 gains 16.2 pp in regular steps in Balanced. I304 still loses form overlap against Solid. K102 illustrates the cost of an airy interior. Coverage and Balanced have identical point lists on 21 jobs.

All five variants passed digital export on 34 synthetic and eight reconstructed jobs. Median reference distance on the eight studies is 1.850 mm for Solid, 1.633 for J and 1.639 for Balanced. These results establish neither closer reproduction of the reference placements nor visual preference. Independent visual review, browser performance qualification and physical trials remain open.

## Reproduction

Run at repository root. Add the same optional local job array as the last argument to both commands for private studies. Never commit the private data or generated results. The engine gets only artwork and settings.

```sh
node --import tsx scripts/evaluation/stageK.ts > /tmp/auto-k.json
node --import tsx scripts/evaluation/reportG.ts /tmp/auto-k.json /tmp/auto-k
```

The report checks twelve negative controls per style and verifies proof exports for eleven selected jobs per style. Original SVGs contain only the synthetic bank.
