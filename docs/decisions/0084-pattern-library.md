
## Update 2026-12-14: the pattern in every size

`buildPatternPack` makes a library entry for SS6, SS8 and SS10 at once (each size gets its own spacing and shape sizes from `resolvePatternPreset`; keep-clear strips and a seamless choice carry over). The export dialog offers it as one zip (one SVG per size and a text summary) while the Grid tool still shows exactly a library entry on a plain rectangle (`patternPackSourceOf`); after a manual change of spacing or pattern, or on a garment shape or an edited result, it is not offered.
