# 0172 · Approved visual styles and two image references in Studio 3

## Decision

A saved style summarizes one to 24 explicitly selected Inspiration thumbnails. Favorites in the filtered view are suggestions. The user reviews the selection, analyses it and confirms before saving. A deterministic estimator compares sampled pixels with the median border colour, groups foreground colours and measures contrast, coverage and edge frequency. These measurements describe useful visual tendencies. They cannot identify a subject or teach a diffusion model new concepts.

Store only the summary in a versioned local profile. Derive the editable English style words from bounded numeric measurements and hex colours. Recompute the words on profile import to exclude untrusted prompts. Style words only enter a local image request when chosen and visible. A user can remove those words, forget the profile or start without a reference or style. Each operation preserves the Inspiration images. A separate opt-in profile transfer can restore copies of originals and their cards using a single IndexedDB transaction. Invalid entries or duplicate IDs prevent partial image imports.

## Two references

The installed Draw Things SDXL pipeline takes one image through the local bridge. Compose two sources into one visible 512 × 512 PNG before sending a request. The user can overlap the motifs, place them side by side or borrow colours from the second. Preserve source proportions, allow weight and order changes, and show the exact guide that the bridge receives. No extra model weights or external service are required. Generation starts only after confirmation. Draw Things can reinterpret or omit details from either source. A gentle repair suggestion follows the same confirmation path with a single source, editable prompt and initial strength of 30 percent. Such output is an estimate of missing detail.

Users can instead keep the two sources as independent layers without running any model. Reuse the individual conversions and spacing checks from decision 0169. A replacement uses the visible slot even after reordering and keeps the other image, its width and the chosen layout. Each AI variant made from a reviewed pair retains the two conversions, display order, layout and editable widths so a pinned result can restore its original pair. The AI history keeps the six latest results and one independently pinned comparison in memory. Explicit saving to Inspiration keeps a copy for later use. Preview pixels and temporary sources stay separate from project geometry and SVG export.

## Verification

- `tests/studio3IdeasNext.test.ts` tests feature extraction, portable profile validation, privacy boundaries, local storage, image contribution and deterministic compositing.
- `tests/studio3IdeasNextPanel.test.ts` exercises undecorated motif variants, clean restarts, pinned history and deliberate insertion.
- `e2e/ideasNext.spec.ts` uses synthetic images and local bridge fixtures to test explicit generation, the actual request payload, pinned comparisons, gentle repair and the two-layer route without an image model.
- A real local model smoke test separately checks whether Draw Things can process the guide. Image quality and physical cut calibration require human review.
