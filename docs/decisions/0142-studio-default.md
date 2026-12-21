# 0142 · One default editor for Rhinestone Studio

Accepted 2026-12-21

## Decision

Serve the same Studio 2 surface at the site root, `/rhinestone/` and `/rhinestone/studio/`. Keep other tools under `/workspace/`. Text and artwork shortcuts open the matching drawer. Each origin keeps its own storage and access rules.

## Existing work

A normal bookmark opens Studio 2 without a version choice. Earlier projects can be opened as copies. Saved generators, old asset links and share payloads may need the original engine. Preserve these specific links through `/rhinestone/recover/` with the original query and fragment. Do not copy, replace or delete records on navigation.

## Release and rollback

Check the entry points in the browser and verify the exact deployed revision on each host. Only the authenticated Worker includes the installed catalogs. The static release excludes them. To revert, restore the previous Worker version or redeploy the previous Pages artifact for the affected host. Keep project storage and backups intact.
