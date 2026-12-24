# 0166 · Studio 3 production overview and local workshop

## Context

The editor shows one garment side at a time. A file can also include hidden layers, a mirrored pair and artwork on the other side. A quote for just the open side would undercount stock. A successful check of that side alone could hide a blocked transfer.

## Decision

`productionPlan(project)` validates the project and assembles both sides separately. Only visible layers enter the plan. It returns the stone totals grouped by size and colour, placements in garment coordinates, actual transfer rectangles, per-side issues and the set of trial files. Call it on explicit review. The same data shape supports the local assistant. Geometry errors identify the affected layers when available. One blocking error prevents all design downloads, including individual sheets. The editable project remains available.

Stones use the existing verified transfer planner from ADR 0158. The overview reads the exact padded millimetre dimensions, position and hole count from each returned SVG. Vinyl sheets include a 1 mm margin on each side and are reflected once around their common centre. The placement guide stays in wearing orientation. Its measurements describe the transformed artwork including the individual parts of a mirrored pair. X starts at the garment centreline. Y increases downwards from the top of the garment view. The preview can switch sides independently of the editor. Visible stones in photo and 3D use the optical diameter. The two-size all-over infill offers an optically scaled, dense colour sample against the garment tone before placement. The user can choose and swap both colours. The actual count and spacing come from the full garment layout and its budget.

### Workshop

Stock is keyed by size and normalised hex colour. Prices are in SEK per 100 stones or per square metre of flock and vinyl. A browser-local record stores available quantities, pricing, an optional article reference, reserve percentage and test results for the current material profile. Saved projects and design ZIPs contain no price list, inventory, trial notes or local approval token. Compare the stored value before writing to detect a stale editor. A storage failure warns the operator and keeps project export available.

Quantities multiply by the number of garments, then round the reserve upwards once for each stock item. The initial reserve is 5% and can be changed. The estimate includes rectangular sheet areas with margins. Reusable flock counts once when selected. Each copy needs its own vinyl. Unspecified prices and quantities remain unknown. Only an explicit confirmed withdrawal deducts the planned design quantity from all bins together. Reserve stones remain available. Downloads do not affect inventory. The operator can undo that withdrawal before closing the production dialog or editing local workshop values again.

### Test cuts

Generate a separate sample for each used SS size with three repeats of every diameter in the material profile. Send it through the same trial planner and SVG validation. The operator selects a measured result after a physical cut. Applying saved values is opt-in per export session. Reassemble with frozen centres and selected diameters, recheck all layer interactions and seams, and reject any change in count or coordinates. The original project remains intact. All output remains marked PROV. Stock estimates and the placement sketch are planning aids. Actual fit, pressure, transfer and registration still require physical checks.

## Verification

- `tests/studio3Production.test.ts` checks both sides, reflected placement, actual SVG dimensions, atomic rejection, trial samples and measured diameter changes.
- `tests/studio3ProductionMaterials.test.ts` covers stock and cost math, missing data, invalid records, stale writes and explicit withdrawals.
- `tests/studio3ProductionPanel.test.ts` covers shop interactions, opt-in trial values and jumping to issues on the other garment side.
- `e2e/productionPlus.spec.ts` exercises the browser workflow, including a trial download, persisted stock and a narrow viewport.
