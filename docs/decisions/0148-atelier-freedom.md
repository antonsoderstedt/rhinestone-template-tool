# 0148 · Separate editable lettering from free illustration

Extends [0143](0143-local-design.md) and [0145](0145-atelier-release-checks.md).

## Decision

The atelier opens in Forms, editable lettering, AI image or collections via the optional
`mode=form|text|image|saved` query parameter on `?tool=atelier`. A natural-language
request for lettering is parsed locally and previewed before insertion. The exact spelling
goes into the editor's existing text layer. Studio Mix and Studio Bold extend the public
Studio Block alphabet in memory. Private fonts retain their existing resource handling.
The lettering preview and insertion use the project's hole diameters, minimum spacing,
measured width, optional stone cap and the same project collision checks. An impossible
width offers a measured minimum. It never silently removes dots to fit.

Arbitrary subjects and combinations outside the shape controls open the image editor.
It starts without a forced subject or style. An explicit example, reference, existing
form, or free description can be used. The translator receives the latest description
and optionally the user's style preferences. It receives no list of subjects or former
design in image mode. Production dimensions remain local structured values.

The existing Mac bridge still owns the model and local-only CLI settings. Image requests
can select one of five rendering modes and three reference strengths. The CLI receives
user text on stdin. The unrestricted mode adds no positive or negative style directives.
The user may reuse a seed. Four in-memory results enable comparison within the current
tab. Saving images and exporting personal content retain the existing explicit controls.
An uploaded reference can go directly to the import and verification flow without a model.

## Verification

`tests/atelierFreedom.test.ts` covers routing and the Swedish lettering request.
The local model tests cover translation isolation, offline execution and allowed options.
`e2e/studio2-atelier-freedom.spec.ts` checks text, width limits, SVG circle counts, free
drawing, comparison, direct reference import and continuation in an existing project.
Review generated details before conversion. Physical sizing and transfer remain subject
to the user's material test.
