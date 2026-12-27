---
name: studio3-cut
description: Audit Rhinestone Studio stone layouts, portrait detail and cut-ready SVG geometry in physical millimetres.
---

## Preflight

Start from `docs/RHINESTONE_ENGINE_SPEC.md`. Use small isolated fixtures, a crowded SS6 portrait, mixed diameters, mirrored design, a locked layer and a tiled export. Compare two conversions with identical options. For portraits, include a pair of narrow negative gaps and a one-stroke line. Count hits as well as spurious stones in the openings.

Parse the output separately from the generator. Check width and height in mm against viewBox, one circle per intended hole, circle diameter against the active hole calibration, and bounds and minimum edge separation after all transforms. Match layer counts, side and sheet coordinates. Keep HTV contours and calibration marks separate from the hole count. Never export a raster preview as a cutting template.

Run `npx vitest run studio3EngineCut studio3Portrait studio3Mat studio3Production`. Distinguish numerical checks from actual cutting, brushing and transfer on the intended material.
