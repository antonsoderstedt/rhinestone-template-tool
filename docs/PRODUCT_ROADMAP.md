# Product Roadmap — Rhinestone Template Tool

> [Studio 3 · Plan efter referensgranskningen](STUDIO3_TEKNIKPLAN.md) prioriterar detaljåtergivning, egna mönsterdelar och passning mellan plaggdelar och material. Modultabellerna nedan beskriver den äldre studion och uppdaterades senast 2026-08-30.

> **Note on scope (added 2026-08-30):** This document predates HTV Studio (`/htv`) entirely — a second, fully separate studio for heat-transfer-vinyl garment design, with its own state, canvas, garment mockup photos (tee/oversized/cropped tee/hoodie/tote, front/back/left/right), placement zones, and image-trace engine. See `docs/PROJECT_HANDOFF.md` and `app/htv/` directly; this roadmap only tracks Rhinestone Studio's modules below. Sections G and C were also corrected during this pass — check the module tables directly rather than assuming parity with this date.

---

## 1. Product Vision

A professional rhinestone template generator for **Cricut Maker + Magic Flock** that produces production-ready SVG templates from text, logos, uploaded SVG files, and eventually images.

Every exported hole is a real vector `<circle>` sized in mm. The tool handles the full workflow from design input through physical calibration to final Cricut-safe export.

---

## 2. Target Users

| User | Primary need |
|---|---|
| Small business owners making rhinestone apparel | Fast, reliable templates without Illustrator expertise |
| Cricut users | Downloadable SVGs that import correctly into Cricut Design Space |
| Merch designers | Text-to-rhinestone and logo-to-rhinestone pipelines |
| Brand owners | Repeatable rhinestone graphics from brand assets |
| **Smooch internal workflow** | Logo/lip-icon templates, SS6/SS10 test files, merch-ready exports |

---

## 3. Final Product Modules

### A. Text-to-Rhinestones

| Status | Feature |
|---|---|
| ✅ Done | Dot Matrix Text (5×7 bitmap font) |
| ✅ Done | Built-in Vector Outline Text (stroke font, A–Z, 0–9) |
| ✅ Done | Outline / fill / outline-fill modes |
| ✅ Done | Multiline, letter spacing, line spacing, alignment, scaling |
| ✅ Done | Real font outline extraction from glyph contours — bundled OpenType fonts (`loadOutlineFont`, `layoutTextToOpenTypePolylines`), real filled letterforms, not just the legacy stroke font |
| ✅ Done | TTF/OTF/WOFF/WOFF2 font upload — `app/fonts/page.tsx` "Bulk upload fonts" (file picker, `accept=".woff,.woff2,.ttf,.otf"`); 3,694 fonts synced from local zip imports at last check |
| ✅ Done | Font picker — `FontPicker.tsx`, multiple licensed families (Archivo Black, Oswald, Black Ops One, Lilita One, Bitter, more), each with license/source metadata |
| ✅ Done | Curved / warped text (arc/dome/valley) — `warpPolylinesOnArc`, `src/lib/rhinestone-engine/geometry/textArc.ts`, added 2026-08-30, wired into both studios |
| 🔜 Planned | Centerline mode (single stroke down glyph centre) |
| 🔜 Planned | Better kerning and pair-adjustment tables |

> **Corrected 2026-08-30:** the four items above were all marked "🔜 Planned" while fully built and working — verified against source and the running Fonts page (`/fonts`), not assumed from this document.

### B. Logo/SVG-to-Rhinestones

| Status | Feature |
|---|---|
| ✅ Done | Safe SVG upload (raw SVG never rendered) |
| ✅ Done | Primitive parsing: line, polyline, polygon, rect, circle, ellipse |
| ✅ Done | Path parsing: M/L/H/V/Z/C/S/Q/T commands |
| ✅ Done | Curves and transforms |
| ✅ Done | Polyline cleanup (dedup, simplify, remove tiny shapes) |
| ✅ Done | Physical size controls (targetWidthMm / targetHeightMm) |
| ✅ Done | Fill mode (grid, offset-grid inside closed shapes) |
| 🔜 Planned | Before/after cleanup preview |
| 🔜 Planned | Per-shape fill/outline mode selector |
| 🔜 Planned | Arc command (A) expansion in the parser |
| 🔜 Planned | Layer and group support |
| 🔜 Planned | Auto-fix guidance for unsupported SVG features |
| 🔜 Planned | Logo-specific density presets |

### C. Image-to-Rhinestones

| Status | Feature |
|---|---|
| ✅ Done | PNG/JPG/WEBP/BMP/GIF upload — Rhinestone Studio's own "Artwork" tool, not just HTV Studio |
| ✅ Done | Threshold / silhouette mode (`imageThreshold`, `imageInvert` in `EditorState.ts`'s `svgTool`) |
| ✅ Done | Fill sampling from image regions, incl. multi-color (1–4 colors with a palette) — `createRasterArtworkTemplate`, `src/lib/rhinestone-engine/image/rasterArtworkTemplate.ts`, unit-tested (`tests/rasterArtworkTemplate.test.ts`) |
| ✅ Done (HTV Studio) | Separate edge-detection/vectorization path for silhouettes (marching-squares contour tracer, `src/lib/rhinestone-engine/imageTrace/imageTrace.ts`, unit-tested) — HTV-only; conceptually distinct from Rhinestone Studio's color/luminance-sampling approach above, not a gap to "wire up" |
| ❌ Not started | Background removal |
| ❌ Not started | Manual correction after vectorization |

> **Corrected 2026-08-30:** this section previously said image-to-rhinestones was entirely unbuilt, then (still wrong) that it was HTV-only. In fact Rhinestone Studio has had its own complete, tested raster pipeline (`createRasterArtworkTemplate`) the whole time — verified live via the "Artwork" tool. Checked directly against source and the running app this time, not assumed from an older note.

### D. Manual Editor

| Status | Feature |
|---|---|
| ✅ Done | Add / remove individual stones |
| ✅ Done | Undo / redo history |
| ✅ Done | Stone list with click-to-select |
| ✅ Done | Add stone by typing X/Y mm coordinates |
| ✅ Done | Click-on-canvas to add a stone (Pen tool, freehand/grid/row modes) |
| ✅ Done | Drag / move stones on canvas (Select tool, verified 2026-08-30) |
| ✅ Done | Multi-select (marquee drag and shift-click) |
| ✅ Done | Delete selected stones |
| ✅ Done | Duplicate / clone selection (Cmd/Ctrl+D), copy/paste (Cmd/Ctrl+C/V) |
| ✅ Done | Snap to grid (grid toggle, visible as a Pen-tool guide) |
| ✅ Done | Align tools (centre horizontal/vertical) and distribute (horizontal/vertical) |
| ✅ Done | Zoom / pan canvas |
| ✅ Done | Keyboard shortcuts (undo/redo, select-all, duplicate, copy/paste, delete, escape) |
| 🔜 Planned | Brush mode as a distinct paint-add/paint-remove mode (today's Pen tool covers add; a dedicated erase-brush is still open) |
| 🔜 Planned | Persistent collision warning highlights while editing (readiness panel surfaces warnings, but not a live highlight on the offending stones) |

> Corrected 2026-08-30: this entire section was marked "🔜 Planned" here while actually fully implemented behind the "Make Editable" toggle — verified live (marquee-select, single-stone drag, Pen-tool click-to-add all confirmed working). Don't trust this document's status column over the running app; when in doubt, click "Make Editable" and try it.

### E. Calibration + Material Profiles

| Status | Feature |
|---|---|
| ✅ Done | Magic Flock + Cricut Maker provisional profile |
| ✅ Done | Multi-size calibration sheet generator |
| ✅ Done | Calibration workflow UI |
| ✅ Done | Hole diameter overrides per stone size |
| ✅ Done | Saved calibrated profiles (browser localStorage) — `app/components/CalibrationWorkflow.tsx`, `app/lib/workspaceVault.ts` |
| ✅ Done | Profile approval gate — `CalibrationProfile.approvedAt`; `checkExportReadiness` blocks export when unapproved; approve/unapprove in both `/setup` and `/settings` |
| ✅ Done | Profile import/export as JSON — `CalibrationWorkflow`: Export JSON / Import JSON |
| ✅ Done | Active profile switching from `/settings` — Calibration Profiles section added 2026-11-04 |
| 🔜 Planned | Per-cutter profiles (Cricut Maker, Explore, Silhouette) |
| 🔜 Planned | Per-material profiles (Magic Flock, HTV, leather) |
| 🔜 Planned | Scale compensation and kerf compensation fields |
| 🔜 Planned | Calibration history log |

### F. Export System

| Status | Feature |
|---|---|
| ✅ Done | Cricut-safe SVG export (real `<circle>` elements, mm units) |
| ✅ Done | Physical mm sizing |
| ✅ Done | Export readiness QA (blocks download when not ready) |
| ✅ Done | Include/exclude guide box and labels |
| 🔜 Planned | Project JSON export/import |
| 🔜 Planned | PDF preview export |
| 🔜 Planned | Export presets (filename templates, padding defaults) |
| 🔜 Planned | Multi-template cut sheet layout |
| 🔜 Planned | DXF export (optional, later) |
| 🔜 Planned | Versioned export history |

### G. Project System

| Status | Feature |
|---|---|
| ✅ Done | Save / open projects ("My Designs" page, both studios) |
| ✅ Done | Browser localStorage persistence (`app/lib/workspaceVault.ts`) |
| ✅ Done | Project JSON import/export — Rhinestone Studio topbar Save / Open (`.json` file round-trip) |
| ✅ Done | Template library (curated starting points + user saved designs, `TemplateLibraryPanel`) |
| ✅ Done | Duplicate project (template library "Copy" action) |
| ✅ Done | Autosave with restore prompt (900ms debounce; autosave entry in library; restore dialog on load) |
| ✅ Done | Open recent menu — both topbars show last 5 designs with one-click load (added 2026-11-04) |
| 🔜 Planned | Export history |
| ❌ Not started | Cloud saved projects (requires auth) |

### H. SaaS / Commercial Features

| Status | Feature |
|---|---|
| ❌ Not started | Auth / login |
| ❌ Not started | User accounts |
| ❌ Not started | Free / pro tier limits |
| ❌ Not started | Payments (Stripe or Paddle) |
| ❌ Not started | Saved templates per account |
| ❌ Not started | Template marketplace |
| ❌ Not started | Admin dashboard |
| ❌ Not started | Usage tracking |
| ❌ Not started | Onboarding flow |
| ❌ Not started | In-app help documentation |

> **Do not begin SaaS features until physical Cricut QA is complete and the core product is validated.**

### I. Smooch-Specific Workflow

| Status | Feature |
|---|---|
| ✅ Done | Cricut Test Pack (generic) |
| ✅ Done | SS10 calibration workflow |
| 🔜 Planned | Smooch logo preset |
| 🔜 Planned | Smooch lip icon template |
| 🔜 Planned | SS6 / SS10 Smooch-specific test files |
| 🔜 Planned | Merch-ready export presets (naming, padding, sizing) |
| 🔜 Planned | Brand preset (Smooch asset library) |
| 🔜 Planned | Smooch product test pack |

---

## 4. Near-Term Roadmap

### Beta Phase — Physical Validation (Do This First)

These are not code tasks. They block everything else.

1. Open app (`npm run dev`)
2. Download Cricut Test Pack → open in Cricut Design Space → verify mm dimensions
3. Cut calibration sheet on Magic Flock → measure actual hole diameters
4. Enter measurements in Calibration Workflow → apply → re-cut
5. Validate SS10 hole size for Smooch stones specifically
6. Test Smooch logo SVG upload → adjust cleanup → validate template
7. Record best diameter per stone size and update material profile

### Next Build Sprints (After Physical QA)

| Priority | Sprint |
|---|---|
| ~~1~~ | ~~Project JSON import/export~~ — ✅ shipped |
| ~~4~~ | ~~Saved calibrated material profiles~~ — ✅ shipped |
| 1 | Before/after SVG cleanup preview |
| 2 | Smooch logo/lip-icon workflow improvements |
| 3 | Multi-size batch export (cut sheet with multiple designs) |
| 4 | Per-shape fill/outline mode selector in SVG upload tool |

### J. UX / Studio Layer (added 2026-11-04)

| Status | Feature |
|---|---|
| ✅ Done | `/setup` in GlobalTopNav (was absent) |
| ✅ Done | Dark-theme port of `/setup` page and `WorkspaceModeBanner` |
| ✅ Done | Setup & Calibration card on home page + hero CTA |
| ✅ Done | Template library as bottom drawer (was full-screen right overlay) |
| ✅ Done | Canvas-first layout — single right panel replaces dual side panels |
| ✅ Done | Generate / Inspect tabs with auto-switching based on active tool |
| ✅ Done | Canvas action strip — tool hint + contextual "Make Editable" CTA |
| ✅ Done | Open recent menu in both Rhinestone and HTV topbars |
| ✅ Done | `canvas \| garment` surface toggle in Rhinestone topbar (matches HTV) |
| ✅ Done | Calibration profiles section in `/settings` |
| ✅ Done | Dynamic calibration-aware status banner in HTV Studio |
| 🔜 Planned | Brush erase mode (paint-remove stones) |
| 🔜 Planned | Live collision highlight on offending stones |

### Later

| When | What |
|---|---|
| After Editor v2 | Real font upload (TTF/OTF) |
| After font upload | Image-to-rhinestones |
| After physical validation | SaaS accounts and payments |

---

## 5. What Not to Build Yet

Until physical Cricut QA is complete and the core workflow is validated on real material, **do not prioritize:**

- Auth and user accounts
- Payments / billing
- Database / cloud storage
- Template marketplace
- Image-to-rhinestones pipeline
- Advanced AI features
- Full SaaS infrastructure
- Complex font file parsing

These features add engineering cost and operational risk before the core product is confirmed to work reliably in the real physical cutting workflow.

---

## 6. Product Success Criteria

The final product should let any user complete this full workflow without external tools:

1. Create a rhinestone template from text **or** upload a logo SVG
2. Choose stone size (SS6 / SS8 / SS10 / SS12)
3. Set physical dimensions in mm
4. Choose outline / fill / outline-fill mode
5. Preview the rhinestone result in the browser
6. Manually add, remove, or move stones as needed
7. Validate export readiness (zero blocking issues)
8. Download a Cricut-safe SVG
9. Import into Cricut Design Space with correct mm dimensions
10. Cut on Magic Flock with correctly sized holes
11. Place rhinestones — they snap cleanly without force
12. Calibrate hole sizes from measured test cuts and save the profile
13. Reload a saved project and continue editing

---

## 7. Known Risks

| Risk | Mitigation |
|---|---|
| Cricut Design Space SVG scale import | Physical QA first; use explicit `width`/`height` in mm on root `<svg>` |
| Magic Flock hole diameter variance | Calibration sheet + workflow already implemented |
| SS stone supplier variance | Per-supplier profile support in roadmap |
| Complex SVGs may not parse | Cleanup controls + before/after preview planned |
| Fill mode too dense for real cutting | Test at `safe` and `loose` presets; document recommended preset per use case |
| Real font parsing is non-trivial | Deferred; built-in font proves pipeline |
| Image-to-rhinestones is a large separate track | Scoped out of core product until v2+ |
| SaaS infrastructure risk | Deferred until core product is physically validated |
