# ADR 0075: The tool sizes an uploaded artwork itself, and fixes found in a walk through the Rhinestone studio

**Status:** accepted and built (2026-11-30) · **Date:** 2026-11-30

## Why

A logo uploaded at the fixed 100 mm looked bad at first sight whenever its strokes were thinner than a stone: the owner's script wordmark gave 47 stones with SS10, scattered and with half the letters missing.
The tool knew (it said "too fine" further down the panel) but the first thing the user saw was the bad result.

## Decisions

**The size is chosen on upload** (`chooseArtworkSize`, `artwork/autoSize.ts`; `sizingForSvg` and `sizingForImage` in the editor). The artwork is measured at 100 mm with the same analysis the advice box uses.
The size is the smallest one at which the detail survives for the chosen stone: never below 100 mm on the longer side, never above what the mat takes (280 mm), in whole 10 mm steps, with the artwork's own proportions.
If the chosen stone cannot keep the detail even at 280 mm, a smaller stone that can is used (SS16 on the script wordmark gives SS12 at 260 mm), and the panel says so. If not even the smallest stone fits, it is made 280 mm and the panel says some detail is lost.
Measured: the heart and the lips keep 100 mm; the script wordmark gets 170 mm with SS6 and 230 mm with SS10; the owner's logo 230 mm with SS10 (the advice box said 221 mm: the new size is the advice rounded up to 10 mm).
The size can be changed afterwards as before. It applies to SVG files and to pictures; ready-made shapes and library designs keep their own sizes.

**Width and height follow each other while the ratio is locked** (`linkedSize`). The generator uses the smaller of two scales when both are given, so a stale height silently overrode a new width: the owner typed 200 and nothing happened.
The artwork's own proportions are used, so the boxes always show what is made; turning the lock on fits the height to the width.

**Export dialog.** The file name box was squeezed to one letter by the buttons (the footer is now stacked), and the preview was empty because the file draws holes as 0.05 mm hairlines (the preview now draws them about a pixel wide; the file itself is unchanged).

**Hydration.** For a reader who has chosen Swedish, the translator changed "Loading your workspace…" before React hydrated it and React gave up on hydrating the studio (a red "1 Issue" badge in development). The loading texts now say `suppressHydrationWarning`.

**Swedish.** The status bar ("98 stones"), the selection panel and the manual tool hint were English in Swedish mode: now written through `t()`.

## Tried and not kept (the solid fill, ADR 0073)

Rows with a whole number of rows across each stroke (a row step measured against the stroke's own width) for lettering. On straight bars the rows came out even, but after the relaxation the result was the same as with plain rows
(a mutation that put the step back to a pitch passed every test), and on the owner's logo and on the heart band neither the measured order nor the number of empty places differed. Removed rather than kept as complexity without a measurable gain.
A stronger honeycomb pull (weight 2) and 100 rounds ordered more but opened holes; worse by eye.

## Not built, on purpose

**Several stone sizes in one design** (for example SS6 along the edge and SS10 inside). It would help: small stones follow a thin outline and a corner, large ones fill the middle, which is how many commercial templates look. The data model allows it (every stone has its own size and hole diameter),
but the layout, the relaxation and the collision rules all assume one hole size, and the cutting file needs a clearance per pair of sizes. It is a feature of its own, proposed as the next step for the fill.
