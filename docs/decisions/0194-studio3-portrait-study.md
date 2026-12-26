# ADR 0194 · Portrait detail and comparison in Studio 3

## Context

A single stone count conceals which small features were sacrificed. Broad areas of a high-contrast portrait can dominate the count, particularly when a user lowers the stock limit. A densely filled proposal can also close small pale stitches. The user needs to compare real stone layouts before adding a layer, without sending a picture to a model.

## Decision

Keep the current Details geometry as the starting choice. Offer **Porträtt · linjer och skuggor** inside Details for uploaded art and locally generated images. The new pass draws from the same collision-checked set. It reserves detail rows, varies the broad fill by local tone and shares limited stock between focus, narrow marks, edges and interiors. It never changes a diameter, inserts a new centre, or expands the requested stock limit. The density slider sets the target fraction for the strongest interior tone. Explicit focus, material, substrate and export checks remain in force.

Measure narrow positive strokes and intervening gaps at the user's selected threshold, width, stock and polarity. Share a bounded set of probes across the three alternatives. Inspect the surviving centres in the original frame after count limits. Show both percentages and the real stone count so users can judge a tradeoff. A unique best measured balance can be chosen explicitly. With too little evidence, with a tie or with a single valid result, omit the recommendation. Neither the percentages nor a recommendation authorize export.

A user can open the risk overlay, inspect missed strokes and obstructed gaps and add or remove focus rings. Cropped positions are mapped back to the full image for editing. Only the existing point geometry is passed to a project. Risk samples and source data stay out of the layer. A new target width regenerates the layout when composing a pair.

The analysis works directly on the local image. The explicit face-finding action may request landmarks from the same-origin loopback helper at localhost or 127.0.0.1 on port 3031 or 3033. The unified server must opt in on 3031. A static page, an unavailable helper or an empty detection uses the existing local contrast estimate. Users can always place rings manually.

## Verification and limits

Synthetic tests cover a curved eyelid, a pale seam, dark and light fills, reversed polarity, empty and transparent frames, cropped risk coordinates, deterministic quotas, manual focus, rejection of overlapping holes and post-rounding clearance. UI tests cover both image sources, stock changes, comparison, the risk overlay, paired reflow and insertion without model requests. A separate Chrome session exercised a local portrait at several widths without adding it to a project.

These diagnostics sample a threshold mask. Noise can produce false positives, and a completely missing feature cannot be inferred. A gap alone may score well on a very sparse result. Retain the visual comparison, real garment fit check and physical test cut.
