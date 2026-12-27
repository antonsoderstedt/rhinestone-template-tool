# 0177 · Opt-in style memory and reference reuse in Crystal

## Context

[Inspiration profiles](0172-studio3-local-styles-and-composite-guides.md) summarize images chosen by a maker. A profile can also arrive through [profile transfer](0173-studio3-garments-and-portable-profile.md). Neither event grants permission to use that style in future work. A maker may want a particular reference to guide just one new design.

## Decision

Crystal offers an editable draft based on a selected layer, an Inspiration profile, a reviewed reference or the maker's own words. Layer suggestions use fill, decoration, symmetry and approximate color names. The maker can change the words and swatches independently. Saving explicitly enables future suggestions in this browser. A separate versioned localStorage entry holds up to 180 characters of style words and five hexadecimal colors. It excludes source files, project names, chat history, layer text and geometry. The portable profile format stays unchanged.

Display the active words in Fri AI-bild. The maker can remove them for one draft, edit them, or forget the saved memory. A change to the memory in another tab updates the default. A draft with explicitly chosen words keeps them. A clean restart, repair, simplification, and a guide made from two images start without automatic additions. Pinned comparisons and the current session's image history retain their original settings. Forgetting the memory leaves Inspiration, completed artwork and these manually restorable results intact.

A Crystal reference can supply a new subject, editable style words, optional translation, and a choice of 55 or 80 percent reinterpretation. With an attached file the local image model uses a guide. With style words alone it receives no reference pixels. Start a new draft for each such request, cancel unfinished loading, release any staged pair and keep the pinned comparison. Wait for a separate generation action. Append the style words after optional local translation and keep them out of generated layer names and filenames. The maker still reviews the result before placement.

These settings guide suggestions. They have no effect on project dimensions, collision detection or cutting rules. The local model may interpret style words differently from the maker's intent.

## Verification

The tests in `tests/studio3CrystalMemory.test.ts` cover storage and validation, source selection, opt-in and deletion, cross-tab events, per-image controls, translated prompts, references with and without a guide, stale file decoding, pins and repairs. The existing Ideas and profile transfer suites cover the independent Inspiration profile, portable data boundaries and generation workflow.
