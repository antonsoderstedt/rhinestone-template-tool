# 0171 · Studio 3 local lettering, reference matching and editable paths

## Decision

Use the existing vector text model for cases 15–21. A name stays its own layer alongside symbols. The text, style, optional guide and resulting contours are stored in the project. Ordinary text keeps the original lettering and spacing. Arabic continues to use [the Tajawal pipeline and mark protections](0170-studio3-arabic-text.md). The studio checks each name in a production list using the same layout code. Duplicate names keep separate row numbers and project copies.

## Local faces

The text picker offers 14 bundled Latin faces including five script and handwriting choices. It also reads the visible local outline library. The library is optional, loads separately, and remains searchable. A project stores a validated opaque library ID alongside its geometry. It cannot introduce a font URL. An absent face still allows viewing the saved contours. Editing the text requires a locally available font. Browser loads use the same origin with redirects disabled, or embedded font data from the local library. Only the small built-in collection participates in a photo comparison by default. Users may opt into a cancellable comparison of the entire visible local library.

Each folder under `public/studio3-fonts/` contains its own SIL OFL 1.1 licence alongside the unmodified font. The files were checked against the following sources and the regression test pins their SHA-256 digests.

- [Allura Regular](https://github.com/google/fonts/tree/main/ofl/allura), Google Fonts.
- [Great Vibes Regular](https://github.com/google/fonts/tree/main/ofl/greatvibes), Google Fonts.
- [Lobster Regular](https://github.com/google/fonts/tree/main/ofl/lobster), Google Fonts.
- [Pacifico](https://fontsource.org/fonts/pacifico), installed `@fontsource/pacifico` Latin 400 WOFF.
- [Caveat](https://fontsource.org/fonts/caveat), installed `@fontsource/caveat` Latin 700 WOFF.

Licence text whitespace is normalised. No runtime font download from the listed providers is needed. OpenType outlines use kerning without added tracking. Non-zero contour union welds connecting strokes before the editor applies even-odd fills. Where OpenType.js cannot apply a substitution lookup, including Great Vibes lookup 6/2, the base glyphs and kerning are retained. Optional contextual alternates may therefore differ from desktop publishing software. The small opening readout estimates the shortest bounding-box dimension of the counters. In strass mode an additional warning identifies letter parts without any stones. The small preview switches to labelled contour view above 2,500 stones. Check actual readability on the canvas and make a physical trial cut before production.

## Photo comparison

Type the visible word with matching capitalisation, then supply a tightly cropped, level, single-line PNG, JPEG or WebP. The photo stays in the panel. It is never stored in the project, sent to a model or included in a cut file. The local artwork threshold and background polarity initialise the comparison. Users can invert polarity. The cropped sample and the candidate outlines are compared on a fixed sampling grid using silhouette overlap, edge overlap and aspect ratio. Three ranked previews let the user choose a similar style. This is approximate visual similarity for known Latin text. There is no OCR, certainty score or promise of the original font. Blurred, heavily warped, decorated or multi-line references are harder to match.

## Guide and validation

When following a brush stroke the actual chord length sets the scale. Before recentering the bent contours, the editor rotates the offset from the chord midpoint to the centre of the ink bounds into garment coordinates. This preserves placement on bowed, rotated and reversed strokes. The text panel retains a reference to the selected immutable stroke until submission. Changing or replacing the stroke, even under the same ID, requires selecting it again. The editor checks that reference again before hiding the guide. Only the local path and ordinary text geometry are saved on the new layer.

The user can draw in the text panel with a pointer or arrow keys, choose a preset, or use a visible unlocked unpaired stroke on the active side. Using a stroke hides it in the same history step as placing the text, preserving the original drawing. The pointer coordinate frame is fixed for the gesture. An asynchronous preview cannot move a line in progress.

The guide is resampled, smoothed, rotated into its local frame and stored as `Layer.textPath` on a 100 mm reference chord. Position, rotation and width remain ordinary layer properties. Arc length and interpolated normals carry each contour along that guide. Adaptive subdivision keeps straight outline segments on the same curve. Very tight bends and intersecting guides are rejected. Text on a path and the numerical arc are mutually exclusive. Name-list copies preserve the guide and run their own placement checks, so a short name on a tight curve can require an adjustment. After conversion to fixed stones the original guide is no longer editable.

## Verification

`tests/studio3Lettering*.test.ts` covers licensed files, contours, an absent local face, photo similarity on three independent renders, cancellation, keyboard input, path validation, Arabic dots, straight and reversed garment paths, and 25 checked name copies. `e2e/lettering.spec.ts` exercises the actual browser picker and photo, a panel moving during a freehand gesture, reload and editing, and keyboard input at 375 px. Export continues through the existing millimetre, collision and trial-sheet checks.
