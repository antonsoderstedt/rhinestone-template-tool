# ADR 0100 • Preserve local character in Auto L

## Context

Area scores give small features little influence. A silhouette can lose the tips of both ears with almost no change in global overlap. Auto K remains the frozen baseline with the selected design. Solid remains the normal editor default.

## Decision

Use an optional, deterministic pass after K. Analyse the visible paint mask for both vectors and raster sources. Identify persistent bends at two physical scales, short-range bilateral counter pairs, individual counter walls, isolated accents, terminals and junctions of sustained branches. Suppress nearby duplicate marks and prefer stronger turns and paired openings. Display up to 256 marks per job. They are hypotheses for inspection, not semantic labels.

Move selected centres locally and taper a tip movement into neighbouring stones when necessary. Allow a new stone only at a missing tip connected to the existing row and using the same size. Leave clear notches and continuous rows alone where feasible. Protect reserved positions, locked components and repeats. Reject the component if spacing, opening or mask checks fail, isolation rises or coverage, symmetry or rhythm exceed tolerance. Test against other components before replacement. The final validation and proof pipeline stays in force.

A style change with K selected must request K in that same style. J and earlier requests omit the design. Saved stone lists remain frozen. No change to production defaults.

## Development evaluation

Retain the 34 K inputs and add six synthetic drawings with 23 named corners and tips plus nine points in negative space. Freeze annotations before prototyping. Send only the artwork and job settings to the planner. Map labels through imported bounds for measurement after generation. Distance to the nearest visible disk is zero inside a disk. For negative space we report free radius at the specified point. Use a 0.10 mm descriptive threshold for changes. These are development cases, including examples used to tune L.

Use balanced, free size choice, SS6 and SS10 for both K and L. The 42 previous Solid and K point lists and proof counts matched the archived K run. Keep eight private reconstructions separate and exclude them from source and trial packages. The six additional inputs increase the total to 48.

- On 23 corners and tips the median distance was 1.10 mm in K and 0.58 mm in L. Sixteen improved by at least 0.10 mm and none worsened that much. All nine negative-space points were clear in K and L.
- Solid failed proof on L106 after rounding. Keep it visible as a stop. The three-way comparison uses 18 common tips and corners. Median distances were 0.83 mm for Solid, 1.09 for K and 0.64 for L.
- All 40 synthetic jobs passed proof for K and L. Eleven had identical point lists. All 40 had less than one percentage point change in area overlap. L was higher than Solid on 35, tied on three and lower on one of 39 valid pairs.
- Regular steps decreased by at least one percentage point on seven designs including the fox and key. Median paired change was −0.22 pp. The earlier unconstrained trial lost a point on 15 designs. Inspect the trade-off rather than inferring a visual win.
- Median symmetric centre distance to eight reconstructed private templates was 1.850 mm for Solid, 1.639 mm for K and 1.638 mm for L. This is essentially unchanged against K.

## Reproduction

Run at repository root. Append the same optional local reference file to both commands for private studies. Keep all generated results local.

```sh
node --import tsx scripts/evaluation/stageL.ts > /tmp/auto-l.json
node --import tsx scripts/evaluation/reportL.ts /tmp/auto-l.json /tmp/auto-l
```

The report runs 12 negative controls per design and includes 13 selected L jobs and three calibration cards in the physical trial package. Independent reviews, physical trials and browser performance qualification remain open.
