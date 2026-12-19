# 0126 · Compare fill rows with a fixed stone budget and fixed perimeter

## Decision

For a single connected solid paint component and one stock, Protected Auto can replan the interior of its area solution. Reuse its exact count, diameters, colour, stock and identities. Freeze all locked or non-fill sites and any site less than 0.82 nominal steps from the edge, including the edges of openings. Free centres must remain at least that deep in the original material field. Keep the source if a candidate cannot pay the same stone budget, violates a profile bridge after rounding or loses the quality comparison.

Try a redistribution of the existing fill and two phases each of four row plans. The alternatives are offset rows, a contour band with an offset core, two contour bands with an offset core and a 45-degree square grid. Bands follow signed-distance offsets, including holes. Fill the core first when competing for remaining spots. Move exposed sites toward weighted sampled Voronoi centroids and project collisions apart. Well-covered sites return towards their row coordinates. Validate the entire snapped candidate before acceptance.

Sample the same material grid for every candidate, starting 0.15 steps inside the paint. The objective combines mean squared distance, its upper tail, maximum distance, maximum at the junction with the rim, and the RMS endpoint mismatch. Endpoint mismatch measures each fixed site's nearest free neighbour relative to the chosen pitch. Cap this distance at 1.8 steps so narrow tips have bounded influence. This is a geometric proxy for row endings. The maximum over all probes cannot worsen. Local junction maximum may change by 0.015 mm and endpoint RMS by 0.025 steps. The score must improve. A comparison outside the spatial-search range keeps the baseline.

## Scope and evidence

The solver skips mixed stocks, protected pairs, multiple parts and multiple paints. It also bounds work at 2,400 stones, 2.5 million field cells, 12,000 square pitch units and 60,000 probes. Tiny contour fragments of length at most four field cells do not count as components. Their pixels still participate in the exclusion field. Reuse the original area solution on refusal. Earlier methods stay available.

Run tests/rimFill.test.ts and node --import tsx scripts/rimCheck.ts. The latter runs area placement and the fixed-rim pass directly on four source masks at 50.8, 101.6, 178 and 203 mm. These comparisons isolate fill behaviour even if the full Auto classifier prefers another intent. The 16 SS10 comparisons preserved all 12 interior openings and all fixed positions. Both measured distances improved on 15 cases. The smallest star retained the original. Blind preference is recorded separately and has no inferred winner. A physical cut remains outstanding.
