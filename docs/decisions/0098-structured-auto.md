# 0098 – Auto J crossings, symmetry and colour boundaries

2026-12-18 · Base 07a3436 · Development pilot

## Scope

Auto opens a J proposal in the branch editor. Solid remains the normal default. The I request enables G, H and I processing with J disabled. Historical selectors stay out of saved recipes. A missing comparison leaves the current proposal intact. No changes to frozen projects or bridge requirements.

## Decisions

1. For eligible thin, single-size strokes, use the original arc order across SVG elements and split at geometric intersections. Reserve a shared stone at each intersection and divide each branch by arc length. Reject the entire alternative when a chord, anchor, mask, support or spacing check fails. Wide bands, acute angles and raster art can keep I's solution.
2. Seek horizontal or vertical reflection only when supported by the component mask. Pair close same-size counterparts and move both towards mirrored locations. For separate same-colour repeats try source isometry or compare the visible masks under translation, reflection and quarter-turns. Recheck coverage, isolated count, row rhythm, openings and conflicts against all other parts. User locks stay fixed.
3. When independent colour choices cannot join, try full sets of candidates and project conflicting pairs apart on both sides. Propagate separation within each row as well. Limit moves to 34% of pitch, use at most 40 passes and skip the joint solver for explicit locks or over 6,000 stones. Reject unresolved pairs, loss of a colour, unacceptable area loss and failed final proofs. Never use a collision as a reason to lower the minimum gap.
4. For small details without a feasible placement in the reserved layer, check whether a single small stone can be centred in the component with room in the original paint. Keep an explicit review warning. If a tiny fragment is too narrow and below one small pitch squared, allow omission with position and colour reported. Preserve existing sub-stone warnings and refuse to omit the last part of a colour. The report links coordinates to all three images.

## Evaluation

Lock the 20 previous inputs and eight new stress cases. Preserve the previous baselines, check identical Solid points and export counts, and report only valid pairs for overlap. Keep eight private reconstructions separate. No private inputs, reference coordinates or rendered outputs are committed.

| Set | Solid | I | J | J vs I higher / tied / lower | J vs Solid higher / tied / lower |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous | 20 | 18 | 20 | 2 / 16 / 0 | 18 / 1 / 1 |
| New | 8 | 4 | 8 | 0 / 4 / 0 | 8 / 0 / 0 |
| Reconstructions | 8 | 8 | 8 | 0 / 8 / 0 | 8 / 0 / 0 |

I503 and I504 now pass digitally with all colours present. Five slivers in I503 use one stone each. J105–J108 also recover proposals. Check the warnings on J105, J107 and J108 before cutting. I304 still trails Solid in area overlap. I502 gains coverage while using 766 small stones versus 618 mixed stones. I504 has 383 close visible neighbours versus 226 in Solid. These costs matter when reviewing the pictures.

Differences under one percentage point are ties. Reference distance median remains 1.633 mm for I and J. An exploratory check on six vertically symmetric artworks counts centres that have a same-size, same-colour counterpart within 0.2 mm of the reflected position. Four improved against I, two were unchanged. This check is descriptive and was chosen after the run. The bank does not establish independent visual preference.

## Reproduction

Run at repository root. For local library work only, append a private Job array with reference centres as the final argument to each command. Stage J passes only the artwork and job settings to the runner.

```sh
node --import tsx scripts/evaluation/stageJ.ts > /tmp/auto-j.json
node --import tsx scripts/evaluation/reportG.ts /tmp/auto-j.json /tmp/auto-j
```

All twelve negative controls must stop. Nine preselected jobs have trial files. Independent review, physical cuts and performance qualification remain open.
