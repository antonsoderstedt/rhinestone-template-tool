# Rhinestone Engine Specification

## Purpose

The rhinestone engine is the core algorithmic component of the tool. It takes a set of SVG paths (in millimeter coordinates) and a stone size, and returns the exact positions of every rhinestone that fits inside those paths without overlapping.

The engine is a **pure TypeScript library** with no UI, no DOM, and no external runtime dependencies. It must be independently testable.

---

## Stone Sizes

Stone sizes are `SS6`, `SS8`, `SS10`, `SS12`, `SS16`, `SS20`. Physical stone
diameter is generic per size (`profiles/stoneSizes.ts`); the **hole diameter**
actually cut is material-specific and lives on the material profile's
`holePresets` (see `MAGIC_FLOCK_HOLE_PRESETS` in
`profiles/materialProfiles.ts` and ADR 0004) — do not hand-maintain a second
copy of these numbers here. Call `getRecommendedHoleDiameter(stoneSize, materialProfileId)`
for the current authoritative value; do not hardcode hole diameters elsewhere.

SS12 has no verified vendor source and is marked `status: 'provisional'` —
treat it as a starting point requiring physical calibration, never an
official default.

> **Hole diameter** is smaller than physical stone diameter to ensure the stone snaps in.
> **Minimum center-to-center gap** is derived dynamically — see Collision Detection below — not a fixed per-size constant.

---

## Grid Generation

Stones are placed on a **hexagonal close-pack grid** (offset rows), which maximizes fill density.

Given a stone size `s` and row height factor `h = s * sqrt(3) / 2`:

- Row spacing: `h + gap`
- Column spacing (even rows): `s + gap`
- Column spacing (odd rows): offset by `(s + gap) / 2`

The grid covers the entire bounding box of the input paths. Positions outside the paths are discarded in the filter step.

---

## Collision Detection

After grid generation, every candidate position is checked against every already-accepted position. A position is accepted only if:

```
distance(candidateCenter, acceptedCenter) >= holeRadiusA + holeRadiusB + minimumEdgeSpacingMm
```

This is `getMinimumCenterDistance(holeRadiusAMm, holeRadiusBMm, materialProfileId)` in
`profiles/materialProfiles.ts` — the hard physical safety floor, used by collision
detection, automatic placement, and export validation. It is symmetric and handles
mixed stone sizes correctly (e.g. an SS6 hole next to an SS20 hole). `minimumEdgeSpacingMm`
(0.508 mm for Magic Flock) is defined per material profile (see `docs/MATERIAL_PROFILES.md`
and ADR 0004). `getRecommendedCenterDistance` adds the profile's `spacingSafetyMarginMm`
on top of this floor for a comfortable default — always ≥ the physical minimum.

Collision detection must run even after path filtering, because grid positions near path boundaries may be closer than the grid spacing suggests when both paths and offset grids are involved.

### Gap semantics

The engine distinguishes between true overlap and a tight but non-overlapping gap:

- `STONE_OVERLAP`: edge gap < 0 mm. Always a blocking error.
- `STONE_TIGHT_GAP`: 0 <= edge gap < `minimumEdgeSpacingMm`. A blocking error for user-generated templates, a warning for vendor-authored templates (`template.source = 'vendor'` or metadata source `vendor`).

The measured gap is computed in millimeters from the center distance of the two holes:

```
measuredGapMm = centerDistanceMm - (radiusA + radiusB)
```

This value is carried on validation issues and surfaced in user copy as `"Stones 12 and 13 are 0.35 mm apart (minimum 0.51 mm)"`.

---

## Path Fill Filter

A candidate position (center point) is included in the output if and only if:

1. The center point is **inside** at least one of the input paths.
2. The full circle (center ± stoneRadius) does not extend outside any containing path by more than the allowed bleed margin.
3. No collision with an already-accepted position.

### Point-in-Path Algorithm

Use the **even-odd ray casting algorithm** applied to the path's SVG path data converted to a sequence of line segments and Bézier curves. The test must handle:
- Closed subpaths
- Compound paths (multiple subpaths = holes)

---

## Calibration Offsets

The material profile includes a `calibrationOffset` object:

```typescript
interface CalibrationOffset {
  holeDiameterAdjustment: number;  // mm, positive = larger hole
  spacingAdjustment: number;        // mm, positive = more gap
}
```

These offsets are applied before grid generation and collision detection. They are derived from a physical calibration print (see `docs/CALIBRATION_PLAN.md`).

---

## Determinism Guarantee

The engine must produce **byte-identical output** for identical inputs. This means:
- No `Date.now()`, `Math.random()`, or non-deterministic iteration.
- Positions in the output array are always sorted by `(y, x)` in ascending order.
- Floating point operations use a fixed precision (4 decimal places in mm).

---

## Module Boundaries

```
/src/lib/rhinestone-engine/
  index.ts              — Public API (re-exports only)
  types/                — Interfaces, enums, constants
  profiles/             — Stone size data, material profiles
  geometry/             — Grid gen, collision, path fill, point-in-path
  export/               — SVG construction (circles → SVG string)
  calibration/          — Calibration sheet generator
```

No module in `/src/lib/rhinestone-engine/` may import from `/app/`.

## Letter stencils: extra card height

`cardExtraHeightMm` (default 0, never negative) is added to the common card height; the letters move down by half of it, so the space is split above and below them. Cards stay equal in height.

## Typed stone distance

`clampCustomSpacing` (`spacing/density.ts`) holds a typed centre distance at `minimumCentreDistance` for the stone (also when the field is empty). The editor applies it before generating; `getDensitySpacing` itself still refuses smaller values.

## SVG export grouping (`export/svgExport.ts`)

Stones that belong to a piece are written in a `<g id="piece-N">` of their own, in the order of their first stone: a stencil card (its frame rect in the same group), a letter (`metadata.piece`, set by the stone-font, SVG-alphabet and dot-matrix generators), a motif (`metadata.motif`), or a kept part of the design (`metadata.partId`). The piece is saved with editable stones. Stones without a piece stay in `<g id="stones">` and other frames in `<g id="cuts">`. Holes remain `<circle>` elements; only the grouping differs. Outline-text letters are not yet split into pieces.

## Export QA Module

### Why export readiness is required before production cutting

A template that fails readiness checks will produce a cut file that:
- Has overlapping holes (tears the flock)
- Has zero stones (cuts nothing)
- Uses the wrong coordinate unit (wrong physical scale)
- Has collisions that split the material bridge between holes

`checkExportReadiness` catches all of these problems before the SVG is exported.

### `checkExportReadiness(template, options?)`

Checks a `RhinestoneTemplate` against the material profile and physical constraints.

**Errors** (block export — `ready = false`):
- `INVALID_UNIT`: unit is not `"mm"`
- `NO_STONES`: template is empty
- `INSUFFICIENT_STONES`: fewer than `minStoneCount`
- Validation errors from `validateRhinestoneTemplate` (duplicate IDs, invalid hole sizes, `STONE_OVERLAP`, `STONE_TIGHT_GAP` for user-generated templates, legacy `STONE_COLLISION` alias)

**Warnings** (do not block export):
- `REQUIRES_CALIBRATION`: material profile needs physical calibration
- `EXCEEDS_MAX_WIDTH`/`BELOW_MIN_WIDTH`: physical size out of range
- `EXCEEDS_MAX_HEIGHT`/`BELOW_MIN_HEIGHT`: same for height
- `UNSUPPORTED_STONE_SIZE`: stone size not in material profile's supported list
- `HIGH_STONE_COUNT`: more than `HIGH_STONE_COUNT_THRESHOLD` (1500) stones — slow to cut, weed and set
- `EXCEEDS_MAT_SIZE`: the physical size does not fit the largest Cricut mat (12 × 24 in, usable 292.1 × 596.9 mm) in either orientation. A design that fits a 12 × 24 mat but not a 12 × 12 one gets no readiness issue; the export dialog and the Quick fixes panel say which mat it needs
- `STONE_TIGHT_GAP` on vendor-authored templates

**Info** (always present):
- `PHYSICAL_SIZE`: estimated output dimensions including hole radii

The summary object includes `widthMm`, `heightMm`, `stoneCount`, `materialProfileId`, `cutter`, `stoneSizes`, `hasCollisions`, `hasCalibrationWarning`.

### Mat fit, stone estimate and spacing auto-fix (Phase 12, ADR 0016)

All pure, deterministic and in millimetres.

- `sizing/matFit.ts`: `getMatFit(widthMm, heightMm)` → `fits-12x12 | fits-12x24 | too-large | unknown` (both orientations tried, rotation reported);
  `getFitToMatScale(widthMm, heightMm, mat, marginFraction?)` → the largest uniform scale ≤ 1 at which the size fits `'12x12'` or `'12x24'`.
  Stones are **not** squeezed closer to fit a mat: the UI regenerates the design smaller by changing the producing tool's target size.
- `estimate/stoneEstimate.ts`: `estimateStoneUsage(stones, { wastePercent = 10, packSizeStones = 144, pricePerPackBySize })` →
  per stone size: count, count plus spare (rounded up), gross (2 decimals), whole packs and cost. A size with no price has no cost and
  the engine never supplies a price; `totalCost` is `null` without any price and `costComplete` is false while some sizes are unpriced.
- `spacing/autoFix.ts`: `autoFixSpacing(template, { minGapMm })` runs `resolveStoneSpacing` (strategy `nudge`) on an existing
  template and reports `issuesBefore`, `movedStoneCount`, `removedStoneCount`, `maxDisplacementMm` and `remainingIssues` from a fresh
  `validateRhinestoneTemplate`. A clean template is returned as is. Collision detection is not bypassed.

### Calibration gate and the uncalibrated override (UI contract, decision D2)

`REQUIRES_APPROVED_CALIBRATION_PROFILE` is an engine-level error, but the UI treats it as a *separate export step*, not
a design error (`summarizeExportStatus` → `needsCalibration`, `designErrors`). The Export action (`getExportGate`) behaves as follows:

- Real design errors (overlap, invalid holes, ...) always block and can never be overridden.
- When calibration is the only blocker, the user may choose **"Export anyway (uncalibrated) — I understand"**.
  This calls `createBasicSvgExport(template, { uncalibratedOverride: true })`, which adds
  `data-calibration="uncalibrated-override"` to the root `<svg>` and a note to `<desc>`. Geometry is unchanged, and the file stays
  Cricut-safe (mm size, circles only, no `<use>`, no nested `<svg>`, no opacity). The download is named `<name>-uncalibrated.svg`.
- Confidence labels are honest: the software verifies geometry only, so it reports "Design checks passed",
  "Uncalibrated defaults", "Needs review" or "Blocked" (`getExportConfidence`) — never "high confidence" for the physical cut.
- Approving a calibration profile is self-attested ("not verified by software"); the UI requires the user to confirm the
  stone fit before the Approve button is enabled.

### Calibration sheet special case

Calibration sheets intentionally trigger the `REQUIRES_CALIBRATION` warning (since calibrating IS their purpose). Because warnings do not block export (`ready = true` when only warnings exist), calibration sheet downloads are never blocked.

---

## Spacing / Density Module

### Why density controls matter

Stone spacing directly affects both material safety and visual quality:
- Too close (below `minCenterDistanceMm`): holes merge, material tears.
- Too loose: wasted material, gaps visible in the design.
- `dense` mode intentionally approaches the minimum but is **always clamped** so the output is safe to cut.
- `custom` is validated against the physical minimum before the template is created.

### `getDensitySpacing(options)`

| Preset | Spacing | Notes |
|--------|---------|-------|
| `safe` | recommended + 0.25 mm | Conservative extra gap |
| `standard` | recommended center distance | Default |
| `dense` | recommended − 0.15 mm, clamped to `minCenterDistanceMm` | If clamped, `warning` is set |
| `loose` | recommended + 0.5 mm | Open/decorative designs |
| `custom` | caller-supplied | Validated against `minCenterDistanceMm`; throws if too small |

The `recommendedCenterDistanceMm` is `minCenterDistanceMm + spacingSafetyMarginMm` (from the material profile). The `minAllowedSpacingMm` is just `minCenterDistanceMm` (the bare physical minimum).

### Template metadata

When a density preset is used, the template metadata includes:
- `densityPreset`: the preset name
- `resolvedSpacingMm`: the actual spacing used
- `densityWarning`: present only if dense was clamped

For spacing auto-fixes, `resolveStoneSpacing(template, { minGapMm, strategy: 'nudge' })` returns a new template with deterministic metadata:

- `resolvedSpacingMm`
- `spacingStrategy`
- `movedStoneCount`
- `removedStoneCount`
- `maxDisplacementMm`
- `resolutionPasses`
- `tooDenseForStoneSize`

### Rhinestone font scale (`rhinestoneFont/glyphExtraction.ts`, ADR 0018)

`layoutRhinestoneFontText` converts font units to millimetres with `scale = targetStoneSizeMm / nativeDiameter`, where
`nativeDiameter = measureNativeStoneDiameterFontUnits(font, text)`: the median diameter of the circular contours of the glyphs of
the typed text. The stones the font draws therefore get exactly the target diameter, and the spacing between stones, advance
widths and line height scale with them, so a font designed with separate stones stays separate. TRW Clean Stone's 72 font units
is used only when the text has no measurable stone.

### `enlargeToCuttableSpacing(template, { minGapMm })` (stone fonts, ADR 0018)

Vendor rhinestone fonts are often artwork made of dots that overlap on purpose, so the holes of a template made from them
would merge and cannot be cut. `hasOverlappingStones(stones)` detects this. `enlargeToCuttableSpacing` then enlarges the
whole layout, about its top-left corner, by `scale = max(1, (maxHoleDiameter + minGapMm) / p5NearestNeighbour * 1.002)`
(the 5th percentile of each stone's nearest-neighbour distance, so one odd pair does not blow the design up), keeps every stone
and every hole size, and finally runs `thinStonesToSpacing` to drop the few stones still closer than `minGapMm` (walking the
stones in their original order, keeping a stone only if it is far enough from all kept ones). A layout with no overlaps is
returned unchanged (same object, `scale` 1). The result records `metadata.enlargedByFactor`. Pure and deterministic.
It is **never applied automatically**: stone fonts are shown as drawn. The editor offers it as a user-chosen, undoable quick fix
("Enlarge ×N to make cuttable") when a dry run gives a factor of at least 1.3. `createRhinestoneFontTemplate` is unchanged.
TRW Clean Stone, whose stones do not overlap, is unaffected.

### `resolveStoneSpacing` final algorithm

1. Sort stones in stable order (`id`, then `y`, then `x`).
2. Build a spatial hash grid and find violating pairs (`edgeGapMm < minGapMm`) in O(n)-style neighborhood scans.
3. Run iterative relaxation (max 500 passes):
   - For each violating pair, compute the separation direction.
   - Accumulate displacement vectors for both stones.
   - Apply all displacement vectors simultaneously.
   - Identical centers use a deterministic direction derived from stone IDs.
4. If violations remain after the pass cap, remove the lesser stone for each remaining pair as a last resort (`remove-lesser` fallback).

The resolver is pure, deterministic, and idempotent. A valid input returns unchanged coordinates.

### Editor application scope

Automatic spacing resolution is applied only to generated templates:

- text (outline + dot-matrix)
- artwork fill (`svg`)
- SVG alphabet text (`svg-alphabet`)
- letter stencil (`letter-stencil`)

Automatic spacing resolution is intentionally **not** applied to:

- `grid` tool output
- `template-import` output
- vendor-authored templates (`source: 'vendor'`)

---

## Sizing Module

### Why physical size matters

An uploaded SVG or polyline may have arbitrary coordinate values — user units with no defined physical scale. Without scaling, a 10-unit-wide SVG would place stones at 10mm spacing, a 1000-unit-wide SVG at 1000mm. Physical size controls allow the user to say “make this design 80mm wide” before stones are sampled.

### `calculatePolylineBounds(polylines)`

Returns the axis-aligned bounding box of all points across all polylines in mm.

### `scalePolylinesToFit(polylines, options)`

Scales all polylines to fit a target physical size:

- Only `targetWidthMm`: scale both X and Y uniformly to hit the target width.
- Only `targetHeightMm`: scale both X and Y uniformly to hit the target height.
- Both + `preserveAspectRatio: true` (default): scale by the smaller factor (no distortion).
- Both + `preserveAspectRatio: false`: scale X and Y independently (stretches to fill).
- After scaling, the top-left is moved to (`originXmm`, `originYmm`) (default 10, 10).

Input polylines are never mutated. Output is a new array with rounded (4dp) coordinates.

### `getTemplatePhysicalSize(template)`

Returns `{ widthMm, heightMm }` measured from stone hole circles (includes radius). This is an estimate — actual cut dimensions depend on calibration.

### Split module: `planSplitForMat(template, mat, options?)` and `buildPartTemplate(template, plan, part)`

A design that does not fit one cutting mat is cut in parts. Cricut usable areas: 12 × 12 in = 292.1 × 292.1 mm, 12 × 24 in =
292.1 × 596.9 mm (the caller subtracts the export padding on each side, so the exported file, not just the stones, fits).

- **A stone is never cut.** Each stone goes whole to exactly one part, the side its centre is on. The union of all parts is
  exactly the input stones, each once; no stone is added, moved or resized.
- **Seams run between stones.** Along an axis the seam is searched in the window `[lo + (max − rMax) / 2, lo + max − rMax]`
  (`lo` = start of the remaining stones, `max` = mat length on that axis, `rMax` = the largest stone radius) in steps of
  0.25 mm; the position crossed by the fewest circles wins, and the farthest position that no circle touches ends the search,
  so there are as few parts as possible. Seam crossings (circles a seam passes through, kept whole on one side) are reported.
- **Order:** columns by X first, then rows by Y within each column. Both orientations of the mat are tried; the one with fewer
  parts, then fewer crossings, wins. A part that only fits turned 90° reports `needsTurn`.
- **Every part fits the mat**, radii included. If the stones are larger than the mat can hold (`maxLen <= 2 × rMax`), the plan
  reports `splittable: false`. A design that already fits returns one part and `fitsWhole: true`. An empty template returns no
  parts.
- Pure and deterministic: millimetres, no randomness, no clock. Cut shapes belong to the whole design and are dropped from the
  parts (the UI says so).
- Each part keeps the original coordinates, so its offset from the design's top-left is `part.minX/minY − design minX/minY`;
  the app writes these offsets, the part sizes and a "turn 90°" hint into `<name>-layout.txt` inside the zip.

---

## Artwork Solid Look: Interior Pattern (`artwork/interiorPattern.ts`)

`createArtworkTemplate` with `look: 'solid'` (one stone size) fills each colour layer in one of two ways, chosen by `interiorPattern`:

- `rows` (default): one edge row, then a lattice for the remainder, evened out by `relaxFill`. Unchanged.
- `square`, `hex`, `diagonal`, `scatter`, `stripes`, `stars`: one edge row (`layoutRows`, no remainder fill), then `layoutInteriorPattern` lays the pattern over the inside. `relaxFill` is not run, because it would even the pattern out and destroy it.

`layoutInteriorPattern(field, edgeStones, options)` is pure and deterministic. `square` is a grid of pitch `pitchMm`; `hex` is offset rows (row step pitch times sqrt(3)/2, every second row shifted by half a pitch); `diagonal` is a square grid turned 45 degrees (every second cell of a grid with step pitch/sqrt(2)). `stripes` is the square grid with every third row left out (two rows, one gap). `stars` puts a stone with six around it (at distance pitch) on an offset grid with spacing 3.2 times the pitch. `scatter` is dart throwing over the cells inside the shape in an order shuffled by a seeded generator (mulberry32, `patternSeed`, default 1): the same seed gives the same stones, and `Math.random()` is never used.

A pattern stone is kept only when its centre is at least half a hole inside the edge and at least `max(minCentreDistanceMm, 0.85 * pitchMm)` from every other stone (the edge row included). So the collision floor is never broken, and a stone that would squeeze against the edge row is dropped instead of placed. The option is ignored for the `outline` and `rows` looks and for the two-size solid fill (`edgeStoneSize`). It is saved in the project file as `interiorPattern` and in the template metadata when it is not `rows`.

## Fill Mode Module (v1)

### Overview

Fill Mode places stones inside closed polygon shapes using a deterministic grid.
Three modes are available:
- `'outline'` (default): stones along polyline paths (existing behaviour)
- `'fill'`: stones inside closed shapes only
- `'outline-fill'`: both outline and fill, deduplicated with a global collision filter

Fill only works well on **closed** polylines (`closed: true`). Open polylines are silently
skipped for fill generation.

### Why fill output needs export readiness validation

Fill stones are generated from a regular grid — not from physical measurements. The grid
spacing uses the same density presets as outline mode, but the collision filter is a
greedy Euclidean pass, not a physical cut simulation. Export readiness validation catches
any residual overlaps and flags templates with too few or too many stones.

### `pointInPolygon(point, polygonPoints)`

Ray-casting (Jordan curve theorem) implementation. Deterministic, no randomness.
Returns `true` for strictly-inside points. Boundary behaviour is unspecified.

### `generateFillPointsForClosedPolyline(polyline, options)`

Candidates are placed on a regular grid starting at (bounds.minX + spacing/2, bounds.minY + spacing/2).
Each candidate is tested with `pointInPolygon`. Optional `insetMm` applies an additional edge-distance filter.

Patterns:
- `'grid'`: uniform rows and columns
- `'offset-grid'`: every odd row is shifted right by spacing/2 for denser, more natural coverage

### `createPolylineFilledRhinestoneTemplate(options)` pipeline

```
For 'outline':      → createPolylineRhinestoneTemplate (unchanged)
For 'fill':         → generateFillPointsForClosedPolylines
                    → stone id: {size}-fill-f{N}
                    → global greedy collision filter
                    → createRhinestoneTemplate
For 'outline-fill': → createPolylineRhinestoneTemplate (outline stones)
                    → generateFillPointsForClosedPolylines (fill stones)
                    → combine (outline first)
                    → global greedy collision filter
                    → createRhinestoneTemplate
```

### Cross-mode collision filter

Same algorithm used in `createOutlineTextTemplate`: O(n²) greedy pass,
keeps each stone only when its centre is ≥ holeDiameterMm from all kept stones.
Outline stones have priority (they come first in the combined array).

### Future phases

- Better edge inset (insetMm ≈ holeDiameterMm/2)
- Hole-aware fill (avoid placing fill stones over existing holes)
- Manual fill cleanup tool
- Advanced packing: hex grid, circular offset
- Fill for non-convex polygons via winding-number rule

---

## Font Outline Text Module (v1 — Font Outline Foundation)

### Font coverage (`textOutline/fontLoader.ts`, ADR 0017)

`loadOutlineFont(fontId, options?)` parses a font once (cached) and checks coverage on every call:

- Always required: `A–Z a–z 0–9`. A font without them is broken and is rejected.
- Extended set `Å Ä Ö å ä ö` and ` .,!?-_`: required by default (HTV keeps this rule), but with
  `allowMissingExtendedCharacters: true` (used by `createOutlineTextTemplateAsync`) a font that lacks them still loads.
- `findUnsupportedCharacters(font, text)` lists the characters of `text` with no glyph (whitespace ignored).
  `createOutlineTextTemplateAsync` throws `Font X has no glyph for: … Remove … from the text or choose another font.` when the typed
  text needs a glyph the font lacks; text the font can draw is generated normally.

### Why TTF/OTF is deferred

Real font parsing requires either shipping a large WebAssembly binary (HarfBuzz ~2MB)
or a JavaScript font parser. Both increase bundle size and introduce file-upload
attack surface. The built-in vector font proves the complete end-to-end pipeline
(outline → polyline → stones → validated SVG) without any dependency risk.

Future phases: real font parsing, font upload, fill mode, centerline mode, better
kerning, text warping.

### Font file integrity (`textOutline/fontInspection.ts`)

`inspectFontBytes(bytes)` is a pure check run before a font is used or added (import script, upload, `npm run audit:fonts`).
It reports: `woff-length-trailing-bytes` (header declares fewer bytes than the file has; browsers refuse it; repairable with
`repairFontBytes`, which trims to the declared length), `woff-truncated` (not repairable), `unparseable`, and `no-outlines`
(none of `A a O o 1 S` has an outline, e.g. an empty glyph table). It does not change how outlines are converted to stones;
it only decides whether a font file may enter that pipeline.

### Built-in Vector Outline Font

```
id:         built-in-vector-outline-v1
unitsPerEm: 100
glyphs:     A–Z, 0–9, space, . , ! ? - _
fallback:   ?
```

Each glyph is stored as one or more stroke `Polyline` objects in font units (0–100 per em).
Coordinate convention: x ∈ [5, 75], y ∈ [5, 90], advanceWidth ≈ 42–80 units.

Lowercase input is mapped to uppercase glyphs. Unknown characters use the `?` fallback.

### `getVectorGlyph(character)`

Lookup order: as-is → uppercased → fallback `?`.

### `createOutlineTextTemplate(options)` pipeline

```
text.split('\n')             → lines
lines[i].split('')           → characters
getVectorGlyph(char)         → VectorGlyph (font units)
glyph.polylines.map(scale)   → Polyline[] in mm  (scale = fontSizeMm / unitsPerEm)
offset by (currentX, lineY) → positioned polylines
align offset per line        → center / right shift
scalePolylinesToFit          → optional physical size scaling
createPolylineRhinestoneTemplate  → samples stones along outlines
global cross-stroke filter   → removes stones overlapping ANY previous stone
createRhinestoneTemplate     → final RhinestoneTemplate with metadata
```

### Cross-stroke collision filter

The per-polyline greedy filter in `pathTemplate.ts` prevents within-stroke collisions
but cannot prevent collisions between strokes sharing endpoints (e.g. H's spine/crossbar
junction) or between non-adjacent stones on a zigzag path (e.g. M's valley peaks).

`createOutlineTextTemplate` applies a global O(n²) greedy pass after all stones are
collected: a stone is kept only if its center is ≥ `holeDiameterMm` from every
already-kept stone.

### Metadata attached to every outline text template

```typescript
{
  generatedBy:        'createOutlineTextTemplate',
  text,
  fontMode:           'built-in-vector-outline-v1',
  fontSizeMm,
  preserveAspectRatio,
  align,
  letterSpacingMm,
  lineSpacingMm,
  // optional:
  targetWidthMm, targetHeightMm, densityPreset, customSpacingMm
}
```

### Future phases

- Real TTF/OTF font parsing (opentype.js or HarfBuzz WASM)
- Font file upload (drag-and-drop .ttf / .otf)
- Fill mode (stones fill glyph interior)
- Centerline mode (stroke centreline only)
- Better kerning / pair-adjustment tables
- Text warping / path text

---

## Manual Stone Editor Module (v1)

### Architecture

All editing logic is pure and deterministic. React state holds a `TemplateEditHistory`; each edit creates a new template via engine functions.

### Undo/Redo

```
commitEditedTemplate(history, nextTemplate)  → new history (past + present, future cleared)
undoEdit(history)                            → restores previous present; pushes current to future
redoEdit(history)                            → re-applies most-recently-undone state
```

All operations return new history objects — nothing is mutated in place.

### Stone operations

| Function | Description |
|---|---|
| `addStoneToTemplate(t, stone)` | Appends stone; throws on duplicate id, invalid dimensions |
| `removeStoneFromTemplate(t, id)` | Removes stone; throws if id not found |
| `generateManualStoneId(t, prefix?)` | Returns next `manual-N` id deterministically |
| `createStoneAtPoint(options)` | Creates a Stone at given mm coordinates (does not add it) |
| `applyTemplateEditOperation(t, op)` | Dispatches to add/remove |

### Edited template metadata

```typescript
metadata: { edited: true, editMode: 'manual-stone-editor-v1', ... }
```

### Limitations (v1)
- No drag/move
- No multi-select
- No saved editor sessions

---

## Text Layout Module (Layout v2)

### Why dot matrix text remains deterministic

Dot-matrix text uses a fixed 5×7 bitmap glyph per character. Every stone position is deterministic given the same input parameters. This makes it safe to test, reproducible, and calibration-friendly. Real font-outline text (converting vector letterforms to stone fills) requires the path-fill algorithm and is deferred.

### New layout options in v2

| Option | Description | Default |
|--------|-------------|-------|
| `align` | `left` / `center` / `right` for multiline text | `left` |
| `letterSpacingColumns` | Empty dot columns between characters | `1` |
| `lineSpacingRows` | Empty dot rows between lines | `2` |
| `targetWidthMm` | Scale text layout to this width | unset |
| `targetHeightMm` | Scale text layout to this height | unset |
| `preserveAspectRatio` | Fit inside box without distortion | `true` |

### `textLayout.ts` functions

- `calculateDotMatrixTextLayoutBounds` — returns natural bounding box (mm) of the text block
- `alignDotMatrixLine` — returns x offset (column units) for a given line alignment
- `computeTextScaleFactors` — returns `{scaleX, scaleY}` to fit text into a target box
- `scaleDotMatrixTextPoints` — applies scale factors to 2D point arrays

### Template metadata

Templates now include: `align`, `letterSpacingColumns`, `lineSpacingRows`, `resolvedTextWidthMm`, `resolvedTextHeightMm`.

---

## Polyline Cleanup Module

### Why cleanup improves rhinestone placement

SVG logos and paths converted to polylines often contain:
- Duplicate or near-duplicate consecutive points (from rasterized paths or imprecise editors)
- Very short segments (< 0.25 mm) from over-sampled curves
- Tiny polylines (< 1 mm total length) from stray marks

Without cleanup, these artifacts cause:
- Multiple stones placed at the same position (collision errors)
- Dense stone clusters at segment boundaries
- Stray single-stone polylines that look like noise in the output

### Functions

| Function | Purpose |
|---|---|
| `removeDuplicatePolylinePoints(poly, tol)` | Removes consecutive points within `tol` mm |
| `removeShortPolylineSegments(poly, min)` | Removes intermediate points creating segments < `min` mm |
| `simplifyPolyline(poly, tol)` | Ramer-Douglas-Peucker simplification |
| `removeTinyPolylines(polys, min)` | Removes polylines with arc length < `min` mm |
| `cleanupPolylines(polys, options)` | Runs full pipeline; throws if all removed |

### Defaults (when `cleanup: true` in `svgStringToPolylines`)
- `removeDuplicatePoints: true`, tolerance 0.05 mm
- `removeShortSegments: true`, min 0.25 mm
- `simplify: false`
- `removeTinyPolylines: true`, min 1 mm

**Warning:** Cleanup does not replace manual design review. Complex logos should be simplified in a vector editor before upload. Cleanup is conservative by default.

---

## SVG Parser Module (Upload v2)

### Security model

Same as v1. The uploaded SVG is NEVER rendered. It is safety-validated, parsed into internal polylines, then discarded. Three new unsafe patterns added: `<style`, `data:`, `@import`.

### Supported primitives (unchanged from v1)

line, polyline, polygon, rect, circle, ellipse — see v1 section.

### Path commands (v2 expansion)

| Command | Description |
|---------|-------------|
| M/m/L/l/H/h/V/v/Z/z | Straight lines (v1) |
| C/c | Cubic Bezier (flattened to `curveSegments` points) |
| S/s | Smooth cubic Bezier (reflected control point) |
| Q/q | Quadratic Bezier (flattened) |
| T/t | Smooth quadratic Bezier (reflected control point) |
| A/a | **Not supported** — throws with clear message asking to expand arcs |

Curve smoothness is controlled by `curveSegments` (default 24). Higher = smoother.

### Transform support (v2)

Element-level `transform` attributes are now parsed and applied:
- `translate(tx [ty])` — shifts all points
- `scale(s)` or `scale(sx, sy)` — scales from origin
- `rotate(angle)` or `rotate(angle, cx, cy)` — rotation in degrees
- `matrix(a,b,c,d,e,f)` — raw SVG matrix

Compose order: left-to-right in attribute string (same as SVG spec). Throws on `skewX`/`skewY` and malformed matrices.

### svgUnits.ts (groundwork)

Provides `parseSvgViewBox` and `getSvgRootAttributes` for reading the root SVG's `viewBox`, `width`, and `height`. These are not yet used for coordinate rescaling but provide the foundation for future physical-size normalization.

---

## Template import page scale (`templateImport/templateImport.ts`)

`importRhinestoneTemplate` reads stones that are already placed as `circle`, `ellipse` or circular `path` elements. When the root
`<svg>` has a real-world `width` (mm, cm or in) and a `viewBox` in other units, the drawing is scaled by `width / viewBox.width`
so one unit is what the page says (a CorelDRAW export of `width="300mm"` with `viewBox="0 0 30000 29700"` is 100 units per mm).
Without a real-world width, viewBox units are read as mm, as before. The scale is opt-in (`applyPageScale`, on in
`createImportedTemplate`): the alphabet and letter-stencil readers are built on the old reading and keep it. See ADR 0030.

## SVG Import Module (v3, `svg/svgImport.ts`)

`importSvgArtwork(svgText)` reads an SVG as a viewer would, as far as artwork for stones needs, and returns `shapes` (document
order = paint order), the `viewBox`, `naturalSizeMm`, `userUnitMm` and plain-language `warnings`. `svgStringToPolylines` is a
thin wrapper that flattens the shapes to polylines (user units, one unit = one mm until the caller scales) and runs the
polyline cleanup.

- **Tree and transforms:** a tolerant tokenizer builds the element tree; the transform of every enclosing group is applied
  (`translate`, `scale`, `rotate`, `skewX`, `skewY`, `matrix`, lists). An unknown transform function is skipped with a warning.
- **`<use>` / `<defs>` / `<symbol>`:** local references (`#id`) are instanced with the use's `x`, `y` and transform; things
  only inside `defs` are not drawn; depth is limited to 8 and instances to 5,000.
- **Styles:** presentation attributes < `<style>` rules (tag, `.class`, `#id`, `tag.class`, by specificity then order) < inline
  `style`. Inherited: `fill`, `stroke`, `stroke-width`, `fill-rule`, `visibility`; `opacity` multiplies down the tree.
  Colours are normalised to `#rrggbb` (hex, rgb(), names). Gradients and patterns become one flat grey with a warning.
- **Visibility:** `display:none`, `visibility:hidden`, zero opacity, and shapes with neither a visible fill nor a stroke are
  skipped. Text is skipped with a message on how to convert it to outlines.
- **Paths:** M L H V C S Q T and elliptical arcs `A` (spec F.6, flags may be written without separators); extra pairs after
  `M` are line-tos; a subpath after `Z` starts at the previous start; a closed path that repeats its first point drops the copy.
- **Size:** `width` / `height` with units give `naturalSizeMm`; otherwise the viewBox at 96 dpi; `userUnitMm` is mm per user unit.
- **Refused (`findUnsafeSvgContent`):** `<script>`, `<foreignObject>`, `<image>`, entity declarations, event handlers,
  `javascript:`, `data:`, `@import`, any `href` or `url()` that does not start with `#`.
- Fill rule, stroke width (scaled by the transform) and opacity are kept on each shape for the colour-layer step.

## Artwork layout module (`artwork/`)

Replaces the clipped-grid fill and per-vertex offsets for SVG artwork. Everything works on a raster of the artwork, so
overlapping shapes, holes, touching letters and narrow necks need no polygon clipping.

1. **Layers (`layers.ts`)**: the imported shapes are scaled to the requested width and painted onto one grid in document
   order (a later shape covers an earlier one; an even-odd or opposite-winding hole shows what is underneath; strokes are
   painted as lines of their width with round ends). One mask per colour. White, and a first shape that covers 97 % of the
   artwork, are left out as background (with a reason) unless the user switches them on; if that would leave nothing, nothing is
   left out.
2. **Region field (`regionField.ts`)**: a mask becomes a signed distance field (exact Euclidean distance transform), in mm,
   positive inside. Cell size is the longer side / 1200 within 0.15-0.4 mm.
3. **Rows (`rowsLayout.ts`, `contours.ts`)**: row k is the iso-contour of the field at depth `edgeInset + k * pitch` (edge
   inset = half a hole, so stones lie just inside the edge). Each contour loop gets one stone at every corner (turn above 35°)
   and stones evenly spaced between, never closer than the pitch along the path. `rows` = 1 is the Outline look, a few rows the
   Rows look, `all` plus a hex lattice over what is left (points deep enough and clear of every stone) the Solid look.
   The lattice is tried at sixteen shifts (quarter-pitch steps) and the one that seats the most stones is kept, ties keep the
   centred one. A last pass then adds a stone wherever the deepest remaining point is still at least 0.82 of the pitch (never
   below the hard minimum) from every other stone, deepest first, so narrow parts (a star's arms, the band between two rows)
   are not left hollow. Still deterministic: candidates are sorted by depth, then y, then x.
   - A candidate closer than the minimum centre distance to a placed stone of the same row is merged with it (one stone halfway)
     when that keeps the spacing: on a part too narrow for two rows the two sides become one row down the middle.
   - Stones in a part that cannot hold a second row (`depth < inset + pitch / 2`) are moved uphill along the field to its
     ridge, i.e. centred, when that keeps the spacing.
   - Every stone is at least `hole / 2 - 1 cell` deep; no two are closer than `minCentreDistance` (hole + minimum edge gap).
4. **Template (`artworkTemplate.ts`)**: layers painted later are laid out first and lower layers give way where they meet
   (one occupancy grid across layers). Stones carry `layerColour`, `layerIndex`, `row` and `placement` metadata. A colour that
   gets no stones is reported.
5. **Feasibility (`feasibility.ts`)**: for each stone size, the share of the artwork's area thinner than one hole (morphological
   opening by half a hole on a coarse grid of at most 600 cells), the number of separate shapes whose thickest part is thinner
   than a hole (they get no stone), a verdict (`good` up to 4.2 %, `some-detail-lost` up to 15 %, else `too-small`) and the
   width at which about 3 % would be too thin (found by bracketing and bisection, +10 % margin, so following it ends in `good`).

6. **Raster (`rasterLayers.ts`)**: an image is box-filtered to at most 1200 px; the background is removed (alpha under 128, or the
   border colour when 85 % of the border is within 40 of its median; otherwise a brightness cutoff, with a warning); the rest is
   reduced to 1-4 colours by k-means starting from brightness quantiles (10 iterations, no randomness); a 3x3 majority
   filter runs 0, 1 or 2 times by `detail` (at least 192, at least 96, below); the labels are placed on the millimetre grid. The
   result is `ArtworkLayers`, laid out exactly like SVG layers.

All of it is pure and deterministic. The Artwork tool maps its three looks onto the stored coverage mode (`outline`, `contour`
= Rows with `contourSettings.rowCount`, `outline-fill` / `fill` = Solid) so saved projects still open; `layerRoles` (colour to
`stones` / `ignore`) is the only new persisted field.

### Artwork quality (`quality/artworkQuality.ts`)

`measureArtworkQuality({ polylines, stones, pitchMm })` scores a layout against its source: `areaCoverage` (share of the
even-odd silhouette within 0.75 pitch of a stone), `outlineCoverage` (share of the outline within one pitch of a stone),
`outsideStones`, `strayStones` (no neighbour within two pitches) and `minGapMm`. Pure and deterministic. The regression test
`tests/quality/` holds every generator to `tests/quality/baseline.json`; `npm run quality` writes `docs/QUALITY_REPORT.md`.

---

## SVG Parser Module (Upload v1)

### Security model

The uploaded SVG is NEVER rendered, embedded in output, or passed to `dangerouslySetInnerHTML`. It is treated as untrusted text that is validated and converted to internal polylines, then discarded.

**Blocked patterns (any match aborts processing):**
`<script`, `<foreignObject`, `onload=`, `onclick=`, `javascript:`, `href=`, `xlink:href=`, `<image`

### Supported primitives

| Element | Conversion |
|---------|------------|
| `<line>` | Open 2-point polyline |
| `<polyline>` | Open polyline |
| `<polygon>` | Closed polyline |
| `<rect>` | Closed 4-point polyline |
| `<circle>` | Closed N-point polygon approximation (default 64 segments) |
| `<ellipse>` | Closed N-point polygon approximation (default 64 segments) |
| `<path>` | Simple subpaths from M/m/L/l/H/h/V/v/Z/z only |

**Not supported in v1 (throw with clear error):**
- `transform` attribute on any element
- Bezier/arc path commands: C/c/S/s/Q/q/T/t/A/a
- Nested groups, `<use>`, `<symbol>`, `<defs>`

**Future:** full path flattening, transform resolution, compound paths.

---

## Path Module (SVG/Logo Foundation v1)

### Overview

The path module places rhinestone holes along polylines (sequences of connected straight line segments). It is the foundation for future SVG/logo-to-rhinestones features.

**Why raw SVG upload is deferred:**  
Parsing an arbitrary SVG file requires handling `<path>` d-attribute commands (M, L, C, Q, A, Z), resolving transforms, flattening groups, and handling fill vs. outline modes. This infrastructure is significant and is deferred to a future phase. Polyline input provides a clean, testable foundation without the SVG parsing complexity.

### `normalizePolylineInput(points)`

Validates and deep-clones a `PolylinePoint[]`. Throws if fewer than 2 points or if any coordinate is non-finite.

### `getPolylineLength(polyline)`

Returns the total arc length in mm. Includes the closing segment for `closed: true` polylines.

### `samplePolylineBySpacing(polyline, spacingMm)`

Walks along the polyline segments and places a sample point every `spacingMm` mm. The first point of the polyline is always included. Uses linear interpolation within segments. Output coordinates are rounded to 4 decimal places for determinism. Automatically removes a duplicate endpoint for exactly-divisible closed polylines.

### `createPolylineRhinestoneTemplate(options)`

Convert an array of `Polyline` objects to a `RhinestoneTemplate`:

1. For each polyline, validate and clone points with `normalizePolylineInput`.
2. Sample positions using `samplePolylineBySpacing`.
3. Assign each position a stone with `holeDiameterMm = getRecommendedHoleDiameter(stoneSize)`.
4. ID format: `{stoneSize.toLowerCase()}-path{N}-p{M}` (1-based).
5. Wrap in `createRhinestoneTemplate`.

**Future path modes:**
- SVG upload + path extraction from `<path>` d-attribute commands
- Path-fill: place stones inside a closed path (requires point-in-path algorithm)
- Outline vs fill selection

---

## Text Module (Text v1)

### Overview

Text-to-Rhinestones v1 uses a built-in 5×7 dot-matrix bitmap font. Each “1” pixel in a glyph row becomes a stone hole in the output `RhinestoneTemplate`. The output is then exported via `createBasicSvgExport` like any other template.

**Why font-outline conversion is deferred:**  
Path-fill (placing stones inside a closed SVG path) requires a ray-casting point-in-path algorithm that has not yet been implemented. Font-outline text would generate a path outline per character and fill it with stones. Dot-matrix text bypasses this by using a pre-defined bitmap per character.

### `getDotMatrixGlyph(character: string): DotMatrixGlyph`

Returns the 5×7 glyph for the given character. The lookup is case-sensitive; the font only contains uppercase entries. Falls back to the “?” glyph for unsupported characters.

### `createDotMatrixTextTemplate(options)`

Converts a text string to a `RhinestoneTemplate`:

1. Uppercase the text (if `uppercase: true`, the default).
2. Split on `\n` to get lines.
3. For each character in each line, look up the glyph.
4. For each `1` cell in the glyph, place a stone at the corresponding mm position.
5. Stone x = `startXmm + (charIndex * (5 + characterSpacingColumns) + col) * spacingMm`
6. Stone y = `startYmm + (lineIndex * (7 + lineSpacingRows) + row) * spacingMm`
7. Wrap in `createRhinestoneTemplate` (which validates all stones).

**Future text modes:**
- Font-outline fill: render font glyphs as SVG paths, then fill with stones using a path-fill algorithm.
- Custom font upload: allow users to upload a TTF/OTF and generate path outlines.

---

## Template Module

### `createRhinestoneTemplate(input)`

Creates a validated `RhinestoneTemplate` from explicit input. Validates all fields and throws descriptive errors for: empty id/name, duplicate stone ids, invalid hole diameters, and non-finite coordinates. The returned template always has `unit: 'mm'`.

### `createStoneGridTemplate(options)`

Generates a rectangular hex-row grid of rhinestones. Stone ids are deterministic: `${stoneSize.toLowerCase()}-r{row}-c{col}` (1-based). Hole diameter and spacing are sourced from the material profile via `getRecommendedHoleDiameter` and `getRecommendedCenterDistance`. Throws if a custom `spacingMm` would cause collisions.

---

## Validation Module

### `validateRhinestoneTemplate(template, options?)`

Runs a structured validation pass on any `RhinestoneTemplate`. Returns `{ valid: boolean, issues: TemplateValidationIssue[] }`. A template is `valid` when there are no `'error'`-severity issues.

**Why validation is mandatory before export:**  
A template with overlapping holes will tear the flock material. A template with a wrong unit will be exported at the wrong physical scale. Running `validateRhinestoneTemplate` before `createBasicSvgExport` catches these problems in software before any physical cut.

**Default checks:**
- `template.unit === 'mm'`
- Non-empty `id` and `name`
- All `holeDiameterMm > 0`
- No duplicate stone ids
- No overlapping stone circles (uses `hasCircleCollisions` from the geometry module)

Collision issues include the `stoneIds` of both offending stones for easy debugging.

---

## Calibration Module

### `createCalibrationSheet(profile, options?)`

Generates a `RhinestoneTemplate` containing rows of holes at varying diameters for each stone size supported by the material profile.

**Purpose:** Allow a crafter to cut a test sheet on their actual machine and material, place stones in each hole, and find the diameter that seats the stone correctly. The correct diameter is then set as `kerfCompensationMm` in the material profile.

**Why physical testing is required:** Recommended hole diameters in stone size profiles are provisional estimates. Actual cut size depends on blade depth, blade wear, cut pressure, mat tackiness, flock batch, and ambient humidity. No software can substitute for a physical cut test.

**Diameter variants (default):**

| Column | Offset | Label |
|--------|--------|-------|
| 0 | −0.1 mm | `recommended-0.1mm` |
| 1 | 0 | `recommended` |
| 2 | +0.1 mm | `recommended+0.1mm` |
| 3 | +0.2 mm | `recommended+0.2mm` |

**Output:** A `RhinestoneTemplate` with `unit: 'mm'`. Every stone has a `metadata` object containing `calibration: true`, `materialProfileId`, `variantLabel`, `recommendedHoleDiameterMm`, and `testedHoleDiameterMm`.

**Export:** Use `createBasicSvgExport()` — the same function used for production templates. The calibration sheet and production templates share a single, audited export path.

---

## Letter stencils: stone spacing (`letterStencil/letterStencilTemplate.ts`)

`stoneSpacingFactor` (default 1, held to 1–3) moves the stones of every glyph that many times as far from each other
after the glyph has been scaled to the requested stone size. The stones keep their diameter, the glyph's bounds and
advance grow with the factor (the bounds are moved by the stone radius so the outermost stones stay inside), and the
cards follow. The Rhinestone Font layout (`rhinestoneFont/glyphExtraction.ts`, `layoutRhinestoneFontText`) takes the same option: positions, advance widths, spaces and line height grow with it, letter and line spacing in mm do not. A factor below 1 is held at 1, because it would put stones on top of each other. Same input, same output.

## Paisley field: whole shapes (`allOver/motifs.ts`)

Layout `paisleywhole` places the same tile as `paisleyfield`, but drops every shape (paisley or ring) that has a stone outside the area, and caps the tile width at the smaller side of the area. Stones of the kept shapes are exactly those of `paisleyfield`. Deterministic.

## Paisley field: seamless repeat (`allOver/motifs.ts`)

Layout `paisleyseamless` rounds the area's width and height to a whole number of tiles (at least one) and sets the tile pitch to area / count in each direction; shape sizes use the mean of the two stretches. The field is then periodic with the area as its period, so placing copies side by side or stacked gives no seam. Deterministic.

## SVG Alphabet Baseline Metrics

Curated SVG alphabets store each character in its own file, so no cross-file
baseline survives import (every glyph is re-zeroed to its own bounding box).
Generators that compose letters (`createSvgAlphabetTemplate`,
`createLetterStencilTemplate`) therefore need to know how far each glyph
should hang below a shared text baseline.

An alphabet definition may carry `baselineBelowFractionByChar`: a map from
character to the fraction of that glyph's own height that sits below the
baseline (`0` = bottom on the baseline, negative = bottom floats above it).
Characters not listed sit on the baseline. When present, both generators align
glyphs using these exact fractions and skip the layout heuristics (lowercase
descender list, cap-height outlier detection) that remain the fallback for
alphabets without metrics.

Fractions are derived from the alphabet's source material — measured from a
combined all-letters strip that shares a real baseline, or computed from the
per-glyph bounding boxes of the typeface the design is based on (e.g. Old
London for `old-english-gothic`). They are static data in the registry: the
engine stays pure and deterministic, with no font parsing at compose time.

An alphabet definition may also carry `glyphFileFallbackByChar`: alternate
file basenames tried when the primary `<char>.svg` is missing (e.g. the Old
English SS10 package names its i-glyph with a dotless ı).


## Outline text through the artwork layout

For bundled fonts (not the built-in stroke font) with the default placement pattern, `createOutlineTemplateFromPolylines`
lays out the glyph polylines (after scaling and arc warp) with `createArtworkTemplate`: one shape, fill rule non-zero, look
`outline` / `rows` / `solid` from the coverage mode, `overhang: true`. See ADR 0024. `layoutRows` option `overhang` puts one
row down the middle of parts thinner than a stone (found from a contour 1.5 cells deep, merged pairwise, then centred on the
ridge); stones may reach a little past the edge. Deterministic, same spacing rule as artwork.


## Selection tools (`editor/`)

Pure, deterministic, millimetres. `mirrorSelection` / `rotateSelection` move the selection rigidly around its own bounding-box middle and refuse (stones unchanged, with a reason) if a moved stone would overlap an unselected stone or leave a given page. `evenOutSelection` pushes selected stones that are closer than the pitch apart (unselected stones stay put, at most 40% of the pitch of movement, the collision floor never broken). `fillGapsInSelection` adds a stone where the nearest stone is at least 85% of a pitch away and stones are found in at least five of six directions within two pitches (an enclosed hole, not open space); deepest first, copying the nearest selected stone's size, never closer than the floor, at most 500 per run.

## Curved text (`geometry/textArc.ts`, ADR 0080)

`warpPolylinesOnArc` bends laid-out text polylines on a circular arc (`curveAmount` -1..1, 1 = half circle; 0 is an identity clone). Lines (polylines with overlapping vertical extents) are bent **each on its own arc, across its own width**, so a long and a short line both sweep the same angle and none is crushed; the first line is placed as a single line would be, lower lines keep their distance from it at the centre of the text. Pure and deterministic.

## Stone colours (artwork)

`createArtworkTemplate` option `layerStoneColours` (artwork colour -> `#rrggbb`) sets `metadata.stoneColour` on the stones of
that layer. Without it, an artwork with more than one stone layer gets each layer's own colour; a one-colour artwork gets none.
The colour never affects placement or export geometry. Saved in the project as `generatorState.layerStoneColours`.

Any design can carry colour: `metadata.stoneColour` on a stone, and a project-level `designStoneColour` for stones with none of
their own (applied when the effective template is built). The SVG export writes `data-stone-colour="#rrggbb"` on the circle and
nothing else changes: the stroke stays the same for all stones, because a different stroke colour makes Cricut Design Space split
the file into colour layers and the template is cut as one.

## All-over patterns (`allOver/`, ADR 0084)

`createAllOverTemplate` covers an area in a pattern: `grid`, `hex` (offset rows), `diagonal`, `diamond` (offset rows a full spacing apart), `scatter`
(Poisson disc, seeded), `fade` (offset rows that thin out from a side), and since ADR 0084 `lines`, `waves`, `border` and `radial`. The pattern
choices are in an optional `style` (`AllOverStyle`): `lineAngleDeg`, `lineGapMm`, `waveAmplitudeMm`, `waveLengthMm`, `borderRows`, `fadeFrom`,
`radialFrom`, `fadeRatio` and the accents (`accentSize`, `accentShare`).

- **Lines** are `pitch` apart along a line and `lineGapMm` (default two spacings, never under the least two stones can be apart) between lines, at any
  angle; the first line lies along the edge. **Waves** add `waveAmplitudeMm * sin(2 pi s / waveLengthMm)` across the line.
- **Border** walks the rectangle's outline `rows` times, each row one spacing further in and every second row half a step along. In a garment
  zone (`fillZone`) it follows the zone's own outline instead of the box round it.
- **Rings** are concentric rings round the middle; the spacing is `pitch` where closest and `fadeRatio` times that where thinnest (the middle or the
  edge, `radialFrom`). Every second ring is turned half a step.
- **Fade** runs from `fadeFrom` (top, bottom, left or right); the generator turns or flips the area.
- **Accents** turn about `accentShare` (0 to 0.3) of the stones into `accentSize`, chosen with the seed (`seed + 7919`) and kept at least two spacings apart;
  every ordinary stone nearer an accent than two such holes need is left out.
- Every pattern but the plain lattices goes through `enforceMinDistance` (keeps the first of two clashing points, with half a micron of margin for
  rounding), so no two holes can be nearer than a cut allows. Same input, same stones.

`allOver/patternLibrary.ts` is the catalogue behind the Grid tool's pattern library: entries with a spacing set as a number of hole widths
(`PATTERN_DENSITY_FACTORS`: tight 1.5, standard 2.4, open 3.6), so an entry looks the same in SS6, SS8 and SS10. `resolvePatternPreset` turns an
entry, a stone size and a density into a pattern, a style and a custom spacing.

## DXF and EPS export

`createDxfExport` and `createEpsExport` (`export/vectorExport.ts`) write the template's stones as circles: DXF `CIRCLE` entities
(units mm, layer `STONES`) and PostScript arcs. y is flipped, stones are ordered by y, x, id, and the origin is the bottom-left
of the (optionally padded) design. See ADR 0025.

### Straighten the rows (`snapSelectionToRows`)

The selected stones are grouped into rows by height (a stone joins the row above when it is within `rowToleranceMm`, default 35% of the median nearest-neighbour distance, of that row's last stone). Every stone of a row moves to the row's average height; only y changes. Unselected stones never move. A stone whose move would bring it closer to another stone than the floor (or than the pair was) stays put. Pure and deterministic.

### Motifs (`allOver/motifs.ts`, ADR 0085)

Pattern `motifs` repeats shapes (heart, star, sparkle, butterfly, flower, moon, bow, lightning, gem, circle) over the area.

1. A motif is closed or open outlines in unit coordinates, centred on (0, 0) with its farthest point 0.5 away.
2. For a size `s` (never under 3.5 pitches) each outline is walked `pitch` apart: sharp outlines get a stone at each corner and equal steps on each edge, smooth ones equal steps of arc length. `filled` adds `generateFillPointsForClosedPolyline` (offset grid, inset 0.8 pitch). Points closer than the minimum centre distance are dropped (the first is kept).
3. Copies are placed on a grid, in offset rows (row step 0.866 of a cell) or scattered (Poisson disc), where a cell is `2 * radius + gap` and `radius` includes the size variation. Each copy picks a motif, a size (steps of 0.05) and a tilt with the seeded generator.
4. A last pass drops stones under the minimum distance. Each stone has `metadata.motif` = its copy. In a garment zone a copy is kept whole or dropped whole.
5. More copies than the stone limit allows are refused before any are made. An area smaller than one copy gives no stones.

### Seamless repeat (`allOver/seamless.ts`, ADR 0086)

`style.seamless` on grid, hex, diamond and diagonal replaces the points with a sheet of whole repeats.

1. Repeat: grid `(pitch, pitch)`; hex `(pitch, 2 * pitch * sqrt(3) / 2)`; diamond `(pitch, 2 * pitch)`; diagonal `(pitch * sqrt(2), pitch * sqrt(2))`.
2. Columns = `floor(width / repeatX)`; rows = `floor(height / rowStep)`, made even for offset patterns.
3. Grid stones at `((c + 0.5) * pitch, (r + 0.5) * rowStep)`. Offset patterns: even rows at `repeatX / 4 + c * repeatX`, odd rows at `3 * repeatX / 4 + c * repeatX`; `y = (r + 0.5) * rowStep`.
4. Offset patterns need `repeatX / 4 >= hole / 2`; otherwise there is no sheet (`null`). Every stone is at least its radius from the sheet edge.
5. No accent stones. The sheet has no margin (origin offset 10 mm only).

### Strips kept clear (`allOverShapes.ts`, ADR 0087)

`style.keepClear{Left,Right,Top,Bottom}Mm`: a stone centre at area coordinates `(x, y)` is dropped when `x < left`, `x > width - right`, `y < top` or `y > height - bottom` (area = the width and height asked for, measured from its corner). For motifs the whole copy is dropped. In a zone the test is on the zone box (`widthMm` x `heightMm`) after a fade is turned back; a dropped stone counts as removed by the edge. Not applied to a seamless sheet.



### Motif shapes added 2026-12-13

The motif list has 33 shapes: the twelve star signs (open strokes), paisley, ring with a dot, sunburst and leopard ring were added. `MOTIF_SIZE_SCALE` shrinks the small ones relative to the motif size. Placement, spacing and the minimum centre distance are unchanged.

### Thick star signs and the bandana layout (2026-12-13)

`motifStones` draws a stroke part (the star signs) as two offset rows, half a spacing to each side, when the fill is `filled`. `motifPoints` with layout `bandana` returns one composed design sized by the shorter side of the area: frame rows, border paisleys with a small flower, a ring with a dot or a drop between each pair in turn (a drop is turned along the band), corner sunbursts, an inner frame, and in the field a medallion, four big paisleys, four rings and four small flowers on the lines between the paisleys (updated 2026-12-14). Both are deterministic and keep the minimum centre distance.

### Pattern pack (2026-12-14)

`buildPatternPack(request)` returns one `createAllOverTemplate` result per stone size (default SS6, SS8, SS10) for a library entry, using `resolvePatternPreset` for the size-dependent spacing, line gap, motif size and accent size. Deterministic; the same area for every size.

### Cutting time (2026-12-14)

`estimateCutTime(stones, settings)`: seconds = holes x per-hole overhead + circle length / cut speed + sweep length / travel speed, where the sweep walks the holes row by row (every other row backwards). Defaults 0.25 s, 40 mm/s, 150 mm/s; a measured seconds per stone (timed on the owner's cutter) replaces the model. An estimate, labelled as such. Pure and deterministic.

### Star sign with its name (2026-12-14)

`addZodiacSymbolAbove(template, sign)` adds the sign's `filled` (two-row) motif centred above a text template's stones, at the text's stone size, with a spacing of max(minimum centre distance, 1.4 holes); the text stones move down by the symbol height plus three spacings. `zodiacSignOfText` recognises a text that is one sign's name. Deterministic.

### Bandana: stepped inner-frame corners (2026-12-14)

The two inner frame rows are drawn by `steppedSquareRows`: each corner has one step of max(2 rows, 0.3 band) mm. The band paisleys span `u - 2 (band + step)` and are `min(band - 4 rows, span / 3.9)`. Still deterministic; no two stones closer than the minimum centre distance.

### All-over bandana paisley (2026-12-14)

Layout `paisleyfield`: the tile `PAISLEY_TILE` (794 units wide; paisleys `paisleyrich` at five positions and rotations, rings at nine) is repeated from the top left over the area, with one extra tile of margin, and only stones inside the area are kept. Tile width = max(`sizeMm`, 12 spacings). `paisleyrich`: an outer line offset 0.13 of the motif size from the body (one row), the body and an inner teardrop as strokes (two rows when `filled`). Deterministic; no two stones closer than the minimum centre distance.

## Combine (`combine/`, ADR 0089)

`combineOutlines(operation, shapes)` combines closed outlines (rings in mm, even-odd) with `weld`, `unite` (same result), `subtract`
(first minus the rest), `intersect` or `exclude` (XOR), shapes in layer order. Clipper at 0.001 mm; rings come back rounded and in a
fixed order (biggest first, then position, each starting at its lowest-left point), so the output is deterministic.
`fillOutline(outline, { stoneSize, spacingMm? })` fills an outline with stones at the outline's own coordinates using the standard
fill (offset grid, edge inset half a hole). `basicShapeOutline` makes the six starter shapes; `transformOutline` scales, turns and
flips outlines. Stones are never combined, only refilled, so the minimum-gap rules hold by construction.

## Closed-row comparison and reference imports (ADR 0090)

The experimental pilot is opt-in. The default Solid algorithms retain their original placements.
For a single visible colour with isolated native strokes, preserve source IDs, transform and
analytic axes alongside the painted polylines. Plan one to three circular rows or one elliptical
row. Centre rows in the stroke and reserve 0.002 mm of total width for coordinate rounding.
Enumerate integer counts around perimeter divided by pitch, then try local phase fractions
0, 1/2, 1/4 and 3/4. Space ellipses by inverting a 2,048-segment arc-length table. Check chords,
rounded coordinates (0.001 mm), visible field, spacing within and across rows and occupancy.
Use stable row and ordinal metadata independently of final y/x sorting. Reject the whole plan
when unsupported. Revalidate locked coordinates and IDs through the editor spacing pass.

The quality sweep measures the smallest distance between hole edges using both radii.
The comparison additionally measures connected boundary pixels per visible layer, seam,
maximum step divided by pitch, coefficient of variation and centreline coverage within
0.65 pitch at sample intervals at most 0.1 pitch. Score each planned row separately.
A marked circular opening is clear only if no hole reaches inside the protected disk.
Report actual counts before and after spacing, including a deliberate small-only fallback,
absent sizes and sizes removed during spacing. A mandatory mix must retain both sizes.

Pre-placed SVG imports have separate checks for local class paint, inheritance, round subpaths
and polygons, transformed ellipse axes, invalid input and duplicates. Limit the source to
12 million characters, 50,000 stones and 128 group levels. Never execute embedded styles.

## Component placement, stage C (ADR 0091)

Use the complex pilot only through an explicit comparison option. Keep the original SVG
polylines and layer transforms. Analyse each visible mask in millimetres. Keep all physical
checks and the editor spacing pass. Inspect the final per-component report in compare:placement.

1. Extract connected regions and interior voids. Record a free disk per hole. Trace a thinned
   skeleton with terminal and junction points, measure both normal distances, local turns
   and width minima. Reject inputs above 3 million cells, 128 parts or 6 million cropped cells
   from this pilot and fall back to Solid.
2. On eligible bands, measure cross sections at intervals up to 0.45 pitch. Use up to three
   lanes with a hard capacity bound and a transition penalty of 2.1 per lane. Smooth offsets,
   preserve the main row, trim side runs, and test real chords after 0.001 mm rounding.
   Prefer explicit anchors on thin source strokes. Keep rejected positions in the report.
3. Match exact translations, rotations and reflections within 0.002 mm on every source point
   of corresponding paths. Check target occupancy, protected cores and all inter-part gaps.
4. For broad parts compare Solid, contour rows, square and staggered interiors at two origins
   and orientations. Evaluate coverage and a strip between half and one pitch inside the edge
   row. Count consecutive misses along the 0.75-pitch offset contour. Relax only free fill on
   shortlisted layouts. Reject changes to a locked boundary. Validate the entire candidate
   again after assembly and after editor spacing.

The score is an experimental geometric preference. It does not imply a calibrated template.

## Optional size comparison (ADR 0092)

Use `sizeLayers` and `compareSizes` in the comparison adapter. Pass the resulting
visible layers to the pure `planSizes` engine with two increasing sizes and one
material profile. Raster input is decoded RGBA. Flag isolated source pixels before
alpha-weighted resampling to at most 1200 pixels on the long side. Use the same
physical aspect ratio and report the interpreted mask for review.

1. Reserve half the material bridge plus one grid cell along visible colour boundaries.
   Validate supplied locks before solving. Solve frozen components first and keep
   source layer identity separate from output colour. Validate exact copies on target.
2. Compare each single size, the small rim with a large core and the fine-detail
   alternative. Sample at a common resolution. Measure distance relative to each
   candidate stone's pitch and normalise by 0.75. Penalise uncovered samples and
   visible spill. Check centre ownership, free opening cores, band ends and hole gaps.
3. Try at most six local changes and stop after two stale rounds. Keep the previous
   valid positions unless a trial strictly improves the score. Never move a fixed row.
4. Keep up to four prefixes per size combination plus consistent core and detail
   strategies. Rank by worst excess, aggregate error, setup count, stone count and
   stable method key. A method switch on an aligned run contributes one unit of
   local excess and a pitch-squared penalty. Keep the geometric mix for comparison.
5. Recheck actual sizes, identity, geometry, clearance and editor validation. No
   implicit fallback from mandatory to optional. A missing result means no solution
   was found within this search. Surface calibration and export issues separately.

## Auto trial integration (ADR 0093)

- The Auto worker accepts SVG or decoded image input via the size comparison
  adapter. Terminate superseded work and guard both decoding and completion
  by request identity. Cache at most three small jobs keyed by all recipe fields.
- Hold source width, size policy and profile separately from stone and hole
  bounds. A mandatory pair is checked after edits and immediately before export.
  A part change replaces only the selected component. Check locks, openings,
  allowed sizes, actual diameters, unique IDs and all inter-stone gaps.
- The v2 Auto session stores engine version, original source, recipe, frozen
  stone list, local operations, locks, free disks and optional v1 input. Opening
  this state does not run the planner. Explicit recomputation creates a new state.
- Use square usable mat bounds with one millimetre padding on each edge. Map
  local circle IDs to original stone IDs in manifest order. Reject unknown SVG
  structure. Check mm and viewBox, counts, colour, size, diameter, containment
  and position within 0.01 mm after inverse placement. Apply the 0.508 mm bridge
  without an epsilon discount. Check visible clearance for 0.2 mm provisional
  registration error per sheet. All files remain marked PROV.

## Frozen comparison and release gate (ADR 0094)

- Compare the first optional SS6/SS10 Auto choice against Solid with SS6 edges and SS10 interior. Keep the source, target width and Magic Flock / Cricut Maker profile fixed. Keep diagnostics and single-size reruns outside acceptance.
- Use the same frozen-list reopen and proof verification on both layouts. Count empty results as failures. Measure intersection over union on the import grid by colour, extending visible radii by 0.75 mm and including overhang. Treat differences below one percentage point as ties. Report unexpanded spill separately.
- A digital pass needs independent visual confirmation. At least two of three reviewers must each score shape, rhythm and overall impression at least 4/5. Any critical miss vetoes the job. A critical false acceptance vetoes rollout.
- Keep the existing default. NEXT_PUBLIC_RHINESTONE_AUTO controls discovery at build time. An unset value or pilot exposes the comparison. Other values hide it. Frozen projects remain unchanged.
- Trial cards require at least 98% correct after 30 seconds, at least 99% pickup of correctly oriented stones and no broken bridges on each test. Verify measurements and alignment separately.

## Guided Auto (ADR 0095)

- Opt in through the existing Auto editor. Use SVG implicit closure only for fill. Keep the historical F planner accessible for read-only comparison. Preserve explicit size policies, original geometry locks and frozen lists.
- Compare junction, contour and interior placements using pitch consistency, mask-aware reflection and area error. Retry visible clipped copies and conflicting borders without relaxing the final clearance. Qualify alternatives independently.
- Report geometric overlap, missing proposals, material count and visual rhythm separately. Keep reconstructed template studies separate from both the F development bank and future independent trials.

## Auto H row choice (ADR 0096)

- Enable composition for a new Auto proposal. Preserve read-only G, F and Solid comparisons and exact frozen lists. The normal editor still defaults to Solid.
- Qualify simplified rails, contour and grid alternatives, omission of crowded filler and edge adjustments against the G component. Preserve explicit locks, accents, openings, terminal support and required size sets. Reject excessive coverage loss, new isolation and cross-component interference. Retain the final exact clearance and SVG checks.
- Report material count and close visible neighbours separately from overlap, reference distance and physical qualification. Display changes with a synchronised zoom and optional G outline on H.

## Auto I local adjustment (ADR 0097)

- Start with a completed Auto H proposal. Rebalance eligible components using pitch-normalised ink samples and opposing neighbours. Keep H's identity, count and size per stone. Limit displacement to 0.54 mm before rounding.
- Keep lock, hole, layer, mask, spacing and proof checks active. Reject adverse changes and retain the prior component. Do not attempt to recover missing H candidates with this pass.
- Keep Solid as the normal editor default. Offer H for a read-only comparison. Keep development, held-out and reconstructed cases separate in the report.

## Auto J structure (ADR 0098)

- Keep Solid as the regular default. Compare J with I using read-only worker requests. Preserve explicit locks and frozen lists.
- Test shared intersection anchors and same-colour repeats against actual visible geometry. Use opposing pairs for approximate symmetry. Check each whole replacement with the same final spacing and mask rules.
- Fit conflicting colour borders jointly on independent candidate copies. Keep small accents when the original paint permits. Report any simplification or omission with a review location. Block loss of an entire colour.
- Report prior failures separately from form overlap. Preserve previous test inputs and thresholds.

## Auto K design (ADR 0099)

- Keep Solid as the regular default. Use Balanserad within Auto and provide Elegant and Maximal täckning. Omit design on historical runs. Keep J available as a read-only reference.
- Refine unambiguous row continuations with bounded local movement. Reserve outlines, openings and terminal positions before testing a common staggered fill. Compare whole proposals and retain prior solutions when necessary.
- Use nominal disk area as a style preference distinct from shape overlap. Keep requested size constraints, locks, colour separation, minimum hole gaps and final proof checks in force.
- Preserve the style in new projects and retain support for frozen pre-K projects. Report all three styles, Solid and J against the same source. Keep private library results separate.

## Auto L character (ADR 0100)

- Enable character analysis after K only for current Auto requests. Keep K as a read-only comparison in the same design style. Leave Solid and earlier baselines unchanged.
- Detect salient contour turns, small paired and individual openings, accents and sustained skeleton features in visible millimetre geometry. Expose candidate positions for linked inspection. Avoid assigning semantic object names.
- Preserve locked regions, repeats, requested sizes, colour separation, openings and minimum spacing. Reject adverse local changes with component and whole-artwork checks. Retain all final export checks.
- Keep annotated points out of placement. Report local distances, free space and row regularity separately from area overlap. Compare all three methods on common valid points.

## Auto M composition (ADR 0101)

- Plan across the union of visible paint. Distinguish exterior lines, smaller or enclosed contours, fill interiors, enclosed voids and bounded open slots. Base dimensions on physical pitch.
- Compare complete assignments with the requested size policy intact. Refine lines in priority order, retain landmark neighbours, and coordinate feasible fill runs with a shared origin, direction and phase.
- Preserve repeats and explicit locks. Recheck the whole proposal after concurrent region changes. Keep minimum spacing, source ownership, opening and export checks active.
- Keep read-only L and K comparisons in the selected style. Expose composition roles and sampled empty regions for inspection. Keep diagnostic colours out of the physical layers.

## Auto N proposal selection (ADR 0102)

- Keep M available with the same style, material and stone pair. Use the new selector only for unlocked free choice in the Auto pilot. Keep the legacy Solid workflow unchanged.
- Compare complete layouts with separate hypotheses for row cadence, secondary support, contrast and available size assignments. Deduplicate equivalent geometry and retain M on ties.
- Compare visible mass with sampled paint independently of absolute scale. Compare local spacing and continuity with fixed library medians for the original density class. Keep raw reference designs outside the repository.
- Reject unsupported omissions and cuts through a continuing row. Check local grades, landmark protections, repeats, cross-part separation and complete template validation. Recheck the selected geometry after proof rounding.
- Expose the cost breakdown and alternatives for inspection. Keep the F blind test separate. Report the same 46 M jobs and eight local studies with distinct columns for visual proxies and export outcomes.

## Auto O row planning (ADR 0103)

- Plan stroke offsets or mask depth levels before fitting each row. Smooth source tangents, use separate arc lengths, check chords and seams, and prefer straight-through continuation at branch points.
- Respect protected channels and holes when assigning both regular and more open margins. Keep original landmarks and size constraints under review. Fall back to fitting uninterrupted portions of the planned row or to N.
- Compare complete layouts against three fixed library profiles using the proportion of long connected paths and successive edge layers. Keep the underlying template coordinates local.
- Provide the original N baseline in the same style, return to Solid, expose alternate layouts and row counts, and verify all selected physical layers after rounding. Keep the optional rollout, manual locks and blind review separate.

## Default placement for Artwork (ADR 0104)

The phase O default for new files was Auto O with balanced design and free choice within SS6 and SS10. The alternate pairs are SS6 with SS16 and SS10 with SS16. The normal worker shares the full release configuration with the comparison view. SVG width determines uniform scale. Raster sources retain threshold, smoothing, colour count and inversion settings. Apply layer selection before planning and colour overrides after selection. Reject invalid output and never silently substitute Classic. The earlier opt-in sections describe the history of the rollout. Classic remains available, including for projects saved without an explicit placement.

## Size selection and gallery curves (ADR 0105)

The editor now offers every ordered pair of distinct supported sizes with the smaller size first. An absent autoPolicy means free choice. A single SS identifier selects the matching single-size result. The both policy requires both sizes to survive. Strict requests fail if unavailable. Validate the selected geometry before ordinary editor spacing, which must preserve locked positions and sizes. The default remains balanced, free choice, SS6 and SS10.

For the 46 authored gallery SVGs the main and detail paths specify centre lines. Scale into millimetres and split rows at corners with tangent dot product below 0.8. Round arc length divided by target pitch to an integer, cap by minimum spacing, and reduce the count until neighbouring snapped centres fit. Omit duplicate closing points. Use pitch factors 1.21 for elegant, 1 for balanced and 0.95 for coverage. Place the main rows first. Reject each conflicting point using both hole radii and the material gap, then independently check the final minimum gap. A layout needs width of at least six main pitches and at least six stones. Mixed layouts need both sizes. Free choice prefers the smaller single size in elegant style and a valid mix in the other styles, with single-size alternatives when necessary.

## Uploaded curves (ADR 0106)

New uploads set autoRows to curves. The area option retains Auto O. Missing settings on restored projects use the previous placement. Exact gallery sources still use their authored roles. Classic remains separate.

Use visible stroke-only SVG layers directly. Infer detail below 88% of maximum stroke width, or below 68% of the longest path on that layer when weights are uniform. Clip occluded paths against the painted layer. For other layers, use connected components of the visible mask. Below 1.28 pitches of peak radius use thinned paths, rejecting branches shorter than 0.75 pitches. Measure transverse width along each run. A median below 82% of the reference width marks a fine row. Split sustained narrow tips separately. Smooth the sampled path before corner fitting. For wider regions, inset by 0.48 pitches and detect inner loops by their winding relative to the largest enclosed area. Reserve a second inset row for sufficiently wide simple silhouettes without holes. Keep small accents subordinate.

Use the gallery span fitter, hole collision index, final gap check and strict inventory validation. Require every active painted colour to survive. No automatic change to area placement or Classic on failure. Limit imported path length to 60,000 small pitches and reduce trial counts geometrically after 24 failed fits. Component budgets from partMap remain in force. Raster sampling and simplification may change positions and omit sub-stone details.

## Phase P – opt-in area and heart rows (ADR 0107)

With autoRows set to adaptive, refine eligible single-size fill components without internal holes. Omit medial endpoints at least two pitches deep from the grid anchors. Preserve the edge, the original primary coverage checks and locked work. For horizontal grids below 1,500 stones, test both column phases with row offsets of 0 and ±0.33 row spacings. In the existing score include 0.15 times the change in the largest sampled distance to a centre, measured in pitches, capped at 1 and penalised only above 0.62. Sample at least two pitches inside. Keep existing feasibility, spacing and quality gates. The original candidate remains available.

Only exact gallery hearts can use heartV, heart3 or heart1. Use a square on its point with semicircles on its two upper sides. Fit the sampled outer hole envelope to the width. Search integer side counts within three of the ideal. Target the minimum centre spacing plus 0.003 mm for coverage and 1.25 or 1.35 pitches for balanced or elegant. Score pitch deviation and arc chord error. Arc endpoints share the lattice. Mirror integer offsets to 0.001 mm and check the actual minimum hole gap after snapping. Three rows need at least six side intervals. Return an unavailable placement when the requested size or rows do not fit. Never mix sizes in these patterns.

## Phase Q – inferred shape rows (ADR 0108)

The opt-in shape value for autoRows extends P area placement. For raster Q only, if background removal leaves no foreground and the border is mostly transparent, use opaque pixels as ink. Preserve explicit inversion. No change to source SVG or raster assets.

Estimate boundary tangents on smoothed arc-length samples, with up to 1,024 samples per loop. Compare bends one and two pitches apart to separate sharp corners and concave notches from continuous curvature. Split arcs at inflections. Estimate a dominant straight direction from sustained runs. Search mirror axes through the mask centroid in one-degree increments, refining local minima to a tenth of a degree. Check RMS and maximum reflected boundary distance. Use two representative axes for round silhouettes. Rank plausible directions by extent with a small preference for measured edges.

Plan after scene adjustment. Skip locks, repeated parts, strokes, bands, parts with openings, masks over 1,200,000 cells, parts outside 24 to 2,400 dots and peaks below two pitches. Bound parallel contour work to 24 layers and 14 million cell visits per proposal. Distribute arc-length residuals between detected corners and mirror crossings. Seed acute tips closer to the vertex where the mask permits. Place mirror pairs together. For curved interiors, sample 32 rays to neighbour bisectors and run three short adjustment passes, preserving the rim and sharing clearance between neighbours. Use directed square or staggered rows for straight regions. In a mixed contour or ring proposal, the smaller size serves the outer rim.

Compare the finished set against P on the same probes. Preserve the presence of each stock size, enforce hole spacing and mask validity, guard individual corners and limit losses in coverage, density, rhythm and worst distance. Check neighbouring components before changing the assignment. Preserve all final assembly and editor export checks. The layout field identifies accepted Q proposals with a shape- prefix. The user may still choose P, area or curve placement.

## Phase R – local rows

The optional regions setting runs the existing Q pipeline before refining individual painted components in millimetres. Keep repeated parts, copies and locks. Only consider broad fills with 36 to 1,800 dots, a peak radius of at least 1.8 small pitches and a mask of at most 1,200,000 cells. Limit each analysis to 12 openings, 12 notches and 32 tips.

Use paired recesses to divide protrusions from the core, or use angular sectors around an interior junction for three or more recesses. When applicable, use the distance to openings as another way of identifying local areas. Probe across internal boundaries in eight directions. Estimate each region's principal direction by covariance and use a lone tip's bisector on a pointed projection. Sample closed negative contours separately from the outer rim.

Compare eight deterministic trials varying the starting side, stagger and core reuse. Keep the rim fixed during relaxation. Insert reflected pairs atomically where an axis exists. Place interior rows before rows near transitions, retry empty pockets by clearance and allow smaller bridge stones only in an already mixed component. Use one relaxation pass near openings and three otherwise.

Compare with Q using the same sample points, plus a separate test near internal joins. Check stock membership, mask, hole spacing, density, isolated stones, opening clearance, rim support and distance to each tip and notch. Reject coverage loss above two percentage points globally or 2.5 at joins. Rank qualifying trials by change in sample error, rhythm, transition error, worst transition distance and restored symmetry. Require a strict improvement and check clearance against all other components. Report regions on the accepted component. Preserve the previous coordinates and layout on fallback. No change to calibration or export validation.

## Phase S – connected rows and spacing

The continuous Auto setting refines the R placement after scene planning. Preserve the existing checks for repeats, copies and neighbouring parts. Skip locked components, rings, directional grids, non-fill regions, round masks, components outside 36 to 1,800 dots, masks above 1,200,000 cells and parts with more than 12 openings.

Divide centre distance by the mean recommended pitch for the two sizes. Pair edges locally up to 1.28 normalised steps apart, preferring small changes in direction and spacing. Use an edge once per centre. A five-stone window requires three consecutive pairs with bends at most 12 degrees and differences in normalised steps at most 0.10. Count distinct participating stones for the fraction and all overlapping windows per stone for density.

Allow weaker links during refinement. Share a correction towards the pitch-weighted midpoint across each triple. Restrain movement relative to R, bound the approach between neighbours, anchor edges and move reflected partners together on fully symmetric parts. Compare the first, third and eighth passes on the same samples. On symmetric, single-size R regions without openings also try staggered transverse rows in three central strips. Preserve the fixed rim and require the original number of stones.

Require an increase in window density, reduced local rhythm loss and no decrease in participation or mirror matches within 0.06 mm. Enforce stock, clearance, mask and isolation checks. Limit overall coverage loss to 0.4 percentage points, seam coverage loss to 0.6 points and worst normalised distance increases to 0.06. Retain the R solution if no candidate qualifies. An accepted adjustment has layout continuous or continuous-bridge. Export still uses the resolved millimetre coordinates.

## Phase T – adaptive curve rows

The optional flowing mode starts with S. Evaluate fills of 24 to 2,100 stones and at most 1,800,000 mask cells. Skip locked parts, round shapes, ring layouts and directional grids. Keep S unchanged when analysis or transition samples are unavailable.

Use the S edge pairing to track six distinct stones through four signed turns. Limit successive normalised pitch differences to 0.105 and changes in signed turn to 0.24 radians. Count each window once in either direction and each participating stone once for the fraction. Keep the S five-stone measure separate.

Compare sliding along the local tangent, redistributing interior stones near the rim, and their combination. Sample the transition strip at depths from 0.7 to 1.85 pitches. Also try offset contours at two spacings on eligible parts without openings. Where both sizes are in use, try smaller stones on the first, second or both outer rows with larger stones inside. Refit generated contours only on unlocked parts. Preserve the set of sizes in use. Counts may change.

Reject invalid clearance, mask or detail placement, fewer mirror matches, more isolated stones or lower six-stone participation. Limit losses to 0.008 in overall coverage, 0.004 in transition coverage and 0.02 in S participation. Limit additional local rhythm loss to 0.005. Score eligible alternatives on row participation and density, rhythm, coverage error, transition quality and same-size neighbours. Require a strict improvement over S and keep scene-level checks for neighbours, symmetry and repeats. Use the existing millimetre export and calibration checks.

## Phase U – visual density

The density setting starts with T and adds an optional visual gap, expressed in millimetres. Persist a decimal string from the visualGaps list in the SVG generator state and Auto recipe. Default to 2.4 mm within U only. Keep the existing defaults for new artwork and older projects.

For each eligible fill, try the requested gap and offsets of ±0.18 mm. Fit the working pitch to the nominal visible diameter plus the trial gap, subject to the minimum centre distance plus 0.01 mm. Preserve the cutter profile. Fit contour, ring and directional rows where appropriate. Also try square diagonals and staggered interiors against a fitted contour, including a shifted diagonal for tips on symmetric shapes. When mixing sizes, try a smaller rim with a larger core.

Score every candidate, including T, against the same physical target. Measure the distance between visible edges using both stone radii. Include absolute local spacing error, projected row cell area relative to painted area, rhythm, six-stone participation, coverage and worst distance. Keep only a strict improvement. Preserve stock sizes, masks, openings, tip and notch proximity, symmetry fraction and isolation limits. Reject coverage loss above 0.055 or worst normalised distance growth above 0.38 at the common pitch. Restore original profile specifications for downstream checks. Check neighbours and final hole clearance as in T.

Limit search to unlocked fills with 24–2,100 stones and up to 1,800,000 mask cells. Preserve the scene exclusions for copies and repeats. Keep T if no candidate qualifies. The gap is a target, not a guarantee of uniform distances. The 50 mm screen ruler affects display scale only. Show nominal stone diameters in the physical preview and retain calibrated hole diameters for export.

## Phase V – fitted rows

The fitted mode chains a separate refinement after U under the same mask, stock, scene and size limits. Use the same visual gap. Keep the existing default. Leave all earlier modes unchanged.

For an eligible contour, try transverse rows at two phases in the local symmetry frame. Split spans where the field or a rim exclusion prevents placement. Choose an integer number of intervals respecting the minimum centre distance. Distribute positive residual across the row and both ends. Centre short runs. Preserve mirror pairs and check each candidate with the existing collision and mask rules.

Use the closest proven U stone near each tip as an anchor. Where the next rim stone is missing, sample the inward depth at 48 angles one pitch away to connect narrow arms. Build the two sides around those anchors. Try pulling interior stones towards exposed probes. A separate bounded repair can add a missing stone with three nearby supports and space on both mirrored sides.

Compare candidates at a common physical pitch. Include sampled coverage error in addition to U's score. Require the same size set, valid clearance and protected openings, retained symmetry fraction and no additional isolated stones. Bound additional nearest-gap deviation to 0.02 mm, coverage loss to 0.015 and worst normalised distance to the smaller of U's inherited limit and max(1.25, previous worst + 0.12). Keep the original solution on failure. Accepted layouts use fitted-span, fitted-tips, fitted-pockets or fitted-repair.

## Phase W – complex artwork

Auto mode `interpret` enables the V planners and adds candidates before the size search. For a rejected single-size proposal, retain legal centres and try moving each invalid one by up to 0.75 pitch in 20 directions at six radii. Prefer depth inside the mask. Skip this repair above 100 invalid centres. For a thin part or a lost terminal, try endpoints, junctions and equally spaced samples along medial paths at two phases. Where a mixed solution is missing, a branching part with a rejected candidate can use small junctions and short links with large stones on longer runs. Keep single-size and mixed inventory checks separate.

A short single branch colliding with earlier neighbours can try up to 64 combinations of endpoint offsets without moving those neighbours. Require legal centres, protected holes, material separation, at least 80% probe coverage and worst normalised distance at most 2.15 for the new trials. The standard composition and export checks still apply. The selected candidate can contribute `opening`, `branch` or `mixed-branch` to stone metadata. Locked parts bypass interpretation.

For non-inverted transparent images where silhouette recovery already applies and border removal erased the foreground, W can also use alpha when more than 2% of the frame is clear and 10–90% of pixels have alpha below 32. Report this recovery. The default and earlier comparisons keep their original thresholds.

## Phase X – line emphasis

Auto option `weight` uses W and then compares alternative rows within connected, narrow parts with junctions. Width comes from twice the distance to the ink edge. Measure the 35th percentile along each branch excluding its endpoints to reduce bias from junctions. Estimate the 18th and 88th percentiles across sustained runs, weighted approximately by length. Require a ratio of at least 1.45 and a difference of at least the greater of four field cells or 0.22 pitch. Skip ambiguous, very broad, locked, repeated or oversized parts.

Normalise branch weights within this range. Continue a line through the best aligned adjacent branch within 0.22 weight and a directional dot product above 0.6. Prioritise heavy routes before light ones. Split at strong turns, sample at equal arc intervals and try three spacing contrasts. Use the existing single stock or assign the larger available size to heavier routes in mixed parts. Try local offsets to avoid protected openings. Revisit empty spans and check previously placed neighbours.

Compare the difference between average visible-stone proximity on strong and weak source paths. Require at least 0.08 contrast, an improvement above 0.045 and at most 0.005 loss on the strong paths. Enforce inventory, terminal proximity, protected openings, minimum clearance, bounded worst distances and at most 0.055 loss in sampled coverage. The stone count must remain between 76% and 124% of the incoming count. Keep the incoming choice on failure. Mark accepted rows with layout `line-weight` and primary or secondary composition roles. No colour changes are required.

## Phase Y – distinctive details

Auto option `focus` enables X and then tests interior emphasis. Flood the clear margin of an isolated part field with four-connected neighbours. A branch qualifies if enclosed background is present beyond both edges on at least 64% of sampled interior cross sections with at least three hits. Require a junction, a curved run longer than three pitches and 1.10 times its chord, at most ten openings and a high/low width ratio at most 1.42. Reuse line planning with contrasts 0.10, 0.04 and 0, retaining at least 84% of the incoming count in this pass. Preserve the existing feasibility checks.

Also consider similar short elongated marks at nearly the same height inside one enclosing contour of the same colour. Estimate the axis from second moments. When each mark has one unlocked stone of the same size, try two centres along each axis spaced by the minimum centre distance plus 0.02 mm. Require admissible centres, no reduction of probe coverage or increase of worst probe distance, and clearance against both the partner and all other placements. Commit the pair together. Tag affected primary stones with `feature` equal to `pair` or `interior`.

For non-inverted single-colour raster uploads with a single stone layer, also consider a dark-ink mask when there is transparent background, substantial colour and sparse neutral ink spanning the frame and its interior. Preserve layer colour. Use this alternative only with an available plan for the requested inventory and show a warning. Otherwise plan using the ordinary mask. The editor and comparison share preparation. User-selected rows and gap persist. Area remains the default.

## Physical template import and print layout (ADR 0119)

Import physical SVG page units before interpreting hole sizes. Keep fixed hole diameters independently of the inferred stock identifier. Require confirmation of unknown scale and explicit opt-in for drawing colours. Report measured spacing separately from calibration. A proposed spacing correction expands centre distances only, preserving diameters and colours. Recheck the serialized copy. Include all colour rows and their bottom margin in the true-size PDF page bounds.

## Curve continuity and protected openings (ADR 0121)

Resolve same-style collinear runs and suitable shared crossings before spacing the stones. Preserve independent end points at true breaks and avoid joining distinct paint layers. Measure sustained terminal losses against the original filled mask and retain a small-stock alternative when allowed. Candidate openings and their stones share a source part identifier. Focus is optional and refers to a sampled visible gap along an intended row, never to the first generated stone or an arbitrary low-coverage point.

## Trial branch — measurements, local editing and sheet planning

Measure in millimetres. Generated dots can use an approved hole for their own size and material. A spacing adjustment for the new diameter is accepted only with no lost stones, displacement at most 0.25 mm and a passing minimum gap. Existing imported diameters, unresolved sizes and user-approved point lists retain their geometry. An unverified size must not earn production approval. A repeatable sheet includes the new diameter in its physical pitch and edge margin.

Raster dots are measured at full input resolution, before mask downsampling. Use a weighted centroid for separate round components. Keep the whole source canvas as the physical frame. Reject partial conversion on ambiguous shapes or spacing conflicts. Fitting an equally spaced circular row requires an explicit choice and less than 0.45 pixel displacement per centre. The minimum suggested width rounds upward to a hundredth of a millimetre.

A short user-designated straight line may move only interior stones of the same size and part. The endpoints stay in place. Validate the entire design after the operation, including stock, IDs, physical clearances and protected openings. A gap marker describes a measured gap on a traced row. A continuous row needs no marker.

Plan separate sheets per physical size and colour. Work in the usable area minus both margins. A long mat permits a quarter turn. Preserve original IDs, offsets and grouping so trial SVG can be checked against the entire source. A valid digital placement is insufficient evidence of an acceptable physical cut.

## Hybrid rows for uploaded artwork

The optional `hybrid` recipe compares lines, area and feature-focused rows on one common upload mask. Existing recipes and gallery defaults are unchanged. Each inventory choice is evaluated separately. Visible components spanning at least 55% of the longest component participate in the outline decision. Smaller components may borrow complete valid layouts. Protect symmetric pairs, reject overlaps, recheck the complete inventory and retain the baseline when no candidate improves the score. The result records the base method, number of substituted components and method per mapped stone. See [decision 0122](decisions/0122-hybrid-rows.md) for limitations and thresholds.

## Protected Auto · research phases 0–2

The recipe `protected` is separate from the former default `curves` and the previous `hybrid`. ADRs 0123 and 0124 define composition, safety and file readback. The physical grid is authoritative. A preview mask may be downsampled only for display. Rejected transfers keep the prior combination. New metadata stores source decisions and row provenance on the protected result. Reopening an editable result uses its saved stones.

To freeze a local evaluation, create a JSON file such as the following. Use one stable family identifier across related images, crops and sizes. Keep known development material, including K2, out of the unseen cohort.

```json
{"cases":[{"id":"leaf-1","family":"leaf","cohort":"development","file":"leaf.svg","widthMm":100,"policy":"SS10"}]}
```

Run `node --import tsx scripts/compare-protected.ts cases.json fresh-results` from the repository root. The output contains private source copies. Store it outside version control. The runner records curves, hybrid and protected, each three times, plus failures, input settings, source hashes and duplicate signatures. An unavailable baseline is a failed attempt and must stay in the denominator. The test runner exits nonzero on incomplete or inconsistent results.

For regression tests run `npm test -- --maxWorkers=4 --testTimeout=60000`. The protected suite covers input masks, painted roles, registered details, pairs, missing marks, single-stock dots, inventory, held geometry and project round trips. Production SVG approval is a separate check on the serialized file. A successful test export is not physical validation or a release decision.

### Protected Auto · rows, colour and stock trials

The experimental recipe now checks simple junctions and local gaps on eligible line work after protected detail selection. It compares inserting a stone, moving neighbours and doing both under local and global clearance constraints. See ADR 0125. For eligible solid fields it compares the same stone budget and anchored perimeter against offset rows, contour bands and redistribution. Preserve interior cutouts. See ADR 0126.

Colour fields share a grid and a clearance check. Compare continuous rows and larger regions first. A complete extra dark outline is an explicit user choice. Never silently omit a whole colour. See ADR 0127. Validate the actual inventory of every proposal. Explain an impossible mandatory pair. For stone fonts a spacing suggestion changes the physical footprint while preserving holes and stone count. See ADR 0128.

These refinements are part of the protected recipe. Digital measurements cannot establish the transfer tolerance of any particular material.

## Garment pattern geometry (ADR 0129)

Grid → Garment patterns resolves a validated printId on an area style. Coordinates in the artwork are dimensionless multiples of the resolved pitch. Curves are sampled after scaling. Minimum material bridge and rounding allowance are enforced with spatial buckets, including translated neighbours at the edges of periodic cells. Fit whole cells inside the requested millimetre bounds using both period and hole extent. Centre the result and retain the standard 10 mm coordinate origin. A job may contain up to 40,000 stones.

repeatStepX and repeatStepY are translations in mm between corresponding stones on identical transfers. A zero step means no repeat on that axis. Borders have one step. The fade, square scarf and back pocket designs have none. Recheck all applicable joins when reading back SVG cuts. A4 registration windows belong to the separate paper guide only. Preserve printScale, printOffset, printVertical, printMirror, accentSize, seed and density through the project area settings.

## Local Studio default (ADR 0133)

Use protected rows for new uploads and filled gallery shapes. Preserve authored centre lines on the curves path, explicit overrides and saved recipes. For a restricted single-colour, unlocked donor, finish only the requested stock after region analysis. Keep the entire selection and retry logic for multiple colours. The same geometry, clearance, stock and calibrated SVG checks apply at export. Only contour cells that cross the requested level need interpolation. These changes supersede earlier experimental defaults.

### Garment drawings and gallery previews (ADR 0134)

A registered drawing receives a pen in centre-spacing coordinates. Periodic motifs use the print cell origin and the existing wrapped clearance checks. Borders repeat on the long axis. Pocket drawings use a centred 25-unit reference square inside the measured area. Resample curves after scaling. Mirror the accepted centres about the panel midline so opposite pockets keep the same count and hole diameters. Keep the 10 mm template origin when reflecting coordinates.

Gallery cards use SS10 samples. The selected full-sheet preview and applied template share the grid generator, with seed 1 for a new preset. Paths used to paint preview dots stay in the UI. Cut SVGs contain only the production circles. A digital check cannot validate physical transfer or machine calibration.

### Pop motifs (decision 0135)

Custom prints may specify a minimum span in pitches. Apply that minimum both in the default panel and in generation. The lettering matrix uses one pitch per pixel. Sample filled motifs at the transformed pitch, then run all centres through the same clearance checks as the outline. Optional base and accent colours travel as stoneColour metadata. Artwork aliases are for gallery search only.

The heart lattice must generate 44 holes per cell. At standard SS6 verify a 55 mm repeat on both axes, 880 holes in the initial sheet, and steps of 220 × 275 mm. Use the actual repeat steps when lining up adjacent transfers.

### Studio 2.0 geometry (decision 0136)

Resolve each hole in millimetres. A fixed source diameter wins over a local override, workspace measurement and profile default, in that order. Approval also requires a match to the expected diameter. Bind the local confirmation to the material profile, SS and target diameter. Invalidate transferred confirmations. Keep the stone diameter used for display separate from the hole diameter.

For a proposed uniform centre scale, compare neighbouring pairs against half the sum of their diameters plus the requested edge clearance. The largest required ratio bounds the scale from below. Coincident centres cannot be fixed by scaling. To reduce stone usage, remove stones with the most neighbours first, updating the degrees after each removal and using deterministic interleaved tie ordering. Recheck the resulting layout across visible layers. Never shrink holes to fit an area.

Each sheet owns whole holes. During readback use the sheet offsets to recover the source positions. Verify dimensions, material and one-to-one assignment for every hole. Check the spacing across sheet boundaries using the engine's shift allowance. Only non-cut instructions may contain assembly guides.

### Local parametric motifs

`motifLab/generateMotif` takes a bounded recipe, seed, outer width, stone budget, resolved hole diameter and material gap. Fit the cubic outlines in millimetres, keep sharp corners and sample each connecting curve by travel distance. Use a staggered lattice for a solid or seeded gradient fill and keep interior openings clear. The zodiac designs use the existing twelve sign glyphs.

Accept mirrored pairs together. Check every centre against nearby holes with the larger of the requested and default material gaps, plus 0.015 mm for coordinate rounding. Increase pitch to fit the budget, omit fine strokes below twelve pitches across the design and spread any remaining sparse selection across the entire motif. Recover the requested outer span by expanding centre distances while preserving the hole diameter.

The result contains local coordinates and accent flags. Studio owns material choice, calibration approval, colour mapping, whole-project collision checks and circle-only export. A successful preview provides no physical calibration or machine approval.

### Calibrated sheet plans (ADR 0149)

A repeatable sheet has one hole size. The zone clearance, turned joins and tiled preview use the actual hole diameter from that sheet's template, with the size profile as fallback. The press search bounds each rounded offset by the exact sheet side and favours a nonempty layout over an empty one. Reflecting a plan reflects its outline, excluded areas, centres and press locations together. Count a mirrored press with its original row and column when deciding which sheets turn 180°. Saved plans restore the working measurements and choices. Recalculate against the current calibration when opened.

### Whole-garment layouts and cross-path clearance (ADR 0146)

Use millimetre rings and the even-odd rule on the selected face. A candidate disk must fit inside the outline, including the user margin. Index edges by height and existing holes by occupied cells. The exclusion distance uses the sum of calibrated radii and the material bridge. The generator adds 0.002 mm to reserve room for coordinate rounding.

Support a square grid, staggered hexagonal rows, diagonal rows, seeded scatter and two directions of fading. Check inputs before allocation. An all-over field is limited to 40,000 stones and 1,600 mm per dimension. Use bounded whole-surface pitch adjustment when the count exceeds the chosen budget. Keep the measured pitches and actual points for preview and the resulting layer. Recheck active calibration before committing.

For legacy outlines check neighbours across all paths and protect endpoints and corners first. For outline with fill, keep the outline first and filter the combined set at the profile minimum centre distance. A spatial index must preserve the order of retained stones and include candidates on cell boundaries. Mixed-size checks use the individual hole diameters.

### Stone budget on garment and photo contours (ADR 0152)

Translate every outline and cutout to the selected zone centre in mm. Use the same even-odd crossing and nearest segment test as the all-over field. Keep the hole radius, the larger of the configured edge margin and required seam allowance, and 0.002 mm rounding space inside the fabric. Use 10 mm as the initial edge margin on wardrobe models. Calibrated photos start at the measured seam allowance. A blank canvas retains its rectangular bounds.

Reject candidates near existing holes using both radii, the requested gap and a 0.002 mm reserve. Require at least the material profile's edge clearance. Rank only valid candidates in each of the three seeded gradients, then cap their counts across the entire design. Work in mm for preview, commit and SVG reconstruction. Changing preview display size must preserve the generated point lists.

### Studio 3 brushes, contours and trial sheets (ADR 0158)

Use local SVG coordinates in mm with positive y down. A dot stores its centre, SS code and actual hole diameter. For each generated pair require centre distance of at least the sum of the radii plus the larger of the requested edge gap and the material minimum, plus 0.002 mm for rounding. Apply the same condition to existing obstacles. The diagnostic `collisions` uses the supplied edge gap directly and reports every offending input index once.

Smooth a gesture with bounded quadratic corners, preserve the ends of open paths and sample by cumulative distance. Include the seam of a closed path exactly once. Refit a curve with a slightly lower count if more than a tenth of the direct chords are too short. Check all remaining nonlocal collisions. Double strokes use two independently sampled offset tracks. Raw strokes, straight lines, alternating sizes, seeded scatter and progressive spacing share the same placement checks.

Offset all closed rings together from the original geometry. Test candidates again against the original contour, margin and cutouts. Use one, two or successive insets for contour, double or flow. Share limited counts across loops. Grid, staggered hexagonal, diagonal, scatter and directional fades use the whole-garment generator. Pavé distributes seeded smaller accents over a lattice sized for the larger hole. Limit each generated layer to 40,000 holes.

For export keep the transformed centres and exact diameters. Check all layers together, partition by mat and then by SS and colour, and verify each trial SVG plus their reconstructed assembly. Reject the whole result on any failure. A saved project cannot supply proof of calibration.

For Studio 3 vinyl, check visible, transformed pieces on each side and each colour sheet independently. Test both copies of a mirrored pair, including two copies of one layer. Intersect compound contours at 0.0001 mm precision with even-odd fill so a second piece can fit in the clear space of a letter. Also reject collinear cuts sharing a positive length, even when their filled regions are disjoint. A single point of contact is allowed. Mark every affected layer and block the whole trial export until corrected. This check preserves the editable contours and the existing stone clearance checks.

For tonal images, see [Studio 3 portrait conversion](STUDIO3_PORTRAIT.md).

For existing stone patterns, see [Studio 3 dot pattern import](STUDIO3_DOT_PATTERN.md).

### Studio 3 radial fills, interstitial stones and vinyl outlines (ADR 0164)

Use the centre of the contour bounds as the field origin. The base pitch P includes one hole diameter, the requested or material bridge (whichever is larger) and the 0.002 mm reserve. Use each hole's own radius when testing the edge margin and all internal cutouts. Reject occupied positions before counting candidates. Commit every selected candidate through the same spatial collision index as the other Studio 3 fills.

- `rings` places a centre and concentric rows. When the centre is usable, find the nearest segment on any boundary and subtract margin, radius and reserve. Divide this distance across the largest number of complete radial steps of length at least P. Continue through any remaining corners, clipping against the original contours. At radius r use floor(π / asin(P / (2r))) evenly spaced candidates. Alternate half-step angular offsets. A 60 mm circle from Studio 3's 144-point round shape, SS6 at 2.54 mm, 0.508 mm gap and zero margin gives 292 holes with the default budget. Nine rows contain 6, 13, 19, 26, 32, 39, 45, 52 and 59 holes, plus the centre.
- `spiral` follows a single Archimedean spiral whose radius increases by 1.45 P per turn. After the centre and first candidate, advance the angle by 2 asin(P / (2r)). Both circular fills use a seeded initial angle.
- `fadeRadial` uses staggered rows and seeded retention. Scale distance independently by half the width and half the height. For normalized radius u capped at 1, retain a candidate with probability 0.035 + 0.965 (1 − u)^1.6.
- `infill` pairs SS6 with SS10 or SS16. Use a square lattice of large holes. Its pitch must fit the large-to-large bridge and at least √2 times the required large-to-small centre distance. Fit the smaller holes in the square centres and at primary positions where only the smaller hole can clear existing work or a boundary. Colour the selected size with the base colour and the other size with the accent.

For a tight stone budget increase pitch across the complete field, recalculate up to twice after clipping and sample across the candidate list if still over budget. Existing pavé and directional fills retain their established layouts.

An independent vinyl outline starts from the unrotated, scaled contours of the selected shape or lettering. Offset all loops outward by the hole diameter plus the requested minimum clearance (material minimum through 25 mm) plus 0.55 mm for two offset tolerances. Apply ordinary inset contour sampling to this envelope. Preserve source transforms and mirror pairs. Check each resulting hole against the original transformed vinyl, garment and existing artwork before accepting the new layer. Keep the original unchanged. Narrow counters may close at this offset.

For visible-layer measurements compute the least centre distance minus the two radii, including mirrored copies. One hole alone has no pairwise clearance. Report total circumference in mm as π times the sum of diameters. This estimate excludes machine travel, registration and vinyl cuts. Keep production preflight and physical calibration independent.

### Studio 3 selected portrait detail (ADR 0174)

An optional list of up to 12 normalized focus ellipses refers to the source frame before recentering. A point is in scope when its squared normalized distance from any centre is at most one. Within that union, allow a stronger response to local contrast and give ridge candidates priority also in dense areas. Flat regions receive no extra contrast. No focus preserves the previous algorithm. The placement grid, physical diameters, reserve, collision checks and output dimensions in mm remain unchanged. An optional count limit in the editor can only remove stones after placement. See [the portrait specification](STUDIO3_PORTRAIT.md) for parameter ranges and allocation.

### Studio 3 free composition (ADR 0179)

Resolve a part relative to the centre and extents of its measured frame. Its centre, width and height are percentages. Control points are percentages of the unrotated part box. Apply tilt in degrees about the centre with positive Y down. A single part at (50, 50) is centred on the frame. Distribute 1–12 repeats across equal vertical intervals, with the requested Y within each interval. With several repeats, cap each height at 86% of an interval to leave a gap.

Use the cumulative arc length of a guide in mm in place of frame height. Preserve interior vertices and interpolate the endpoints of a requested subspan. At X = 50 an uncontrolled path or flow follows the guide. For another X, offset by (X/100 − 0.5) × frame width along the local normal, positive to the right for a downward line. Repeated figures use the tangent at the anchor. Recheck collisions after bending a field along a guide.

Interpolate free controls with coordinate-wise monotone cubic Hermite segments. Open paths use centreline coordinates. Closed figures supply world-mm polygon rings for vinyl or exclusion masks. Inset the sampled outline box by half the largest diameter per edge. Sample curves by cumulative length and distribute a limited allowance across all contours and decorative tracks. Use the Studio 3 contour and hexagonal routines for inset and solid treatments. A void yields no holes. Radial artwork uses the requested number of concentric elliptical contours. An Archimedean spiral uses the requested turns.

For scatter use seeded Poisson-disc sampling. Its nominal pitch floor is 11 mm for outline, 9 mm for double and 7 mm for solid. Increase the pitch as needed for physical clearance and the count allowance. Use a staggered field for a regular fill. With normalized frame coordinates (u, v) centred at zero and extending to ±1, use strength (1 + v)/2 for a fade up, (1 − v)/2 for a fade down and 1 − hypot(u, v) for a radial fade. Clamp strength to [0, 1] and retain a candidate with probability 0.055 + 0.945 × strength^1.45. A fade up is sparsest at the top.

Accept only supplied size and diameter pairs. Use the largest supplied diameter for the initial pitch and spatial index. Every accepted pair, including across repeats, must clear both actual radii, the greater of the requested and material minimum bridges and the 0.002 mm reserve. A part can produce at most 40,000 stones. An allowance of zero still returns closed geometry. Reject invalid or excessive inputs before sampling. A measured guide supports 2–4,096 vertices and up to 50,000 mm total length. The editor must enforce fabric containment, masks, cross-part collisions and the global budget after composition.
### Studio 3 composition and production (ADR 0184)

On a compatible edit, match each previously placed part to at most one part by garment side, area key and geometry independent of the palette index. Reserve the retained positions before sharing any remaining stone allowance between areas needing new work. This preserves an asymmetric layout at its exact stock limit. Recheck all retained positions against the area and obstacles. A total allowance includes existing stones on both sides. A percentage reduction of the proposed count must also satisfy any stricter explicit allowance.

Convert the selected illustration tones and interpretation to point geometry before placement. Preserve the selected polarity and threshold on a matching project. For a hybrid motif subtract negative contours from vinyl and exclude vinyl from stone placement. Persist protected regions on generated dot layers and re-evaluate protection after a change of hole calibration. A production error on either side suppresses the complete export.

### Optional physical layouts in Studio 3 (ADR 0187)

For a circular layout, ring i has centreline radius i × step in mm, starting at i = 1. Let pitch be the largest supplied hole diameter plus the effective minimum gap plus the 0.002 mm reserve. Put at most floor(π / asin(pitch / (2 × radius))) equally spaced holes on the ring. Stagger adjacent rings by half a slot from a common seeded start. Reserve one centre stone when requested and capacity permits. Divide limited stock across rings by cumulative proportional rounding. Apply the same seeded size choices, optional fade and collision index as the other primitives.

For 1–8 explicit rows, resample the centreline by arc length before offsetting it locally by (row index − (row count − 1) / 2) × row step, with row index starting at zero. A guided wave optionally offsets the centreline by the selected amplitude times sin(2π × turns × normalized length). Sample each resulting track independently. Recheck every candidate because inside curves can compress even a nominally valid pitch. Reject ring steps and multirow steps below the pitch. The selected sizes always supply the physical hole diameters. Existing artwork without these parameters keeps its previous geometry.

### Studio 3 manual drawing (ADR 0188)

A stroke starts with controls in mm and a bounded trace of up to 12,000 points. With pitch P equal to the active hole diameter, the greater of the requested and minimum bridge, and the 0.002 mm reserve added together, smooth freehand traces with two passes of a symmetric triangular filter. Keep both endpoints. A paused stroke may be fitted to a line, quadratic arc or circle. The height of a quadratic arc is the signed percentage of its chord. Ellipses use closed-path sampling. Scatter uses deterministic disk offsets along a half-pitch resampling of the trace.

A seam uses three points and two quadratic segments meeting at the centre guide. Offset each of one to three tracks along the local normal by at least the hole radius plus bridge and then by one pitch per additional row. Sweep the outside of a corner, reject inside shortcuts, and exclude every rivet disk enlarged by the actual hole radius. Optional hearts are sampled on the outside track. Recheck all placements with the shared collision index. The editor reserves existing obstacles and vinyl, including mirrored copies. A single stone may search within two pitches for a free position. With automatic clearance off, a collision blocks the stroke as a whole. Keep the final garment checks, SVG hole readback and physical calibration requirements.

### Studio 3 optional flock mat planning

ADR 0193 exposes the existing Studio 2 planner with 290 × 290 or 290 × 590 mm usable area and 3, 5, 8 or 10 mm margins. Fixed placement remains the default. Optional attachment and packing translate whole layers, canvas groups or explicitly separated free mirror pairs. Every independent transfer receives a separate registration check after undoing its translation. A failed mat, group, side or calibration check invalidates the entire batch. Packed sheet guides use `transfers[].cutX/cutY` in millimetres from the SVG top left and `transfers[].x/y` from the garment top centre. Optional series ZIPs duplicate verified files without changing the cut geometry or trial status.

### Studio 3 portrait shading and feature probes (ADR 0194)

The comparison works in the source frame before the output layer is recentered. One classification is shared by the selected alternatives. For a single diameter d, let P be d plus the profile minimum edge spacing plus 0.01 mm. Let T be the selected threshold for dark artwork or 255 minus the threshold for light artwork. Strength is alpha-weighted darkness or brightness respectively on the 0–255 scale. Eligible samples have strength at least 255 − T. Fully transparent samples stay empty.

Scan horizontal and vertical runs and collect their midpoints in mm. A positive run may be at most 1.65P wide. An internal negative run must be bounded by ink on both sides and at most 2.5P wide. Retain up to 4,096 samples of each class by doubling the stride whenever the list fills. A stroke sample counts as represented when a surviving centre is strictly nearer than 0.75P. A gap sample counts as clear when no centre is nearer than d/2. Transport probe positions to each method's actual frame width, including the one-diameter margin of fill and trace. Never rescale hole sizes. The display rounds each percentage. With at least 12 positive probes, rank by their coverage and, if at least 12 gap probes also exist, by the rounded harmonic mean of the two rates. A zero numerator scores zero. Keep a maximum of 128 missed examples per class normalized to the source frame for the optional overlay.

Optional portrait shading selects a subset of the existing detail layout. Probe eight directions at each of 0.55P and P. Six or more clear probes denote a narrow feature, two to five denote an edge. Focus and feature groups target all their centres. Other centres use four equal bands above the threshold. Their target fractions are ¼, ½, ¾ and 1 times the requested shadow density from weak to strong. A stock limit scales these targets by min(1, s × weight) with weights 6 for narrow features, 3 for edges and 1 for interiors, tripled in focus. Find the largest admissible s in [0,1] by 32 bisections. Use cumulative rounding in stable group order and spatial thinning within groups. Keep one eligible point if a tiny nonempty target would round to zero. Reject invalid input or colliding source holes before thinning. Recheck the normal project, clearance and export constraints after placement.

### Studio 3 fixed stone positions and masks (ADR 0197)

For a fixed stone layer let the original centre span be the bounding width minus the largest hole diameter. A span of at most 1e-8 mm uses unit scale. This prevents numerical noise after a 90° rotation from shortening a vertical stroke. Otherwise use the requested centre span divided by the original span with a lower bound of 0.001. Diameters remain fixed.

A closed upper mask tests the underlying centres by even–odd parity across rings. A centre within 1e-8 mm of either edge belongs to the mask, including the bounding-box prefilter. A dotted mask uses the ordinary spacing index with the requested extra reach of 0–20 mm. Keep and punch are complementary filters on the same lower stones. The resulting layer retains centre coordinates, colours and hole diameters. The normal spacing and export checks still apply.

### Studio 3 portrait stock allocation (ADR 0199)

A compact island with ink at the centre of its bounds may reserve one centre before ridge placement. Retain the previous test for small islands. Extend it to islands with a maximum span of at most 1.65 placement pitches, ink covering at least 55% of the square of that span and all component samples strictly within 0.98 placement pitches of the centre. The placement pitch includes the actual hole, the greater of the requested and material clearance, the rounding reserve and 0.005 mm. Apply the usual frame, collision and count checks to every candidate.

When the stock limit binds, use the run tests and P from ADR 0194. Mark all samples of eligible positive runs on each axis, even when preview probes have been subsampled. From each end of an eligible negative run mark the adjoining ink samples up to 1.1P from its midpoint. Flag a possible obstruction within d/2 of the midpoint. Stop at the first break in the ink.

Use the first matching weight. A short run on both axes scores 96, one axis scores 48 and a fine feature detected by clear rays scores 24. A fine feature has at least ten clear rays overall, at least seven on the outer ring or at least five overall with an opposite pair on the inner ring. A ridge or a shoulder beside a gap scores 6. Other edges score 3 and interiors score 1. Divide by 16 for a potential obstruction and clamp to a minimum of 1. Use these weights in the capped allocation of ADR 0194. For optional shading, retain the focus multiplier, density targets and the original tone grouping whenever all targets fit.

For unshaded Details the target fraction is 1. In a selected region with N candidates and F outside, assign min(N, max(B − F, ceil(3BN / (3N + F)))) from a budget B to the region. Allocate independently within the two regions. Keep survivors in source order at their original coordinates and diameter. Recompute after a width change before centring the layer.

## Reviewed dot recovery, measurements and protected holes (ADR 0204)

Run the image detector before producing the smaller illustration preview. Source observations retain their own sample coordinates until physical calibration. Use the most frequent 4-bit per RGB channel bin on the perimeter and a separate bin for alpha below 128. If that bin covers less than 3% of the image and another bin covers over 35%, use the dominant bin. Compare against its unquantised mean. On a transparent matte use alpha, elsewhere use the maximum absolute channel difference multiplied by alpha / 255. At sensitivity S in [0,100] use threshold round(16 + 32 ((100 − S) / 50)²).

Measure eight-connected components after suppressing weak fringes. Use contrast-weighted centroids, equivalent disk diameter and colour averaged over samples at least 90% as strong as the peak. Test compactness, centre fill and core coverage. Flag weak, clipped, distorted or unusually small components. Count repeated sizes independently of the median. Isolated size outliers may be reviewed but cannot justify recognition. Require at least 65% foreground support and 8 to 40,000 centres for automatic acceptance. See [dot recognition](STUDIO3_DOT_PATTERN.md) for manual recovery. A rescan keeps the original coordinate frame and ignores replacements outside its selection. Reject a centre crossing the selection boundary within the larger of the two estimated radii.

Group at most eight palette colours using Euclidean RGB distance 56. Normal grouping splits a diameter band above 1.24 times its starting diameter and 1.10 times the previous diameter. Fine grouping uses a ratio of 1.08 from the start. Single-size grouping ignores apparent diameter. Relative size suggestions begin at SS6. Colours and SS remain editable. Physical diameters come from the chosen profile.

For distinct centres at source separation L with calibrated hole diameters d1 and d2, require a uniform scale of at least ((d1 + d2) / 2 + G) / L. G is the profile minimum edge gap plus 0.002 mm rounding reserve and 0.005 mm clearance. Start with the smallest diameter and closest pair. Bound the neighbour search with the largest diameter and that scale. Keep the greatest requirement over all relevant pairs. Use full precision for nearly vertical rows. A known page width fixes the scale including margins. Reject insufficient scale. Report the outer extents of all disks. Check actual collisions again before export.

For illustration comparisons, recompute each variant at its own physical width using the same settings. Lost samples equal total probes minus hits, independent of the number of risk markers drawn. A fit must accommodate the final disks on both axes. For fill and outline with source aspect A, area height H and hole diameter d, also bound the proposed width by (H − d) A + d. Keep the lower bound of 40 mm for raster reinterpretation.

The opt-in exact circle SVG import preserves transformed round holes. Resolve a physical scale from the document, page width or outer field width. Reject holes outside the page, distorted circles, unsupported geometry affecting holes and unsafe constructs. Require a compatible SS for each measured diameter. Recheck spacing at the imported diameters. Export round holes in millimetres with the existing production planner.

A punch operation uses the greater of each actual diameter and the largest supported trial for that SS. Remove base centres inside the protected polygon or within that radius plus the rounding reserve of any boundary segment, including openings. For a dot mask, use both maximum diameters in the shared placement check with the chosen reach. Retain the actual diameters of surviving holes. Flattened work has no live mask. A subsequent edit of the geometry requires a fresh check.

## Studio 3 · Reusable artwork, lettering and registration (0205–0211)

**Repeated artwork.** Store the untransformed group once, with its guide, phase, direction, anchors, spacing stops, seed and detached slot indices. Apply spacing in physical coordinates. Measure chords between consecutive centres and check the closing chord on complete loops. For a uniform circular row of centre diameter D and required pitch p, the maximum count is floor(π / asin(p / D)) when D ≥ p. Use one position for a smaller ring. A smooth closed polyline can distribute residual length if every chord meets its target. Preserve intentional intersections and check collisions across rows. Allocate mixed scatter by largest remainder on the actual available count. Keep skipped positions visible to the user.

**Lettering.** One occurrence makes one card. Keep a shared vertical baseline and a common card height. Resolve each source's units before combining glyphs. An anomalous SVG hole scale must be normalized before computing shared dimensions. Check whether Swedish diacritics are present in the extracted geometry even if the character map reports support. Retain real diacritics and compose missing marks only on valid base glyphs. A missing character blocks generation. Preserve each stone's channel separately from the primary ink. A layer transform changes centre spacing and leaves hole diameters fixed. Text budgets are validation limits. Do not thin a letter to meet them. Use the full local guide and saved transform for name-list substitutions. Standalone card SVGs include one cutting frame per occurrence, while garment stone sheets retain circles only.

**Garment coordinates.** Store marks and reserved areas in mm relative to the top centre of each face. Refit measured artwork when physical inputs change, including hidden sleeve lettering. Recheck the entire disk against reserved areas and active punches on that side, including later fills and trial diameters. Preserve a punch mask until explicitly released or its layer is removed. Assign each centre to one part, separate neck labels and check every sheet against its original coordinates before reversing any vinyl.

**Registration.** Share one coordinate system per side. Mirror vinyl once about the sheet centre, leave print and stones in worn orientation and verify the inverse transform. Use separate guides for registration marks. Reject stale linked contours after a width, source or relative transform change. Validate the original before a measured-diameter trial and preserve the linked clearance on the frozen centres. Recheck revision and content of linked HTV artwork at download.

**Curved surface trials.** Approximate the heel with measured trapezoids and the brim with annular sectors. Generate independent paper guides and round-hole trials. Irregular pieces and indexed bead grids yield assembly diagrams and per-colour counts only. Physical fit and material behaviour must be verified separately. The local reference library stores settings independently of its optional photos.

### Original stone alphabets (ADR 0212)

Use stable `original:` identifiers for Dagg, Svala, Arena, Bubbel, Silke and Eko. Draw each supported size in mm with the material profile's round hole. Standard diameters for SS6, SS8, SS10 and SS12 are 2.54, 3.00, 3.43 and 3.80 mm respectively. The drawing pitch adds 0.58, 0.62, 0.62 or 0.66 mm respectively. Check the actual pair distances against 0.508 mm edge clearance plus the 0.002 mm reserve before serialization. Measure the outside height of H at nominal spacing for the recommended starting height. Calibrate SS8 and the provisional SS12 setting on the actual material.

One set contains 29 uppercase letters, 29 lowercase letters, 10 digits and 12 symbols. Compose normalized Swedish text before counting occurrences. Treat heart variation selectors as part of a single glyph. Join Svala lowercase letters at the default tracking. Capitals may stand independently. Keep an identical family baseline and vertical envelope for all 80 cards at matching settings, including partial orders and replacement cards.

Dagg also supports two optional series at all four sizes. The 69 monotonic Greek letters include final sigma and combined marks. The 74 Cyrillic letters cover the Russian and Ukrainian alphabets. Use NFC before lookup. Keep both sets within the original Dagg envelope and include the base glyphs when measuring the frame. Each supplementary archive contains only its own letters. Retain the original source ID, text and case in saved projects, including mixed words.

Apply width, line spacing, tracking, pair edits and bend to the garment word independently of card layout. If these settings result in an unsafe word, block placement and allow independently valid cards to export. Keep a single SVG circle per hole and a separate cutting frame per card. Bound each sheet to 287 × 287 mm. Use the sum of serialized frame origins and spans for sheet bounds and use those same mm values in the guide. The browser and the complete archive share the same generator.

### Additional stone alphabets (ADR 0215)

Signatur, Spira, Läktare, Gala, Rök and Initial use separate source IDs and the same four nominal pitches and 80-card repertoire as ADR 0212. Keep optional symbols separate. Sample curves in units of the active pitch and check the chords before conversion to mm. Merge only shared stroke positions during drawing. In Läktare the main ink owns intersections. Preserve the second channel through word placement. Compose supported Latin accents and crossed letters before sizing cards. Keep earlier source IDs, frames and existing glyphs stable.

For left-to-right stone words, compute the horizontal midpoint of each occurrence's outermost centres after cumulative pair adjustments. Reject non-finite or non-increasing midpoints on each line before applying bend. Reset the midpoint and adjustment at every new line. Keep the separate hole-clearance and final-width checks.

### Rechecking source observations (ADR 0216)

Keep source measurements in pixels until the user selects a physical size. Support edge, inner and local background estimates. Ignore a likely frame only when it runs along all four sides. For an opaque local background use the median of 25 neighbouring samples per channel at 12-pixel intervals and interpolate between reference points. Preserve alpha contrast on clear backgrounds. Match each observed centre at most once within one pixel when reporting changes. Replay manual additions and exclusions on a new reading of the same image.

Estimate exposed corners separately from thin lines and small openings. Sample eight directions at about 0.65 pitch and keep at most one probe per cell of that radius when one to three adjacent directions contain ink. Check support within 0.75 pitch. Probes affect feedback only. Compare candidates in the complete input frame before cropping each output. Preserve the selected SS and apply existing minimum hole clearance and material checks to the resulting geometry.

### Two original alphabet heights at a fixed stone size (ADR 0219)

Default to the original cut when the optional large flag is absent. For the large version, apply diacritics first. Double the anchor coordinates in mm while preserving hole diameters, channels and the material clearance. Let the step equal the nominal pitch times the spacing factor. For each same-channel pair in the original cut with distance between diameter plus clearance and 1.48 steps inclusive, propose the midpoint of its doubled anchors. Reject that proposal if another doubled anchor lies closer than 1.17 times the original pair distance to the midpoint. This avoids shortcuts across corners. Visit remaining proposals by increasing original distance, with stable ties. Retain a new point only if it clears every previously retained hole. Perform the ordinary glyph and whole-word collision checks including after placement. Keep the selected height in each editable source and card manifest. For large capitals the physical height is twice the original cap height minus one hole diameter.

The estimated empty circle used in text comparison is informational. It cannot change exported positions, sizes, budget checks or material tolerances.
