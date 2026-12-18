import { it, expect } from 'vitest';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { simplifyLine, strokeRows, compositionCost } from '@/src/lib/rhinestone-engine/artwork/composition';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { negative } from '../scripts/evaluation/control';
import { autoProject, openProject } from '@/src/lib/rhinestone-engine/project/autoProject';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
const sizes = { small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true, compose: true } as const;
const shape = async (svg: string, widthMm: number) => sizeLayers({ type: 'svg', svg: '<svg>' + svg + '</svg>', widthMm }, true);
it('simplifies sub-pitch wiggles without losing tips or endpoints', () => {
  const path = [{ x: 0, y: 0 }, { x: 1, y: .03 }, { x: 3, y: 0 }, { x: 6, y: 5 }, { x: 9, y: 0 }, { x: 10, y: 0 }];
  expect(simplifyLine(path, .18)).toEqual([path[0], path[2], path[3], path[4], path[5]]);
});
it('balances one or two curved rows with clearance and no isolated third row', () => {
  const pts = Array.from({ length: 61 }, (_, i) => ({ x: i, y: 6 * Math.sin(i / 23) }));
  const small = spec('SS6');
  const one = strokeRows(pts, false, 4.2, small), two = strokeRows(pts, false, 7.3, small);
  expect(one).toHaveLength(1); expect(two).toHaveLength(2);
  expect(one[0]![0]).toMatchObject({ x: 0, y: 0 });
  expect(two.flat().length).toBeGreaterThan(30);
  expect(minimumHoleGap(two.flat().map(p => ({ center: p, holeDiameterMm: small.holeDiameterMm })))).toBeGreaterThanOrEqual(.508);
});
it('favours a consistent step over locally cramped pairs', () => {
  const size = spec('SS10');
  const lane = (xs: number[]) => xs.map(x => ({ x: x * size.pitchMm, y: 5, size, fixed: true }));
  expect(compositionCost(lane([0, 1.04, 2.08, 3.12, 4.16]))).toBeLessThan(compositionCost(lane([0, .95, 2.08, 3.03, 4.16])));
});
it('protects counters, explicit mixes and user locks, even after reopening', async () => {
  const artwork = await shape('<path fill-rule="evenodd" d="M0 0H84V54H0Z M25 12H59V42H25Z"/>', 84);
  const job = { artwork, ...sizes };
  const p = await compareSizes(job);
  const stones = p.required!.template.stones;
  expect(new Set(stones.map(s => s.stoneSize)).size).toBe(2);
  expect(stones.every(s => s.center.x <= 35 || s.center.x >= 69 || s.center.y <= 22 || s.center.y >= 52)).toBe(true);
  const again = planSizes({ ...job, locks: stones }).required!;
  expect(again.template.stones.map(s => [s.id, s.center, s.stoneSize]).sort()).toEqual(stones.map(s => [s.id, s.center, s.stoneSize]).sort());
  const doc = autoProject({ name: 'Trial', source: '<svg/>', width: 84, pair: ['SS6', 'SS10'], mode: 'both', profile: sizes.profile }, stones, 'required');
  expect(verifyProof(openProject(JSON.stringify(doc)), proof(doc)).count).toBe(stones.length);
}, 15000);
it('retains a detached accent and endpoints on a slim band', async () => {
  const artwork = await shape('<path fill="none" stroke="#181818" stroke-width="4" d="M2 5 Q35 8 68 5"/><circle fill="#181818" cx="32" cy="18" r="2"/>', 70);
  const p = planSizes({ ...sizes, artwork });
  expect(p.auto!.selections.length).toBe(2);
  const stones = p.auto!.template.stones;
  expect(stones.some(s => s.center.y > 20)).toBe(true);
  expect(stones.some(s => s.center.x < 15)).toBe(true);
  expect(stones.some(s => s.center.x > 75)).toBe(true);
  expect(planSizes({ ...sizes, artwork }).auto!.template.stones).toEqual(stones);
});
it('keeps negative controls closed', () => { expect(negative(true, true).filter(x => x.blocked)).toHaveLength(12) });
it('makes measured space along the edges of a broad filled part without deleting its corners', async () => {
  const artwork = await shape('<path d="M0 0 H93 V38 H0Z" fill="#222222"/>', 93);
  const old = planSizes({ ...sizes, compose: false, artwork }).alternatives.small!;
  const h = planSizes({ ...sizes, artwork }).alternatives.small!;
  expect(h.template.stones.length).toBeLessThan(old.template.stones.length);
  for (const x of [10, 103]) for (const y of [10, 48]) {
    expect(h.template.stones.some(s => Math.hypot(x - s.center.x, y - s.center.y) < 3.8)).toBe(true);
  }
});
it('makes room around a narrow channel and never edits a user lock', async () => {
  const { easeEdges } = await import('@/src/lib/rhinestone-engine/artwork/composition');
  const { analyseParts } = await import('@/src/lib/rhinestone-engine/artwork/partMap');
  const { buildRegionField } = await import('@/src/lib/rhinestone-engine/artwork/regionField');
  const artwork = await shape('<path d="M0 0 H40 V40 H0Z M15 10 H25 V30 H15Z" fill-rule="evenodd"/>', 40);
  const small = spec('SS6'), large = spec('SS10');
  const field = buildRegionField(artwork.layers[0]!.mask);
  const part = analyseParts({ field, shapes: [], pitch: small.pitchMm, hole: small.holeDiameterMm, minimum: small.minCentreDistanceMm })[0]!;
  const points = [22, 25.15, 28.30, 31.45, 34.60].map((y, i) => ({ x: 24, y, size: small, fixed: true, lockId: i === 0 ? 'pin' : undefined }));
  const next = easeEdges(part, { small, large, gap: .508 }, points);
  expect(next[0]).toEqual(points[0]);
  expect(next[2]!.x).toBeLessThan(24);
  expect(points[2]!.x).toBe(24);
});
it('rejects sparse contours that lose the body of a filled shell', async () => {
  const { bank } = await import('../scripts/evaluation/bank');
  const { run } = await import('../scripts/evaluation/run');
  const sample = (await bank()).find(r => r.id === 'F505')!;
  const g = await run(sample, 0, 'auto', true);
  const h = await run(sample, 0, 'auto', true, true);
  expect(h.auto.files).toBeGreaterThan(0);
  expect(h.auto.score).toBeGreaterThanOrEqual(g.auto.score - 3);
}, 30000);
it('sends G to the reference worker without modifying H or its recipe', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const { bank } = await import('../scripts/evaluation/bank');
  const j = (await bank()).find(r => r.id === 'F303')!;
  const recipe = { source: j.source, name: j.name, width: j.width, profile: sizes.profile, mode: 'auto' as const, pair: ['SS6', 'SS10'] as ['SS6', 'SS10'] };
  const h = await compute({ ...recipe, comparison: 'H' }), prior = await compute({ ...recipe, comparison: 'G' });
  expect(h.choices.auto!.stones.length).toBeLessThan(prior.choices.auto!.stones.length);
  expect(h.choices.auto!.recipe).toEqual(prior.choices.auto!.recipe);
  expect(h.reference.stones).toEqual(prior.reference.stones);
}, 25000);
it('protects the air between adjacent rows when bringing an edge inward', async () => {
  const { easeEdges } = await import('@/src/lib/rhinestone-engine/artwork/composition');
  const { analyseParts } = await import('@/src/lib/rhinestone-engine/artwork/partMap');
  const { buildRegionField } = await import('@/src/lib/rhinestone-engine/artwork/regionField');
  const artwork = await shape('<path d="M0 0H44V40H0Z"/>', 44);
  const small = spec('SS6'), large = spec('SS10');
  const field = buildRegionField(artwork.layers[0]!.mask);
  const part = analyseParts({ field, shapes: [], pitch: small.pitchMm, hole: small.holeDiameterMm, minimum: small.minCentreDistanceMm })[0]!;
  const pts = [11.25, 14.55].flatMap(x => [20, 23.3, 26.6].map(y => ({ x, y, size: small, fixed: true, lockId: x > 12 ? 'lock' : undefined })));
  const dots = easeEdges(part, { small, large, gap: .508 }, pts);
  expect(minimumHoleGap(dots.map(center => ({ center, holeDiameterMm: small.visible })))).toBeGreaterThanOrEqual(1.25);
});
it('rejects a row edit that strands a stone even if the remaining steps are even', async () => {
  const { isolatedCount } = await import('@/src/lib/rhinestone-engine/artwork/composition');
  const size = spec('SS6');
  const row = [0, 1, 2, 3].map(x => ({ x: x * size.pitchMm, y: 1, size, fixed: true }));
  expect(isolatedCount(row)).toBe(0);
  expect(isolatedCount(row.slice(0, 2).concat(row[3]!))).toBe(1);
});
