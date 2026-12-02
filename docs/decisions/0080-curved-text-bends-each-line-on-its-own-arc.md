# ADR 0080: Curved text bends each line on its own arc

**Status:** accepted and built (2026-12-02) · Plan item 3.4 · Changes `warpPolylinesOnArc` (`src/lib/rhinestone-engine/geometry/textArc.ts`)

## Why

Found in the running app: two lines of text ("YOUR" / "NAME") with Curve at 0.6 gave a good first line and a crushed blob for the second. All lines shared one arc, and the lower line sat closer to the centre of the circle, so its radius (and its width) shrank (here from about 105 mm to 45 mm). The old comment called this "intentional"; nobody wants it.

## Decision

Lines are found by vertical overlap of their polylines. **Each line is bent on its own arc, measured across its own width**, so every line sweeps the same angle and keeps its length. The first line is placed exactly as a single line would be (the old results for one line do not change); a line below keeps its distance from the first at the centre of the text. A narrower line is centred under the wider one. Pure and deterministic, as before; curveAmount 0 is still an identity clone.

Rejected: keeping one shared arc but preserving arc length (the lower lines then sweep ever larger angles and curl into the circle at high values).

## Verified

`tests/textArc.test.ts`: the old 12 tests unchanged and passing; new tests for several lines (lower line keeps its width, first line equals the single-line result, spacing at the centre kept, different lengths stay centred, no NaN for four lines at curve 1, deterministic).
