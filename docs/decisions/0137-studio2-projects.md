# 0137 · Project storage and transfer in Rhinestone Studio 2.0

## Decision

Use the same `rhinestone-studio-2.0` document in project files, IndexedDB and the workspace. It contains both garment sides, editable layers, the images they use and production settings. The editor checks catalogue references, geometry and image decoding before opening the document. Transferred projects keep measured hole diameters and require a new physical approval. An older design can still depend on a particular licensed font or catalogue item being available on the destination device.

Each custom hole approval also records a local machine token. Changing the active profile or requesting a new physical test invalidates that token across open tabs and saved projects. Returning to a previous profile cannot revive earlier tests. The editor checks the token again before verification and download. Sync and workspace backups remove project approvals and tokens while retaining the measured diameters. Older approvals without a token require a new test cut.

A new IndexedDB database called `rhinestone-studio-2` holds the active local revision and the preceding distinct revision per design. A read/write transaction compares the expected revision ID before it replaces an entry. Named copies, imported files and recovered versions get new design IDs. Thumbnail generation is optional. The editor can still download a project file if browser storage fails.

After a successful local commit, save the latest revision to the optional `studio2Designs` collection in the workspace vault. Preserve the existing fields when writing only that collection. A competing revision, unreadable vault or failed readback prevents a success indication. The local revision stays available in My Projects. If localStorage fills up, the workspace backup and cloud may contain an earlier revision. Download a project file from the editor to keep the current work.

The private build uses the existing sync manager and a new `studio2` item kind. It uses the same server revision check, verified receipts and conflict journal as other designs (ADR 0132). A positive sync label requires a receipt for the active revision. The Worker and client must both support this kind. Public builds save locally.

My Designs lists vault snapshots and includes them in the existing backup format. Old backups remain readable. Restoring a backup keeps the newer revision of each design. Opening a linked design with different local and workspace versions asks the user which to open. Opening the workspace version retains the previous local snapshot for recovery. The journal also offers independent conflict copies.

## Migration

Read the v1 template library and autosave on request. Transfer frozen stone coordinates, offsets, hole diameters, sizes, colours and locked or hidden layers. Designs without a saved stone list stay in the original editor. Read the Studio 4 and 5 prototype databases without upgrading them. They must be on the same origin. A file import supports the older `studio-2`, `studio-4` and `studio-5` formats. No migration writes to the original project.

## Verification

Run the Studio 2.0 project, workspace backup and sync tests in Vitest and the `e2e/studio2-vault.spec.ts` Playwright suite. The tests use isolated browser contexts, synthetic project files and a local Miniflare D1. Live Access, production retention and material calibration require separate verification.
