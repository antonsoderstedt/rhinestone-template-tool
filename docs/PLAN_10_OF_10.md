# Rhinestone studio: improvement plan (towards 10/10)

**Language of this file:** English, so any AI or developer can continue. The owner speaks Swedish: **always reply to the owner in Swedish.**
**Created:** 2026-11-30. **How to use it:** work top to bottom inside a phase; tick the box when the item is merged AND its acceptance criteria hold; add a line with the PR number. Do not tick from memory: check the running app (this repo's docs have lagged the code before).

**Older plans that overlap (read before building, many items there are already done):** `docs/IMPROVEMENT_PLAN.md` and `docs/IMPROVEMENT_BACKLOG.md` (2026-11-19, items A1–J15), `docs/PRODUCT_ROADMAP.md`, `docs/PROJECT_HANDOFF.md`. Those status columns lag the code: verify in the running app. This file is the current, owner-approved list (2026-11-30).

Legend: size S (a few hours), M (a day), L (several days). `Dep:` = do that first.

---

## 0. Read this first (context for a new AI)

**The product.** A private tool (Cloudflare Workers, behind Access, URL in `docs/decisions/0034-private-deployment-on-cloudflare.md`) that turns text, artwork and shapes into rhinestone templates (SVG with one `<circle>` per hole, millimetres) for a Cricut cutter. Studios: Rhinestone (`/rhinestone`, the one this plan is about), HTV, Papercraft, plus `/garment` (sheets laid on jeans/joggers), library, fonts, admin.

**Hard rules (from `AGENTS.md`, do not break them):**
- Next.js here is NOT the one you know: read the relevant guide in `node_modules/next/dist/docs/` before writing Next code. Pages live in `/app/`, engine in `/src/lib/rhinestone-engine/`; the engine never imports from `/app/`.
- Engine = pure functions, deterministic, millimetres only, no `Math.random()`/`Date.now()`, collision detection never disabled.
- Exported SVG: every hole a `<circle>`, `width`/`height` in `mm`, no `<canvas>`, no raster, no nested `<svg>`, no `<use>`, no opacity < 1 on cut shapes.
- Engine first, tests before UI wiring. Every architectural decision gets an ADR in `docs/decisions/` (next number: 0077). Changing an algorithm means updating the relevant spec/ADR. Acceptance criteria live in `docs/ACCEPTANCE_CRITERIA.md`: add a section per feature and tick boxes honestly.
- Never claim a file exists without checking (`ls`).

**Working conventions learned the hard way:**
- Every `t('…')` string needs a Swedish entry in `app/lib/i18n/sv.json` (test `tests/i18n.test.ts`). Add keys at the END of the file (do not re-sort: it makes a huge diff). Strings made far from components are caught by `app/lib/domTranslation.ts` (exact text or `SENTENCE_PATTERNS`). Dynamic text with numbers: use `t('… {n} …', { n })`, not template literals.
- Do not run `npm run build` while `npm run dev` is running (shared `.next`, hangs the dev server). Dev server: `preview_start` name `web` (port 3000). Its HMR websocket fails in the browser pane, so **reload the page after edits**. Stop the preview before `npm run deploy:cloudflare`.
- React Compiler lint (`react-hooks/preserve-manual-memoization`) rejects `useMemo` with engine-derived deps: compute plainly.
- macOS: `sed -i ''`; zsh: quote globs and do not pass `--include=*.ts` unquoted.
- Tests: `npx vitest run` (≈45 s, ~3,000 tests), `npx tsc --noEmit`, `npx eslint app src worker tests e2e`. E2E (Playwright) runs against a real Worker build in CI only; locally use the dev server in a browser. Tests that take seconds need an explicit timeout (CI is 2–3× slower).
- **Mutation-check every new test**: break the code on purpose and confirm the test fails. Twice a test passed while the thing it claimed to test did nothing.
- Measure before claiming an algorithm is better (see ADR 0073 for the metrics used: nearest-neighbour spread, honeycomb order ψ6, empty-place share). Several "improvements" were removed because they measured the same.
- Git/deploy: the owner allows commit, push, PR, merge and deploy without asking. Flow: branch → PR → wait for CI (validate + e2e) → `gh pr merge --merge --delete-branch` → `git checkout main && git pull` → `npm run deploy:cloudflare`. A CI e2e failure that passes on rerun is a flaky test: fix the test, do not just rerun.
- Commit messages end with `Co-Authored-By: …` as the harness instructs; PR bodies end with the Claude Code attribution line.
- Things only the owner can do (leave them, list them in the final report): physical test pressing on jeans, real cutting/calibration tests, R2 bucket + token for scheduled backup, Google Analytics ids, Access login checks, approving a calibration profile, judging results on their own artwork.

**Where things are (rhinestone studio):**
- Editor UI: `app/editor/` (`EditorShell.tsx` state + glue, `EditorCanvas.tsx` canvas, `properties/*` right panel, `controls/*`, `editorState/*` reducer/types/defaults, `projectPersistence.ts` + `src/lib/rhinestone-engine/project/projectFormat.ts` save format).
- Artwork pipeline: `src/lib/rhinestone-engine/artwork/` — `layers.ts` (shapes→colour layers), `regionField.ts` (distance field), `rowsLayout.ts` (edge rows + lattice), `relax.ts` (honeycomb relaxation, ADR 0073), `mixedFill.ts` (two stone sizes, ADR 0076), `autoSize.ts` (size on upload, ADR 0075), `feasibility.ts`, `artworkTemplate.ts` (the entry point `createArtworkTemplate`).
- Text/fonts: `src/lib/rhinestone-engine/textOutline/`, `rhinestoneFont/`, `svgAlphabet/`, `letterStencil/`.
- Garment/sheets: `src/lib/rhinestone-engine/garment/`, `sheet/`, page `app/garment/`.
- Export: `src/lib/rhinestone-engine/export*/`, dialog `app/components/ExportDialog.tsx`, readiness checks `exportQa/exportReadiness.ts`, quick fixes `app/editor/QuickFixes.tsx` + `quickFixItems.ts`.
- Worker/API: `worker/*.ts` (sync, track, catalog, library, siteMeta, audit), tests with a real D1 in `tests/workerRealD1.test.ts`.
- Docs: ADRs 0072 (garment), 0073 (even fill), 0074 (ops + press planning), 0075 (auto size + fixes), 0076 (two stone sizes).

**Done so far (do not redo):** garment view with numbered sheets and cutting file (0072); even honeycomb solid fill + exact-spacing option (0073); audit log, event rate limit, sync clock guard, error pages, fewest presses, turned sheets, 3×3 preview (0074); auto size on upload, linked width/height, export dialog fixes, hydration fix (0075); two stone sizes for solid artwork (0076); many Swedish text fixes; "New" asks only for unsaved work.

**Known open defects (small, fix when passing):**
- Project name keeps the first auto-name ("Hej Sulay design") when the text changes.
- Mobile: onboarding card and "restored session" toast overlap near the tool bar; status bar scrolls sideways.
- Some export-readiness messages are still English in Swedish mode (`exportQa/exportReadiness.ts` has ~15 message shapes; add `SENTENCE_PATTERNS`).
- The advice box ("fits SS10 at N mm") analyses one stone size even with two sizes on (safe side, not exact).
- Fills on scripts/bands 3–5 stones wide are fine but not perfect (limit explained in ADR 0073); the owner has asked for "100 %". Needs a concrete screenshot of what looks wrong before more work.

---

## Phase 1: the result must look great at first sight

### 1.1 Realistic preview of the finished pressing  — M/L
- [x] (2026-12-01) Preview button on the canvas: crystal stones (or the stone colours) with shadow and spark on a flock colour (6 choices), no grid; verified in the browser; export bytes identical (e2e). NOT done: the garment mockup (photo of the garment behind the design): use the photo overlay of `/garment` as a follow-up, and per-stone realistic facets. **Goal:** show the design as glittering stones on the chosen flock colour (and optionally on a garment mockup), not as purple dots on a grid. This is what sells and what lets the owner judge a design.
- **Approach:** a "Preview" toggle on the canvas (next to the existing shiny-stones toggle): render stones with a radial-gradient facet look per stone colour (`stoneColours.ts` has the palette), flock colour background (new setting, default black), subtle shadow; optional garment mockup reusing `/garment` photo overlay (`app/garment/GarmentPhotoPanel.tsx`, `garmentView.ts`). Pure SVG, no canvas rasterisation for export (preview only).
- **Acceptance:** toggle works at 5,000 stones without jank (single `<path>` per colour where possible, as `stonesPath` does); design with two stone sizes shows both; export is unchanged (test: exported SVG bytes identical with the preview on/off).
- **Where:** `app/editor/EditorCanvas.tsx` (stone drawing), `app/editor/canvas/*`, new `app/editor/canvas/PreviewLayer.tsx`.

### 1.2 Look suggestions on upload (three ready options)  — M   Dep: none
- [x] (2026-12-01, ADR 0077) built as a fourth chip "Two sizes" with a "Recommended" mark and automatic choice on upload instead of three separate options; verified in the browser on the lips (two sizes) and the logo (solid). **Goal:** after an upload, show 3 thumbnails (e.g. "Clean outline", "Even fill", "Big stones inside, small along the edge") chosen by the tool from measurements; one click applies it. The user never has to hunt among sliders to get a good result.
- **Approach:** `useLookThumbnails.ts` already renders a thumbnail per look. Extend `autoSize.ts` into `chooseArtworkSetup(layers, stoneSize)` returning ranked setups {look, edgeStoneSize, exactSpacing, size}. Rank with the existing metrics (empty-place share `emptyShare` in `relax.ts`, share of thin area from `feasibility.ts`). Lettering → solid with small stones; wide shapes → two sizes; very thin line art → outline.
- **Acceptance:** unit tests with the fixtures in `tests/fixtures/artwork/` (heart → fill; thin-letters → outline or small stones; wordmark → small stones); the owner confirms on 5 of their own logos; deterministic.

### 1.3 Two stone sizes for text, stencils and grid  — M   Dep: ADR 0076
- [x] (2026-12-01, text only) filled letters of real fonts have "Smaller stones along the edge" (shared `EdgeStoneSizeControl`, engine option `edgeStoneSize` on `createOutlineTextTemplate`, saved in the project file). Rhinestone-font text, stencils and grid are NOT done: stones there come from font glyphs/grids, not from a shape fill; leave unless the owner asks. **Goal:** the setting "Smaller stones along the edge" for filled text (`mode: filled letters`) and rhinestone-font text, not only uploaded artwork.
- **Approach:** the text pipeline produces artwork-like layers for filled letters — find where (`textOutline/outlineTextTemplate.ts`) and call `layoutMixedSolid` (`artwork/mixedFill.ts`) per glyph field; persist `edgeStoneSize` in `TextToolState` + `projectFormat.ts` (same pattern as artwork: type, parse with `requireEnum`, persist in `projectPersistence.ts`, restore in `EditorShell.tsx`, pass to generation, add to `useLookThumbnails` key).
- **Acceptance:** collision rules per size pair hold (copy `tests/mixedFill.test.ts`), export has both sizes, saved/restored projects keep the setting, Swedish strings.

### 1.4 Fill quality, round 5 (only with a concrete complaint)  — M
- [ ] WAITING FOR THE OWNER: a screenshot of their own artwork with the bad part circled. Nothing to build until then. Ask the owner to circle what looks wrong on a screenshot of their own artwork. Likely candidates: ragged inner rows in bands 3–5 stones wide; channels between honeycomb patches; the edge row spacing vs the first inner row. Use the measurement tools in ADR 0073 before changing anything, and record what was tried in the ADR (including what did not help).

### 1.5 Smarter defaults per stone/material  — S
- [x] (2026-12-01) There is only one material profile (`magic-flock-cricut-maker`) and nothing that varies per profile, so the criterion became a sweep: for 3 fixtures × 6 stone sizes × 3 densities the size/stone/setup the tool picks on its own gives no `STONE_OVERLAP`/`STONE_COLLISION`/`STONE_TIGHT_GAP` (tests/defaultsAreCuttable.test.ts, passed without changes to the engine). Revisit when a second material profile is added. Default density, edge/inner stone pairing and default size follow the calibration/material profile (`profiles/materialProfiles.ts`), so a fresh upload needs no tuning. Acceptance: a test per material profile that the default layout has no collision issues.

---

## Phase 2: production confidence (what lets the owner take money for it)

### 2.1 Calibration guide, not a form  — M/L
- [x] (2026-12-01) The reminder side is built — `calibrationFreshness` (fresh < 4 months, aging ≥ 4, stale ≥ 6, or in doubt after "Blade or material changed"), shown on the Setup page, on each saved profile and as advice in the export dialog (never blocks export); the Setup status refreshes at once. The picker is built too (`HoleSeriesPicker`): under each size the holes of the test sheet are drawn at their true size in millimetres and one click picks it. Not built: an e2e of the whole wizard. **Goal:** a step-by-step wizard: cut the test sheet → pick which hole seats each stone size (photo-friendly UI) → profile saved and active everywhere → reminder when the profile is older than N months or the blade/material changes.
- **Where:** `app/setup/*`, `app/lib/workspaceVault`, `calibrationStatus.ts`, `src/lib/rhinestone-engine/calibration/*`. Keep "self-attested" honesty: the app cannot verify a cut; never auto-approve (approving is the owner's decision).
- **Acceptance:** unit tests for profile selection/expiry; e2e for the wizard with a fake profile; Swedish strings.

### 2.2 Pre-export checks with one-click fixes  — M
- [x] (2026-12-01) Quick fixes in the Inspect panel now also: thin parts of artwork ("Make it N mm wide" or "Use SSx stones"), many stones ("Use a larger stone" for generator-made designs), two stone sizes (info: test each). Existing: spacing, enlarge, fit to mat, split. Swedish via `SENTENCE_PATTERNS`. The cutting checks and their suggestions are now Swedish too. Dropped: "stones very near the edge" (no clear definition). Extend `exportQa/exportReadiness.ts` + `QuickFixes.tsx`: too-tight pairs (offer "spread"), strokes thinner than the stone (offer "use smaller stone"/"make bigger" using `autoSize.ts`), stones past the mat (offer "fit to mat"), mixed sizes needing a test patch per size. Each issue: message (translatable), suggestion, an action button.
- **Acceptance:** a test per issue code asserting the fix removes the issue; messages have Swedish entries/patterns (see known defects).

### 2.3 Job cost and time (quote sheet)  — S/M   Dep: 3.2
- [x] (2026-12-01) Inspect panel "Job quote": pieces, flock price per m², hourly rate, margin, set-up minutes and minutes per 100 stones, all typed by the owner and remembered; stones are bought for the whole job (`createJobQuote`, `estimateStoneUsageFromCounts`); a part with no price has no cost and the quote says it is incomplete; "Copy the quote" as text. NOT built: presses per garment (needs the garment layout, see `/garment`), a print/PDF view (3.3), per-colour lines (3.2). One panel/print view: stones per size and colour, packs (`estimateStoneUsage`, `stoneEstimateSettings.ts`), flock area used, presses (`garment/sheetLayout.ts`), estimated minutes (editable per-press minutes), price per garment from owner-entered prices. Export as PDF/print (see 3.3).
- **Acceptance:** pure calculation module with tests; no hard-coded prices (the owner types them, as the stone estimate already does).

### 2.4 Automatic backup  — S (owner needed)
- [x] (2026-12-01, ADR 0078) The Worker backs the database up to R2 every night in a format the existing restore takes; verified on Miniflare's real D1 + R2 (round trip, 650 kB text byte-exact). It is OFF until the owner makes a bucket and sets `CF_BACKUP_BUCKET` in `.env.cloudflare` (see ADR 0078; the admin panel's Backup tab says so). OWNER: make the bucket, deploy, and check the first night's file appears. Free-plan CPU limit may need the paid plan.

### 2.5 Real sharing behind login  — M/L (needs a decision)
- [x] (2026-12-01, ADR 0079) View links built with the SAFE default: a random expiring token, view-only page `/share/#token`, revoke, audit, limits; verified on a real D1 and in a browser context with no cookies. OWNER DECISION/STEP: add one Cloudflare Access bypass rule for exactly `/share/*` and `/api/share/*` so a customer with no login can open a link; without it links work only for people who can log in. NOT built: comments, approval, password.

---

## Phase 3: pleasant to work in

### 3.1 Better editing tools  — M/L
- [x] (2026-12-01) Done: flip left-right/top-bottom and turn ±90° of a selection (`selectionTransform.ts`, refused if it would hit other stones, undo works). Duplicate already existed. Also: "Even out the selection" (`evenOutSelection`: crowded stones pushed apart, unselected stones fixed, max move 40% of pitch, floor never broken). Also "Fill the gaps in the selection" (`fillGapsInSelection`). Also lock for parts (a part already is a group of stones: a locked part refuses move, turn, flip, align, spread, edit and removal; one undo step). Shortcuts: the dialog already lists every existing key; no new keys were invented for flip/turn/even out/fill gaps (they live in Inspect). Also "Straighten the rows" (`snapSelectionToRows`: rows read by height, every stone of a row moved to the row's average height, spacing along the row kept, floor never broken). Original: Mirror/rotate/duplicate selection; snap to even rows; "fill gaps" (add stones in holes of the selection, reuse `fillHoles` logic in `relax.ts`); "even out" for a selection only (reuse `relaxFill` with the unselected stones fixed); group and lock parts (`app/editor/DesignPartsPanel.tsx`, `designParts.ts` already model parts).
- **Where:** `app/editor/properties/SelectToolProperties.tsx`, `editorState/*`, engine editor functions in `src/lib/rhinestone-engine/editor/`.
- **Acceptance:** engine functions pure + tested (collision floor never broken), undo/redo works for each, keyboard shortcuts documented in the shortcuts dialog.

### 3.2 Colours as a first-class thing  — M
- [x] (2026-12-01) Order list per size and colour (`createOrderList`, `orderListText`, "Stones to buy" panel, copy as text); colour round-trips through save/open (tested). Also: a colour legend under the export preview (swatch, hex, count, `colourLegendOf`) and per-colour lines in the job quote (`JobQuote.colours`, shown in the card and in the copied text). Original goal: several stone colours in one design with a palette panel, and an order list: "SS10 crystal ×420, SS6 jet ×310 …". Layer colours already exist (`layerStoneColours`); per-stone colour exists (`stoneColour` metadata). Needs UI + the order list (feeds 2.3) + legend in the export preview.
- **Acceptance:** order list sums to the stone count; colour survives save/open/share.

### 3.3 Print/PDF output  — M
- [x] (2026-12-01) "Download PDF" in the export dialog: `createTrueSizePdf` writes a one-page vector PDF by hand (circles in stone colour, 50 mm check square, title, colour legend), read from the exported SVG. NOT built: per-mat pages. Was: True-size PDF (the export dialog has "Print true size" via an HTML page; make a real PDF with a 50 mm scale square, per-mat pages, colour legend). Keep SVG the primary export.

### 3.4 Text improvements  — M
- [x] (2026-12-02) Checked in the running app: Curve (-1..1), Line spacing and the style gallery with the user's own words already existed. Found and fixed a real bug: with several lines the lower lines collapsed into a blob; each line now bends on its own arc (ADR 0080). Was: Text on a curve (arc/circle) with live preview; multi-line with line spacing UI; font preview grid that shows the user's own text (`TextStyleGallery.tsx` already shows thumbnails of "YOUR": use the real text).

### 3.5 Starter layouts  — S/M
- [x] (2026-12-02) Four more starters on the home page (name + number, team + year, left chest, back print) with a placement tag. Starters made for a place (left chest, back, front) carry `placement` in their link and the garment preview opens on that area. Note: `/garment` is a different tool (fill a jeans/joggers zone), so the plan's "links to /garment" did not fit; the editor's own garment preview is the right place. Was: Ready layouts: name + number (jersey), team + year, left chest logo, back print. The editor has `starterDesigns.ts` and "Try: A name / Jersey number…" chips: grow into a chooser with garment placement (links to `/garment`).

### 3.6 History timeline  — S
- [x] (2026-12-01) Thumbnails (drawn from the saved text, no extra storage), a name per version, and "+/- stones" against the next older version. Project name already followed the text (`projectNameIsAuto`). Was: `VersionHistoryDialog.tsx` works (5 versions, localStorage). Add thumbnails, names ("before spacing change"), and make the project name follow the text until the user renames it.

### 3.7 Mobile and tablet  — M
- [~] (2026-12-02) Done at 375x812: toast moved to the top on mobile so it no longer covers the getting-started card; status bar wraps instead of scrolling sideways (zoom/grid/rulers/autosave/saved-name hidden on mobile). Checked in the browser at 375x812 and 768x1024 (2026-12-02): every visible button, link and field is at least 44 px (the only smaller thing is the visually hidden skip link), no sideways scroll, the right panel already is a bottom sheet behind the Text/Design/Inspect/Export bar, pinch-zoom is wired in `EditorCanvas` (`computePinchStep`). NOT checked: a real touch device (pinch was not exercised by hand). Was: Fix the overlap (onboarding card + toast), larger touch targets (min 44 px), bottom sheet for the right panel, status bar without sideways scroll, pinch-zoom on the canvas (`app/lib/touchGestures.ts` exists). Test at 375×812 and 768×1024.

### 3.8 Accessibility and performance gates  — S/M
- [x] (2026-12-02) Keyboard-only e2e (text -> Tab to Export -> dialog holds focus -> Escape closes). `prefers-reduced-motion` already handled in `globals.css`. Lighthouse budget workflow added (advisory, ADR 0081; its numbers are unproven until its first CI run). Contrast: `tests/themeContrast.test.ts` reads the tokens from globals.css and checks every text token on every surface at 4.5:1 in both themes, and the focus ring at 3:1 (all pass, no colour had to change). Dialog focus: every full-screen overlay goes through the shared Modal (focus into the dialog, Tab trapped, Escape, focus back); `tests/dialogFocusGuard.test.ts` fails if a new one bypasses it. Layout shift: the row above the canvas grew when the Edit stones button appeared; its height is now reserved (measured at 375 px: CLS 0.038 -> 0.001 locally). The CI Lighthouse number (0.341) is to be re-read on the next run, then lower the budget. 3.8 is done apart from that. Was: Lighthouse budget in CI (`.github/workflows/ci.yml`, none today); keyboard-only path through Text → Export; focus order in dialogs; contrast check of the dark theme; `prefers-reduced-motion`.

---

## Phase 4: nice to have

- [x] **Pattern fills for big areas:** hexagon, square, diagonal, random variation (seeded), star/snow/stripe motifs (`sheet/repeatableSheet.ts` has grid/hex/diagonal/scatter; expose in the artwork tool for large shapes). Done: Solid look, one stone size, has a "Fill pattern" choice (Rings = the old fill, Square, Offset rows, Diagonal, Scatter, Stripes, Snow stars) after the edge row; engine `artwork/interiorPattern.ts` (pure; scatter is seeded), saved in the project file as `interiorPattern`, tests in `tests/interiorPattern.test.ts` and e2e. Stripes (two rows, one empty) and Snow stars (a stone with six around it, on an offset grid) were added 2026-12-03. A pattern inside a two-size fill is left on purpose: the two-size fill needs the big stones to own the middle, so a lattice would fight it.
- [x] (2026-12-02) **Per-size test patch:** a design with several stone sizes now gets one 5 x 5 block per size, side by side with 12 mm between, each with that size's own hole and tight spacing (`buildTestPatchForEachSize`); a one-size design gives the same patch as before. The panel says which sizes are in it. Unit tests incl. export-readiness (no overlap/collision).
- [x] **More export formats:** direct Cricut-friendly package (SVG already works), PDF (3.3), keep DXF/EPS. Done already: SVG, PDF (`pdfExport.ts`) and DXF and EPS (`vectorExport.ts`). Since 2026-12-03 "Download all as ZIP" in the export dialog gives one file with the SVG, a true-size PDF, the DXF and the EPS (`export/zipStore.ts`, a stored-entry ZIP writer, tested in `tests/zipStore.test.ts`).
- [x] (2026-12-02) **Import from Illustrator/Canva** with a clear error report: the SVG tool lists every note (was: the first four) under "Left out or changed in your file"; the importer now also says when a clip, mask, filter, marker or dash is not drawn; a refused file names why ("an embedded picture", "a script") and what to do; text not converted to outlines keeps its reason. Checked in the browser with a Canva-style file (refused, with the way out) and an Illustrator-style one (report of 2).
- [x] (2026-12-02) **Browser coverage in CI:** `firefox` and `webkit` projects in `playwright.config.ts`; pull requests still run Chromium only (`npm run test:e2e` = `--project=chromium`); `.github/workflows/cross-browser.yml` runs both weekly and on request, advisory (ADR 0082). First run (2026-12-02): WebKit all green; Firefox failed 3 tests, none a fault of the app: the Papercraft 3D tests (headless Firefox in CI has no WebGL: skipped there), the keyboard test (Firefox carries on from a stale focus start after the end of the page: the test now goes back to the first control), and the order-list test (Playwright's Firefox driver crashes the page on `allTextContents`/`evaluateAll` over a list: read one element at a time). Both were green on two runs after the fixes, so `continue-on-error` is dropped (2026-12-03): a red run fails the workflow.
- [x] (2026-12-02) **Contextual hints:** the mat hints now say how far over the design is and how much smaller fits ("2.9 mm over, and 1 % smaller fits"; `matOverage`, turning the design when that fits better). "Stones very near the edge: smaller stones?" already exists as the thin-detail hint (2.2: share of the artwork thinner than the stone, offers a wider design or a smaller stone), so nothing new was built for it.
- [x] **Automated 3D tests** for Papercraft (headless Chromium with swiftshader is already configured for CI). The Build view's canvas was already tested; `e2e/papercraft.spec.ts` now also checks that the 3D view holds a real picture (more than a few colours), that the flat-parts and page views draw large shapes, and that the PDF download starts with `%PDF-`, with no console errors.
- [~] (2026-12-02) **Code health:** the old phase boxes in `docs/ACCEPTANCE_CRITERIA.md` are rewritten against real tests (#107). The skipped tests were reviewed: they only skip when the owner's local letter library or specific ids are missing, so no change. Not done, on purpose: splitting `EditorCanvas.tsx` (~1,700 lines) and `EditorShell.tsx` (~1,800 lines) further; ADR 0069/0070 started it, and a split with no feature behind it risks regressions for no visible gain. Do it when a feature needs to touch those files. 2026-12-03: one safe piece moved out, the My Designs actions (favourite, delete with Undo, rename, duplicate) are now `app/editor/shell/useLibraryActions.ts` (EditorShell 1,880 → 1,819 lines); the rest stays until a feature needs it.
- [x] (2026-12-02) **Ops leftovers:** reviewed, no code change: `events` retention is built; Open Graph image is pointless behind Access; sync conflict resolution is last-write-wins with a 5-minute future clamp (0074): consider per-field merge only if the owner reports lost edits.
- [~] **Papercraft free-form model editor** (Pepakura style): paused 2026-11-28, started on the owner's request 2026-12-03. First version built (ADR 0083): an Edit view where corners and faces are selected and moved (arrows and exact steps), edges are split, corners joined, faces pulled out, work can be symmetric, with undo and redo; the pattern follows each edit. Since then: scale, turn, delete face or corners, add a face, mirror a half model, click an edge, box select and free drag in a plane (list in ADR 0083). Raise a peak on a face (the way to subdivide it). Nothing else on the original list is left; a flat grid subdivision is not built because the studio merges flat faces.

---

## Suggested order (if credits are limited)

1. 1.2 look suggestions → 1.3 two sizes for text (biggest visible effect, uses what exists)
2. 1.1 realistic preview
3. 3.2 colours + order list → 2.3 quote sheet
4. 2.1 calibration wizard → 2.2 pre-export fixes
5. 3.7 mobile, 3.6 history/name, small defects from section 0
6. Everything in phase 4 as time allows

## Progress log

Add one line per finished item: `YYYY-MM-DD  item  PR #  what was verified (browser/e2e/owner)`.

- 2026-11-30  (plan created; items above are all open)
- 2026-12-01  1.2 look suggestions  PR #74  verified in browser (lips → two sizes, owner's logo → solid at 230 mm), unit tests + e2e
- 2026-12-01  1.3 two sizes for filled text  PR #75  unit tests with mutation check, e2e, browser (control shows only for filled letters)
- 2026-12-01  1.1 realistic preview  PR #76  browser (black and red flock), unit tests, e2e (export identical); also fixed shiny stones being blank when the grid was off (gradients were only defined with the grid on)
- 2026-12-01  1.5 defaults are cuttable  PR #77  sweep test over 54 combinations, all pass; engine unchanged
- 2026-12-01  Phase 1 status: 1.1, 1.2, 1.3, 1.5 done; 1.4 waits for the owner
- 2026-12-01  2.2 export-time fixes  PR #78  browser (wordmark at 80 mm: 35 → 233 stones with the fix), unit tests, e2e
- 2026-12-01  2.1 calibration freshness (partly)  PR #79  browser (7-month-old profile shows the warning; "Blade or material changed" flips it to in-doubt), unit tests
- 2026-12-01  2.3 job quote  PR #80  browser (5 pieces: flock 18.66, time 825.00, total 1,012.39 with 20 % margin, checked by hand), unit tests, e2e
- 2026-12-01  Phase 2 status: 2.1 (reminders; picker not built), 2.2, 2.3 done and deployed; 2.4 needs the owner's R2 bucket; 2.5 waits for a decision
- 2026-12-01  2.1 hole picker, 2.2 Swedish checks, 2.4 backup, 2.5 view links  PR #82, #83  Miniflare D1+R2, browser, e2e (2.4 waits for the owner's R2 bucket, 2.5 for the Access bypass rule)
- 2026-12-02  3.2 order list per size and colour  PR #84  unit tests (sums to the stone count, colour round trip), e2e
- 2026-12-02  3.1 flip/turn selection, even out selection  PR #85, #86, #90  unit tests (collision floor, max move, undo), review notes fixed
- 2026-12-02  3.6 version history thumbnails and names  PR #87  unit tests, e2e
- 2026-12-02  3.3 true-size PDF  PR #88  unit tests (xref offsets, check square, no image), e2e
- 2026-12-02  3.5 four more starter layouts  PR #89  unit tests, e2e
- 2026-12-02  3.8 keyboard-only path  PR #92  e2e
- 2026-12-02  3.7 mobile overlap + status bar  PR #91  browser at 375x812
- 2026-12-02  3.1 lock for design parts, even out / fill gaps / straighten the rows of a selection  PR #84-#86, #90, #94, #96, #99  unit tests (floor never broken, undo, locked parts refuse every change)
- 2026-12-02  3.2 colour legend in the export preview, per-colour lines in the quote  PR #100  unit tests
- 2026-12-02  3.4 curved text bends each line on its own arc  PR #93  unit tests, browser
- 2026-12-02  3.5 starter placement opens the garment preview on the right area  PR #97  unit tests
- 2026-12-02  3.8 contrast test (both themes), dialog focus guard, layout shift fix above the canvas  PR #98  unit tests, CLS measured in the browser at 375 px (0.038 -> 0.001)
- Phase 3 DONE in code. Still to do by hand: 3.7 pinch-zoom on a real touch device (not testable here); re-read the Lighthouse CLS/TBT on the next CI run and lower the budget in `scripts/lighthouse-check.mjs`.

- 2026-12-02: Lighthouse first CI run measured CLS 0.341 and TBT 1361 ms on /rhinestone (accessibility and best-practices above 90). Budget set just above that as a no-regression gate (CLS 0.45, TBT 1800). Open item: the layout shift on first paint should be found and removed, then the budget lowered.
- 2026-12-02: Lighthouse after the layout-shift fix measured CLS 0.168 and TBT 1805 ms (two runs on PRs). Budget changed to CLS 0.25 (stricter than 0.45) and TBT 2200 ms (looser than 1800, because TBT varies by about 400 ms between runs). Old Phase 1-4 boxes in ACCEPTANCE_CRITERIA.md rewritten against what exists, with the test for each.
- 2026-12-02: Phase 4 DONE in code except what is left on purpose: star/snow/stripe motifs and a pattern in two-size fills (fill patterns, [~]); a combined Cricut package (export formats, [~]); splitting the two big editor files (code health, [~]); the Papercraft free-form editor (paused by the owner). First cross-browser run: WebKit green, Firefox's three failures were test or driver issues, no app faults (see the browser coverage item); run it again and drop `continue-on-error` when both are green twice.
- 2026-12-03: Cross-browser workflow is no longer advisory (two green runs, Firefox and WebKit).

- 2026-12-03: Stripes and Snow stars added to the fill patterns (`artwork/interiorPattern.ts`, tests loop over every pattern).
- 2026-12-03: "Download all as ZIP" (Cricut package) added to the export dialog.
- 2026-12-03: My Designs actions moved out of `EditorShell.tsx` into `useLibraryActions` (no behaviour change).
- 2026-12-03: Papercraft model editor, first version (Edit view, ADR 0083).
- 2026-12-03: Papercraft editor: raise a peak on a face (`peakFace`, subdivision that lasts); unit tests (closed, volume up/down), e2e.
- 2026-12-03: Papercraft editor: add a face between selected corners (closes an opening, any corner order); unit tests, e2e (button states).
- 2026-12-03: Papercraft editor: free drag of the selection in the plane facing the camera (white square handle); unit tests, checked in the browser (a corner dragged: 40×40×42 → 52×40×50 mm).
- 2026-12-03: Papercraft editor: box select (`screenPointsInRect`); unit tests, e2e, checked in the browser (drag over the top of the cube: 4 corners selected).
- 2026-12-03: Papercraft editor: click an edge to pick it (`nearestEdge`); unit tests, checked in the browser (click on a cube edge: 2 corners selected, Split/Join enabled).
- 2026-12-03: Papercraft editor: delete the selected corners (and the faces using them); unit tests, e2e.
- 2026-12-03: Papercraft editor: mirror a half model into a whole one; unit tests (closed, volume), e2e (button).
- 2026-12-03: Papercraft editor: delete a face (opening in the model); unit tests, e2e.
- 2026-12-03: Papercraft editor: turn the selection about X/Y/Z (not in symmetric mode); unit tests, e2e.
- 2026-12-03: Papercraft editor: scale the selection (percent about its middle, symmetric aware); unit tests, e2e.
- 2026-12-04: Owner feedback on the private site: (1) Stencils and rhinestone fonts gave 404 because the font files live on the owner's machine and the static site has no font route: the deploy now copies them to `font-library/rhinestone/` and the loader falls back to them (`scripts/build-rhinestone-font-assets.ts`); (2) Import puts a valid file on the canvas at once (the confirm button was far down the panel); (3) Grid "Cover an area": common sizes now use the garment shapes (back pocket, front pocket, tapered leg/sleeve) with a Shape choice, `fillZone`; (4) the garment preview's size (S–XXL) now changes the print area; (5) two-size fill: two clean rows of small stones (ADR 0076 note). Unit tests; checked in the browser (pocket 512 stones vs 720 in the box, import of a 20-stone file).
- 2026-12-04: Stone squares (owner's idea): a canvas button draws a square round every stone, as wide as the typical spacing (median nearest-neighbour distance), and the Pen snaps to the free places one spacing away along the lattice of the neighbours (honeycomb and square steps), with dashed ghost circles for them. A view aid, never exported (`app/editor/stoneCells.ts`, unit tests; checked in the browser: a stone placed one spacing from a row).
- 2026-12-04: Two sizes is smarter: when the large stones would only come in patches among small ones (a ring, the owner's lips icon, a note, a crescent), the result is an ordinary solid fill with the small stone and the warnings say why (ADR 0076). Measured on 20 shapes; unit tests.
- 2026-12-04: The HTV studio now passes the garment size (S–XXL) to the placement area and the size check, as the rhinestone studio's preview does; the stone squares also snap a stone dragged with Select (one stone) to a free place. The butterfly's messy middle was checked: it is the gallery drawing itself (four overlapping ellipses with narrow slits), not a layout fault, so nothing was changed. Narrow curved bands keep the small-stone fallback.
- 2026-12-05: HTV fixes seen on the private site: the garment preview dialog was empty (its inner box was `h-full` in a parent with no height; now a square) and the garment view inherited the canvas view's zoom (a small design is fitted to 500 %, which zoomed into the fabric; the garment view now has its own zoom). Checked in the browser. The 3D view was not checked (no WebGL in the preview pane).
- 2026-12-11: Export dialog: the "I understand this file uses unverified default hole sizes" box, which unlocks every download while the material is not calibrated, sat at the bottom of the scrolling body, out of sight, so the buttons looked dead. It now sits right above the file name and the buttons. Checked in the browser.
- 2026-12-11: Export file names say what is in the file: name, stone size(s) and artwork size, e.g. `hello-ss6-ss10-288x217mm` (`describeExportFilename`, unit tests; HTV gets name and size). Checked in the browser.
- 2026-12-12: Grid > Cover an area has a ready-made pattern, "Diamond dots" (new pattern `diamond`: offset rows a full spacing apart): 12 rows of 11 and 10 stones = 126, 28.84 mm apart, in SS10 (291.8 x 320.7 mm, 11.49 x 12.63 in as in the sold sheet) and SS6. The custom spacing field now goes up to 60 mm. Unit tests; checked in the browser.
- 2026-12-12: Diamond dots in SS6 is the SS10 picture scaled by the hole size (spacing 21.36 mm, 216.1 x 237.5 mm, still 126 stones, so it looks the same and fits a 12 x 12 in mat) instead of the same spacing with smaller holes.
- 2026-12-12: Pattern library (ADR 0084). New all-over patterns `lines`, `waves`, `border` and `radial`, fades from all four sides, accent stones of a second size on any pattern, and a library of 22 ready-made entries (6 groups) in 3 densities for SS6, SS8 and SS10, with an optional Letter, A4 or 12 x 12 in sheet size and a live picture of each. The choices are saved in the project. Tests for every entry in every size and density; checked in the browser. Next: motifs repeated over an area (hearts, stars, butterflies, flowers), animal prints, trend packs.
- 2026-12-12: Motif tool (ADR 0085). New all-over pattern `motifs`: ten shapes (heart, star, sparkle, butterfly, flower, moon, bow, lightning, gem, circle) repeated in a grid, offset rows or scattered, outline or filled, with tilt and size variation and a mix of several shapes; 12 ready-made motif patterns in the library (hearts, stars, butterflies, flowers, moons and stars, bows and hearts, Y2K mix ...) in SS6/SS8/SS10 and three densities. In garment zones a motif is kept whole or left out. Tests in `tests/motifs.test.ts`; checked in the running app.
- 2026-12-12: Motifs made readable (their own tighter spacing, bigger shapes, better heart, butterfly and flower) and an "Animal print" group in the pattern library: leopard, cow, dalmatian, giraffe, snake and zebra (ADR 0085 update). Three new motif shapes: leopard spot, spot, scale.
- 2026-12-13: Trend packs in the pattern library (Grunge, Disco, Royal, Boho, Lucky clovers, Raindrops, Crosses, Night sky) and four new motif shapes: clover, crown, cross, drop (ADR 0085 update).
- 2026-12-13: Pattern library: a "Test patch 15 × 15 cm" size next to Letter, A4 and the 12 in mat, so any pattern can be pressed as a small piece first (every entry gives stones in SS6/SS8/SS10 and a motif shows at least two copies).
- 2026-12-13: Seamless repeat (ADR 0086) for grid, offset rows, diamond dots and diagonal: a sheet of whole repeats that can be laid next to a copy of itself with the pattern carrying on across the seam (tested with 3 x 3 copies in SS6/SS8/SS10). Grid tool: "Seamless repeat" checkbox, the sheet size, and "Fit the area to the sheet". Offset patterns need a spacing of two stone widths or more.
- 2026-12-13: Strips kept clear along the sides (ADR 0087): left, right, top and bottom in mm, for a seam, hem or strap. The rest of the pattern does not move, motifs are left out whole, garment zones measure on the zone box. Grid tool: "Keep clear along the sides".
- 2026-12-13: Star signs (all twelve as stone symbols), paisley, ring, sunburst and leopard ring motifs, a "Zodiac and bandana" group in the pattern library (Zodiac signs, Zodiac and stars, Bandana paisley, Paisley rows, Leopard rings) and a "Star signs" name row in the Text tool (ADR 0085 update).
- 2026-12-14: Pack export per size: the export dialog offers a library pattern as one zip with a sheet each in SS6, SS8 and SS10 (`buildPatternPack`, `PatternPackPanel`), only while the Grid tool still shows exactly that entry on a rectangle. Unit tests; checked in the running app (zip built, 55 kB).
- 2026-12-14: Cutting time per design: Inspect > "Cutting time" (holes, circle length, moves between holes, time) from typical cutter speeds, or from the owner's own timed seconds per stone (remembered in the browser); the pattern pack's text file lists the time for each size. `estimateCutTime`, unit tests; checked in the running app (66 holes: about 1 min). Not a measurement: nothing has been timed on a real cutter.
- 2026-12-14: Complete bandana: small flowers, rings and drops between the paisleys of the band and small flowers in the field (ADR 0085 update); checked in a render.
- 2026-12-14: Star sign with its name: in the Text tool, when the text is a sign's name a checkbox puts the sign's symbol (two rows of stones) above it (`addZodiacSymbolAbove`, saved as `signSymbolAbove`); unit tests; checked in the running app (ARIES: 205 stones, 292 with the symbol).
- 2026-12-14: Bandana: stepped corners on the inner frame (the corner cell grows, sunburst and paisley band follow); test updated; rendered and checked.
- 2026-12-14: Bandana paisley field rebuilt after the SS6 38 cm printed template: new motif `paisleyrich` and layout `paisleyfield` (one tile of five paisleys and nine rings repeated over the area); tests; rendered and compared by eye.
- 2026-12-14: Paisley field: shapes no longer overlap (tile tuned by measuring, test keeps at least two spacings between shapes).
- 2026-12-14: Font library folders: RHINESTONE_FONT_LIBRARY_DIR can list several folders (':' between them), for a library split over more than one place; test added.
- 2026-12-15: Stencils: new control "Space between the stones" (1–3×, default 1): the stones of every letter move further apart while keeping their size, cards grow with them; saved in the project (optional field, older projects = 1); test added.
- 2026-12-15: The same "Space between the stones" control in the Rhinestone Font mode (stone fonts in the Text tool); test added.
- 2026-12-15: Pattern library: "Bandana paisley, whole shapes" (layout `paisleywhole`): the paisley field without shapes cut by the edge; the old preset stays; test added.
- 2026-12-15: Pattern library: "Bandana paisley, seamless repeat" (layout `paisleyseamless`): a whole number of tiles fits the area, so sheets repeat without a seam; test (a double-width sheet is the same sheet twice) added.
- 2026-12-16: SVG export: every stencil card, letter or motif is a group of its own (frame and holes together), so Design Space shows one layer group per letter; test added. Outline text is not split yet.
- 2026-12-16: Stencils: "Extra card height" (mm, default 0) for more room above and below the letters; test added.
- 2026-12-17: Spacing: a mm field for the distance between stone centres is always shown (typing switches to Custom); a value below the stone's minimum is held at the minimum with a note instead of an empty design; test added.
- 2026-12-17: Spacing: the mm field now takes the gap from stone edge to stone edge (holes), not centre to centre; stored values are unchanged.
- 2026-12-17: SVG alphabets (Bride etc.) gave 0 stones when RHINESTONE_FONT_LIBRARY_DIR listed more than one folder: the SVG alphabet loaders read the line as one path. Both now split it like the font loader; test added.
- 2026-12-17: Pen in a design with no template (0 stones, e.g. an empty Stencils text) said "Stone added" but kept nothing; it now starts an empty editable design. Test added.
- 2026-12-17: Import: the box shows the stone size found in the file (mm and SS) and the note under the size list says plainly that it does not resize the circles.
- 2026-12-17: Layers panel (phase 2 of the Cricut-like canvas): rename, hide, lock, order, group/ungroup; saved in the project file. ADR 0088.
- 2026-12-17: Bar for the picked object above the canvas (phase 3 of the Cricut-like canvas): size, centre, rotate, flip, arrange, duplicate, lock, hide, delete.
- 2026-12-17: Size and turn handles plus W/H/Rotate fields for the picked object (phase 4 of the Cricut-like canvas); the minimum stone gap is kept.
- 2026-12-17: Combine (Weld, Unite, Subtract, Intersect, Exclude) on shapes, with an outline boolean in the engine (phase 5 of the Cricut-like canvas, first version). ADR 0089.
- 2026-12-17: Text and Artwork can be made into shapes and combined (phase 6, first part, of the Cricut-like canvas).
- 2026-12-17: "Edit text" takes a text shape back to the Text tool in the same place (phase 6, second part).
- 2026-12-17: one "Selected object" panel instead of controls repeated per layer (phase 3, second part).
