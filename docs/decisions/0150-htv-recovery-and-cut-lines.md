# 0150 · Recover HTV edits and verify cut lines

## Decision

Start a separate recovery slot each time a document is opened, including in another tab. Compare the layers, garment and project name with the state at opening. Merely loading history, selecting a layer or zooming leaves drafts alone. Keep the legacy recovery slot readable. Offer all nonempty drafts on the blank canvas with name, layer information and time. Restoring opens an independent document. A confirmed save retires only that editing session’s slot. Failed durable writes warn the user and keep the tab copy when storage permits.

Capture the complete saved record when it opens. Compare it with the latest version at save time, including equal timestamps. Preserve the other version and save a named copy when the record changed or disappeared. Serialize concurrent HTV saves using Web Locks where available. Retain the workspace’s existing comparison before writing on all browsers.

Check the current layers, geometry, canvas, garment, selection and both history stacks before accepting an HTV record from a backup or sync. A bad record is skipped individually. The exchange format intentionally omits undo history. Bound generated names, including suffixes, and parse the actual exchange file before offering it for download. Protect locked layers during deletion in the reducer.

Resolve text using the same curved outlines as the editable preview. Convert the final SVG into cut lines in millimetres with cleanup disabled. Use the existing vector PDF writer, preserve the mirrored placement, registration marks and weed margin, and include a 50 mm check square. Keep clipboard and file errors independent. Production status distinguishes missing geometry, fit or mirror warnings and exportable designs. The SVG remains the cutting file. A real test cut is a separate material check.

## Follow-up from the independent review

Enforce locks on single, batch and palette updates in the reducer and disable editing in the inspector. Measure visible contour points after transformation for placement checks and export. A completely hidden outline cannot produce a cut file. Preserve the press order of overlapping colours in the ZIP and the preview. Only reuse an earlier press step when the new layer clears the bounds of every intervening step. This conservative check may produce an extra file for shapes with overlapping bounds that never touch.

## Verification

The HTV integrity and output tests cover file boundaries, individual backup and sync rejection, revision conflicts, locks, draft isolation, cut line transforms and PDF dimensions. The local browser scenarios exercise project navigation, two tabs, Swedish and English exports, long imports and selected font contrast under keyboard focus.

Regression cases cover a rotated 200 mm disc, hidden subpaths, inspector controls on locked layers and an overlapping red, black, red stack that requires three aligned press files.
