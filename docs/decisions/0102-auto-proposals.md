# ADR 0102 – Compare complete drawings in Auto N

Accepted for the optional pilot only.

M establishes the paint ownership, edges, internal spaces, repeat groups and control features. A good local assignment can leave more visual weight in one area than the drawing suggests. Allow N to choose a complete drawing before manual edits. Keep the M baseline as a candidate. Explicit size policies continue to use their M solutions. Bypass the new selection when the job has locks.

## Alternatives

Retain distinct, feasible whole size assignments already composed in M. Also generate separate trials for aligning successive neighbours, backing a strong contour with smaller stones, and omitting short redundant rows. A support row can be secondary or an inner run immediately behind the primary line. Omit only connected runs of two to ten with transverse support on both sides. Reject a run that continues across a role boundary within about 26 degrees of its direction. Tighten the allowed rise in reflection loss to 0.0005 when removing a run. Protect primary stones, landmark neighbours, hole margins and repeated parts from these local edits. Cap removal per component at 1 percent in balanced and coverage modes or 2.5 percent in elegant mode, allowing a minimum trial of two stones. Reject removals over 7 percent. Reassess coverage, openings, isolation, symmetry and spacing. Keep the full drawing validation and the independent post-rounding proof.

## Judgement

Use the total variation distance between two normalized 5 by 5 distributions. The first is sampled from painted components and the second from visible disk area. Bilinear weights reduce cell boundary effects and preserve intentional asymmetry. The reference class is fixed by the fraction of stones in M with at most two nearby neighbours. Neighbours are within 1.23 times the median step. Measure the share within 5 percent of the typical nearest step and the share with opposed neighbours within 15 degrees of a straight row. Normalize mixed sizes by pair pitch. Under 40 stones the reference term is inactive.

The library snapshot comprises 2,324 distinct measurement profiles. Run `node --import tsx scripts/evaluation/calibrateN.ts <local-analysis.json>` on the local bundle analysis to regenerate three pairs of medians. Use SVG, OTF and TTF entries of at least 40 stones. Skip the eight study counts and deduplicate by count and the three rounded fractions. This filters duplicate statistics, without establishing independent design families. Never ship the source files, coordinates or paths with the engine.

Choose the lowest sum of area-weighted shape error, 0.85 times mass deviation, 0.24 times the mean shortfall from the two reference medians, 0.72 times rhythm error and style adjustments. In balanced mode, omission receives credit only when mass distribution or rhythm improves. Reducing sizes at unchanged centres carries an extra penalty for weaker rhythm. These weights are development heuristics. The library includes grid designs and has no labels for professional quality. Lower cost cannot certify human preference.

## Evaluation

Use `node --import tsx scripts/evaluation/stageN.ts [private-jobs.json] > results.json` and `node --import tsx scripts/evaluation/reportL.ts results.json output-dir [private-jobs.json]`. The bank is frozen at M. Compare equal input, width, material, SS6 and SS10 with free choice and balanced style. Keep all private jobs and their reports local. The report checks M against the retained base and N against its first proposal. Other proposals are for inspection. Export statistics come from the selected drawing. Compare overlap, equal-step share, control points and original template distances independently of the selection cost.

This is a repeated development comparison. Further blind review and physical cuts are required before considering a new default.

## Development observations

The first omission pass missed support runs tagged as fill. A second version cut a segment out of a continuing upright in M102. The final continuation check preserves the M102 geometry in balanced mode. Out of 46 balanced inputs, 36 retained multiple candidates, seven offered a sparser option, and nine selected different geometry from M. None selected omission in that run. Four of seven additional elegant trials chose omission. On L103 and K106 much of the gain comes from using more small stones. On K104 a more regular step comes with lower overlap. Keep the original alternatives accessible for visual comparison.
