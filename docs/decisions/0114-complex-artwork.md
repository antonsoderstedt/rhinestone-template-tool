# ADR 0114 – Interpret rejected parts before composing rows

## Context

Eight of the 50 V cases produced no template at the specified size. A single illegal centre near a protected opening could discard a whole drawing. Narrow detached strokes could be classified as accents, and border removal could erase tightly cropped ink.

## Decision

Offer W for uploaded artwork. Repair invalid centres and follow the medial graph when a narrow part lacks a suitable row. Fit short rows between neighbours when necessary. Recover cropped silhouettes only after empty extraction. Retain the physical checks, V finishing passes and the default mode. Do not silently change the width or inventory.

## Evidence and limits

The 50 known cases produced 38 valid area layouts, 42 V layouts and 50 W layouts. On 20 additional multi-contour glyphs selected before running the three engines, results were 15, 17 and 19. All 59 previously successful V outputs matched W in coordinates and hole diameters. The 181 exported templates passed an independent XML geometry check with at least 0.508 mm edge separation. One tight raster case still failed at 82 mm with SS10. The extra layouts can obscure line weight or merge neighbouring details. Glyph tests cannot establish visual preference or physical production quality. Keep W optional.
