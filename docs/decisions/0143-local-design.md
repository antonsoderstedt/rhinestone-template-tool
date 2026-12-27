# 0143 · Local design tools in Rhinestone Studio

Local branch, 2026-12-21

## Decision

Use the existing editor, project format, hole profiles and SVG planner. The Atelier proposes a design and waits for explicit placement. The motif engine constructs paths and fills in millimetres, reserves space for the material gap and enforces a combined count on mirror pairs. Its recipe and editable points travel with a layer. Replacing a layer regenerates the points, so the interface explains that manual edits will be lost and supports copying and undo. Locked, linked and tiled layers can only be copied.

The local text model interprets Swedish ideas as enumerated controls and a separate image prompt. Explicit dimensions and stone counts are parsed locally. Draw Things creates an optional image reference. Conversion runs through Studio's normal preview, which reports the resulting count and flags a budget overrun. Image generation can miss details. The count from the bitmap depends on the chosen interpretation and width. A click on Add confirms the import. The existing production checks and physical test-cut requirements still apply.

Store favourites, collections, normalized references and a style record in a dedicated IndexedDB on the local origin. Style words and preferences condition future proposals when selected. The models are not trained on the user's photos. Closing the window discards unsaved drafts. Clearing browser data also clears collections. Save a separate project file for important work.

## Operational boundary

The local Node launcher serves a production Next build at http://localhost:3031/rhinestone?tool=atelier. It listens only on 127.0.0.1 and mounts three same-origin commands under /_atelier. Cloudflare and static builds have no such endpoints. A local Ollama child must report cloud disabled and the expected Qwen3 4B digest. Draw Things runs offline with a pinned SDXL checkpoint, no credentials and a private temporary directory. Only installation fetches binaries and models. One generation at a time limits memory. Cancellation, timeout and disconnected requests release the job. Without the models the controls and collections work independently.

## Local setup for Apple Silicon

Use the prepared checkout and Starta-Motivateljen.command. If the machine is being set up from scratch, stop any previous instance before running the following from the repository root with Node and npm installed.

```sh
npm ci
node scripts/local-design/setup-text.mjs ../work/local-design/text
node scripts/local-design/setup-image.mjs ../work/local-design/image
NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SYNC_ENABLED=0 npm run build
npm run design:local
```

With local private catalog files present in public/design-library/studio2, also set NEXT_PUBLIC_STUDIO_PRIVATE=1 when building. Rebuild after source changes. The model directory is outside this checkout and can be overridden with STUDIO_MODEL_DIR. Use the same hostname and port for browser storage. Stop with Ctrl+C. Restart the launcher if Ollama stops. A different service on port 11574 will leave text generation disabled.

## Verification and rollback

Run npm run typecheck, npm run lint and npm test. Exercise text, a reference image, cancellation, save and reload, mirror pairs, replacement and undo in a separate browser profile. Read back the generated trial circles and keep physical approval unset until the material has been tested. Stop the local process to return to the original installation. Production, sync, project data and authentication settings are unchanged.
