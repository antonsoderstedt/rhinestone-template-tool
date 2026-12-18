# 0094 – Keep Auto opt-in after the stage F evaluation

2026-12-18 · Engine and editor reference 5bff668. No change to placement, spacing, export or the default engine.

## Decision and evidence

Keep Solid available at all times. Auto passed digital checks in 43 of 60 jobs. Solid passed 48. The maximum possible Auto approval is below the gate of 51 even before human review. Keep the Magic Flock / Cricut Maker profile in trial status.

The input manifest SHA-256 is `229cf76d81007a27191ba0cfcb9feb6d2c17b5d6246ea0f7edc34c35e646b58c`. Two runs gave identical placements, outcomes and scores apart from timings. The 60 new synthetic inputs span six groups of ten. They were created for this evaluation, with no tuning on this bank. Family-level separation from all previous font experiments is unverified. They do not represent a customer workload. Use a fresh independent bank for a new release decision after tuning.

| Group | Solid valid | Auto valid | Auto higher | Within 1 point | Solid higher | Median paired difference, points |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Wordmarks | 0 | 0 | 0 | 0 | 0 | — |
| Script | 8 | 8 | 4 | 1 | 3 | +1.3 |
| Rings and bands | 10 | 10 | 5 | 2 | 3 | +0.7 |
| Illustrations | 10 | 10 | 8 | 0 | 2 | +5.6 |
| Raster | 10 | 9 | 4 | 4 | 1 | +0.4 |
| Multiple colours | 10 | 6 | 6 | 0 | 0 | +5.7 |
| All | 48 | 43 | 27 | 7 | 9 | +2.5 |

Only pairs with two verified exports enter the last four columns. All 60 count for acceptance. Examples include F410 (+14.8), F307 (−14.0), F207 (−13.0) and F404 (−11.8). Disks are compared against the shared interpreted colour masks. This misses errors shared by both imports. Inspect the original alongside every pair.

The first 12 SVGs have filled glyph subpaths without explicit close commands. Browser fill closes them implicitly. The shared import reported empty areas. A separate close-command diagnostic produced 12 valid Solid and 10 valid Auto responses. F101 and F105 still stopped at final spacing.

F601, F604 and F610 had no valid Auto candidate. F501 and F605 stopped during final resolution of the required mix. The minimum model gap was 0.5079999999999947 mm for each. The planner had single-size candidates with larger margins, but the current comparison adapter checks the required mix before returning any option. Investigate candidate isolation and geometry rounding together. Preserve hard spacing and explicit locks.

On the 43 common successes, 6329 of 15752 Auto stones were SS10 versus 2786 of 16946 Solid stones. Post hoc separate SS6 and SS10 jobs yielded respectively 8/31/4 and 12/27/4 higher/similar/lower results with median differences of +0.17 and +0.04 points. The same five extra failures occurred. These are reruns of each layout. The equal-diameter array in the controls JSON is a separate sensitivity calculation on existing coordinates at 2.5 mm. The nominal array uses actual diameters without padding. Each pair is ordered Solid then Auto. Neither sensitivity calculation affects approval.

## Reproduction

From the repository root with the locked dependencies installed, run the following in a POSIX shell. Use a new directory per run. The report's narrative describes this frozen version. Review the narrative before reusing the template with another build.

```sh
out=$(mktemp -d)
node --import tsx scripts/evaluation/run.ts > "$out/base.json"
node --import tsx scripts/evaluation/run.ts small > "$out/ss6.json"
node --import tsx scripts/evaluation/run.ts large > "$out/ss10.json"
node --import tsx scripts/evaluation/report.ts "$out/base.json" "$out" "$out/ss6.json" "$out/ss10.json"
```

The runner uses the editor import and resolution functions separately so an Auto exception does not erase the Solid reference. Sharp decodes the frozen raster files. The browser uses ImageBitmap. The timings are descriptive Node observations after shared import, excluding proof verification. Browser latency qualification on a named 16 GB device is outstanding.

## Sessions and physical checks

Each reviewer uses a fresh offline copy, a different reviewer number, the blind tab only and a private browser profile. Collect the exported JSON responses before revealing results. Use one operator for the separate timed jobs, restart from the original in the editor and record active seconds, waiting, edits and completion in the prescribed order. Back up responses after each session. The files are for cooperative review, with no authentication or tamper resistance.

The trial ZIP lists exact sheet dimensions and upper-left origins. Each card repeats 120 holes per size with 11 alignment pairs. Verify scale, clearance, material and alignment by hand. F206, F301, F306, F401, F406, F506 and F606 have trial files. The other five preselected jobs remain blocked. Never replace a failed job with an easier one.

## Rollback drill

Build with `NEXT_PUBLIC_RHINESTONE_AUTO=off` to remove the entry point. Reload the editor. Open Artwork and load the heart SVG fixture. Verify the existing placement and absence of the comparison action. Rebuild with `pilot` or the variable unset. Reopen a saved v2 file and save a copy. Compare bytes, including the original source. Back up any unsaved changes before rebuilding.

Local exercise with Next.js and Chrome yielded 424 stones in the normal editor in each state and byte-identical F206 after reopening. The local optional font catalogue returned 404 during the SVG check. The drill did not depend on it. No public deployment or default change is part of this decision.
