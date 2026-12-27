# 0178 · Local visual review and approved sequences in Crystal

## Context

A command parser cannot answer a visual question about a garment. A generative model may invent details, colour changes or locations. Keep the designer in control of what the model sees and what changes the project.

## Decision

- Add an optional [Qwen3-VL 4B](https://ollama.com/library/qwen3-vl:4b) to the private launcher. The explicit setup verifies the pinned manifest and each blob outside the repository. Future setup can recheck an intact installation without downloading it. Runtime starts the existing owned, cloud-disabled Ollama process on loopback. Vision requires both the pinned digest and the vision capability.
- Only the Studio 3 bridge on port 3033 accepts `POST /_atelier/vision`. It enforces the existing local origin, request size, concurrency and cancellation checks. Send one 512 × 512 PNG of the active garment side, the selected stone layer or a reference chosen by the designer. The optional short context describes the side, style and available operations. Omit file paths, project JSON, other tabs and original image metadata. A local garment photo can be part of the rendered side. The static app has no model route.
- Use [Ollama vision](https://docs.ollama.com/capabilities/vision) with [structured outputs](https://docs.ollama.com/capabilities/structured-outputs). An empty assistant reasoning prefix prevents the pinned model from exhausting the local response budget before JSON is returned. Bound the result length, reject incomplete replies and validate the data on return. Model prose is display data only. Repetition and visual mistakes remain possible.
- A review offers at most three actions selected by number from a list derived from up to six visible unlocked layers. Deduplicate conflicting categories. Derive the explanation of an actionable change from the chosen operation, since a model may describe a different edit. Use the editor to calculate the actual locations, collisions, material counts and previews. Keep the existing alternative of manual controls without a model.
- [Looks](0175-studio3-looks.md) use a separate full-garment preview camera so zooming into a pocket does not hide a multi-panel composition. [Eye placement](0176-studio3-eyes.md) preserves an existing pair when the model finds centres outside the rings. [Style memory](0177-studio3-memory.md) is an explicit choice. The designer starts a new image separately.
- The command parser recognises up to six explicit edits in sequence. Preserve quoted lettering and image descriptions. Apply each change to a temporary project, keep final checks against the original, and commit one history entry only after approval. Discard an invalid series without modifying the working design.

## Verification

Unit, integration and browser coverage live in `tests/studio3Crystal*.test.ts` and `e2e/crystalDesign.spec.ts`. Check model behaviour separately on the Mac with external browser requests blocked. In particular, compare saved project coordinates before and after an eye adjustment and confirm that a new subject can inherit the style without receiving the source image. The physical cut remains a separate step.
