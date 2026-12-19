# ADR 0116 – Use enclosed space to distinguish equally wide lines

## Context

X uses stroke width to prioritise rows. A wing and the outline around it can have the same weight. Some transparent colour illustrations lose all internal structure when flattened to a silhouette.

## Decision

Offer a separate Auto option. Use enclosed background on both sides of branches, a joint trial for similar short marks and conditional dark-outline extraction. Keep the requested stock and geometric constraints. Leave X available for direct comparison. Keep private illustration sources and generated comparison files local.

## Consequences

On 60 SS10 cases the area baseline, X and Y produced 51, 53 and 57 valid exports. All three produced 11 of the 12 additional cases selected after tuning. Six dual-size repeats yielded 5, 6 and 6. All 178 exports passed geometric readback. The 21 monochrome vector results matched X. Among seven colour illustrations with both outputs, mean dark-pixel recall within 1.2 mm of a stone rose from 52.02% to 93.84%. Among 25 uniform-width icons it fell from 93.45% to 89.53%. In an exploratory subset of 17 manually selected details, direct centreline coverage increased from 57.44% to 61.18%. These measures have different denominators. A pair can straddle the original short stroke. Geometry alone cannot decide which mark has semantic importance. Human preference and physical production remain unverified.

## Baseline clarification for the plan-v2 comparison

The historical area result above describes Fill areas. A fresh upload in 12df8c5 starts on Follow lines like gallery shapes (curves), balanced, SS6 + SS10, free choice. Record this separately from a controlled SS10 run, a forced two-size repeat and the area, weight and focus alternatives. A saved recipe without autoRows can still resolve to area for compatibility.
