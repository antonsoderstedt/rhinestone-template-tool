# 0140 · Studio 2.0 release checks and recovery

## Context

The pre-release audit exposed cases in which the preview, a saved revision and the cut could disagree. A structurally valid SVG could still be the wrong design. The old editor and the Studio route can be open at the same origin. The public Pages build and the private Worker have different library contents.

## Decisions

- Keep the existing millimetre engine and SVG writer. Carry exact word layouts in projects. If neither a usable layout nor the right alphabet exists, require intervention. Import visible solid SVG circles with their resolved paint. Pause exact import on ambiguous geometry, conditional rendering, effects and dashed contours. Never import only the easy part of a mixed, ambiguous list.
- Preserve individual stone edits by source anchor. Block production on unresolved edits until the user fixes the cause or explicitly resets the affected edits. Use the generator's repeat intervals and stock sizes, including accents. Include actual transformed hole extents in placement checks. Require confirmation for measured area overflow and distinguish it from an estimated guide.
- Limit document changes to editing views. Cancel provisional ink on multitouch. Keep local draft fields separate from committed revisions and guard navigation. Give clipboard images independent identities when project resource keys collide.
- Isolate Studio revisions from the legacy shared settings record. Read old backups and use workspace format 2 when Studio content is included so old readers can reject unfamiliar content. Retain the latest local revision for recovery from quota failures. Compare sync projections before restoring a full local copy of the same revision.
- Keep garment photos in local projects and explicit file backups. Leave them out of automatic sync and keep artwork required for production. The Worker rejects new Studio uploads with a garment photo on either side, including those from an older tab. Historical database backups remain readable. Local machine approvals do not transfer with a project. Require a new check when the operator changes machine, blade or material.
- Read backup tables in one database batch. Verify parts, identifiers and timestamps before accepting a snapshot. Reject timestamps over five minutes ahead of the server with an actionable error. Do not assign a different timestamp to the same body.
- Load the library independently of the editor. Apply admin edits, aliases and uploads to the private catalogue without replacing active text inputs. A Worker can also serve uploads without the optional private pack. The offline public site never requests them. Resolve CSS colour names from the same table in the browser and the packaging script. Generate the private compact catalogue from the files delivered for V1. Check coverage, alphabets and fonts against the staged files. Refuse missing originals or accidental private content in the public package.
- Keep release decisions explicit. A manual Pages build on main depends on reusable CI from the same revision and a validated public artifact. The private script accepts a local staging destination to test the package without provisioning a database or deploying.

## Verification and limits

Run type checking, lint, Vitest, a normal build and Playwright. Check both the private Worker on disposable storage and the public export at the repository base path. Tests under e2e/studio2-* include synthetic inputs so CI can run without private files. Set STUDIO2_TEST_INSTALLED=1 only for local tests with the private catalogue installed.

File backups can include sensitive images. Removing an image from future sync does not erase older remote copies. A downloaded backup is a separate recovery channel. Verify the intended production environment, access controls and restoration separately before rollout. Browser simulation cannot establish physical fit, stylus behaviour or cutter tolerance.
