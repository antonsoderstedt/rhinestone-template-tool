# 0157 · A separate local Studio 3 editor

## Context

Designers need to try an image at a useful physical size, inspect the stones on a garment and keep editing layers. The prototype must leave existing Studio 2 files, local drafts, the normal launcher and the deployed application available during evaluation. See the [research notes](../STUDIO3_RESEARCH.md).

## Decision

Serve the editor at `/studio3`. The macOS shortcut starts the local build on loopback port 3033. It checks a prototype-specific readiness response before opening the page. Studio 2 retains port 3031. A separate Ollama process uses port 11575 for the prototype. Both local builds can read the installed model files. Model operations go through the local bridge and remain optional. Keep model weights, private libraries, test images and generated projects outside Git.

Use one versioned project with front and back layers. Measure the garment from its top centre in millimetres. Keep undo and redo in the editor. Resolve visible layers per side, honour layer locks while editing and validate the combined geometry before emitting any trial sheets. Raster proposals and preview surfaces never supply the cutting geometry. Store only the accepted design in the project.

Keep Studio 3 drafts in the origin's own IndexedDB database, `rhinestone-studio3`. Restore a draft before enabling editing. Compare the revision and write in the same transaction. A stale writer saves a new copy. Report a failed save and offer a downloadable project. Validate imports and keep `.studio3.json` independent from the Studio 2 project format. A local browser draft can disappear if site data is cleared.

## Consequences

The prototype requires its own build and startup. Do not migrate existing projects automatically. Installation is described in the [local guide](../STUDIO3.md). The 3D preview estimates the garment surface. A successful geometry check still requires a physical test before production.

## Verification

Check the Studio 3 project, scene, placement and export suites. Exercise image import without model calls, save and reload, proposal insertion, undo and redo, downloads, and narrow screens in `e2e/studio3.spec.ts`. Check the separate launcher, optional local models and existing Studio 2 route on a Mac with the local assets installed. Records 0158 through 0163 describe the individual subsystems.
