# 0130 · Browse private designs by spacing and finished size

A nominal library width may differ from the actual imported hole bounds. A copy with sufficient spacing may need more room. Import now audits the compact design that the picker will open. Existing private builds can run `node_modules/.bin/tsx scripts/audit-design-library.ts out/design-library --index-copy` **after** copying assets. Without the flag the audit only reports totals. Keep the index and drawings private. The former index format and uploaded assets remain usable with an unchecked label.

Classify designs using the existing default material edge gap and the import review from ADR 0119. Offer a wider copy when reading its exported SVG confirms the gap, hole count and diameters. Keep the source untouched. Wider copies are opt-in. The size filters use the measured copy if available and omit unaudited entries. These dimensions include hole radii and exclude page margins. Checks saved with a different default gap are stale. Always re-evaluate the selected SVG in the editor.

Distinguish unknown hole sizes, unavailable corrections and unusually large copies. Review a proposed width increase over 25% or either dimension over one metre. These are adjustable product heuristics to draw attention to possible near-duplicates and mat fit. They do not prove an error or authorize deleting, shrinking or moving any hole. The material profile, actual machine and transfer remain separate checks.

Local audit covered 2,653 entries, 929,946 holes and 1,249 wider copies. File bytes and original index fields were compared against the unmodified library. Tests cover dimensions with mixed radii, stale audits, duplicate loss, group filters, decimal input, opt-in correction and opening an unchanged original.
