# ADR 0103 – Plan whole rows in Auto O

Accepted for the optional pilot only.

## Decision

Use the validated geometry proposed by N as the baseline for free choice. Compare that drawing with independent row plans. The plan selects a transverse count and margins before sampling individual centres. A fallback can fit uninterrupted runs to those guides when replacing an entire arrangement would lose a feature. The size policies for singles and mandatory mixes remain those of N. Preserve user locks and repeated components. Keep the read-only N comparison in the selected design style and retain Solid as default.

For painted strokes form offset curves using smoothed tangents in millimetres. Pair compatible directions at forks. Fit each lane independently by arc length with alternate counts and phases. Check snapped chords, ends, crossings and clearance to earlier lanes. For general masks plan distance contours from width, splitting at necks and testing a medial run when the innermost offset would collapse. Tapered shapes and intersections can still defeat the estimate of width. Exclude small accents, repeated regions, very large components and over-budget searches. Portions of a common clipped source must keep their size together.

Use the shared negative-space field from M to reserve visible stone radius plus a margin in channels and enclosed voids. The regular margin is 0.045 of the smaller pitch and the more open variant uses 0.18 with wider transverse spacing. Keep existing openings, component quality, cross-layer gap and proof checks. Compare complete valid layouts by shape error, balance, rhythm, profile distance and style. A small cost of 0.0001 for changing the baseline breaks near ties in favour of N. No report annotations or original study stones are used as placements.

## Reference data

Run `node --import tsx scripts/evaluation/calibrateO.ts <local-analysis.json>` on the prior local bundle analysis. Use the same SVG and glyph selection, duplicate filtering and eight excluded stone counts as N. Measure each template at its median nearest step. For a generated drawing use the median recommended size pitch. Link neighbours within 1.32 steps. A chain of six distinct centres must continue with a cosine above 0.93 and adjacent step changes below 0.19 pitch. Estimate transverse spacing across these chains. Peel exposed centres twice using angular gaps around each centre to measure the proportions on the rim and in the core.

The three groups contain 1,456, 469 and 399 measurement profiles, grouped by the fraction of stones with at most two links. Keep only the median vectors in the engine. Use the local group to plan spacing and the N group to judge whole drawings. The reference loss combines absolute deviations of rim and core shares with a shortfall in long runs. Profiles approximate structure. They can reward grids and do not establish aesthetic preference or recognize a depicted subject.

## Verification

Run `node --import tsx scripts/evaluation/stageO.ts [private-jobs.json] > results.json`, then `node --import tsx scripts/evaluation/reportL.ts results.json output-dir [private-jobs.json]`. Keep private inputs and reports local. The frozen bank adds six development motifs to M. Compare N and Solid with archived geometry. Compare only verified exports in paired results. The selected O project is tested through proof export. Other candidates are for visual review. The O report includes stroke padding when mapping control points. The existing 15 trial jobs are unchanged. Further visual review on unfamiliar designs and physical trials are required before rollout.
