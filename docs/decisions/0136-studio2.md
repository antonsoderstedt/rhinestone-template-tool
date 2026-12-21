# 0136 · Rhinestone Studio 2.0 editor and cut verification

## Decision

Add the editor at `/rhinestone/studio/` alongside the existing `/rhinestone/`. Keep the old URL and document reader available. The project is the common state for Design, Plagg and Strassvy. Each side of a garment has its own layers. The home dialog can resume a draft, start an example, import a file or open an existing revision.

The Next host owns workspace access. A same-origin frame contains the editor DOM, keyboard shortcuts, pointer capture and styles. It shares the host's trust boundary. Only constant markup and a validated base path go into the frame document. Loaded projects are data. The editor runs from the local build and has no dependency on a prototype server.

Use the application engine for imported art, hole profiles, calibration, basic SVGs and the independent sheet verifier. Designhjälp builds proposals locally and shows the original and the proposed result with dimensions, count and minimum clearance. Check nearby layers as well as the selection before accepting a proposal. Apply one history operation and preserve the original source for later restoration. Matching the opposite pocket creates an independent copy. A visual approximation on a garment cannot establish the physical size of a real pocket.

Production regenerates an inventory from the selected project geometry. Require the active measurement or an explicit project approval for the material, size and diameter. An unconfirmed size gives a trial file marked PROV. A failed geometry check blocks even a trial file. Plan sheets from the same holes that the user previews, read every exported circle back and verify the assembled result before offering the download.

See ADR 0137 for revisions, sync and transfer, ADR 0138 for private content, and ADR 0139 for editing individual stones.

## Build and verification

- `npm run dev` and `npm run build` build the runtime from `studio2/` via `scripts/build-studio2.mjs`. Run `npm run studio2:build` after changing those sources in a running development session. Generated files stay out of version control.
- On a private installation only, run `npm run studio2:catalog -- /path/to/design-library` and `npm run studio2:assets -- /path/to/studio5`. Set `NEXT_PUBLIC_STUDIO_PRIVATE=1` for the private build. The public build uses the generated designs and the built-in alphabet. Keep design-library and font-library out of the public artifact.
- Run `npm run typecheck`, `npm run lint`, `npm test` and `E2E_CHANNEL=chrome npm run test:e2e`. Run the additional canvas and private library checks described in ADR 0139 and `tests/studio2Catalog.browser.js` on an isolated local instance.
- Test the worker against a separate local database. Use the same build of client and worker. Retain the previous route, workspace backup and old database until migration and rollback are confirmed on the target installation. Local testing does not change the live site.
- For physical approval, verify a measured sample in the intended flock and the registration of adjoining sheets on the actual garment.
