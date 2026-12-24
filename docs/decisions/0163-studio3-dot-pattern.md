# 0163 · Preserve existing dot layouts in Studio 3

## Context

A raster preview can already encode a finished stone layout. Reapplying a fill or tracing each circle can change counts, close gaps and blur the expression in portraits. The diameter drawn in a preview can differ from both the visible stone and the hole required by a cutter.

## Decision

Recover centres directly from contrasting filled marks using eight-connected components and weighted centroids. Keep source analysis separate from physical fitting. Calculate the smallest safe uniform scale from the closest pair and calibrated pitch. Offer an explicit compact fit with bounded movement, preserving every detected point and validating the resulting spacing. Report the actual dimensions and maximum shift. See the [dot pattern specification](../STUDIO3_DOT_PATTERN.md).

## Consequences

Input stays local. The same recognised pattern can be fitted for multiple sizes without decoding it again. Calibration controls every cutting hole. Uniform scale preserves all relative positions. Compact fitting can exceed the target when a design is too dense. Ambiguous images can still use existing raster treatments. A count and preview check remains necessary because touching marks and small printed details can be difficult to distinguish.
