# 0128 · Validate the selected stock and measure the actual font spacing

## Decision

Check the completed row set against the requested inventory after local replacements, seam work and filling. Repeat this check for each alternative. Only a free pair allows either or both sizes. Mandatory pairs require both sizes to survive. Missing mandatory results return BOTH_SIZES_UNAVAILABLE with actions to change the width, pair or constraint. Geometry, openings, calibration and export remain separate validations.

Stone fonts are pre-placed. Keep the vendor scale and holes, allow the user to increase spacing explicitly and account for the selected spacing in all word measurements. When calibration overrides the diameter, retain the glyph centre positions and measure the resulting hole bounds. Calculate a proposed spacing factor from the tightest pair using both the material bridge and the visible stone diameter. Include 0.000002 mm clearance for six-decimal SVG rounding. Round a trial factor up to hundredths and regenerate the whole text, since fixed letter and line spacing break simple proportional scaling. Offer the button only after the actual glyphs pass this check. Try at most three increases up to the editor limit of 3×. Skip automatic recommendations for incomplete text. The user can change spacing or switch fonts if no valid recommendation exists.

## Local verification

Run `node --import tsx scripts/stockChecks.ts /path/to/Storlekar.csv` with RHINESTONE_FONT_LIBRARY_DIR set to the private font roots. Only measurements go in the report. The artwork trials cover six sizes, fifteen mandatory pairs, three free pairs, an SS6 round trip after other size selections and a 4 mm case requiring a pair that will not fit. The latter must give a specific refusal.

The nine library families are exercised at SS6 and SS10 with the common input AB8. Huge Digits contains digits only. Outline and Old English lack 8. The report lists each unavailable character and the text used to verify a complete cut sheet. Each proposed factor is applied to a fresh text generation and checked for unchanged stone count, requested size and diameter. The physical SVG dimensions include 5 mm of margin per side, while the editor's word size excludes margins. Every accepted sheet is read back through the independent SVG verifier in uncalibrated test mode. Physical fit and transfer remain separate checks.

See tests/stockPolicy.test.ts and tests/stockFontSpacing.test.ts.
