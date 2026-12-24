# 0161. Studio 2 atelier navigation and image sizing

## Context

A link to AI-bild could end on Former after a transfer to the local editor or a query change in an already mounted editor. The text preview looked editable before an actual word existed. The controls for turning a reference into stones could scroll out of sight. A preset for small procedural shapes also constrained large picture imports.

## Decision

The editor reads the initial mode after project recovery. Subsequent changes to the atelier query notify the same editing document. The handler uses the existing guarded tab actions and gives project recovery, active operations and unrelated dialogs priority. The link back to the local Mac includes the active tab. Existing designs and unfinished tab inputs stay in memory.

The text preview offers a sample and a direct path to AI-bild. Image generation, conversion of an original and conversion of a generated image have separate actions in the fixed dialog footer. A local model is optional for converting an existing image. Descriptions survive a new upload.

A new picture uses SS6 and fits the measured subject on the active padded mat. A larger preset increases the fitted width by up to half and displays the estimated sheet count. A hexagonal capacity estimate provides an initial stone budget. Entered limits take precedence. Pictures use a separate range of 40–1,200 mm and 40–40,000 stones through interpretation, collection storage and backup. Source and generated images may have different proportions. The preview estimates them separately.

## Consequences

The estimate is advisory. Import still validates actual dimensions and the chosen stone count. Production performs the final sheet split, gap checks, calibration and export checks. Existing shape and paired-motif limits stay unchanged.

## Verification

`tests/studio2AtelierLaunch.test.ts` exercises the live editor handlers in a browser fixture. `e2e/studio2-atelier-freedom.spec.ts` covers a 320 px viewport, in-place navigation, sample text and offline conversion. `e2e/studio2-atelier.spec.ts` covers model responses, existing workflows, saved choices and production checks.
