# 0174 · Crystal on the canvas and local detail selection

## Context

Users looking at a design missed the assistant in the toolbar. In image conversion, small features such as eyes, line work and letter openings were easily lost, particularly at a fixed small width or after lowering the stone limit.

## Decision

The canvas hosts a separate, focusable Crystal button. An original illustrated character has idle, listening, thinking, review and blocked states. Pointer dragging and arrow keys move the button independently of the garment and the selected layer. Keep the toolbar and keyboard shortcuts. Opening Crystal focuses the prompt and leaves placement unchanged. Keep unsent drafts in memory per project, side and layer across tool changes. Switching projects clears them. Proposals require explicit acceptance. Recognized how-to questions can point to the relevant tool. An action still needs review. The character is outside the artwork, history, project JSON, optical renders and cut paths. Respect reduced motion.

Keep the original upload. Contrast adjustment and resampling operate on a local working copy. Composite alpha on the correct background for each polarity. The user can straighten a four-corner perspective and adjust a single broad warp with fixed edges. A separate optional [image generation step](0172-studio3-local-styles-and-composite-guides.md) reinterprets missing details and can invent new ones.

Keep a transparent pixel excluded even when a nearby feature is enhanced. Apply the mask in the same frame as the working image and the selected crop. When a measured perspective is reduced to a working raster, round the long dimension from the retained width and the measured aspect ratio at both projection and decode. A 40 × 1,200 mm print must still allow 40 mm width.

Manual selection, including keyboard selection, works without network access. Only an explicit request to find the eyes and mouth on the local Studio 3 server may send the prepared reference to the same-origin loopback bridge. On a Mac with Swift, [Vision face landmarks](https://developer.apple.com/documentation/vision/vndetectfacelandmarksrequest) provide possible regions. The short-lived helper receives the image on standard input and returns normalized areas. It stores no face templates. No identity matching is performed. If unavailable or inconclusive, try paired contrasts in the browser. Neither method guarantees a match. Show the source and let users correct all regions before placement.

Map these regions into the current crop, reserve faint detail candidates during portrait conversion, then allocate more of an optional density budget to the marked regions. Preserve the existing minimum spacing, physical size and preflight checks. Warn for narrow openings using the physical stone pitch. Exact point patterns keep their own workflow. No model serves as an authority on cut geometry.

## Verification

- `tests/studio3ImageDetail.test.ts` and `tests/studio3PortraitFocus.test.ts` cover image handling, region bounds, spacing and deterministic prioritization.
- `tests/studio3CrystalCases.test.ts` and `e2e/crystalCompanion.spec.ts` cover the command and guide paths, interaction and review.
- `e2e/imageDetail.spec.ts` checks the conversion flow. Keep physical testing separate from the software checks.
