# ADR 0105 – Stock selection and authored Artwork shapes

Accepted for the editor.

## Context

A maker may only have one stone size. Pair suggestions alone fail to express that constraint. Small details in an icon can disappear when a generic fill interprets narrow bands.

## Decision

Store the optional stock policy separately from the last pair. Map one size to the matching single-size candidate in the existing comparison engine and verify the actual stones. Preserve stock across fresh imports and project reloads. A missing policy keeps free choice. A missing placement in an older saved project keeps Classic.

Use original two-path SVGs for the Artwork collection. The current editor and comparison view share a deterministic row planner for exact matches to those sources. The SVG itself travels with the project. Arbitrary SVGs, raster files, legacy filled shapes and historical comparisons keep their normal routing. Keep the existing filled shapes available for Artwork and leave the paper gallery unchanged.

## Consequences

The row planner can preserve symmetry and key strokes without inferring their roles from a bitmap. It can omit points at tight joins. Unsupported widths yield an error when the requested stock cannot be placed. Edits to the authored SVG strings change exact matching, so retain older sources if they need to reproduce a guided plan. Digital checks do not establish physical clearance on an uncalibrated cutter.
