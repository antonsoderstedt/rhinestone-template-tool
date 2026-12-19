# 0129 · Garment patterns and transfers

Grid has a separate collection for cut sheets. Reusing the manual area generator's clipped fields would reset row parity, accent positions and random placement at each boundary. Save the new id and switches on the existing area style. Keep manual controls, a smaller manual preset selection and all old project decoders. No change to Auto, the garment planner or files already on disk.

Each repeat has a finite unit cell. Place stones in that cell, checking the opposite sides and corners as well as local neighbours. Then copy the cell an integer number of times. The editor's width and height are limits. The physical bounding box of the holes, the SVG page with padding, and the distance between placements are different quantities. Only the last is a registration step. Do not fit the cut file to the mat by scaling it. Tape edges may need trimming around interlocking rows.

The cell design is evaluated at the selected pitch. A periodic grid stays fixed during calibration. Reject invalid spacing at export instead of nudging individual stones. For intact prints the SVG verifier checks the actual calibrated, rounded coordinates across the joins as well. Patterned transfers are valid for identical, unmodified copies only. A tape guide is an independent print document. It has no cut layers. For a garment fade, create one panel, then partition it for cutting. For a mixed layout, split by stock and use the offsets from the shared layout before repeating the combined design.

## Design evidence

- The supplied denim close-ups distinguish regular fields, staggered stones, sparse accents and a waist fade. [Harper’s Bazaar](https://www.harpersbazaar.com/uk/fashion/a74437311/best-embellished-party-jeans/) shows embellished denim in retail. [Miss Me](https://www.missme.com/products/naija-wing-bootcut-jeans) informed the winged pocket design.
- The [Planet Rhinestone square](https://planetrhinestone.com/products/rhinestone-paisley-bandana) informed the two rails, four turning borders and sparse alternating interior of the scarf. 22 inches is approximately 559 mm. The new paths were drawn for this collection.
- Available templates include [staggered sheets](https://www.etsy.com/listing/1677158073/rhinestone-honeycomb-sheet-bundle-ss6), [leopard](https://www.etsy.com/listing/1750436368/rhinestone-leopard-pattern-templates), [checks](https://www.etsy.com/listing/808013290/checkers-rhinestone-template-ss10) and [border boards](https://www.etsy.com/listing/1451620892/rhinestone-templatepattern-board). These are examples of supply, not sales estimates. Several linked listings could not be opened directly.
- The [Magic Flock and tape workflow](https://www.therhinestoneworld.com/Magic-Flock-12x15-Foot-Roll--Transfer-Tape-Bonus-Bundle-_p_24310.html) motivated an independent paper aid for the next pickup.

See tests/garmentPrints.test.ts and tests/projectRoundTrip.test.ts. Physical registration on flexible fabric still requires a test cut and transfer.
