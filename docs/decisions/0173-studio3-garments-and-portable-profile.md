# 0173 · Garment collections, calibrated sides and portable Studio 3 profiles

## Context

A maker may reuse one editable design on several garments, test it against a particular pair of jeans, or move work to an offline computer. Physical dimensions, stock, private originals and test results need independent controls.

## Decision

### Garment and production

The garment stores an optional photo per side. Each photo embeds a PNG, JPEG or WebP preview, its aspect ratio, the measured width and height in millimetres, and normalized points. Local uploads are reduced to at most 1,600 pixels on the longer edge. An empty point list uses the full photo. Two points crop to opposite corners. Three to 96 points form a simple exterior contour that replaces the estimated silhouette. A contour can follow a gap between trouser legs. It has no separate internal cut-outs. Measurements refer to the bounds of the selected area. Photograph a garment flat and straight from above. The operator checks both dimensions and any distortion. A photo measurement takes precedence over a general size change on that side. Earlier projects with one shared photo keep that fallback.

The scene, optical preview and placement guide use the same side-specific geometry. A custom traced silhouette has a relief preview using the photo alpha mask. Cloth deformation remains an approximation. Photo pixels never enter the cut geometry.

A fabric layer may request seam clearance, pocket clearance or both. Its optional margin ranges from 0 to 50 mm. Existing cut and edge limits still apply. The mask uses the actual hole radius and model-based seam and pocket estimates. A custom boundary can hide a placement anchor without removing its clearance. The operator should compare these estimates with the real garment. Recheck the mask after a trial diameter override. Turning a fabric layer into explicit stones freezes its surviving centres, ending automatic clearance updates.

### Collections

A collection checks up to 25 model and size choices in sequence. Transfer uses either identical positions, relative coordinates, or offsets within a matching zone with relative placement as a fallback. Motif sizes remain in millimetres. A locked motif keeps its original position. Recompute full-coverage layers on the destination and reject locked full-coverage layers. A destination model starts with its catalogue measurements and colour. Personal photos and calibrations stay with the source. Inspect both sides of each copy with the production planner. Block invalid copies individually and let the user open a checked copy or download editable Studio 3 projects in ZIP parts. Recheck the chosen project with the actual material and measured garment before cutting.

### Reference frame

Keep world coordinates internal. The ruler, layer positions, placement view, exported guide, sheet metadata and readme report millimetres from the visible side's horizontal centre (X = 0) and top edge (Y = 0). The origin follows the measured contour. A linked pair reflects across the same centre, including on a hoodie back. Recheck hoodie pairs saved in pre-release builds. This frame change does not rescale the cutting sheets. A vinyl area must also pass the even-odd check for openings, including the back of a cap, in both individual and collection exports.

### Local transfer

Project → Flytta profil produces a versioned, unencrypted JSON file. No remote transfer or account is involved. The maker may select inventory, prices and calibration for the matching material profile, style features and library favourites. Project copies with their embedded images and reference originals with their prompts require separate choices. Let the maker select subsets to fit the 64 MiB file limit and the 300-item limit per list. Local AI models and personal font installations stay on their device. Saved text contours travel with projects.

Validate every section and preview the contents before the maker explicitly selects sections to import. Decode selected reference files and regenerate thumbnails locally before writing. Add projects and references as new records with fresh IDs. Merge favourites. Replace stock and style only by explicit choice, checking for stale values first. Trial settings imported into a new workshop still require operator verification. Each IndexedDB database commits its own transaction. The two databases and localStorage have no common transaction, so a later quota error can leave earlier groups committed. Report each completed group and prevent repeated import of that group in the current session.

The operator may close the dialog during decoding. Once writes begin, Escape, backdrop clicks and the close button are suspended until the dialog can display the committed sections and any error. After a full or partial import, returning to Save reloads the current projects, references, style availability and favourite count. Previous import choices never opt private content into a backup.

## Verification

- `tests/studio3GroundCalibrated.test.ts` exercises photo geometry, invalid boundaries, estimated masks on both sides of every model, and trial outputs.
- `tests/studio3ProductionCollection.test.ts` checks both sides, vinyl, mirrored pairs, target sizes, locking, cancellation and reopening project ZIP entries.
- `tests/studio3Profile*.test.ts` checks version and format validation, opt-in handling, stale stock, invalid media, partial failures, dialog dismissal during writes and refreshed export choices.
- `e2e/studio3Transfer.spec.ts` exercises all three workflows in Chrome, including the exclusion of a failed cap transfer while retaining a valid shirt.
