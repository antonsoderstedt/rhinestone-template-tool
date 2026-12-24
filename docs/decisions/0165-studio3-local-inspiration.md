# 0165 · Studio 3 local inspiration and image proposals

## Decision

Crystal may open a panel and prefill a prompt or a local file via a versioned `IdeaRequest`. Opening a request does not generate artwork, save an upload or insert a layer. The editor receives local model availability separately and handles the final add or replace action. Reusing a saved reference sends the original file back through the same validation and analysis as any new upload.

Keep the inspiration library in its own IndexedDB database, scoped to the browser origin. Store thumbnail metadata and original files in separate object stores in a single transaction. Search operates on local names, collection, tags and optionally a saved generation prompt. Loading the library never submits searches or artwork to a provider. Local storage can be cleared by the browser, so the interface asks users to retain originals. There is no website import, account sync or project schema change.

The existing local bridge serializes model calls. Offer one or three images per explicit request. Translate once per batch, ask for one image at a time and retain up to six completed proposals in memory, including the source and settings needed to show them again. Cancellation stops new requests and discards late replies. Only an explicit save makes an image available after reload. A saved generated image includes its description. The reference used to draw it stays separate.

Keep the full-resolution existing-dot inspection ahead of ordinary image preparation. Composite the working raster against a contrasting background for transparent artwork. Use edge brightness and iterative class averages to suggest initial polarity and threshold. These are editable estimates. Optional margin trimming applies only to a copy and preserves its aspect ratio. Detail, fill and contour comparison uses the same sampled centres shown after insertion. The three-colour option uses the existing sampler's colour assignments on the fill centres. There is no separate cut geometry for the thumbnails.

## Verification

- `tests/studio3IdeasPlus.test.ts` covers light artwork, alpha, low contrast, crop boundaries, untouched source pixels, hole spacing, colour assignment, search and local storage failure.
- `tests/studio3IdeasPlusPanel.test.ts` checks versioned requests, user approval, sequential AI variants, cancellation, image reuse and guidance.
- `e2e/ideasPlus.spec.ts` exercises local file storage, reloading, reusing and deleting a synthetic transparent reference. AI status is simulated in this test. Model and cut verification are separate checks.
