# ADR 0109 – Fit rows to regions within one silhouette

## Context

Q uses a common plan for a connected component. Wings can meet at a narrow waist, and pointed projections can have different directions from a wide base. An opening also prevented Q from refining any part of the surrounding fill.

## Decision

Offer local rows as a separate Artwork Auto choice for eligible uploads. Derive regions from the painted mask without relying on names, object classes or gallery paths. Use region boundaries to order and assess candidate rows. Keep collision detection shared across the full component so that a boundary adds no extra outline. Reuse Q when a trial fails and preserve the existing mode for new uploads and older projects.

## Consequences

The analyser estimates structure from concavity and closed openings. It cannot infer the meaning of arbitrary artwork. Tiny negative spaces lost during import cannot be restored by row planning. Reflected pairs improve measured symmetry but may leave a visible centre column. A higher score does not guarantee a better-looking design.

In the 100 mm comparison, R changed three of ten SS10 SVG placements, two SS6, four mixed and one transparent raster. Thirty cases retained Q exactly. The regular SS10 butterfly went from 316 to 321 stones, the cat from 275 to 270, and the crown from 289 to 284. The test drawings include development examples. Independent design review and physical trials remain open.
