# 0187 · Studio 3 editable patterns

## Decision

Manual design and free Crystal geometry use the same millimetre compositor. The manual panel supplies a drawing directly. Opening, previewing, adjusting, saving and reopening a pattern requires no model request. The controls for physical row spacing and concentric rings are local settings outside the language model schema.

Each newly composed geometric layer stores a validated recipe alongside the accepted stone positions or closed vinyl rings in the existing Studio 3.1 format. The recipe captures the fitted primitive, shape controls, local frame, guide, negative masks, optional lasso, sizes, seed, spacing, allowance, fade and reflection. Recolouring retained parts preserves the original recipe. The project omits the model conversation and image pixels from this data. Existing files load without a recipe. Raster-derived stones and pre-existing flattened artwork have no recoverable parametric source.

## Behaviour

The user can adjust one layer under Mönster or Lager. The preview regenerates that part in its local coordinate system, applies the current position, width, rotation, reflection and pair, then checks physical clearance against the garment and neighbouring pieces. Protection masks, the locked-fill guard and the scene checks still apply. Only acceptance replaces the layer. Saving and exporting before acceptance always uses the previous placement. Manual edits to individual stones may be replaced when rebuilding a pattern. The editor states this before application.

Named favourites save up to 32 recipes on the current browser origin, with no garment dimensions or hand-drawn zones. They are separate from the project archive. Choosing a favourite reapplies it on the current garment.

## Checks

- `tests/studio3Pattern.test.ts` exercises physical pitch, symmetrical closure, guided rows, mixed sizes, lasso and cutouts, transforms, obstacle avoidance, rigid vinyl geometry, serialisation and immutable edits.
- `tests/studio3PatternPanel.test.tsx` exercises the manual browser controls, local favourites, preview, post-load editing and invalid placement.
- The separate physical template calibration and test cut remain the owner's checks.
