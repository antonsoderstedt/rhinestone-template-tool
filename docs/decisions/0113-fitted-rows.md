# ADR 0113 – Keep fitted rows optional after the first held-out trial

## Context

U could leave the crown and star in dense fallback layouts when an inset contour retreated too far from a tip. Cropping a regular grid can also leave variable spaces next to the rim.

## Decision

Offer V after U as an explicit Auto option. Compare span fitting, anchored tips and local gap repairs. Retain the material profile, neighbouring-part checks and final validation. Keep production defaults unchanged.

## Evidence

Before running V, freeze 50 glyphs from five locally installed symbol fonts, separate from the 46 development cases. The manifest digest was 55442ce599e83269c7342796d1a3d6f8dc39d2aa7ef4e5a9d4a0e604838ce676. Include 40 vector and 10 raster inputs at 82–116 mm, balanced style and 2.4 mm requested visible spacing for U and V. Score against a separate rasterisation of the source at four samples per mm on each axis. Measure the intersection over union of the mask and nominal stone disks expanded by 1.2 mm. Count a severe void beyond 2.4 mm from a nominal stone edge. Weight cases equally.

Area fill produced 38 valid results, U and V each 42. V changed 25 of the 42. Across these 42 the mean absolute nearest-edge error fell from 0.489 to 0.417 mm, severe void area fell from 0.679% to 0.590% and mean overlap fell from 77.30% to 75.95%. Seven overlap scores gained more than one percentage point and six lost more than one. The overlap metric favours dense fills. All eight failures had multiple subpaths. Secondary retries at increased width or with SS6 recovered four distinct inputs and did not replace baseline outcomes.

## Consequences

The experiment measures symbol rendering under a specific profile. It does not certify performance on arbitrary uploads. The visual review was a single model assessment with labels hidden. No external panel or physical transfer has been completed. Keep this bank as regression data after review and use fresh artwork for the next acceptance test.
