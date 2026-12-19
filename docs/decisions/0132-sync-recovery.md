# 0132 · Recovering simultaneous saves

## Decision

Keep the existing D1 tables and extend the optional local sync receipts. A successful upload requires a JSON acknowledgement with the requested revision. A redirect to a sign-in page cannot count as a save. Server reads join the item and its ordered parts in a single snapshot. They reject missing parts. A retry at the same time is accepted only if its data and deletion status match exactly. A different payload at the same instant returns HTTP 409, including for a client that sent no expected revision.

A browser migrating from time-only records compares uncertain ties against the full remote item. The server version stays active after a tie. A differing local edit must first be saved and read back as an independent conflict copy. Without space to do this the item remains unchanged. A remote deletion at the same time also preserves the local design. Versions discarded before this change cannot be reconstructed. The unchanged fast path uses the local revision, length and existing change detector. This is a cache, not a proof of file integrity. Deploy the new Worker with the new client and refresh old tabs.

My Designs can package readable versions of designs and profiles as a standard backup with new ids and names. Restoring that file twice is idempotent and keeps the originals. Profiles require a new test cut. The raw conflict download remains available for separate files, preferences and malformed records. Normal backups check that their contents can be parsed before recording a successful backup reminder. The browser cannot confirm that a download was actually saved.

## Checks

Use the sync, workspace backup, Worker and storage tests. Include interrupted requests, clock ties, a competing tab, a full store, malformed records, retry after reconnect, reimport of the same download, a chunked item and restoration from simulated R2 into a separate Miniflare D1. These exercises do not certify Access roles, real R2 retention or production recovery.
