# 0162 · Preserve fine marks in high-contrast portraits

## Context

A single staggered sampling grid can miss dark strokes between rows and fill over narrow highlights. Outline tracing captures more boundaries but leaves large ink masses open. Faces and stitched patterns often need both effects in one layer.

## Decision

Add a deterministic portrait treatment to Studio 3. Use a local contrast mask, a distance field and directional ridge tests to reserve compact details and the channels between pale stitches. Use density-dependent clearance to keep negative marks visible. Complete the surrounding material with staggered rows. Each placement uses the existing collision index and physical hole size. The [portrait specification](../STUDIO3_PORTRAIT.md) defines the contract.

## Consequences

The original fill, outline and cutting paths stay available. Mark widths can change optically to remain legible, while close details can still merge at the selected pitch. Actual garment and mat dimensions constrain the usable width. No external model, uploaded asset or network service is needed. Automated tests use synthetic image samples to keep personal artwork out of the repository.
