# ADR 0112 – Separate visible spacing from the cutting profile

## Context

T improved spacing along existing rows but its balanced 101.6 mm heart used 370 SS10 stones. A different visual density changes both the number of rows and how they meet the silhouette. Changing the cutter allowance to control this would affect production geometry.

## Decision

Offer U as an explicit Auto row mode for filled artwork. Search across nearby target pitches and row directions on the original shape. Keep T as a validated fallback. Persist the requested visible gap separately. Use nominal stone diameters and a manually adjustable reference line for scale review.

## Consequences

The extra candidates add computation. Explicit spacing can give identical layouts across design styles. The development set used ten drawings in four input or stock configurations with equal weight per case. At a 2.4 mm target the mean absolute deviation of each stone's nearest visible edge gap, averaged by case, was 0.968 mm for area fill, 1.037 mm for T and 0.273 mm for U. U improved that measure in 32 cases and retained T on all eight crown and star cases. This metric measures agreement with the chosen target only.

For the balanced 101.6 mm SS10 heart U used 233 stones at 2.38 mm mean visible air. The two reference sheets list 236 and 262. The sheets label SS10 as 3.3 mm. The tested profile has 3.43 mm holes and a nominal visible diameter of 2.8 mm. Counts and screenshots cannot establish exact spacing, artistic preference or production readiness.
