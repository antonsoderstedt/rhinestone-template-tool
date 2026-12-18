# 0092 – Compare sizes across components and aligned runs

Comparison only, 2026-12-18, after 002e4ee. The default editor remains unchanged.

## Decision

Implement a separate size planner on top of the existing artwork fields. An optional
pair and a mandatory pair are two different queries on the same limited search.
For mandatory jobs retain the best candidate containing both sizes after assembly.
When none survives, show the absence and a separate alternative. A failed search
does not establish impossibility. Keep material and export warnings in the report.

An arc can be a useful large-stone row without a second row behind it. The comparison
therefore tries a connected group of four first. Keep the existing Solid policy
everywhere else. A second mixed strategy retains broad large-stone rows and rebuilds
the fine details in small stones. Both mono alternatives remain eligible.

On Smooch the purely local score selected different treatments on the two similar
but geometrically distinct counters. Compare that result with a preference for a
consistent technique on aligned, similarly tall runs of at least three filled shapes
of the same colour. The preference is a geometric heuristic. Users can inspect the
independent result. A mark, a pair, and an isolated illustration do not form a run.

## Reproduce

From the checkout after npm ci, run

```sh
npm test -- tests/sizePilot.test.ts
node --import tsx scripts/compare-sizes.ts > sizes.json
node --import tsx scripts/compare-sizes.ts --html > sizes.html
npm run --silent compare:placement -- --complex > complex.json
```

Open sizes.html locally. The two panels share a viewport. Counts and coordinates
are taken after editor validation. Identical alternatives share a data entry via
`aliases`. The table records the local trials. The selected counts include joining
and copying. Report fixtures are SVG, decoded RGBA and generated Archivo Black
outlines. The raster and type reference uses the same prepared layers to isolate
placement. The SVG reference uses the existing Solid path.

## Limits

The report is development evidence. No claim of production readiness, optimality,
complete lettering recognition or automatic protection of every semantic feature.
Sampling can still change a winner. Even one accent can satisfy a mandatory pair.
The pilot freezes complete supplied components. It does not infer a complete lock
set from a partial selection. A physical cut, a calibrated profile and independent
review of openings, line continuity and rhythm are outstanding.
