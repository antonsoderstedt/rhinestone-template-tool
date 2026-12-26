# 0185 · Visual review of a proposed Crystal composition

## Context

A designer can inspect the proposed artwork before accepting it. The look of the composition, balance, contrast and open fabric are visual judgements. Spacing, fit and cut readiness are determined by the placement and production checks.

## Decision

Use the local [visual review pipeline](0178-studio3-crystal-vision.md) when the designer opens **Visuell granskning** and explicitly chooses **Granska med lokal AI**. Opening the panel alone does not capture an image.

Render the active face of the proposed project with its proposed scene using `garmentView`. This 512 × 512 PNG can include a photograph of the garment. Use the same-origin loopback bridge in canvas mode. The request includes a fixed Swedish prompt, a side label and available actions. Keep the original prompt, layer names, private project metadata, file paths and the other side out of the request. The panel does not save images or reviews.

Show the observation and advice as plain text. Only valid one-based choices from the request can produce buttons. Bind each to fixed, locally understood Swedish text and keep the first choice per category. A stone budget can be reduced when the design contains more than one new stone. A procedural layer may support greater density. Only fields, scatter and flowing or drawn strokes offer directional or radial fades. A converted illustration supports the budget option alone. Vinyl has no stone controls.

Trying a change requires a separate click. It sends one predefined refinement to the preview workflow. A proposal covering both sides can change on both sides even though the model saw only the displayed face. Applying the proposal remains a separate decision. Model prose has no command or production authority.

Abort a pending job on cancellation, collapse, loss of local vision, replacement of the proposal or unmount. Ignore stale results even when a layer ID is reused. Keep cancellation available during a busy parent state. A failed analysis leaves the proposal available for a retry.

## Verification

`tests/studio3CrystalReviewPlan.test.ts` covers opt-in capture, scope, the local host check, allowed actions, malformed replies, disabled controls, cancellation and source replacement. The existing vision bridge tests cover endpoint restrictions and structured responses.
