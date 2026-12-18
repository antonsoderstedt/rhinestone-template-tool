# ADR 0107 – Opt-in area refinement and mirrored heart rows

Phase P experiment for Artwork.

## Context

The filled heart at 100 mm with SS6 showed two matching gaps. Endpoints of the medial axis inside the lobes preserved off-grid stones and interrupted the interior rows. The user also wanted to compare complete and outlined hearts whose rows follow the silhouette.

## Decision

Keep the existing placement choices and defaults. Add a conservative area option with extra row phases and a penalty for the largest sampled interior void. Preserve anchors near the edge. For the two known heart sources, also offer three explicit parametric designs with a shared outline and one stone size. The latter redraw the heart, so label them separately and derive the height from the placed holes.

Use the same plan in the main panel and comparison worker. Persist the choice and validate the source before applying a heart design. Exclude historical comparisons from the new planner. Keep user-supplied reference images out of the repository.

## Consequences

The area option may select the same layout as before. The parametric design trades density for regularity, and the original height may change. Narrow designs may lose the three-row option. Matching a seller’s stone count is not an acceptance criterion. Visual review and physical calibration remain necessary.
