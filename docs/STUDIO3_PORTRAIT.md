# Studio 3 portrait conversion

## Purpose

This conversion makes a single-colour stone layout from high-contrast artwork. Select it for a silhouette that also contains fine positive and negative marks, such as eyeliner, a nose line, a lip highlight or pale stitching across a dark mask. Uniform fill and outline tracing remain available as separate treatments.

## Input and output

`portrait(image, options)` in `src/lib/rhinestone-engine/studio3/portrait.ts` reads straight RGBA source samples in row-major order. Pass integer `widthPx` and `heightPx` from 1 to 8192, with at most 4,194,304 source samples and four channels in the range 0–255 per sample. Decoding, cropping and orientation belong to the caller. The engine reads the array directly and does not change it.

| Option | Meaning |
| --- | --- |
| `width` | Requested width of the whole source in mm. The height follows the aspect ratio. Each dimension is limited to 1200 mm. |
| `ss` | Stone size label from the selected profile. |
| `d` | Physical hole diameter in mm for this stone size. |
| `gap` | Requested edge clearance in mm. The profile minimum remains in force. |
| `threshold` | Luminance threshold from 0 to 255, applied after local contrast enhancement. |
| `invert` | False selects dark ink. True selects light ink. Fully transparent samples stay empty. |
| `focus` | Optional list of up to 12 ellipses. The centre `x, y` and radii `rx, ry` are fractions of the current image width and height. Each centre component is in [0, 1] and each radius in (0, 1]. |

The result contains centre coordinates `x` and `y` in mm, the size label and the unchanged diameter. The origin is the upper-left corner of the entire source and positive Y points down. Every hole fits inside those bounds. Empty results are possible. The editor may crop unused outer margins when constructing a movable layer, so the measured outer width can be smaller than the requested image width.

## Placement sequence

1. Convert source colours to luminance over white. A summed-area table measures local contrast within roughly half a physical pitch. A bounded boost preserves narrow marks that would vanish at the global threshold. Suppress isolated bright pinholes and small disconnected specks while retaining elongated one-sample strokes.
2. Subdivide low-resolution source cells when necessary for placement analysis. All feature tests scale with the selected diameter and gap. Compute an eight-neighbour chamfer distance to the nearest unprinted sample and the local fraction of printed material.
3. Reserve compact islands such as pupils. Test opposing directions for medial ridges of narrow lines. Reserve channels between stitch marks where a pale seam crosses them.
4. Adapt the clear area around unprinted features to local foreground density. A narrow white stroke in a solid region needs additional open space to remain visible. A dark stroke surrounded by white needs a centre row. Follow exposed edges and fill broad areas with staggered rows. Check for remaining space where those rows meet.
5. Pass all candidates through one Studio 3 placement index with the profile clearance and its rounding reserve. Reject an over-budget conversion instead of returning an incomplete scan. The limit is 40,000 holes. Normal production checks still run after placing the layer.

## Prioritizing a region

The editor maps marked regions from the original into the cropped analysis frame before conversion. Inside an ellipse, increase the weight of weak local contrast and retain medial ridge candidates even in a dense neighbourhood. Every proposed stone goes through the same spacing and edge checks as the rest of the design. Before centring, the editor applies an optional count limit to the candidates. Each candidate inside the union has weight three and each outside has weight one. Round the inside allocation up and cap it by available candidates, then sample each group evenly without moving survivors. The ellipse marks a priority, never a guarantee of an exact rendering.

## Limits and verification

The method does not infer missing facial features. Detail below one centre pitch can be represented by a single stone or a wider gap. Close stitches can merge, especially at small widths. Increasing the physical width or choosing a smaller verified diameter gives the layout more room. Check the resulting size against the garment and the cutting mat.

Run `npm test -- tests/studio3Portrait.test.ts tests/studio3PortraitFocus.test.ts tests/studio3ImageDetail.test.ts tests/studio3Ideas.test.ts`. The portrait tests use synthetic image data. They cover bright seams and individual cross-stitches, positive arcs, small isolated pupils, negative lip highlights, speckles, transparency, inversion, validation, a large over-budget field and post-rounding collisions. Check a representative image in all three treatments at several widths with the selected profile. Compare the actual output dimensions after cropping. A material test still depends on the physical cutter and flock.
