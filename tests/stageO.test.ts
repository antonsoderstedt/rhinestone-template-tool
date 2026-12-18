import { it, expect } from 'vitest';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { profileOf } from '@/src/lib/rhinestone-engine/artwork/rowProfile';
import { laneCount, routes } from '@/src/lib/rhinestone-engine/artwork/rowPlan';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
const opts = { small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true, compose: true, balanceRows: true, structure: true, design: 'balanced', character: true, scene: true, portfolio: true } as const;
const source = '<svg><path d="M0 52C40 -38 80 136 120 46" stroke="#226677" stroke-width="16" stroke-linecap="round" fill="none"/></svg>';
const art = (svg = source, widthMm = 136) => sizeLayers({ type: 'svg', svg, widthMm }, true);

it('measures whole sequences and successive surface layers at any scale', () => {
  const line = Array.from({ length: 16 }, (_, x) => ({ x, y: 0 }));
  expect(profileOf(line, 1).run).toBe(1);
  expect(profileOf(line.map(p => ({ x: 0, y: p.x * 4 })), 4)).toEqual(profileOf(line, 1));
  const square = line.flatMap(({ x }) => line.map(({ x: y }) => ({ x, y })));
  expect(profileOf(square, 1).core).toBeCloseTo(144 / 256);
  expect(profileOf(line, 1).core).toBe(0);
});
it('plans across the width, joins the straightest branches and reserves margins', () => {
  const size = spec('SS6');
  expect(laneCount(16, size, 3.3, 1.3)).toBe(5);
  expect(laneCount(16, size, 3.3, 2)).toBe(4);
  expect(laneCount(1, size, 3.3, 1.3)).toBe(1);
  const paths = [[[-20, 0], [0, 0]], [[0, 0], [0, 15]], [[30, 0], [0, 0]]].map(a => ({ closed: false, points: a.map(([x, y]) => ({ x: x!, y: y! })) }));
  expect(routes(paths).map(l => l.points.length).sort()).toEqual([2, 3]);
});
it('offers a new parallel curve with unequal arc lengths and preserves N, spacing, locks and size constraints', async () => {
  const artwork = await art();
  const job = { ...opts, artwork };
  const n = planSizes(job), o = planSizes({ ...job, rowPlan: true });
  expect(o.proposals.previous!.template.stones).toEqual(n.auto!.template.stones);
  const lengths = o.ranking.find(r => r.key === 'ribbon')!.lanes!;
  expect(lengths.length).toBeGreaterThan(1);
  expect(new Set(lengths).size).toBeGreaterThan(1);
  const plan = await compareSizes({ ...job, rowPlan: true });
  expect(plan.auto!.template.stones.length).toBe(o.auto!.template.stones.length);
  for (const p of Object.values(plan.proposals)) expect(minimumHoleGap(p.template.stones)).toBeGreaterThanOrEqual(.508 - 1e-8);
  expect(o.required?.template.stones).toEqual(n.required?.template.stones);
  const frozen = planSizes({ ...job, rowPlan: true, locks: o.auto!.template.stones });
  expect(frozen.auto!.template.stones.map(s => s.center)).toEqual(o.auto!.template.stones.map(s => s.center));
}, 60000);

it('replays the matching N stage in the editor and validates every approved row placement', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const { proof, verifyProof } = await import('@/src/lib/rhinestone-engine/exportQa/autoProof');
  const recipe = { source, name: 'O', width: 136, profile: opts.profile, mode: 'auto' as const, pair: ['SS6', 'SS10'] as ['SS6', 'SS10'], design: 'balanced' as const };
  const o = await compute(recipe), n = await compute({ ...recipe, comparison: 'N' });
  expect(o.choices.previous!.stones).toEqual(n.choices.auto!.stones);
  expect(o.reference.stones).toEqual(n.reference.stones);
  expect(o.choices.auto!.stones).toEqual(o.choices[o.ranking![0]!.key]!.stones);
  for (const r of o.ranking!) {
    const v = o.choices[r.key]!;
    expect(verifyProof(v, proof(v)).count).toBe(v.stones.length);
  }
}, 60000);

it('plans around an opening with only the mask, and preserves the exact requested size', async () => {
  const input = await art('<svg><path fill-rule="evenodd" d="M0 30A30 30 0 1 1 60 30A30 30 0 1 1 0 30Z M12 30A18 18 0 1 1 48 30A18 18 0 1 1 12 30Z"/></svg>', 60);
  const artwork = { ...input, placedShapes: [] };
  const job = { ...opts, artwork, rowPlan: true };
  const p = planSizes(job);
  expect(p.ranking.length).toBeGreaterThan(1);
  expect(p.alternatives.small!.template.stones.every(s => s.stoneSize === 'SS6')).toBe(true);
  for (const a of Object.values(p.proposals)) for (const s of a.template.stones) {
    expect(Math.hypot(s.center.x - 40, s.center.y - 40) - spec(s.stoneSize).visible / 2).toBeGreaterThan(17.5);
  }
  expect(planSizes(job).auto!.template.stones).toEqual(p.auto!.template.stones);
}, 30000);
