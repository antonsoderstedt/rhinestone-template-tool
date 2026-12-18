# 0093 – Make Auto an explicit, reversible comparison session

2026-12-18, based on 4c647b5. Trial only.

## Decision

Open Auto from the artwork properties in a separate dialog. Start with the loaded
source and the width in millimetres. Retain the existing manual editor and generator.
A standalone build uses the same component and computation with ten SVG examples.
The left panel can show Solid, an unedited stage D proposal, or a previous selection.
The right panel shows the editable proposal. Stage E leaves the stage D ranking intact.

Keep the worker and its cancellation semantics separate from the shared legacy
worker client. The latter can serve multiple independent consumers and retry on
the main thread. An Auto session has exactly one owner and cancels superseded work.
An explicit abort or a failed calculation leaves the previous geometry intact.
The selected and alternate layouts cache the different part treatments. Local swaps
reuse them and revalidate the whole assembly. A new source or width is a fresh job.

Use an independent schema v2 envelope for Auto. Keep a version 1 input verbatim
on migration and never write it back. Frozen manual and editable lists load directly.
Generator-only v1 projects without a stored list stay in the regular editor. Saving
and reopening Auto files is handled by the Auto controls. An undo stack is local to
the open session. Do not silently reapply edits to a different source.

Only offer a digital trial ZIP. Group by colour and size before splitting onto
square mats. Read a strict subset of the generated SVG back independently,
undo horizontal mirroring and offsets, then recheck holes and visible stones
across the entire assembly. A zero rotation convention is sufficient for these
square sheets. The manifest includes mapping data, nominal diameters, provisional
registration tolerance and blank measured diameters. It confers no calibration status.

## Reproduce

After npm ci, use the following commands.

```sh
npm run dev
npm test -- --maxWorkers=4
npm run typecheck
node --import tsx scripts/build-auto.ts > auto.html
node --import tsx scripts/verify-auto.ts > auto-qa.json
node --import tsx scripts/compare-sizes.ts > compare-d.json
```

Open /rhinestone and use Artwork, upload an SVG and choose Auto. The portable
build uses a Blob worker and requires a browser that supports workers. Raster
input uses createImageBitmap and OffscreenCanvas for decoding only.

## Scope of verification

The fixture run measures 30 SVG and pair combinations. It verifies all available
primary, mandatory, rim, detail and mono choices on mirrored 105 mm sheets.
Some policies resolve to the same geometry. The microbenchmark collects 30 local
colour changes with locks and 30 split/readbacks on an existing 5,000-stone list.
It measures Node process peak RSS over the whole run. These figures do not qualify
as browser generation timings for a 5,000-stone design. The 25,000-stone test,
proof of physical alignment and calibrated production remain open.

A local row here means the selected stone and two nearly opposed neighbours of
the same size and part. Straightening moves the middle stone to the midpoint.
Opening locks protect detected free disks. Other semantic features and the
effect on visual rhythm still require operator review.
