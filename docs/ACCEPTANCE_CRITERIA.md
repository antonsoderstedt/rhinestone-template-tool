# Acceptance Criteria — Rhinestone Template Tool

## How to Use This Document

These criteria define what "done" means for each phase. A phase is not complete until **all criteria in that phase pass**, including any physical cut tests where specified.

---

## Phase 0 — Foundation

- [x] Project scaffold exists (Next.js, TypeScript, Tailwind)
- [x] Folder structure matches the spec in `docs/TECHNICAL_SPEC.md`
- [x] All documentation files exist in `/docs/`
- [x] `src/lib/rhinestone-engine/` folder exists with sub-folders
- [x] AGENTS.md contains project-specific rules

> **Note on document scope (added after a 2026-08 audit):** several major features shipped after this document was last kept current — the rhinestone-font system, the SVG-alphabet system, the letter-stencil generator, the template library, and most of the canvas editor (selection, drag, box-select, pen tool, undo/redo) — without corresponding phase entries below. Rather than retroactively fabricating detailed phase checklists for functionality this document's author didn't build, the current source of truth for those features is their own code and test files (see `tests/rhinestoneFontSystem.test.ts`, `tests/svgAlphabetSystem.test.ts`, `tests/letterStencilSystem.test.ts`, `tests/editorState.test.ts`, `tests/*.test.ts` generally) — all 964+ tests pass as of this note. Treat any phase below marked "(Implemented)" as accurate for the area it covers; treat the *absence* of a phase entry as "undocumented here," not "not built."

---

## Papercraft — Phase 1: the engine (Implemented 2026-11-25)

Spec: `docs/PAPERCRAFT_ENGINE_SPEC.md` · ADR 0037 · Tests: `tests/papercraftMesh.test.ts`, `tests/papercraftUnfold.test.ts`,
`tests/papercraftLayoutExport.test.ts`.

- [x] OBJ (quads, `v/vt/vn`, negative indices) and STL (ASCII and binary) are read; other files and broken files give a readable error
- [x] A mesh is cleaned: vertices welded, degenerate and duplicate faces removed, winding made consistent and outward, flat neighbours merged (cube from 12 triangles gives 6 faces), with a warning per problem
- [x] Built-in shapes (cube, tetrahedron, octahedron, icosahedron, dodecahedron, prism, pyramid, lathe/gem, L block) are closed, have Euler number 2 and the asked edge length
- [x] A model can be scaled to a width, depth, height or largest side in mm; smallest edge and face are reported
- [x] After unfolding every face has the same corner distances as in 3D, joined faces share their edge on opposite sides, no part overlaps itself, joined edges = faces - parts
- [x] Every cut edge pair has one number shown twice, exactly one tab (or a `tab-missing` warning), and a tab never overlaps a face or another tab
- [x] Convex folds are mountain and concave folds valley with the print outside, swapped with the print inside
- [x] Parts are packed on pages inside the margins without overlap; a model bigger than the page is split; a face bigger than the page is reported
- [x] SVG export is in mm, vector only, no `<use>`, nested `<svg>`, opacity or raster; Cricut and print variants
- [x] PDF export is vector only with a valid cross-reference table and the right page size
- [x] All of it is deterministic (same input gives the same JSON, SVG and PDF bytes)
- [ ] Physical test: print the cube test sheet, cut and score it on the Cricut Maker 3 and build it; confirm mountain/valley, tab tolerance, scoring and the usable mat area (needs the owner's machine)

---

## Papercraft — Phase 2: the studio (Implemented 2026-11-25)

ADR 0038 · Tests: `tests/papercraftStudio.test.ts` (state, computation, downloads, files, texts), the fold animation in `tests/papercraftUnfold.test.ts`.

- [x] `/papercraft` opens with the test cube, in the shared navigation and on the home page; light/dark theme, English/Swedish, mm/inches
- [x] Choose a built-in model, or import OBJ, STL, GLB or glTF (also by dropping a file); wrong, broken, empty or oversize files give a readable message
- [x] Set the size by height, width, depth or longest side; the built size and the shortest edge are shown
- [x] Three views of one pattern: 3D model (orbit, fold slider and play, parts coloured), Pattern (pan, zoom, numbers, mountain and valley colours), Pages (the sheets)
- [x] Clicking an edge in the pattern cuts a fold or folds a cut and the pattern is rebuilt; a join that cannot be made is refused with a warning; "undo my edge changes" resets
- [x] The 3D fold animation keeps every face rigid and lies flat exactly like the pattern at 0
- [x] Paper (A4, Letter, Cricut mats), margin and spacing, tab width and angle, which side is printed, number height are settings
- [x] Warnings from the engine are shown in plain language (by code, translated)
- [x] Download a PDF, and a Cricut SVG (a zip for several pages); a model over 3 000 faces is refused with a message instead of freezing
- [x] Works on a phone-sized screen (bottom bar with Model, Settings, PDF)
- [ ] Checked by the owner on a real phone and with a real print and cut (needs the owner)

---

## Papercraft — Phase 3: the cover page (Implemented 2026-11-25)

ADR 0039 · Tests: `tests/papercraftCover.test.ts` (engine), `tests/papercraftStudio.test.ts` ("cover page content").

- [x] The PDF starts with a cover page (on by default, can be turned off): title, picture of the finished model, finished size in mm and inches, parts, faces, edges to glue, pages, paper, difficulty, time
- [x] The cover explains the lines (cut, mountain, valley, tab fold, numbers) with real samples of the line styles, shows a map of what is on each page, and gives seven build steps
- [x] Everything on the cover is inside the margins on A4 and Letter, for one page and for many; long titles and long steps are shrunk to fit; pages that do not fit on the map are counted
- [x] The words come from the app in the language in use; Swedish å, ä and ö come out right in the PDF; text uses only characters a PDF can show
- [x] Text is Helvetica built into the PDF reader (no font file, no image, no date), the cross-reference table and stream lengths are right, and the same input gives the same bytes
- [x] The Pages view shows the cover first
- [x] Rendered with a real PDF renderer (macOS Quick Look): the cover reads cleanly in English and Swedish with 3 and 18 pages
- [ ] Difficulty and time tuned against real builds (needs the owner to build a few models)

---

## Papercraft — Phase 4: models and repair (Implemented 2026-11-25)

ADR 0040 · Tests: `tests/papercraftMesh.test.ts` ("more built-in shapes", "repairing a mesh"), `tests/papercraftStudio.test.ts` ("built-in models are good first models", "size warning", "repairing an imported model"), the new models in `tests/papercraftUnfold.test.ts`.

- [x] Twenty built-in models in four groups with a picture of each; every one is a closed solid with nothing to warn about, no edge under 8 mm, at most 100 faces at its default size, and unfolds with every invariant of the engine
- [x] An imported model with holes shows the problem and "Close the holes" makes it a closed model (flat holes as one polygon, others as triangles around the middle); big openings are left alone and the studio says so
- [x] "Turn the model inside out" turns every face of an imported model; both fixes reset the hand edits and say what they did, and only work on an imported model
- [x] A shortest edge under 8 mm is warned about for every model, in both languages
- [x] Glue tabs are placed from the tightest edge first and a triangular tab is the last resort; edges with no room are reported
- [x] On curved models (vase, bottle, egg, rocket, fish, swan) at most one glued edge has no tab, and the edges that need it get a very narrow tab (ADR 0042: twelve ways of ordering the edges are tried and the best net is kept)
- [ ] The built-in models built and glued on paper (needs the owner)

---

## Papercraft — Phase 5: save, share and sync (Implemented 2026-11-26)

ADR 0041 · Tests: `tests/papercraftSave.test.ts` (snapshot, vault, opening, draft, versions, share link, sync, backup, My Designs and the home page).

- [x] "Save to My Designs" keeps the model, size, paper, tab settings, hand edits, cover choice and name; a dot and a line say there are unsaved changes; choosing another model starts a new design instead of overwriting
- [x] Saved models are listed in My Designs (filter, a picture of the model, rename, favourite, archive, delete with undo, open) and under "Pick up where you left off" on the start page
- [x] `/papercraft?designId=` opens a saved design; a design that is gone opens the test cube and says so; the work in progress comes back after a reload (a draft, not synced)
- [x] The version a save replaces is kept (five per design) and can be opened again as unsaved changes
- [x] A link carries a model in the part after `#` (nothing uploaded) and opens as a new unsaved copy; a damaged link or one from another tool gives a readable message; a link that would be too long is refused
- [x] Saved models are a sync kind: the app and the Worker know `papercraft`; a design from another device is accepted only if it can be opened (unknown model, damaged mesh and wrong id are refused)
- [x] The backup file holds saved models (older backups still read; damaged entries are skipped and counted) and a restore adds, updates or keeps the newer copy
- [x] A browser with no room left says so when saving
- [ ] Opened on a real second device and a phone (needs the owner)

---

## Papercraft — glue tabs on curved models (Implemented 2026-11-26)

ADR 0042 · Tests: "glue tab placement" in `tests/papercraftUnfold.test.ts`, the built-in model test in `tests/papercraftStudio.test.ts`.

- [x] Every rule for ordering the edges gives a valid net (faces keep their size, nothing overlaps, joined edges = faces - parts)
- [x] `buildPattern` keeps the best of several nets and is never worse than the first rule; it says which rule it used and which glued edges got no tab
- [x] The curved built-in models have at most one edge with no tab; a very narrow tab (1.2 mm up to the minimum width) is reported as such
- [x] Cutting or joining an edge by hand keeps the net: most folded edges stay folded
- [x] A big model tries fewer rules, so the work stays small
- [ ] A very narrow tab glued on real paper (needs the owner)

---

## Papercraft — simplifying heavy models (Implemented 2026-11-26)

ADR 0043 · Tests: `tests/papercraftSimplify.test.ts`, "simplifying a heavy model" in `tests/papercraftStudio.test.ts`.

- [x] A dense closed model is reduced to the target and stays closed with the same Euler number; its size and volume stay close to the original
- [x] The cut-up sides of a cube become a cube again (six faces); an open sheet keeps its border and its area
- [x] Same mesh and target give the same mesh; a mesh already under the target is returned as it was; never fewer than four faces; separate pieces are not joined
- [x] 82 000 faces to 500 in well under 15 s (330 000 in about 2 s)
- [x] A model over the limit is simplified when it is imported; the studio can simplify again from the imported mesh and undo it (when under the limit)
- [x] The simplified mesh is saved, shared and synced; the heavy original is not
- [ ] A simplified model built on real paper looks like the model (needs the owner)

---

## Papercraft — animals with legs and folds that close (Implemented 2026-11-26)

ADR 0044 and 0045 · Tests: `tests/papercraftAnimals.test.ts`, "built-in models are good first models" in `tests/papercraftStudio.test.ts`.

- [x] A limb grown out of a face gives one closed solid (Euler number 2, no face split, the volume of the body plus the tube); several steps can bend and shrink; faces that do not exist, no steps, a scale of 0, a face twice or two faces that touch are refused
- [x] A body along a curve with any cross-section keeps a flat face between two sections as one four-sided face and a face that is not flat as two triangles; a section can be a box where the others have eight corners
- [x] Dog, cat, pig, horse, elephant and giraffe are closed solids with nothing to warn about, the same left and right, standing on four flat feet (16 corners on the ground), and are in the list of models under Animals
- [x] At its default size each animal has at most 100 faces, no edge under 8 mm and at most one glued edge with no room for a tab
- [x] A cut edge whose two faces already lie edge to edge in the same part becomes a fold (no tab, no number); a model with no such corner unfolds as before; no part overlaps itself; an edge cut by hand stays cut; the net lies flat when unfolded and folds up to the finished model
- [x] Duck, chicken and flamingo (ADR 0046) stand on two flat feet (8 corners on the ground) and pass the same checks
- [x] Penguin and owl (ADR 0047) stand upright on a flat base with two feet at the front and pass the same checks
- [x] Unicorn, deer, lion, rhino and bull (ADR 0048) have horns, a mane or tufts and pass the same checks; two limbs on faces that touch are refused
- [x] Frog, dolphin and shark (ADR 0052) pass the same checks; the swimmers lie on a flat belly
- [ ] An animal built on real paper stands, holds its weight and looks like the animal (needs the owner)

---

## Papercraft — Silhouette DXF (Implemented 2026-11-26)

ADR 0049 · Tests: `tests/papercraftDxf.test.ts`.

- [x] A page is a release 12 ASCII DXF in millimetres with the layers CUT (black), SCORE (red) and NUMBERS (blue); closed outlines are closed polylines, folds and tabs are lines, flat folds are left out; same drawing, same text
- [x] The studio gives one DXF for one page and a zip for several, named after the project, next to the Cricut download
- [ ] The DXF opens in Silhouette Studio at the right size, with each colour settable to Cut or Score (needs the owner's machine)

---

## Papercraft — models from 2D shapes (Implemented 2026-11-26)

ADR 0050 · Tests: `tests/papercraftShapes.test.ts`.

- [x] The outline of a shape keeps the corners that matter, is counter-clockwise, and is the union when regions overlap; a hole is filled; pieces that are close are joined and far small ones are left out and counted; nothing to draw gives nothing
- [x] A box in the shape is a closed prism as deep as asked; a spun shape keeps its way up, a rectangle becomes a cylinder and a tip becomes a point
- [x] Every gallery shape makes a closed box and a closed spun model that unfold; an SVG with scripts, too big, not an SVG or empty is refused; settings stay in range
- [x] The studio makes the model at once and again on every change without starting a new design
- [ ] A shape model built on real paper (needs the owner)

---

## Papercraft — cutting files from PDF patterns (Implemented 2026-11-26)

ADR 0051 · Tests: `tests/papercraftPdfImport.test.ts`.

- [x] The lines of a PDF are read: lines, rectangles, curves, closed paths, colours, widths and dashes (from `d` and from a graphics state), transforms and saved states, form XObjects (and a form that calls itself ends), page rotation and a MediaBox that does not start at 0
- [x] Content in several streams, Flate, ASCIIHex and ASCII85 streams, object streams and nested page trees are read; text, strings with brackets, comments and inline images do not upset the lines around them
- [x] A file that is not a PDF, is encrypted, has no pages or is too big is refused; a stream with a filter that is not known is skipped with a warning
- [x] The studio's own PDF reads back: the page size, the cut outlines as closed lines of the same length, the folds as dashed lines
- [x] Lines are grouped by colour and solid or dashed, the frame of a page is left out, roles are guessed (dashed score, solid cut, white left out) and can be changed; the drawing is in millimetres, scaled, cropped on request, and feeds the Cricut SVG and the Silhouette DXF
- [x] The page at /papercraft/pdf reads a PDF in the browser and shows its styles, a preview and the downloads (checked in the dev server)
- [ ] A cutting file made from a finished pattern cuts at the right size on a real machine (needs the owner)

---

## Papercraft — paper sizes, detail, colours, tooltips (Implemented 2026-11-26)

ADR 0053 · Tests: `tests/papercraftSizesDetail.test.ts`.

- [x] A3, A5, US Tabloid and a sheet of your own size make pages of that size; a bigger sheet makes the same or fewer pages
- [x] A built-in model can be made with less detail (30 to 100 %): fewer faces at each step, still closed; a new model starts at 100 %; the edge edits start over
- [x] Parts are one colour until Colour the parts is turned on; the pattern view says what the colours mean
- [x] The size, detail and colour settings are saved and shared; an older design opens with the defaults
- [x] Settings and buttons have tooltips in both languages (checked in the dev server)

---

## Papercraft — page layout by hand, and tracing pictures (Implemented 2026-11-26)

ADR 0054 and `docs/decisions/0055-papercraft-page-layout.md` · Tests: `tests/papercraftLayoutEditor.test.ts`, `tests/papercraftLayoutHelpers.test.ts`, `tests/papercraftPdfTrace.test.ts`.

- [x] A part can be placed on a page and turned by hand (a pin); the others are placed round it and never over it; a pin for a part that has changed is ignored; empty pages are dropped
- [x] A limit on parts per page and a tight packing (several orders, turns and rules; never more pages than the plain packing) are options of the layout
- [x] Parts that stick out over the page or lie over each other are found and shown
- [x] The Pages view lets a part be dragged (with snapping to the margin and to other parts), dropped on another page, turned, nudged with the arrow keys and moved to a page by name; the layout is saved and shared
- [x] A pattern that is a picture is traced: outlines as closed cut lines, dashed lines (and dash-and-dot) as fold lines, numbers and photos left out, pale lines and lines split by a number handled; tiles are put together first; grey, RGB, CMYK, palette and one-bit pictures, and JPEG through a decoder
- [x] The PDF page traces a picture page when it is opened, says so, and gives all pages as one zip of SVG or DXF
- [ ] A traced pattern cuts right on a real machine (needs the owner)

---

## Papercraft — a square to measure, and the build order (Implemented 2026-11-26)

ADR 0056 · Tests: `tests/papercraftBuildOrder.test.ts`.

- [x] A square of 100 mm can be added to the lower left corner of the first page: no part is put on it, it is cut and printed with its size written, it is on the Cricut and Silhouette files; too small, too big or not asked for gives none; a page with only the square is kept
- [x] The build order starts with the part glued to the most others and takes the part with the most glued edges to what is built; a separate piece starts again; every glued edge is in exactly one step for every built-in model; a join names only parts built before
- [x] The parts can be numbered by the build order (new designs) or by size (older designs); the choice is saved
- [x] The settings list the steps in both languages (a click shows the part); the PDF gets the build order as pages after the cover, wrapped and on more pages when needed
- [ ] The build order is easy to follow on a real build (needs the owner)

---

## Phase 16 — Canvas Pen Tool + Full-Tool Audit Fixes (Implemented)

- [x] Fill's default "offset-grid" pattern advances rows by the hexagonal close-pack pitch (`spacingMm * sqrt(3)/2`), matching `docs/RHINESTONE_ENGINE_SPEC.md`'s "Grid Generation" section, instead of a full `spacingMm` that left visible gaps
- [x] Pen tool supports three draw modes — `freehand` (existing smart-assist), `grid` (hard snap, skips on collision instead of nudging), `row` (locks to a straight horizontal/vertical line from the drag's dominant axis)
- [x] Pen tool's freehand mode shows Figma-style alignment guides against existing stones' x/y centers and the workspace centerline (reuses `alignmentGuides.ts`, previously only wired to single-stone drag)
- [x] `react-hooks/preserve-manual-memoization` lint error in `EditorCanvas.tsx` resolved — `npm run lint` is clean
- [x] Generator errors (`outlineFontStatus`) are surfaced in the rhinestone-font, svg-alphabet, and letter-stencil panels, not just the outline text tool
- [x] Legacy vector outline font tracks and warns about characters with no real glyph instead of silently drawing `?`
- [x] `test-fixture` rhinestone font (backing file doesn't exist outside the test run) excluded from the production font picker
- [x] Ctrl/Cmd+A suppresses the browser's native select-all even when there's nothing editable to select yet
- [x] Undo history capped at `MAX_HISTORY_LENGTH` (100 entries) — verified to evict oldest entries, not most recent
- [x] Duplicate/paste stone IDs are deterministic (`generateSequentialStoneIds`, scans existing ids for `{prefix}-N`) — no `Date.now()`/`Math.random()`
- [x] SVG-alphabet loader can report `isLibraryAvailable()`; when the asset library itself is unreachable, the warning says so instead of implying the alphabet doesn't include those characters
- [x] `checkExportReadiness` warns (does not block) when `includeLabels` is on, since Cricut Design Space doesn't reliably import raw SVG `<text>`; same message shown next to the "Include labels" checkbox
- [x] `polyline-logo` generator type removed from `projectFormat.ts` (schema, validation, serialization) — it was fully speced but no generator UI or template-building function was ever implemented for it
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass (964 tests)

---

## Phase 15 — Fill Mode v1 (Implemented)

- [x] `pointInPolygon` returns true for inside points, false for outside
- [x] `calculatePolygonBounds` returns correct AABB
- [x] `generateFillPointsForClosedPolyline` places points inside a closed rectangle
- [x] Open polylines produce no fill points (no error)
- [x] Grid and offset-grid patterns are deterministic
- [x] `spacingMm <= 0` throws an error
- [x] Polygon with fewer than 3 points throws an error
- [x] Fill generation does not mutate input
- [x] `createPolylineFilledRhinestoneTemplate` outline mode equals `createPolylineRhinestoneTemplate`
- [x] Fill mode creates stones inside closed shapes
- [x] Outline-fill creates more or equal stones than outline alone
- [x] All modes support densityPreset and targetWidthMm
- [x] Fill mode passes `validateRhinestoneTemplate` (no collision errors)
- [x] Fill mode passes `checkExportReadiness`
- [x] Exported SVG from fill mode contains `<circle>` elements
- [x] Exported SVG does not contain `<image>` tags
- [x] Fill output is deterministic (same input → same positions)
- [x] `createOutlineTextTemplate` supports `fillMode` and `fillPattern`
- [x] Filled outline text passes validation and exports correctly
- [x] SVG Upload, Polyline Demo, Outline Text UI all expose fill mode controls
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass
- [x] Raw uploaded SVG is never rendered

---

## Phase 14 — Font Outline Text Foundation v1 (Implemented)

- [x] `BUILT_IN_VECTOR_FONT` covers A–Z, 0–9, space, `. , ! ? - _`
- [x] `getVectorGlyph` maps lowercase to uppercase glyph
- [x] `getVectorGlyph` returns `?` fallback for any unsupported character; `isVectorGlyphSupported` and `createOutlineTextTemplate`'s `unsupportedCharacters` metadata let callers detect and surface this instead of it being silent (Phase 16)
- [x] Space glyph has advance width but zero polylines
- [x] All supported glyphs have at least 2 points per polyline
- [x] All glyph coordinates are finite numbers
- [x] `createOutlineTextTemplate` creates stones for single-character text
- [x] `createOutlineTextTemplate` creates stones for multi-character text (SMOOCH)
- [x] Lowercase input maps to uppercase glyphs (stone count equal)
- [x] Multiline text lays glyphs on separate rows
- [x] Center / right alignment shifts stone positions
- [x] `fontSizeMm` scales stone positions
- [x] `targetWidthMm` / `targetHeightMm` scale the final layout
- [x] `densityPreset` and `customSpacingMm` pass through to stone spacing
- [x] Template metadata includes `generatedBy`, `text`, `fontMode`, `fontSizeMm`, `align`, spacing fields
- [x] Throws on empty id / name / text
- [x] Throws on invalid `fontSizeMm` (zero, negative, non-finite)
- [x] Generated template passes `validateRhinestoneTemplate` (no collision errors)
- [x] Generated template passes `checkExportReadiness`
- [x] Exports through `createBasicSvgExport` without error
- [x] Exported SVG contains `<circle>` elements
- [x] Exported SVG does not contain `<image>` tags
- [x] Output is deterministic (identical input → identical stone positions)
- [x] `OutlineTextGenerator` component renders and generates valid SVG
- [x] All engine outline logic in `src/lib/rhinestone-engine/textOutline/`
- [x] No TTF/OTF parsing, no font file upload, no system font access
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 13 — Manual Stone Editor v1 (Implemented)

- [x] `addStoneToTemplate` adds stone, rejects duplicate ids, rejects invalid holes
- [x] `removeStoneFromTemplate` removes stone, throws for missing id
- [x] `generateManualStoneId` returns deterministic `manual-N` ids
- [x] `createStoneAtPoint` uses recommended hole diameter
- [x] `undoEdit`/`redoEdit` restore previous/next states immutably
- [x] `commitEditedTemplate` pushes present to past, clears future
- [x] Edited templates carry `edited: true` and `editMode` metadata
- [x] Edited templates pass `validateRhinestoneTemplate` (when no collisions)
- [x] Edited templates pass `checkExportReadiness` (when valid)
- [x] Exported SVGs contain real `<circle>` elements, no `<image>`
- [x] `ManualStoneEditor` component uses all engine editor functions
- [x] All editor math in engine; React only manages state
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 12 — Text Layout v2 (Implemented)

- [x] `calculateDotMatrixTextLayoutBounds` returns correct bounds for single and multiline text
- [x] `alignDotMatrixLine` returns 0 for left, correct offsets for center/right
- [x] `computeTextScaleFactors` preserves aspect ratio and stretches independently
- [x] `createDotMatrixTextTemplate` supports `targetWidthMm`, `targetHeightMm`, `align`, `letterSpacingColumns`, `lineSpacingRows`
- [x] Invalid target dimensions throw with clear errors
- [x] Scaled templates pass `validateRhinestoneTemplate` and `checkExportReadiness`
- [x] Template metadata includes layout fields
- [x] `TextMatrixGenerator` exposes layout controls (alignment, spacing, sizing)
- [x] Physical text size shown in stats
- [x] Text layout logic lives in the engine
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 11 — SVG Cleanup + Logo Quality v1 (Implemented)

- [x] `removeDuplicatePolylinePoints` removes exact and near-duplicate consecutive points
- [x] `removeShortPolylineSegments` removes intermediate points creating short segments
- [x] `simplifyPolyline` (RDP) reduces collinear point count; preserves endpoints
- [x] `removeTinyPolylines` removes polylines below minimum arc length
- [x] `cleanupPolylines` throws if all polylines removed
- [x] Cleanup does not mutate input
- [x] `svgStringToPolylines` runs cleanup by default
- [x] Cleanup can be disabled with `cleanup: false`
- [x] Cleaned templates pass `validateRhinestoneTemplate` and `checkExportReadiness`
- [x] Exported SVGs contain real `<circle>` elements, no `<image>`, no raw SVG content
- [x] `SvgUploadGenerator` exposes cleanup controls
- [x] All cleanup logic in the engine
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 10 — Calibration Workflow v1 (Implemented)

- [x] `createCalibrationOverrideSet` validates holeDiameterMm > 0 and throws on invalid values
- [x] `getCalibratedHoleDiameter` returns override when present, falls back when not
- [x] `applyCalibrationOverridesToTemplate` updates matching stone sizes, leaves others unchanged
- [x] Original template is never mutated
- [x] Calibrated stones have `calibrated: true`, `calibratedHoleDiameterMm`, `originalHoleDiameterMm` in metadata
- [x] Exported SVG uses calibrated hole radius (not default)
- [x] Output is deterministic
- [x] `CalibrationWorkflow` component shows per-size inputs, comparison table, calibrated preview
- [x] All calibration math lives in the engine
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 9 — Cricut Test Pack (Implemented)

- [x] `createCricutTestPack()` returns 4 templates: grid, SMOOCH text, calibration, diamond
- [x] Every template has `unit: 'mm'` and at least one stone
- [x] Every template passes `validateRhinestoneTemplate` and `checkExportReadiness` (no errors)
- [x] Every `recommendedFilename` ends in `.svg`
- [x] Exported SVGs contain `<circle>` elements, no `<image>`
- [x] Pack is deterministic
- [x] `CricutTestPack` component shows stone count, physical size, readiness status per item
- [x] Download button gated by readiness
- [x] Stone size selector changes grid, text, and diamond templates
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 8 — Export Readiness / Cricut QA v1 (Implemented)

- [x] `checkExportReadiness` returns `ready: false` for empty, non-mm, or colliding templates
- [x] `checkExportReadiness` returns errors for duplicate IDs, invalid holes, collisions
- [x] `checkExportReadiness` returns calibration warning (not error) — template stays ready
- [x] `checkExportReadiness` returns physical size warnings for out-of-range dimensions
- [x] `checkExportReadiness` returns `PHYSICAL_SIZE` info issue always
- [x] `minStoneCount` option produces error when count is too low
- [x] Summary includes `stoneCount`, `widthMm`, `heightMm`, `materialProfileId`, `cutter`, `stoneSizes`, `hasCollisions`
- [x] Result is deterministic
- [x] Grid, text, and polyline templates pass readiness with no errors
- [x] `ExportReadinessPanel` shows ready/not ready status with errors, warnings, info
- [x] All four generators and `CalibrationSheetGenerator` render `ExportReadinessPanel`
- [x] `SvgExportActions` is disabled when `readiness.ready === false`
- [x] Calibration sheet download is never blocked by calibration warning alone
- [x] Readiness math lives in engine, not duplicated in React
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 7 — Stone Spacing / Density Controls v1 (Implemented)

- [x] `standard` preset equals recommended center distance
- [x] `safe` preset is recommended + 0.25 mm
- [x] `dense` preset is recommended − 0.15 mm, clamped to `minCenterDistanceMm`
- [x] `loose` preset is recommended + 0.5 mm
- [x] `custom` preset uses caller-supplied value, validated against `minCenterDistanceMm`
- [x] `custom` with missing value throws; `custom` below min throws
- [x] Dense never produces spacing below `minAllowedSpacingMm` (safe to cut)
- [x] `createDotMatrixTextTemplate`, `createPolylineRhinestoneTemplate`, `createStoneGridTemplate` all support `densityPreset`
- [x] Templates with any preset pass `validateRhinestoneTemplate`
- [x] `densityPreset` and `resolvedSpacingMm` recorded in template metadata
- [x] All four UI components have density preset dropdown and custom spacing input
- [x] Density math is in the engine — React only passes the preset name and optional value
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 6 — Physical Size Controls v1 (Implemented)

- [x] `calculatePolylineBounds` returns correct bounds for one and multiple polylines
- [x] `scalePolylinesToWidth` scales to exact target width (aspect preserved)
- [x] `scalePolylinesToHeight` scales to exact target height (aspect preserved)
- [x] `scalePolylinesToFit` with both dimensions + `preserveAspectRatio:true` fits inside box
- [x] `scalePolylinesToFit` with `preserveAspectRatio:false` stretches independently
- [x] Scaling moves minX/minY to `originXmm`/`originYmm`
- [x] Scaling does not mutate input polylines
- [x] Throws on empty polylines, invalid target dimensions
- [x] `getTemplateStoneBounds` includes full hole radius
- [x] `getTemplatePhysicalSize` returns `widthMm`/`heightMm`
- [x] `createPolylineRhinestoneTemplate` accepts `targetWidthMm`, `targetHeightMm`, `preserveAspectRatio`
- [x] Scaled template passes `validateRhinestoneTemplate`
- [x] Exported SVG width/height are in mm (not px)
- [x] `SvgUploadGenerator` shows estimated physical output size
  > `PolylineLogoGenerator`/`polyline-logo` was removed in the 2026-08 audit — it was fully speced in `projectFormat.ts` (schema, validation, serialization) but no generator UI or template-building function was ever built for it, so the editor threw on load for any saved project of that type. Physical-size display for polyline-based content now lives in `SvgUploadGenerator`.
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 5 — SVG Upload v2: Curves + Transforms (Implemented)

- [x] C/c cubic Bezier flattened to `curveSegments` polyline points
- [x] S/s smooth cubic Bezier (reflected control point)
- [x] Q/q quadratic Bezier flattened
- [x] T/t smooth quadratic Bezier (reflected control point)
- [x] A/a arc throws with message `"arc commands are not supported"`
- [x] `curveSegments` option controls smoothness (default 24)
- [x] translate, scale, rotate, matrix transforms applied to element points
- [x] Transform chain (multiple transforms) applied in SVG left-to-right order
- [x] Unsupported transforms (skewX/skewY) throw with clear error
- [x] Malformed matrix throws with clear error
- [x] `parseSvgViewBox` returns `{minX,minY,width,height}` or null
- [x] `getSvgRootAttributes` returns viewBox, width, height from root `<svg>`
- [x] `<style`, `data:`, `@import` added to safety block list
- [x] `SvgUploadGenerator` banner updated for v2
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 4 — SVG Upload v1: Safe Primitive Parsing (Implemented)

- [x] `validateSafeSvgInput` returns safe for simple primitive SVG
- [x] `validateSafeSvgInput` flags script, foreignObject, image, javascript:, onload=, href=, xlink:href=
- [x] `extractSvgElements` extracts line, polyline, polygon, rect, circle, ellipse, path elements
- [x] `svgStringToPolylines` converts all supported primitives to Polylines
- [x] Circle/ellipse approximated with configurable segment count (default 64)
- [x] Path M/L/H/V/Z commands supported
- [x] Bezier curve commands (C/Q/A/…) throw with clear error mentioning “flatten”
- [x] `transform` attribute throws with clear error
- [x] Unsafe SVG throws
- [x] SVG with no supported shapes throws
- [x] Generated polylines pass through `createPolylineRhinestoneTemplate`
- [x] Generated template passes `validateRhinestoneTemplate`
- [x] Exported SVG contains real `<circle>` elements, no `<image>`, no raw uploaded SVG data
- [x] `SvgUploadGenerator` component never passes uploaded SVG to `dangerouslySetInnerHTML`
- [x] Preview shows only engine-generated rhinestone SVG
- [x] `npm run build`, `typecheck`, `lint`, `test` all pass

---

## Phase 3 — SVG/Logo Foundation v1: Polyline Sampling (Implemented)

- [x] `getPolylineLength` returns correct length for single segments, multi-segment, and closed polylines
- [x] `normalizePolylineInput` clones input, throws on < 2 points, throws on non-finite values
- [x] `samplePolylineBySpacing` always includes the first point
- [x] `samplePolylineBySpacing` returns deterministic results
- [x] `samplePolylineBySpacing` throws if spacingMm <= 0
- [x] `samplePolylineBySpacing` supports closed polylines (more points than open)
- [x] `createPolylineRhinestoneTemplate` returns `RhinestoneTemplate` with `unit: 'mm'`
- [x] Template passes `validateRhinestoneTemplate` with zero issues
- [x] Template exports via `createBasicSvgExport` — each stone is a `<circle>`
- [x] Exported SVG has no `<image>` elements
- [x] `PolylineLogoGenerator` component uses `createPolylineRhinestoneTemplate` from the engine
- [x] Demo shapes (diamond, triangle, rectangle, zigzag) work correctly
- [x] No raw SVG input accepted by the component
- [x] `npm run build`, `typecheck`, `lint`, and `test` all pass

---

## Phase 2 — Text-to-Rhinestones v1: Dot Matrix (Implemented)

- [x] `DOT_MATRIX_5X7_FONT` has entries for all uppercase A–Z, 0–9, space, and . , ! ? - _
- [x] Every glyph is exactly 7 rows of 5 characters each
- [x] All glyph cells are only `"0"` or `"1"`
- [x] `getDotMatrixGlyph(char)` returns the `?` glyph for unsupported characters
- [x] `createDotMatrixTextTemplate` returns a `RhinestoneTemplate` with `unit: 'mm'`
- [x] `createDotMatrixTextTemplate` generates 18 stones for text `"A"` (SS10)
- [x] Stone IDs are deterministic and unique
- [x] Lowercase input is uppercased by default
- [x] Multiline text (split on `\n`) produces stones on separate rows
- [x] Generated template passes `validateRhinestoneTemplate` with zero issues
- [x] Generated template exports via `createBasicSvgExport` — each stone is a `<circle>`
- [x] Exported SVG has no `<image>` elements
- [x] `TextMatrixGenerator` component uses `createDotMatrixTextTemplate` from the engine
- [x] `TextMatrixGenerator` uses shared `SvgPreview`, `SvgExportActions`, `TemplateStatsCard`, `ValidationIssuesList`
- [x] Filename is deterministic: `rhinestone-text-dot-matrix-{size}.svg`
- [x] `npm run build`, `typecheck`, `lint`, and `test` all pass

---

## Phase 1.7 — Shared SVG UI Components (Implemented)

- [x] `SvgPreview` renders engine-generated SVG safely; shows empty state when svg is empty
- [x] `SvgPreview` has a code comment explaining the `dangerouslySetInnerHTML` security contract
- [x] `SvgExportActions` handles Download and Copy with disabled state when svg is empty
- [x] `SvgExportActions` shows copy success/error state
- [x] `TemplateStatsCard` renders any combination of stone count, size, columns, rows, material, cutter, and extra stats
- [x] `ValidationIssuesList` shows valid/invalid status, issue list with codes, and stone IDs
- [x] `ManualGridGenerator` uses all four shared components
- [x] `CalibrationSheetGenerator` uses `SvgPreview`, `SvgExportActions`, `TemplateStatsCard`
- [x] `npm run build`, `typecheck`, and `lint` all pass
- [x] Duplicate download/copy/preview logic removed from individual components

---

## Phase 1.6 — Calibration Sheet UI (Implemented)

- [x] `CalibrationSheetGenerator` component exists at `app/components/CalibrationSheetGenerator.tsx`
- [x] Uses `createDefaultMagicFlockCalibrationSheet()` — no engine logic duplicated in React
- [x] Exports via `createBasicSvgExport()` — same pipeline as production templates
- [x] Exported SVG has `width`/`height` in `mm` units, no `<image>`, all holes are `<circle>`
- [x] Shows material, cutter, stone sizes, and total hole count
- [x] Shows description of diameter variant columns and how to use them
- [x] Prominent provisional warning banner
- [x] Download button creates a Blob (`magic-flock-calibration-sheet.svg`)
- [x] Copy SVG button
- [x] Component appears on home page below the grid generator
- [x] No raw user SVG input accepted
- [x] `npm run build`, `typecheck`, and `lint` all pass

---

## Phase 1.5 — First UI: Manual Grid Generator (Implemented)

- [x] `ManualGridGenerator` component exists at `app/components/ManualGridGenerator.tsx`
- [x] Component uses `createStoneGridTemplate` from the engine — no engine logic duplicated in React
- [x] Component calls `validateRhinestoneTemplate` before export
- [x] Validation status (valid/invalid + issue list) is shown in the UI
- [x] Export uses `createBasicSvgExport` — all holes are `<circle>` elements
- [x] Exported SVG has `width`/`height` in `mm` units
- [x] Exported SVG does not contain `<image>` or raster data
- [x] Download button creates a Blob and uses `URL.createObjectURL`
- [x] Filename is deterministic: `rhinestone-grid-{size}-{cols}x{rows}.svg`
- [x] Copy SVG button copies the SVG string to clipboard
- [x] Template stats (stone size, count, columns, rows) are displayed
- [x] SVG preview renders inline using `dangerouslySetInnerHTML` on engine-only output
- [x] No raw SVG input from the user is accepted
- [x] `npm run build`, `typecheck`, and `lint` all pass

---

## Phase 0.5 — Template Creation and Validation (Implemented)

- [x] `createRhinestoneTemplate(input)` returns a `RhinestoneTemplate` with `unit: 'mm'`
- [x] `createRhinestoneTemplate` throws on empty id, empty name, duplicate stone ids, invalid hole diameters
- [x] `createStoneGridTemplate(options)` generates a correct rectangular grid with deterministic ids
- [x] `createStoneGridTemplate` uses recommended hole diameter and spacing from material profile
- [x] `createStoneGridTemplate` throws on rows/columns < 1 or insufficient spacing
- [x] `validateRhinestoneTemplate` returns `valid: true` for a clean template
- [x] `validateRhinestoneTemplate` returns `valid: false` and error codes for unit mismatch, empty fields, bad hole diameter, duplicate ids, collisions
- [x] Collision issues include the `stoneIds` of both offending stones
- [x] `requireNoCollisions: false` option suppresses collision errors
- [x] `requireUniqueStoneIds: false` option suppresses duplicate-id errors
- [x] Grid templates pass `validateRhinestoneTemplate` with zero issues

---

## Phases 1–3 — Engine core, text input, SVG/logo input (rewritten 2026-12-02)

The boxes that stood here named functions (`generateHexGrid`, `filterCollisions`, `filterInsidePaths`) that were never built: the engine grew in a different shape. They are replaced by what exists, each with the test that shows it. Nothing here was ticked without a test or a check in the running app.

### Geometry, fill and collision (superseded names)
- [x] A closed shape is filled with points inside it, on a square or an offset (hex close-pack) grid; smaller spacing gives more points; holes are left empty (`tests/polygonFill.test.ts`, `tests/fillTemplate.test.ts`)
- [x] Fill output is deterministic: same input, same points (`polygonFill.test.ts` "grid pattern is deterministic", `fillTemplate.test.ts` "fill output is deterministic")
- [x] Two stones closer than the material's edge-gap rule collide; exactly at the limit does not; mixed sizes use sum of radii plus gap (`tests/collisionDetection.test.ts`)
- [x] Moving 5,000 stones is checked fast and finds the same pairs as comparing every pair (`tests/collisionPerformance.test.ts`)
- [x] The collision floor is never skipped by fill, gap fill, relax or snap (`tests/fillGaps.test.ts`, `tests/relaxFill.test.ts`, `tests/mixedFill.test.ts`)

### Text input
- [x] Text with a chosen font becomes vector outlines and is filled with stones of the chosen size, in the browser, with no canvas (`tests/outlineTextTemplate.test.ts`; seen in the running app)
- [x] Letters with holes (O, B, D) keep the hole empty (even-odd fill; `outlineTextTemplate.test.ts`)
- [ ] Legible at 50 mm height for SS10: judged by eye on a real cut, so it stays with the owner's physical tests
- [ ] Downloaded SVG opens in Cricut Design Space at the right physical size: owner check

### SVG/logo input
- [x] An SVG file is uploaded, parsed, nested groups and `transform` attributes are resolved, and the shapes are filled (`tests/svgImport.test.ts` "groups and transforms")
- [x] What the import leaves out or changes is listed to the user (`tests/svgImport.test.ts` "what the importer says it left out"; unsafe files are refused with their own reason in `tests/assetUploadValidation.test.ts`)
- [x] Very small shapes give few stones without an error (`svgImport.test.ts`, `fillTemplate.test.ts`)
- [ ] Output SVG opens in Cricut Design Space: owner check (the export checklist itself is tested in `tests/exportDialog.test.ts` and the export QA tests)

---

## Phase 4 — Calibration

### Engine (Implemented)
- [x] `createCalibrationSheet(profile, options?)` returns a `RhinestoneTemplate` with `unit: 'mm'`
- [x] Sheet contains one row per supported stone size
- [x] Default variant mode produces 4 holes per size (−0.1, 0, +0.1, +0.2 mm)
- [x] Variant-off mode produces 1 hole per size
- [x] All stones carry `calibration: true`, `materialProfileId`, `testedHoleDiameterMm`, `variantLabel` in metadata
- [x] Generated IDs and positions are deterministic
- [x] Calibration sheet exports via `createBasicSvgExport()` without error
- [x] Exported SVG contains `<circle>`, `data-stone-size`, `data-hole-diameter-mm`
- [x] Exported SVG does not contain `<image>`

### UI (on the Setup page, `CalibrationSheetGenerator` and `CalibrationWorkflow`)
- [x] User can trigger calibration sheet download from the UI (Setup page)
- [x] User can enter measured results and save a calibration profile (saved in the workspace vault, not a `/calibration/` folder; `tests/calibrationOverrides.test.ts`, `tests/calibrationStatus.test.ts`)
- [x] Saved offsets are applied to engine output and a stale calibration is flagged (`calibrationOverrides.test.ts`, `calibrationFreshness.test.ts`)

### Physical Test (Required)
- [ ] Calibration sheet is cut on Magic Flock with a Cricut Maker
- [ ] Holes at all four diameter variants are tested with real stones
- [ ] Correct diameter variant identified; `kerfCompensationMm` updated
- [ ] All stone sizes seat correctly with no tearing after calibration

---

## Admin panel and template catalog (ADR 0057)

- [x] `/api/catalog/*` and `/api/admin/*` refuse a request without a valid Access token (tested)
- [x] Details are validated: id, studio, format, name, tags, own fields; a template cannot change studio (tested)
- [x] A file is stored in chunks, with name, type and size on the template, and is served back whole (tested)
- [x] Published templates only are listed unless `all=1`; a draft cannot be published without a file
- [x] `/admin`: list, search, studio filter, new / edit / delete, publish, file and picture upload, own fields
- [ ] Checked on the deployed private site behind Cloudflare Access
- [x] Papercraft: published OBJ/STL/GLB models of the catalog are listed under “From the catalog” and open like an imported file (nothing shows where there is no catalog)
- [x] Rhinestone and HTV read the published templates (ADR 0061): “From the catalog” in Rhinestone's My Designs panel (SVG as artwork, `.rhinestone.json` as a project) and in HTV's tool panel (SVG as a layer); nothing shows where there is no catalog or nothing published; a file the studio cannot open says so; each use is counted as `catalog_template_used` (checked in the running page on the local Worker)
- [x] Rhinestone: “Save as a catalog template” saves the design as a new `.rhinestone.json` template with a picture, never replacing another, and it opens again from “From the catalog” (checked in the running page on the local Worker: a 286-stone design saved, then opened over a 36-stone one)
- [x] HTV design file (ADR 0064): a design is saved as `.htv.json` (no history, no selection) and reads back with the same layers, garment and canvas; the same design gives the same text; a file with a wrong type, an out-of-range value, a repeated id, a hidden contour that is not there, too many layers or points, a newer version or another format is refused with the reason, and hostile extra properties do not come along (tested)
- [x] HTV: “Save design file” downloads it; “Save as a catalog template” keeps a `.htv.json` template with a picture, never replacing another; it is listed under “From the catalog” and opens again, and Import opens a design file; the admin panel accepts only a `.htv.json` JSON for HTV (tested; checked in the running page on the local Worker: a two-layer design was opened from a file, saved as a template with a picture, opened again over another design, and a damaged file and a file of another kind each gave their message)
- [ ] HTV design file opened and cut on the deployed site / a real machine
- [x] Statistics and tracking: see the next section
- [x] Site title and description: see “Site metadata (ADR 0062)” below
- [x] Hide and rename designs and fonts in the libraries: see “Curating the libraries (ADR 0063)” below

---

## Statistics and tracking (ADR 0060)

- [x] `/api/track/*` and the statistics routes of `/api/admin/*` refuse a request without a valid Access token (tested)
- [x] An event is checked before it is stored: name, path, label, at most 8 small props, a random session id; the studio is worked out by the Worker (tested)
- [x] No IP address and no user agent is stored; the login is a 16-character one-way hash (tested)
- [x] Settings (own events on/off, GA4 id, GTM id, Do Not Track, retention 7–730 days) are validated and used at once (tested)
- [x] Nothing is stored when own events are off; events older than the retention are deleted, at most once an hour (tested)
- [x] Statistics over 7/30/90/365 days come from the database's own counts; “Delete all events” empties the table (tested)
- [x] A browser with Do Not Track / Global Privacy Control is not counted anywhere (own database, GA4, GTM) when the owner respects it (tested)
- [x] GA4 and GTM scripts load only for a valid id, only on the private site, and only after the settings say so (tested)
- [x] `/admin` has the tabs Templates, Statistics and Tracking; checked in the running page on the local Worker
- [ ] Checked on the deployed private site behind Cloudflare Access
- [ ] Events seen in a real Google Analytics / Tag Manager account (needs the owner's ids)

---

## Site metadata (ADR 0062)

- [x] The title, the description and an optional title per studio (Rhinestone, HTV, Papercraft) are validated and stored: an empty title, a wrong type or a too long text is refused and nothing is written (tested)
- [x] Line breaks and runs of spaces are collapsed; a stored value that does not pass falls back to the defaults (tested)
- [x] `/api/site/meta` and `/api/admin/metadata` refuse a request without a valid Access token; only the admin path can write (tested)
- [x] The tab title is the studio's own title when it has one, otherwise the site title; an empty description removes the tag (tested)
- [x] `/admin` has the tab “Site text”; saving changes the open tab at once; a hard load of a studio page, and a move between pages, show the right title and description (checked in the running page on the local Worker)
- [ ] Checked on the deployed private site behind Cloudflare Access
- [ ] A social picture (Open Graph image): not done, see ADR 0062

---

## Curating the libraries (ADR 0063)

- [x] A change (hidden, name, category) is validated: only the given fields, tidied, at most 120/60 characters, 1–200 distinct ids of the allowed shape; a bad request writes nothing (tested)
- [x] `/api/library/*` and `/api/admin/library/*` refuse a request without a valid Access token (tested)
- [x] An item that is back to normal has no row; only the given fields of an existing row change (tested)
- [x] The design collection picker, the font catalog and the font page apply the overlay: hidden designs are left out, the owner's title and category are shown (applying is tested; checked in the running page on the local Worker: 2,653 designs, 2 hidden, the picker showed 2,651 and the new category)
- [x] A hidden font is left out of the pickers but a saved design that uses it still finds it (tested)
- [x] `/admin` has the tab “Libraries” with Designs and Fonts: search, category and status filters, 50 rows a page, bulk Hide / Show / Reset / Set category, inline edit (checked in the running page on the local Worker)
- [ ] Checked on the deployed private site behind Cloudflare Access
- [x] Upload of new designs (SVG) and fonts (TTF/OTF/WOFF): an upload is validated (id, name, category, size limits, format, a font's base64) and stored in chunks; a bad one writes nothing; the Worker never parses the file (tested)
- [x] A design is made in the browser with the engine's own import: an SVG with no stones, a broken one or an unsafe one is refused with a reason; a font that is not a font, a WOFF2 and a font over 1.5 MB are refused (tested)
- [x] A font is served as its real bytes with the right type and a long cache time, and a damaged one gives an error (tested)
- [x] The design picker, the font catalog, the font pickers and the font page list the uploaded items, also where no built library was published; an uploaded item can be hidden, renamed and deleted (the lists are tested; checked in the running page on the local Worker: an SVG became a 3-stone design that opened in the editor; a WOFF font came back byte for byte and gave the same text stones as the original font, not the default font's)

---

## Backup and dependencies (ADR 0066)

- [x] `npm audit` reports no vulnerabilities (Next 16.4.6 and the transitive fixes); type check, unit tests and the static build pass; the three studios open on the local Worker with no console errors
- [x] `npm run backup:d1` writes an export of the live database to the git-ignored `backups/` folder, refuses one with no tables, and keeps the newest 20 (run against the live database, read-only)
- [x] A backup file restores: long text chunks are split into statements D1 accepts, a restore over existing data replaces it, and every row and text comes back equal (tested; the restore was run twice into a local D1 and compared with the original)
- [ ] Restoring a file into the live database (not run on purpose; Cloudflare Time Travel is the tried route)

## Worker against a real D1 (ADR 0067)

- [x] The Worker runs on a real D1 (Miniflare) in the unit tests: sync, catalog, libraries, site text and statistics, with chunked texts returned whole and in order, replaced, deleted, pruned and cleared (14 tests); a deliberate fault in the chunk order fails them
- [x] Every route refuses a request without a valid Access token (tested)
- [ ] The Worker on Cloudflare's own D1 service (its size and time limits are not exercised by a test)

## End-to-end tests (ADR 0068)

- [x] `npm run test:e2e` drives the real build on the real Worker and a local D1 in a browser: every page opens without an error, a name exports as a Cricut-safe SVG, the drawing tool works with a real mouse (add points, choose several, take them away, undo), an HTV design file saves and opens again, the admin panel changes the site title and uploads, hides and deletes a library design, statistics count a visit, and the 3D Build view draws (15 tests)
- [x] CI runs them in a job of its own and keeps the report when one fails
- [ ] The 3D resize handles and turn rings, touch input, and Firefox/Safari are not in the automated run (checked by hand; `scripts/e2e-smoke.mjs` covers other browsers by hand)

## Smaller editor files (ADR 0069)

- [x] `EditorPropertiesPanel` (2,122 → 184 lines) and `EditorState` (1,555 → 753) are split without a change of behaviour; `EditorCanvas` (1,889 → 1,694) and `EditorShell` (2,288 → 2,079) lose their helpers, chrome and three parts of the picture; type check, lint, 2,855 unit tests and 15 end-to-end tests on a fresh build pass
- [x] The stone generation moved out of `EditorShell` (ADR 0070) after a test of the request race was written against the old code (`e2e/generation-race.spec.ts`; it fails when the stale-request guards are removed); `EditorShell` 2,079 → 1,821 lines
- [x] An outdated generation request no longer writes warnings into the font, alphabet or stencil tool state (ADR 0070; `tests/produceSourceTemplate.test.ts`, one case per tool)
- [ ] The pointer handlers of `EditorCanvas` and the project loading in `EditorShell` are still inside the components

## Garment zones and repeatable sheets (ADR 0072, steps 1 to 4 built)

- [x] Garments with parts and shapes in the engine (jeans: back/front pocket, side, front of the leg, waistband; joggers: pocket cascade, side, front of the leg), XS to XXL, approximate standard measures, own measures, mirroring, avoid areas (`tests/garmentZones.test.ts`; not in the studio yet)
- [x] A zone is filled in its own shape with grid, offset rows, diagonal, scatter and a one-off fade from any of four sides, away from edges and avoid areas, deterministic, cuttable (engine only)
- [x] A sheet (290 x 290 mm default) is made for grid, offset rows, diagonal and scatter, with the material round every hole kept inside it; a seam check, `repeatSheet` for the 3 x 3 preview and 12 ready sheets; measured gap across a join as a multiple of the pitch: grid 1.06, offset rows 1.5, diagonal 1.5, scatter 1.8 (engine only; `tests/repeatableSheet.test.ts`)
- [x] Sheets laid out over a zone in pressing order (row by row, back and forth, empty sheets skipped), stones counted only inside the zone and away from avoid areas, the join grid slid to move the seams, packs of 144 with a 10 % spare, a whole garment (pieces per zone) and a run of sizes (`tests/sheetLayout.test.ts`)
- [x] The garment view at `/garment` ("Cover a garment" in the menu): garment, size, part, own measures, the sheet (pattern, spacing, stone size, size), the zone drawn with the numbered sheets, counts per part, per garment and per run, and the seam check in words; checked in the running studio, Swedish texts added (`e2e/garment.spec.ts`)
- [ ] A 3 x 3 preview of the sheet repeated, apart from the zone view (the zone view already shows the joins as dashed lines)
- [x] Mirror left/right: a layout mirrored across the zone (same count, same order) and a sheet turned over (`mirrorSheet`), with a toggle in the garment view (`tests/sheetCuttingFile.test.ts`)
- [x] A cutting file per sheet: an SVG in mm, one circle per hole and a cut line round the sheet; marked uncalibrated without an approved calibration; downloaded from the garment view (`e2e/garment.spec.ts`)
- [x] The part drawn on the person's own photo (position, size, turn); the photo stays in the browser, never uploaded
- [ ] Registration MARKS in the margin: not built, see ADR 0072 step 4 (the margin has to stay material); the cut line is the reference instead
- [ ] A real pair of jeans pressed sheet by sheet looks seamless (needs the owner)

## Papercraft: packaging templates (ADR 0071)

- [x] Eight packaging templates (round box with a lid, tray, sliding box, bucket, box with a sloped lid, round box with a pointed lid, tube with two caps, cone) build from their defaults and extremes and unfold to parts that fit an A4 page (`tests/papercraftBuilder.test.ts`); each was opened in the running studio
- [x] The studio lists the packaging under its own heading; Swedish texts added
- [ ] A packaging template cut, folded and glued on real cardstock; the 4 mm lid and 3 mm sleeve room checked (needs the owner)
- [ ] Die-cut packaging patterns with tuck flaps and locking bottoms (pillow box, gable box, tuck-end box): not built, would be a separate generator

## Papercraft: own models (ADR 0058)

- [x] Parts (box, cylinder, cone, pyramid, frustum) are closed solids with outward faces; open ends leave out the lid (tested)
- [x] Every parametric template builds from its defaults and its extremes and unfolds to parts that fit an A4 page (tested)
- [x] The recipe is saved with the design and comes back; a damaged recipe or a design from before recipes still opens (tested)
- [x] “Build your own model” in the Model panel: templates, values, part editor (checked in the running studio)
- [x] Save the model as a template in the catalog (JSON design + picture); it opens again from “From the catalog” with its recipe, size and settings (checked on the local Worker)
- [x] Draw the pattern flat in 2D (`/papercraft/draw`, ADR 0059): outlines, fold lines, glue tabs, numbers; Cricut SVG, Silhouette DXF, PDF and JSON download (checked with synthetic pointer events in the running page)
- [x] Several pages per drawing (PDF with all pages, SVG/DXF per page) and smooth curves through points (tested; checked in the running page with synthetic events)
- [ ] A drawing cut on a real machine
- [x] Save a drawing in the catalog and open it from “Drawings from the catalog” (checked on the local Worker); the studio does not list drawings
- [x] Move the parts of a built model with the mouse in the Build view: select, drag on the ground, Shift-drag to lift (math tested; checked in the running studio with synthetic pointer events)
- [x] Bézier handles in the flat drawing tool (ADR 0065): handles bend a curve that is cut, drawn and exported along its Bézier pieces; a smooth item keeps its shape when it becomes a Bézier curve; turning, mirroring and scaling move the handles; a drawing with handles saves and opens equal; bad handles are dropped (tested; checked in the running page: drag, undo/redo, Alt-drag, double-click a point, Cricut SVG with no `<use>`; with synthetic pointer events)
- [x] Add and remove points on a line (ADR 0065): a point added to a Bézier curve leaves the curve unchanged (within the cutting resolution), a smooth curve becomes the Bézier curve it would be, a straight line gets the point on its piece, the closing piece of a closed shape works; nothing is added near an end, on a text or past the limit; a removed point takes its handles with it and a line keeps two points, a closed shape three (tested; checked in the running page with synthetic pointer events)
- [x] Add-a-point tool, choosing several points (Shift-click, Shift-drag a rectangle) and taking them away together (all or nothing, never under two points of a line or three of a closed shape), and turn rings in the 3D Build view (a turn is about the right axis, checked against the mesh; rounded to 5°) (ADR 0065; tested; checked in the running page, the ring with a real mouse drag)
- [x] Resize handles in the 3D Build view (ADR 0065): a face of the selected part is dragged and the part grows away from the opposite face, along its own axes, rounded to 1 mm and kept in range (tested; checked in the running studio with a real mouse drag of a handle)
- [ ] A real model built from one of the templates has been folded and glued

---

## General Non-Regression Rules

These must hold across all phases:

1. The engine never imports from `/app/`.
2. No `<canvas>` element is used in the export pipeline.
3. All SVG output has `width` and `height` in `mm`.
4. Collision detection is never disabled.
5. All engine functions have corresponding unit tests.
6. A new stone size can be added by adding one profile entry — no algorithm changes needed.

## Artwork: an even solid fill (ADR 0073)

- [x] Solid artwork is one clean outline row and an evenly spread honeycomb inside, also round holes; the spread of closest-neighbour distances is smaller and more stones sit in a honeycomb than with the old onion rows (`tests/relaxFill.test.ts`, on the owner's lips artwork)
- [x] Nothing closer than the material allows, deterministic, cuttable on a heart, a badge and rings
- [ ] The owner looks at a few of their own artworks (script lettering, thin parts) and says whether the fill is right

## Ops and press planning (ADR 0074)

- [x] Every admin change is written to an audit log by the Worker, with who, what and when, and never the body; the log cannot be switched off or edited through the API (tests/workerAudit.test.ts)
- [x] The audit log can be read in the admin panel under "Change log"
- [x] A person can store at most 300 events a minute; more are refused with 429 (tests/workerTrack.test.ts)
- [x] A sync time more than 5 minutes ahead of the server is rejected with a clock error and no write (tests/workerSync.test.ts)
- [x] Every page has an error page, and the root has a last-resort one and a not-found page (tests/errorBoundaries.test.ts)
- [x] "Find the fewest presses" moves the joins to where the part takes the fewest presses, and is never worse than from the corner (tests/sheetPlacement.test.ts)
- [x] Every second sheet can be turned half a turn, with the joins checked (tests/sheetPlacement.test.ts)
- [x] A 3 x 3 preview of the sheet shows the joins (e2e/garment.spec.ts)

## Artwork: a honeycomb pull (ADR 0073, third round)

- [x] On a heart-shaped band of SS6 and SS10 stones fewer than 30 % of the stones are badly ordered (measured 12 % and 22 %; 35 % and 51 % before), and every stone can be cut (tests/relaxFill.test.ts)
- [x] On a solid shape the fill is at least 25 % less badly ordered than the lattice it started from (tests/relaxFill.test.ts)
- [ ] Looked at by the owner on their own artwork

## Auto size and studio fixes (ADR 0075)

- [x] An uploaded SVG or picture is sized by the tool so its detail is wider than the stone: robust artwork keeps 100 mm, a script wordmark grows, a stone that cannot fit gives way to a smaller one, and the panel says why (tests/autoSize.test.ts, verified in the browser)
- [x] With Lock ratio on, changing the width changes the height and the other way round (tests/linkedSize.test.ts, verified in the browser)
- [x] The export dialog shows the file name box at full width and a preview in which the stones can be seen (tests/exportPreview.test.ts)
- [x] A Swedish reader's studio hydrates without error; the status bar and the selection texts are Swedish
- [x] Several stone sizes in one design: see ADR 0076

## Two stone sizes in one solid fill (ADR 0076)

- [x] Solid look has "Smaller stones along the edge": the smaller stone along the outline and in thin parts, the chosen stone in clusters inside (tests/mixedFill.test.ts, e2e/rhinestone.spec.ts)
- [x] No two stones closer than the material allows for their two sizes, and the export has no cutting problem (tests/mixedFill.test.ts)
- [x] The exported SVG has both sizes with the hole of each; the setting is saved in the project file
- [x] The test patch takes the size with most stones (tests/testPatch.test.ts)
- [ ] Looked at by the owner on their own artwork

## The tool picks the setup on upload (ADR 0077)

- [x] Wide artwork gets two stone sizes on upload, strokes get an ordinary fill, near-all-thin artwork with no smaller stone gets its outline; the choice is marked Recommended and is one click to change (tests/recommend.test.ts, tests/artworkSetups.test.ts, e2e/rhinestone.spec.ts)
- [ ] Looked at by the owner on five of their own logos

## Two stone sizes for filled text (plan 1.3)

- [x] Filled letters of a real font can have smaller stones along the edge and in thin strokes; each stone has the hole of its size, none closer than the material allows; saved and restored with the project (tests/textTwoSizes.test.ts, e2e/rhinestone.spec.ts)
- [ ] Rhinestone-font text, stencils and grid: not applicable (stones come from the font or the grid, not a shape fill)

## Preview of the finished pressing (plan 1.1)

- [x] A Preview button shows the design as stones on a flock colour with shadows and sparks, without the grid; six flock colours; a stone with no colour is a clear crystal; the exported file is byte-for-byte the same with it on or off (tests/previewLayers.test.ts, e2e/rhinestone.spec.ts)
- [x] Shiny stones are drawn also when the grid is off (their gradients were defined only with the grid on)
- [ ] Garment mockup behind the design: not built

## Defaults are cuttable (plan 1.5)

- [x] For three fixtures, six stone sizes and three densities, the size, stone and setup the tool chooses itself give a layout with no stone too close to another (tests/defaultsAreCuttable.test.ts)

## Export-time fixes (plan 2.2)

- [x] Artwork with thin parts gets a fix that makes it wider or turns to a smaller stone; a design with very many stones can use a larger stone; a design with two stone sizes is told to test each (tests/quickFixItems.test.ts, e2e/rhinestone.spec.ts)
- [ ] Stones very near the edge: not built

## Calibration reminders (plan 2.1, partly)

- [x] An approved calibration older than 4 months is called "aging", older than 6 "stale", and one marked "blade or material changed" is in doubt until approved again; shown on the Setup page, on each profile and in the export dialog, and it never blocks export (tests/calibrationFreshness.test.ts, verified in the browser)
- [ ] A photo-friendly picker for the hole that seats each stone size: not built

## Job quote (plan 2.3)

- [x] A quote from stones, flock and time with the owner's own prices; no price is invented (a part without a price has no cost and the quote is marked incomplete); stones are bought for the whole job, not per piece (tests/jobQuote.test.ts, tests/jobQuoteSettings.test.ts, e2e/rhinestone.spec.ts)
- [ ] Presses per garment and a printable quote: not built


## Placement comparison A and B (ADR 0090)

- [x] Run all 12 reference jobs through editor spacing and verify the frozen Solid point hashes.
- [x] T01–T03 match corresponding counts and translated points within 0.02 mm. T04 retains both axes.
- [x] Seam included. Circular step CV at most 1%, oval at most 8%, maximum step at most 1.25 pitches, row coverage at least 98%. No locked row moves in the final pass.
- [x] Verify mixed hole gaps against all pairs. Test missing seam stone, blocked opening, surviving mix, absent large size, deliberate fallback and mandatory mix.
- [x] Verify classes, groups, compound paths, polygons, transformed ellipses, colour conflicts and unsafe SVG. Record external audit in ADR 0090.
- [ ] Review the remaining 27 near-centre cases with the owner before changing any deduplication threshold.
- [ ] Review the ring pairs and oval visually and perform physical calibration before promoting the pilot.

## Complex SVG comparison (ADR 0091)

- [x] Reproduce the 12 A/B jobs unchanged. Check every frozen Solid hash for 15 C comparisons.
- [x] T05 keeps a continuous primary run and both tips. T06 has three ends and one shared node.
- [x] The two Smooch counters stay open and are solved independently. T09 mirrors the unobstructed pair within 0.02 mm and honours the asymmetric cutout.
- [x] T10 keeps two head rows and two filled eyes. T11 keeps three free cores and both drop tips connected to the face.
- [x] T12 retains the two dots and one crossing source route. T13 tests four drawn A styles, diacritics, descenders and digits.
- [x] No final spacing adjustments or new export issue codes on the comparison jobs. Minimum edge gap at least 0.508 mm.
- [ ] Review skipped positions on crossings and lettering before enabling automatic use. In particular T12 has lower area coverage than Solid.
- [ ] Physical sample and calibration before production.

## Size comparison (ADR 0092)

- [x] Compare SS6/SS10, SS6/SS16 and SS10/SS16 for 14 inputs. Inspect visible stones, holes and source masks on both backgrounds.
- [x] T07 and T08 have actual mixed SS6/SS10 options and distinct policies for optional and mandatory sizes. Report local counts, repairs, rejection reasons and final geometry.
- [x] Keep T01 at 33 SS10 per circle. A mandatory pair on the tiny single accent has no answer. Reject conflicting locks and changed allowed sizes (T15).
- [x] T14 is stable under visible layer enumeration reversal. Preserve a whole component through replanning and check recolouring, JSON replay and digital mat reassembly.
- [x] Check ÅÄÖ with five marks. Keep the island and opening on noisy transparent 1200, 1201 and 2400 px raster inputs. Warn before trusting fine features.
- [ ] Review the visible weights of aligned letters, sparse size mixes, raster sensitivity, line gaps and all critical features against independent annotations.
- [ ] Check the actual material after export, cutting, brushing, lifting and alignment. Keep the editor default until review.

## Auto trial session (ADR 0093)

- [x] Opt in from uploaded artwork. Keep current manual tools unchanged. Check SVG and raster, rapid changes, late messages, repeat requests and explicit cancellation.
- [x] Offer single-size, optional and required pairs. Allow comparing an unchanged D candidate with local edits. Show both physical bounds, selected location and worst sampled gap.
- [x] Keep untouched components, colour and position locks. Reject invalid local replacements. Exercise keyboard selection and undo.
- [x] Open a frozen v1 list as a copy. Round-trip v2 positions, sizes, colours and locks. Keep generator-only legacy sessions in the existing editor.
- [x] Check T14 with separate colours, sizes and mats. Reject missing, repeated, misplaced and undersized holes, wrong scale, added transforms, unsupported geometry and changed offsets.
- [x] Run all 30 SVG and size pair jobs and compare the D report without updating the baseline.
- [ ] Measure full worker latency and browser memory with 5,000 and 25,000 stones on the target machine. Verify more than three local row positions and arbitrary opening shapes before extending scope.
- [ ] Physical profile sign-off and calibration are required for production.

## Stage F evaluation (ADR 0094)

- [x] Freeze 60 inputs before scoring. Report empty responses, errors, regressions and successes for both engines. Verify repeatability and check 12 negative cases.
- [x] Prepare balanced anonymous A/B orders for three reviewers, paired timing records, reviewer file exchange, three physical cards and preselected jobs.
- [x] Rehearse disabling and restoring the opt-in editor action and reopen the saved F206 stone list without regeneration.
- [ ] Meet the first-proposal gate of 51/60 and 7/10 in each group. Auto reached 43 digital passes. Three independent reviews remain outstanding.
- [ ] Measure active time and edits on real paired work. Require at least 50% lower median active time, median zero edits and at least as many completions. Record waiting separately.
- [ ] Qualify browser p95 on a named 16 GB device, 30 trials per case. At 5k stones target 2 s preview, 10 s result and 0.5 s local update. Target 45 s at 25k.
- [ ] Qualify three physical cards and two preselected jobs per group. Only 7/12 have Auto trial files. Keep the profile in trial status.

## Guided Auto development checks (ADR 0095)

- [x] Reproduce the 60 historical Solid and F results without overwriting the F review.
- [x] Preserve glyph counters and stroke topology. Check junction splitting, row irregularity, free fill, geometry locks and all 12 negative cases.
- [x] Verify G exports for all 60 development jobs, retain both regressions against Solid and report missing historical results separately.
- [x] Exercise the read-only F comparison and an unavailable F proposal in the editor. Verify three-way zoom and 12 separate local reference comparisons.
- [ ] Qualify on unseen inputs with independent scoring, paired operator timings, the browser performance gate and physical cards. Keep G opt-in.

## Auto H development checks (ADR 0096)

- [x] Test one and two curved rows, sub-pitch simplification, spacing, protected openings, locked positions, accents, interior support and isolated stones.
- [x] Exercise the read-only G view and return to Solid while keeping H editable. Check the three-way report, linked zoom, overlay and separate reference study.
- [x] Verify the 60 Auto H trial exports, all 12 rejection controls and the 12 preselected trial jobs. Preserve the earlier blind review.
- [ ] Qualify on unseen designs with independent visual scoring, operator time, browser benchmarks and physical trials before default rollout.

## Auto I development checks (ADR 0097)

- [x] Freeze 20 SVGs with a 10/10 split before tuning. Check every source and retain all failures.
- [x] Verify deterministic balancing, lock protection, bounded displacement, unchanged identities and sizes, exact proofs and all twelve rejection controls.
- [x] Check the editor H comparison and return to Solid. Verify linked zoom, H overlay, in-place switching and separate result tables.
- [ ] Resolve the two multi-colour failures I503 and I504. Keep the affected trial job blocked.
- [ ] Run new independent visual reviews, physical trials and browser performance qualification before any default change.

## Auto J development checks (ADR 0098)

- [x] Verify shared intersections, reflected pairs and mask repeats, lock preservation, colour retention, spacing and all twelve rejection controls.
- [x] Recover both I503 and I504 without removing a colour. Verify all 28 synthetic trial exports and eight local reconstructed studies. Keep nine preselected trial jobs.
- [x] Exercise Solid and read-only I in the editor, including an unavailable I result. Verify linked review positions, overlay, mobile width and result tables.
- [ ] Assess omitted accents visually. Qualify repeated sectors, physical registration, cutting and browser performance before rollout.

## Auto K development checks (ADR 0099)

- [x] Verify step smoothing and bounded movement, counter and corner protection, ordered fill alternatives, locks, required size mixes and retained accents.
- [x] Check style persistence, read-only J, Solid and all three style switches in the editor. Verify linked zoom, in-place switching, overlay, three-style comparison and mobile width in the report.
- [x] Verify 34 synthetic inputs and eight separate reconstructions, 12 blocked controls per style and 11 preselected physical trial packages per style.
- [ ] Assess long curves, dense-to-open transitions, silhouette fidelity and visual preference on independent examples. Complete physical trials and browser performance checks before rollout.

## Auto L development checks (ADR 0100)

- [x] Verify deterministic mask-only detection, paired openings, tip recovery, locks, accent retention, required mixes and the 36 style-specific rejection checks.
- [x] Preserve the archived K and Solid inputs and results. Keep 32 annotated test points outside the worker. Compare 40 synthetic inputs and eight separate local reconstructions. Report the Solid export stop.
- [x] Switch between Solid and K in the editor. Verify linked landmark focus and matching K across all three styles, mobile report width, overlay and test point readouts.
- [ ] Review the remaining rhythm losses, unfamiliar motifs and physical samples before considering any production change.

## Auto M development checks (ADR 0101)

- [x] Verify combined paint analysis, open slots and enclosed voids without vector paths. Exercise shared fill alignment, colour retention, visibility of L tips, locks, size constraints and 36 negative controls.
- [x] Check L style parity across switches, return to Solid, linked focus, proof round trip and the role overlay. Verify mobile width and the linked test-point view in the comparison.
- [x] Compare 46 synthetic inputs and eight private studies. Verify archived L and Solid geometry, retain the L106 Solid stop and include 15 M trial jobs.
- [ ] Review role choices on new inputs, long narrow channels, physical samples and worker performance before rollout.

## Auto N development checks (ADR 0102)

- [x] Verify spacing statistics, asymmetric mass, connected support rows, continuing rows, distinct proposals, lock preservation, colour and size constraints. Run 36 negative controls.
- [x] Keep M and Solid geometry and export status unchanged on the 46 frozen inputs and eight private studies. Verify all 54 selected N exports, including the 15 trial jobs. Preserve the L106 Solid stop.
- [x] Inspect alternative selection, all three styles, comparison with M and Solid, shared zoom, role and omission overlays, navigation and 390 px width. Check the L103 counts against the editor at 96 mm.
- [ ] Review K104 shape loss and judge alternative drawings on unseen inputs. Measure timing without concurrent test processes and verify physical cuts before rollout.

## Auto O development checks (ADR 0103)

- [x] Check independent parallel counts, fork continuity, whole-layout measures, an opening without source paths, locks, explicit sizes, deterministic geometry, spacing, proof round trips and 36 negative controls.
- [x] Verify the original N and Solid geometry and export status against archives. Include six additional curve jobs and eight separate local studies. Check 60 O exports and preserve the L106 Solid stop.
- [x] Verify N comparison in all styles, return to Solid, linked focus, alternative inspection, measured points, overlays, navigation and 390 px width. Match spiral counts to the editor at 170 mm.
- [ ] Review the knot rhythm loss and the unchanged library studies on fresh inputs. Measure timing separately and test actual cutting and transfer before changing the default.

## Default Artwork placement (ADR 0104)

- [x] Verify Auto O geometry at the editor boundary on 60 archived inputs and check the regular spiral SVG against all 693 original centres.
- [x] Check SVG and raster import, colour overrides, missing legacy settings, explicit Classic, serialization, invalid settings and rejected placements.
- [x] Verify new Artwork export in Chromium and switching to Classic, including two-size export and pattern changes.
- [ ] Evaluate unseen designs by eye and confirm the material with a physical test cut and transfer.

## Auto stock and Artwork shapes (ADR 0105)

- [x] Make all six single sizes and all 15 distinct pairs available in the main panel. Preserve free choice, Classic compatibility and saved stock. Reject invalid policies.
- [x] Check single-size SVG uploads, mandatory pairs and impossible layouts. Verify that every guided shape has validated coordinates and a circle for each stone in the exported SVG.
- [x] Check all 46 motifs at 100 mm in balanced placement across six singles and 15 mandatory pairs. Verify selected sizes and unchanged centres after spacing for all 966 cases.
- [x] Verify a Zodiac shape in Chromium with both sizes, switch to SS12, change motifs and inspect the downloaded SVG.
- [ ] Check the shapes on cut material, especially close crossings and the largest stone sizes.

## Curve rows for uploads (ADR 0106)

- [x] New artwork uploads start with curve rows. Keep area placement selectable and preserve prior project behaviour when the setting is absent.
- [x] Reimport all 46 two-weight SVGs with changed IDs and colours. Compare centres and sizes to the authored plans for one size and a required mix.
- [x] Check ignored and recoloured layers, holes, a thin raster ring and a tapering raster line. Check saved settings, invalid input and comparison geometry.
- [x] Exercise all 46 drawings at 100 mm as modified SVG and 320 × 320 RGBA with SS10, required SS6 + SS10 and free choice. Validate 276 results through spacing and SVG circle counts.
- [x] Switch from curves to area placement and back in Chromium. Check the regular SVG download against the preview.
- [ ] Review unseen photographs, logos and line art and test the material with a physical cut and transfer.

## Phase P – comparison of filled and outlined hearts

- [x] Keep the original 100 mm SS6 area results of 458, 583 and 701 stones in elegant, balanced and coverage. Switch placements in Chromium and restore the old result.
- [x] Reduce the largest sampled distance to a centre in the two 12 mm SS6 lobe probes by at least 15% in elegant and coverage. Verify spacing after final resolution.
- [x] At 100 mm verify all six single sizes in three styles for deterministic placement, shared outer rows, exact reflection, hole clearance and target width within 0.005 mm.
- [x] Check comparison and project settings at 101.6 mm with SS10. Reject an unrelated source, a too-small three-row design and mandatory mixed stock.
- [x] Compare 30 resolved layouts against exported SVG circles at 100 mm SS6 and 101.6 mm SS10. Check the original and adaptive modes on the circle, star and diamond with SS6 coverage.
- [ ] Review the new silhouette and the two fill strategies visually with the user. Test a calibrated cut and transfer before changing defaults.

## Phase Q – uploaded silhouettes

- [x] Measure rotated rectangular masks, circular arcs, asymmetric notches and pointed silhouettes without file names or gallery identity.
- [x] Check mirrored partners on the five-point star. Check an uploaded heart for two arcs, one tip, one notch and sampled coverage after core adjustment.
- [x] Check stock, spacing, openings, raster recolouring, transparent border recovery, project reload and agreement between comparison and editor output.
- [x] In Chromium upload the SVG heart, change to one size, switch from P to Q and restore P. Keep curve rows as the initial setting.
- [x] Compare four modes on ten SS10 and six SS6 SVG cases, four required SS6 + SS10 cases and four raster SS10 cases at 100 mm. Compare 96 SVG exports against resolved centres and hole sizes. Independently validate minimum clearance.
- [ ] Review unseen customer designs, fragile interior transitions and open spaces. Verify calibrated cutting and transfer before changing defaults.

## Phase R – local rows in uploaded artwork

- [x] Find five regions in an anonymous butterfly and its rotated version, four in a crown and three in a cat with three enclosed openings. Leave a plain rectangle to Q.
- [x] Check mirrored partners, tip proximity, clearance around the cat openings, local seam coverage and hole spacing on the three SS10 cases. Preserve both sizes and clearance for the required mix.
- [x] Keep the default upload setting. Switch Q to R and back in Chromium. Check agreement between editor and comparison results, persistence of the row mode and exact Q fallback.
- [x] Compare ten drawings across SVG SS10, SVG SS6, SVG SS6 + SS10 and transparent PNG SS10 with balanced placement at 100 mm. Compare four modes per case. Check all 160 exported circle sets against resolved centres, hole diameters and the 0.508 mm clearance requirement.
- [ ] Review unseen uploads and judge the transitions without the analysis overlay. Test physical cutting and transfer before changing the default.

## Phase S – continuous rows

- [x] Measure chains through consecutive triples. Test uneven spacing, a sharp turn, a disconnected row, a gentle curve, reversal and mixed diameters.
- [x] Check improved row participation on the SS10 butterfly, cat and crown. Keep locked rim positions, symmetry, stock counts and spacing. Test partial symmetry on the SS6 star and exact fallback on a rectangle.
- [x] Verify project reload, editor and comparison equivalence, and switching Q to R to S and back in Chromium. Preserve the default upload mode.
- [x] Compare four modes across the 40 phase R cases at 100 mm in balanced placement. Check exported circles and minimum clearance for 160 SVGs. Check unchanged per-size counts and non-decreasing mirror matches between R and S.
- [ ] Review unseen work at actual size, especially acute turns and narrow transitions. Calibrate and test cut before changing the default.

## Phase T – adaptive curve rows

- [x] Recognise sustained bends over six stones, reject breaks and abrupt reversals, and verify independence from traversal direction.
- [x] Exercise contour spacing on a drop and a two-row small-stone border on a mixed leaf. Check stock and minimum clearance. Require exact S fallback on a regular rectangle.
- [x] Check editor and comparison agreement and project reload for the 101.6 mm filled gallery heart. Switch Q, R, S, T and back for uploaded artwork in Chromium without changing the default mode.
- [x] Compare the same 40 balanced placements at 100 mm as phase S. Add six gallery heart cases including 3, 4, 5 and 6 inch widths. Check all 184 SVG circle sets against resolved coordinates, selected diameters and the 0.508 mm minimum gap for the test profile.
- [ ] Review unseen uploads and the six rhythm regressions. Calibrate, cut and transfer before any change of default.

## Phase U – visual density

- [x] Measure visible air with mixed diameters. Change the target independently of the hole profile. Test descending stone counts for the same 101.6 mm gallery heart at 1.4, 2.4 and 3.0 mm.
- [x] Confirm single-size and mixed stock, clearance, exact T fallback on a small fill, project persistence, invalid input rejection and agreement between comparison and editor.
- [x] Switch T to U, adjust the screen ruler and the visual gap, then switch back in Chromium. Screen calibration leaves the stone count unchanged.
- [x] Compare 40 balanced uploads at 100 mm and six gallery cases. Check 202 SVG circle sets against resolved coordinates, selected stock and the 0.508 mm minimum edge gap. Review visible diameters and print scale in the comparison.
- [ ] Check the 50 mm line on a physical screen and paper, calibrate the material, cut and transfer. Review pointed designs, especially the crown and star, before considering a default change.

## Phase V – fitted rows

- [x] Fit equal steps within legal spans and centre a single stone on a short span. Check reduced spacing error on the crown while retaining all three upper tips, both stock options and hole clearance.
- [x] Preserve the requested gap across project reload. Check comparison and editor agreement, fallback on a small fill and switching U to V and back in Chromium.
- [x] Hold out 50 distinct symbol paths with fixed sizes, formats and scoring. Include unavailable results in the denominator. Compare area, U and V in 46 separate development cases. Check 260 valid SVG circle sets for coordinates, diameters and clearance.
- [ ] Investigate missing outputs on multi-path artwork. Repeat with new customer illustrations, external blind reviewers, calibrated cutting and transfer before changing the default.

## Phase W – complex uploads

- [x] Preserve the stock choice on a detached narrow stroke, treat a branching line as a possible two-size drawing, protect openings, keep locked components unchanged and retain minimum hole clearance.
- [x] Recover a tightly cropped transparent silhouette after an empty extraction. Leave opaque backgrounds and inverted artwork alone.
- [x] Save the W mode and gap, reproduce editor coordinates in comparison, and switch between V and W without changing the default.
- [x] Repeat the 50 V cases, then test 20 additional multi-contour symbols at their original settings. Count failed exports. Check positions, diameters and clearance on all valid SVGs.
- [ ] Obtain human preference and test cuts before considering a default change.

## Phase X – line emphasis

- [x] Use sustained width contrast to follow the heavier arm through a crossing. Keep the four endpoints and the requested stock. Check the density difference on a single-size cross.
- [x] In an explicit two-size cross, place the large stock on the heavier line. Preserve equal-width geometry, fills and locked locations.
- [x] Persist the X recipe, match editor and comparison geometry and verify switching W → X → W in the browser.
- [x] Compare 70 previous cases, 12 new raster line drawings and 8 additional inventory settings. Read back all 237 successful SVG exports. Report unavailable cases.
- [ ] Obtain human preference on actual uploaded illustrations and physical test cuts before considering a default change.

## Phase Y – distinctive details

- [x] Distinguish an enclosed divider from an open crossing. Increase local density along the wing of a uniform-width Lucide Bird while checking overall stone count and clearance.
- [x] Refine small paired strokes together. Respect locked placements and requested inventory.
- [x] Extract dark contours from eligible single-colour raster uploads in Y. Share preparation between editor and comparison. Save the option and gap and check switching from X to Y and back in the browser.
- [x] Compare area, X and Y across 34 existing illustrations and 26 uniform-width icons, including 12 additional cases after tuning. Repeat six with both sizes. Validate all 178 successful SVG exports. Report misses separately.
- [ ] Verify contour continuity and detail recognition with human reviewers and test cuts before considering a default change.

## Plan v2 — test branch

- [x] Check measured SS10 and unrelated SS20 against the editor export. A different material, pending recheck or unknown diameter cannot authorize a production export.
- [x] Confirm 126 stones after addition and reload. Verify undo across layers and individual stones. Preserve ID, colour and hole metadata.
- [x] Verify mixed stock, imported dimensions, split sheet reassembly, SVG colours and PDF legend pagination.
- [x] Confirm continuous strokes across vector segmentation, drawing order and equivalent shapes. Check whole-gallery readback and protected ring openings.
- [x] Keep all 27 dots at 351 mm with approved ring adjustment. Refuse an undersized pattern without silently losing dots.
- [ ] Conduct the independent preference test, novice tasks, Safari on a real device and material test cuts.
- [ ] Confirm missing private assets and usage rights, production access, backups and recovery with a responsible operator. Decide rollout separately.

## Hybrid trial

- [x] Preserve the 81 outer centres of the 124 mm raster cat and use three SS10 stones for the triangular mark and four for the two paired marks. Verify both-size output separately.
- [x] Reject invalid swaps across seams, asymmetrical pairs, inappropriate inventory, foreign layers and changes to a locked baseline. Verify repeatability and an alternative outer row.
- [x] Round-trip the recipe, retain component ownership for openings, compare editor and comparison geometry and count circles in the exported SVG.
- [x] Verify switching between lines and hybrid on an upload in Chrome.
- [ ] Assess human preference for the composed result on independent illustrations and verify physical cuts before considering a default change.

## Rhinestone Studio 2.0 · local test release

- [x] Open the new route independently. Keep the previous editor available. Start with a demo, blank project, garment or project file.
- [x] Save a local revision, reopen it, detect a competing tab, recover with a copy and transfer through a workspace backup. Reject damaged imports without replacing the active project.
- [x] Use the same project in the design, garment and stone views. Move layers with snapping, handle grouped and locked layers, edit individual stones and retain edits through undo and regeneration.
- [x] Filter the private library by origin, stock and fit. Load a portable copy. Build the runtime without tracking private designs, alphabets or garment photographs.
- [x] Compare six actions in Designhjälp. Cancel, apply, undo, restore the original after reopening and interpret an uploaded design with the shared worker.
- [x] Check overlaps, calibrated and fixed diameters, PROV labelling and single and multi-sheet readback. Reassemble 30,000 exported holes and reject an altered or incomplete result.
- [x] Verify the local static build and the narrow-screen example in Chrome. Check types, lint and automated suites.
- [ ] Physical test cut, transfer alignment and approval on the user's actual equipment. The user will perform this separately.
- [ ] Evaluate the test build before deciding on a production rollout. No remote deployment is part of this test release.

## Studio 2.0 · pre-release audit (ADR 0140)

- [x] S06, S09, S20. Keep stone preview read-only, warn about unfinished input and omit garment photos from automatic sync while retaining the local original and file backup. Reject new sync writes with garment photos from older clients.
- [x] S01–S05, S13–S15, S19, S25. Test unresolved edits, visibility, portable text, repeat boundaries, V1 positions, calibrated placement, materials, word selection and the bundled public alphabet. Compare the re-read SVG with the expected holes.
- [x] S07–S08, S16, S18, S23, S29–S30. Check concurrent saves, legacy readers, retries, duplicate IDs, clipboard images, revision downloads and recovery from failed storage.
- [x] S17. Retain the measured diameter and require a new local approval for both the active profile and custom values after a machine change, file import or remote restore.
- [x] S10, S24, S26–S27. Validate staged assets, library edits and deferred start. Reject a public package with private file paths or an incorrect base path.
- [x] S11–S12, S21–S22, S28. Exercise simulated pinch and cancellation, landscape, dimensions, blank work, keyboard focus and garment selection.
- [ ] Verify hardware gestures, pen, palm rejection, VoiceOver and a material transfer across adjacent sheets.
- [ ] Verify target access, actual CI and protected branch settings, and a production-like restore before live rollout.

## Local design tools · release checks (ADR 0145)

- [x] 01–05. Retain the active picture's width, SS size and count limit. Preserve a non-square foreground through project and SVG readback. Block invalid inputs, empty masks and silent budget overruns.
- [x] 06–10. Exercise Swedish counts, additions and removals, percentages and model errors. Check edited stones on copy and undo. Preview physical profile changes and clashes.
- [x] 11–14. Compare measured zones and hole edges in Foto and 3D. Keep size and both faces, and constrain sleeve projection to the requested panel.
- [x] 15–18. Exercise the remote fallback, private opt-ins, file transfer, duplicate detection, package checks and style application. Run locally without paid inference.
- [x] 19–21. Check camera displacement, all hoodie normal maps, and transparent edges and neckline after a file round trip.
- [x] 22. Check narrow-screen keyboard selection, accessible names, live status and camera controls.
- [ ] Test variant selection, camera controls and warning announcements with macOS VoiceOver on the target device.
- [ ] Confirm real garment measurements and perform the physical cut and transfer with the intended materials.

## Multi-studio review and production workflow · ADRs 0150–0156

- [x] F01–05. Switch, reload and reopen independent saved and unsaved models. Keep both versions after stale tab saves or vault replacement. Continue editing a conflict copy and verify the other version is unchanged.
- [x] F06–08. Round-trip an HTV file with a long name. Reject an invalid backup item independently. Stop clipped paper output before generating files.
- [x] F09–12. Check budgeted holes against garment margins on both faces. Verify stable preview, calibration through undo and redo, and colour retention during redistribution.
- [x] F13–16. Read back the HTV PDF and SVG. Enforce locks and hidden paths, reopen a garment plan after backup, and match production warnings to the active studio.
- [x] F17–21. Retain the requested subject, spelling, measurements and stone size. Check missing project links, selected font contrast, navigation and Swedish and English instructions.
- [x] Save and reopen a combined assembly. Verify the separate sheets, mirroring, 180 mm vinyl span and 8 mm gap against the placement drawing. Refuse stale sources.
- [x] Carry a complete idea into editable layers. Find matching recipes and files from the motif search. Compare both conversions of the same image. Apply, undo or save a garment variant.
- [x] Run the installed local app with the private library, both local models and isolated browser storage. Check the exact version serving the workspace.
- [ ] Measure on the actual garment and perform a physical test cut and transfer before accepting the production settings.

## Studio 3 · manuell design och plagg (0186–0190, 0193)

- Med Crystal dold och lokala modelltjänster avstängda går det att rita och redigera stenar, bygga mönster, gruppera motiv, spara, öppna och hämta en geometriskt kontrollerad provmall.
- En lokal inspirationsbild kan jämföras med alternativa tekniker. Ingen extern tavla läses vid start och en webblänk är märkt separat från lokala bilder.
- En 360-graders rotation ska visa respektive sidas egna motiv. Kontrollera att en ändring av kamera, rörelse, ljus och PNG-hämtning lämnar skärgeometri och ångrahistorik oförändrade.
- Alla plagg har en lokal materialbild eller motsvarande reservbild per sida. Egna foton återges med kalibrerad kontur. Rotationsvyn ska upplysa om beräknad form och eventuella saknade stenar.
- Justering ska respektera låsta och dolda lager, spegelkopior och ursprungliga mått. Valfri packning får aldrig minska håldiametern eller ta bort behovet av provskärning.

### Studio 3 · Gemensam lokal version och återställning (ADR 0194–0197)

- Dock öppnar startsidan på 3031 och verifierar arkivstöd och bygg-id. Även 3033 ska nå samma bygge vid ledig port. Webbläsarprofiler och lokala projekt hålls isär. Exportera och läs in valda delar utan att ändra källan.
- Läs båda sidorna av en äldre mall som ny kopia. Kontrollera att stenlägen, dimensioner och lager bevaras även vid 90 graders rotation. Avbryt byte om föregående projekt inte kan sparas.
- Kontrollera en automatisk kopia, en dagskopia och återställning som ny version. En lyckad skrivning av ett annat projekt får inte släcka en varning om en saknad kopia.
- Hitta en söm utan Crystal. Maskera en blandning av stenstorlekar och kontrollera koordinater, färger och håldiametrar. Granska en 360-graders rotation och växla ljus och tyg utan att ändra skärmallen.
- Jämför tre porträttförslag. Kontrollera bildens linjer och öppningar vid olika bredder. Kontrollera att riskmarkeringar följer beskärningen och att användaren kan ange egna fokusområden.
- Importera en lokal bild med Pinterest-källa, identifiera ringar och jämför tekniker. En föråldrad flik får varken radera en ändrad bild eller skapa en dubblett av samma pin.
- Be Crystal om ett nytt motiv på plagget och prova sedan en lokal blommandala utan modell. Pröva att återta en oförändrad skiss. En saknad placering på någon av de begärda sidorna ska förklaras före modellkörning.

### Studio 3 · Tygfall, egna plagg och extrakopior (ADR 0198–0203)

- Vrid ett plagg med stenar och byt tyg, ljus och tygfall. Kontrollera att stenarna följer vecken och att Fram + bak visar två olika sidor. Ett saknat tygprov ska lämna PNG tillgänglig.
- Prova eget märke, storlek och egna mått. Återanvänd och flytta en sparad plaggprofil. Enbart ändrad etikett ska ge identiska skärfiler.
- Prova en porträttbild med tunna linjer och små öppningar. Kontrollera avstånd, förlorade detaljer och antal stenar mot gränsen och SVG-filen.
- Jämför en dubbelsidig Crystal-skiss med föregående steg. Kontrollera rätt sida vid tillämpning, återupptagning och återgång. Granska kontrast även med AI avstängd.
- Öppna verktyg med svenska och engelska sökord i HTV, Plagg och Papercraft. Kontrollera att osparade inställningar överlever navigering.
- Använd en tom testmapp för externa kopior. Kontrollera läsbar kopia, avbruten anslutning, utbytt mapp och fortsatt lokal lagring. Inga extrakopior får skrivas före aktivt val.

## Studio 3 · bild till hålmall (0204)

- Öppna Egen bild med Crystal dold och externa anrop blockerade. Växla mellan Befintliga prickar och Tolka om bilden med bibehållna korrigeringar. En tom bild får aldrig skapa ett motiv.
- Kontrollera fyra rutnät med 100 centrum vardera och åtta färgprov med 196 centrum vardera. Jämför även 120 varianter med mjuka kanter, inklusive JPG. Kräv noll saknade och noll extra centrum inom en bildpunkts tolerans för dessa varianter.
- Prova ett fel mitt i ett utsnitt och en reflex precis på kanten. Bevara ändringar utanför utsnittet. Stoppa tvetydig förflyttning över kanten. Kontrollera ångra, gruppernas godkännande och ett för litet känt mått.
- Importera 378 centrum med marginaler, två färger och två storlekar. Jämför relativa lägen, färger, håldiametrar, återöppning och 378 exporterade cirklar. Kontrollera även en nästan lodrät rad.
- Jämför metod och bredd var för sig. Kontrollera ögon, mun, tunna streck och glipor. Visa förlust, stenantal, mått och minsta mellanrum. Verifiera ett trångt område på 100 × 50 mm och ett för litet område. Kräv aktivt val vid begränsat urval, förstoring av bildpar med ärvd gräns och placering utanför vald yta.
- Importera en SVG med kända marginaler. Jämför skala från hela sidan och hålfältet. Kontrollera oförändrade provdiametrar och avstånd samt avvisning av för täta, förvrängda och osäkra filer.
- Stansa ut en kvadrat på 60 mm. SS6-centrum på ±30,5 mm ska tas bort. Kontrollera efter återöppning att inga hål skär in i kvadraten för diametrarna 2,44, 2,49, 2,54, 2,59 och 2,64 mm. Prova även öppningar, punktmask och äldre lager.
- Redovisa fysisk provskärning, borstning, lyft och passning separat från de digitala kontrollerna.

## Studio 3 · Verkstad och strasstypsnitt (0205–0211)

- [x] Kontrollera en V-ringning med en mittfigur, åtta sektorer i en krans och en förskjuten ruta. En frigjord kopia ska behålla sina koordinater och sin plats ska förbli ledig efter ett tillfälligt byte av bana, ångra och återöppning.
- [x] Lägg en SS6-rad med 2 mm extra mellanrum runt en cirkel på 120 mm samt samma ritade ellips. Kontrollera minst 2,51 mm mellan hålkanterna även vid skarven. Prova med korsningsfunktionen på och av. Visa verklig storleksfördelning när bara 95 av 100 strösselstenar får plats.
- [x] Sök i de fyra alfabetssamlingarna via Text. Granska ÅÄÖ och åäö, saknade tecken, flera förekomster av L, två färger, teckenpar och egna bildtecken. Kontrollera fem ramar för LILLY och oförändrade håldiametrar efter skalning. Kontrollera att stenbudget aldrig tar bort hål ur bokstäver.
- [x] Jämför alla centrum för samma ord via namnlista efter flytt, skalning, rotation och spegling av en sparad söm. Spärra alltför täta ord. Behåll äldre projekts hålmått vid import.
- [x] Kontrollera fram och bak, delskarvar, nacketikett på eget ark, dolda textbågar vid ompassning och bevarade egna fria områden vid märkesbyte. Kontrollera skyddsytor efter ny fyllning, rensning, suddning, filöppning och provdiametrar.
- [x] Passa två vinylfärger med en utskärning och strass i två storlekar. Ändra en HTV-källa och kontrollera spärren i Passning, Kombinera och Skärark. Kontrollera för stor vinyl och ändrad konturbredd.
- [x] Importera en lista två gånger utan extra poster. Kontrollera dubbletter, fel, lokala källor, bevarade tekniker, ändringar i annan flik och valfri överföring av privata uppgifter.
- [x] Separera pappersmallar och runda provhål för häl och hattbrätte. Kontrollera att monteringsritningar för pärlor, spegelbitar och fjäll saknar skärhål.
- [ ] Fysisk kontroll på vald maskin och material. Mät utskriften och provskär. Kontrollera borstning, lyft, vändning, passning på plagg och anpassning till det välvda föremålet.

## Studio 3 · Etapp 9 · Strasstypsnitt och schabloner

- [x] Sök upp Dagg, Svala, Arena, Bubbel, Silke och Eko. Jämför samma namn och mått per stil i SS6, SS8, SS10 och SS12. Prova val, avbryt, varning för saknade tecken och jämför på smal skärm. Kontrollera att äldre alfabet och egna tecken finns kvar.
- [x] Kontrollera Åsa, Älskling, Örebro, LILLY, Habibi, 08 och 2026, sammansatta tecken, skrivstilens gemenpar och flerradig text. Uppdatera från båda kortvyerna och behåll ordets bredd, lägen, båge och teckenpar vid återöppning. Tillåt export av säkra kort även när själva ordet blir för tätt.
- [x] Hämta alla 24 alfabetspaket utan nät eller AI. Läs tillbaka SVG och jämför teckenordning, baslinje, ramar, hål, marginaler, arkstorlek och läsanvisningar. Kontrollera att paketet har 80 kort per kombination och att nya kort med samma inställningar passar de tidigare.
- [x] Kontrollera grekiska och kyrilliska i Dagg med 69 respektive 74 extra kort i alla fyra storlekar. Jämför baslinje och korthöjd mot de svenska korten, prova blandade namn, accenttecken, slut-sigma, versaler och återöppning. Kontrollera att grundpaketet är oförändrat.
- [ ] Provskär i skala 100 % och kontrollera borstning och lyft separat per stil och stenstorlek. Dokumentera resultaten i Provprotokoll.csv. Kalibrera särskilt SS8 och SS12 på avsett material.

## Studio 3 · Etapp 10 · Privat lansering (0213–0214)

- [x] Kontrollera att privata ingångar leder till Studio 3 och att tidigare sparade arbeten, projektlänkar, återställning och HTV-flöden förblir tillgängliga.
- [x] Prova Crystal med lokal AI och i webbmiljö. Kontrollera att en webbsida inte skickar bilder, projekt eller frågor automatiskt till datorn.
- [x] Återställ en verifierad nattlig D1-kopia i en isolerad databas. Prova även en Studio 3-kopia, avbruten lagring, okända bilagor och separata ägare. Projekt med egna foton kan flyttas som fil.
- [x] Kontrollera samtliga alfabet, tidigare motivkatalog och lokala resurser i det privata paketet. Granska att personliga profiler, Pinterest-tavlor, modellvikter och SQL-filer hålls utanför.
- Följ kontrollerna i ADR 0213 vid varje driftsättning. Dokumentera GitHub-kontrollerna, privat versionsnummer, åtkomst, återställning och lokalt byggnummer i lanseringsprotokollet. Den fysiska provskärningen görs separat.

## Studio 3 · Etapp 11–18 · Digitala prov och uppföljning

Se [uppmätta resultat och återstående prov](STUDIO3_OMPROV_11_18.md). Utgå från [planen per etapp](STUDIO3_PLAN_11_18.md) och [reproduktionsproven F01–F15](STUDIO3_GRANSKNING_11_18.md). Kontrollera manuellt, med Crystals direktkommandon och med lokal modell där det är tillämpligt.

- [x] **11.** Stoppa tyst stilbyte, omkastning, felaktigt spegelpar, delad materialgrupp och för stort ark. Prova utkast, fokus, avbrott, två flikar och återläsning vid filgränsen.
- [x] **12.** Kontrollera unika centrum, falska träffar, öppningar och skyddade detaljer i syntetiska referensprov. Jämför verkliga SS i samma skala.
- [ ] **12.** Komplettera med egna närbilder av färdiga strassmotiv på textil.
- [x] **13.** Jämför samma ändring med och utan Crystal per hål. Bekräfta att oklar färg eller flytt kräver förtydligande och att avbryt bevarar arbetet.
- [x] **14.** Spara och återanvänd en teknik offline utan att privata förlagor eller länkar följer med i delade prov.
- [x] **15.** Kontrollera hela motivet mot respektive plaggdel, bevara gruppavstånd och jämför skärfil före och efter rotation.
- [ ] **16.** Låt fem personer prova 20 ord per stil. Bedöm även träffsäkerhet på riktiga plaggfoton.
- [x] **16.** Jämför verklig bredd på helt ord och lösa kort, bevara baslinjer, tecken, hål och ramar vid återläsning. Prova namnlista och alla stödda SS.
- [x] **17.** Återmontera 20 + 21 hål på liten matta mot 41 på stor matta inom 0,01 mm. Kontrollera flera material, provdiameter och angiven revision.
- [x] **18.** Kör HTV → Passning → Kombinera med ändrad källa, ångra och öppna igen. Låt en oberoende granskare spåra alla 51 fall.
- [ ] **18.** Komplettera tillämpliga fall med saknade prov till återöppnad fil med och utan Crystal före nästa webbsläpp. Genomför separata materialprov.
