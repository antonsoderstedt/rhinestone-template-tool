# ADR 0084: Pattern library and more all-over patterns

**Status:** accepted and built (2026-12-12) · the owner asked for reusable templates in SS6, SS8 and SS10: scattered, lines, diagonal, borders and more, in different densities

## Context

The Grid tool could cover an area with a grid, offset rows, a diagonal grid, diamond dots, scatter and a fade from the top. Looking at what is sold and
worn (magnetic scatter, swirl and wave templates on 8.5 x 11 in sheets; jeans with a tight grid, open dots, a few larger stones among small ones, and a
fade from the waist) the gaps were: lines and stripes, borders, fades from the other sides and from the middle, accent stones of a second size, and a way
to pick a ready-made one without setting five numbers.

## Decision

- Four new patterns in the engine (`lines`, `waves`, `border`, `radial`), a `style` for the choices only some patterns use, fades from all four sides and
  accent stones of a second size on any pattern. Details in `RHINESTONE_ENGINE_SPEC.md`.
- A pattern library (`allOver/patternLibrary.ts`): 22 entries in six groups, three densities, three sizes. The spacing is a number of **hole widths**, so
  an entry looks the same in every size ("same look") rather than the same millimetres. A sheet size (Letter, A4, 12 x 12 in mat) is optional.
- In the Grid tool: a browser with a live picture of each entry (the engine's own stones, not stored images), and controls for the choices of the pattern
  chosen. The choices are saved in the project (`generatorState.area.style`); a project without them opens as before, and unknown or out-of-range values
  are dropped rather than refused.

## Consequences

- Engine output stays deterministic and cuttable: every entry is tested in SS6, SS8 and SS10 and all three densities (no overlap, no tight gap).
- **SS8** has a vendor hole size that has not been measured (ADR 0004). SS8 templates are as uncalibrated as before and say so in the export.
- A mixed-size template (accents) is two stone sizes in one file, as the "two sizes" fill already is.
- Not built yet: motifs (hearts, stars, butterflies, flowers) repeated over an area, animal prints, seamless tiling for sheets joined side by side, keep-out
  zones along seams, a test patch per pattern, and packs of one pattern in all three sizes.
