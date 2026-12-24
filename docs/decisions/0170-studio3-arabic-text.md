# 0170 · Local Arabic lettering in Studio 3

## Scope

The text tool recognises Arabic and chooses Tajawal Bold automatically. It accepts unvocalised Arabic names and short phrases of up to 64 characters, limited to U+0621–063A, U+0641–064A and ordinary spaces after NFC normalisation. Mixed direction, numbers, punctuation, extra diacritics and shaping controls are rejected with guidance to use separate layers or a reference image. This keeps unsupported combinations from changing a name silently. Latin font choices remain available when switching back.

## Font and dependencies

The unchanged [Tajawal Bold font from Google Fonts](https://github.com/google/fonts/tree/main/ofl/tajawal), copyright 2018 Boutros International, is shipped with the [SIL Open Font License 1.1](https://github.com/google/fonts/blob/main/ofl/tajawal/OFL.txt) in `public/studio3-fonts/`. Only line endings and trailing whitespace in the licence text were normalised. The original font's SHA-256 is `0342ab6b74b6bd1b4b5bf7beda45a9734a2b3147a31e8a3a45b6a3417a52d9d7`. The dedicated directory survives the private build's exclusion of `public/fonts`. Browsers fetch the font on first use, only from the app's own origin, with redirects blocked. A failure leaves the input intact for retry. There is no dependence on an installed system font or a third-party service.

## Shaping and cuts

[OpenType.js](https://github.com/opentypejs/opentype.js) 2.0.0 supplies right-to-left glyph runs, joining forms, required ligatures and kerning. Split around spaces, before hamza and after ta marbuta to preserve joining boundaries with this font. Reverse run order and use right-to-left kerning pairs without additional tracking. Union the original non-zero outlines before bending the entire word so connected forms stay joined and letter counters remain open. Reject an arc if it would fold the word over itself. Save both text and geometry with font ID `tajawal-bold`.

Preflight checks for at least one stone inside every solid component of the rendered text, including detached letter dots. Missing components leave the layer editable and block trial export until the user increases width, uses smaller stones or switches to vinyl. Editing individual stones keeps the original contours as a coverage mask in the stones’ coordinate frame. The mask scales with the stone centres and survives saving and reloading. Crystal, the eraser and automatic repair refuse to drop the last stone in any component. Conflict repair gives locked work first priority, then Arabic lettering. Component coverage does not guarantee visual readability. Inspect the result at actual size and make a physical test cut before production.

## Evidence

The implementation was compared locally with [HarfBuzz.js](https://github.com/harfbuzz/harfbuzzjs) 1.6.4 using the same font. Glyph IDs and horizontal origins matched for all 52,056 nonblank sequences of one to three allowed characters, plus 30,000 deterministic ten-character samples. HarfBuzz is only a reference for verification. Repeat the comparison if the font or shaping library changes.

`tests/studio3Arabic*.test.ts` retain reference glyphs and positions, joining boundaries, curved counters, unsupported input, licence and font integrity, local load failure and retry, project round-trips and trial SVG checks. For `حبيبي` with SS6 hexagonal fill the 160 mm sample contains 246 stones and the 95 mm sample contains 55. The 70 mm sample loses letter dots and fails preflight. These counts are regression fixtures for the current cut profile.
