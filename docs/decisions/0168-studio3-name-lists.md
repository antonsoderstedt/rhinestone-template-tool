# 0168 · Local name lists and independent project copies

## Context

Making team shirts by retyping a name can lose placement and other garment settings. A short name and a long name can also occupy different heights at the same width. Every copy needs a fresh layout and a check of both sides.

## Decision

The production panel offers a name list when a project contains text. One visible and unlocked text layer provides the template. Accept up to 25 rows from pasted text, UTF-8 CSV or tabular text. Multi-column input requires a single Namn or Name heading. Quoted fields can contain separators or doubled quotes. Blank lines are ignored. Invalid quoting, mismatched column counts, missing cells and excessive list sizes are reported before layout.

Call local `makeText` once per row with the template width, font, curvature and SS size. Copy the newly generated contours, normalised text and resolved font into the selected layer so an automatic script-specific font choice survives reopening. Keep all other fields, including placement, side, rotation, pair, material and colour. Check that each project reopens through `parseProject`, meets the project import byte limit and passes the full default `productionPlan`. Retain per-row errors and skip failed rows when preparing downloads. Yield between names so the operator can cancel. Pending or stale results cannot be opened.

Each valid result offers an individually downloadable Studio 3 JSON file and a separate open-as-copy action. The host saves the original before switching drafts. ZIP entries use an ordinal prefix and a sanitised filename so repeated names survive. Shared layers and photos stay referenced in memory until download. Split downloads at 32 MiB of uncompressed project JSON to limit simultaneous encoding. These are editable projects. No stock is withdrawn, no test result is applied and no cutter approval is inferred.

## Privacy and verification

The list stays in the current browser view. Project copies contain the full source project, including hidden layers and any embedded garment photo. The operator sees a reminder before download. Closing the view discards the working list. The workflow calls the same local fonts as the text editor.

`tests/studio3ProductionNames.test.ts` covers parsing, duplicate names, preservation of transforms, symbols, cancellation, byte limits and back-side failures. `tests/studio3ProductionPanel.test.ts` checks that opening a project requires an explicit action. `e2e/productionPlus.spec.ts` exercises real local text contours, a 25-row CSV, the downloaded archive and the draft handoff.
