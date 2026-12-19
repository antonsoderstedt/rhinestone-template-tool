# 0125 · Shared junctions and local repair of a broken row

Accepted for the opt-in protected Auto recipe.

## Context

An uploaded stroke can arrive as one path, several collinear paths, or as branches of a raster skeleton. In the 124 mm SS10 rose, the largest measured distance from the leaf guide to a centre was 3.490 mm. A centre at that position alone would collide with surrounding holes.

## Decision

Use the existing physical guides, masks and material profile. Work on one colour and one observed stock at a time. Leave mixed stock, protected pairs, donated ink, prepared dot patterns and isolated closed curves on their existing path. Locks stay in the collision set and cannot be moved.

For a simple SVG T, X or Y, compare the separate strokes to a shared centre. Require a common intersection of all segments. Select whole step counts per arm with an explicit tip penalty and the minimum centre distance. A short tip can share the joint. The joint can replace two competing centres with one when every original position is still covered within 0.65 pitch. Retain the old layout when a required joint fails clearance or leaves the painted mask.

For complex artwork, sample every open guide independently at intervals no greater than one twenty-fourth of the recommended pitch. Only count centres on the same component close to the run or a shared end. Never interpolate between distinct endpoints. Retain closed curves as neighbouring constraints. For a local break compare insertion alone, redistribution at fixed count, and insertion with redistribution. Solve on a copy. Movement is bounded by 0.30 pitch and each added centre stays within 0.27 pitch of its proposal. Reject a worsening neighbouring run, an incursion into a protected opening or an invalid snapped clearance. Recheck all distances involving moved or added stones, then the global minimum. Store both the local and global free distances in millimetres.

The search considers up to 16 separated peaks and accepts at most four mutually separated repairs. It abstains above 2,000 stones or the sampling budget. This is a conservative repair pass. Crowded multi-junction curves, physically undersized branches and large uncovered spans can still require manual adjustments.

## Verification

The automated cases in `tests/rowRepair.test.ts` exercise SVG splits, short tips, a taper with mixed stock, gaps, fixed neighbours, a protected pair, a ring, a hairpin, a curve and all three local strategies.

The development rose at 124 mm with SS10 and the provisional Magic Flock Cricut Maker profile measured 2.314 mm maximum distance after repair. Four neighbours moved up to 0.718 mm. The new centre was at (32.544, 100.370) mm. The minimum free material measured 0.51345 mm on the digital SVG. The 92 and 160 mm circle controls were unchanged. Physical validation and visual preference remain separate checks.
