import { it, expect } from 'vitest';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { distribution, pattern, omitRows } from '@/src/lib/rhinestone-engine/artwork/portfolio';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';

const size = spec('SS6');
const dot = (x: number, y: number) => ({ x, y, size, fixed: false });
const opts = { small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true, compose: true, balanceRows: true, structure: true, design: 'balanced', character: true, scene: true } as const;
const source = '<svg><path fill-rule="evenodd" d="M0 0H82V54H0Z M25 19H57V39H25Z"/><circle cx="92" cy="27" r="3" fill="#aa0044"/></svg>';

it('measures spacing and row continuity independent of orientation, without forcing a symmetric mass', () => {
  const line = Array.from({ length: 50 }, (_, i) => dot(0, i * 3.3));
  expect(pattern(line)).toEqual({ close: 1, chain: .96, thin: 1 });
  expect(pattern(line.map(p => dot(p.y, 0)))).toEqual(pattern(line));
  const points = [dot(0, 0), dot(1, 1), dot(2, 2), dot(20, 20)];
  const loss = distribution(points);
  expect(loss(points)).toBeCloseTo(0);
  expect(loss([...points.slice(1), dot(21, 21)])).toBeGreaterThan(.1);
});
it('omits a complete short secondary row only with backing on both sides and no protected point', () => {
  const row = [dot(0, 0), dot(3.3, 0), dot(6.6, 0)];
  const flank = (y: number) => row.map(p => dot(p.x, y));
  const all = [...row, ...flank(-3.3), ...flank(3.3)];
  const eligible = new Set(row);
  expect(omitRows(all, eligible, new Set())).toEqual(all.slice(3));
  expect(omitRows(all, eligible, new Set([row[0]!]))).toEqual(all);
  const continued = [...all, dot(9.9, 0)];
  expect(omitRows(continued, eligible, new Set())).toEqual(continued);
  expect(omitRows(all.slice(0, 6), eligible, new Set())).toHaveLength(6);
});
it('keeps M reproducible, ranks unique validated drawings and retains locks, colours and size policies', async () => {
  const artwork = await sizeLayers({ type: 'svg', svg: source, widthMm: 95 }, true);
  const job = { ...opts, artwork, portfolio: true };
  const m = planSizes({ ...job, portfolio: false }), n = planSizes(job);
  expect(m.ranking).toEqual([]);
  expect(n.proposals.base!.template.stones).toEqual(m.auto!.template.stones);
  expect(n.ranking.length).toBeGreaterThan(1);
  expect(n.auto).toEqual(n.proposals[n.ranking[0]!.key]);
  expect(new Set(n.ranking.map(r => JSON.stringify(n.proposals[r.key]!.template.stones.map(s => [s.center, s.stoneSize])))).size).toBe(n.ranking.length);
  const valid = await compareSizes(job);
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  expect(valid.auto!.template.stones.slice().sort(byId)).toEqual(n.auto!.template.stones.slice().sort(byId));
  for (const v of Object.values(valid.proposals)) {
    expect(minimumHoleGap(v.template.stones)).toBeGreaterThanOrEqual(.508 - 1e-8);
    expect(new Set(v.template.stones.map(s => s.metadata?.layerColour)).size).toBe(2);
  }
  expect(n.required?.template.stones).toEqual(m.required?.template.stones);
  expect(n.alternatives.small?.template.stones).toEqual(m.alternatives.small?.template.stones);
  const frozen = planSizes({ ...job, locks: n.auto!.template.stones });
  expect(frozen.ranking).toEqual([]);
  expect(frozen.auto!.template.stones.map(s => s.center)).toEqual(n.auto!.template.stones.map(s => s.center));
}, 60000);

it('compares against the original M for the selected style while leaving Solid alone', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const recipe = { source, name: 'N', width: 95, profile: opts.profile, mode: 'auto' as const, pair: ['SS6', 'SS10'] as ['SS6', 'SS10'], design: 'balanced' as const };
  const n = await compute({ ...recipe, comparison: 'N' }), m = await compute({ ...recipe, comparison: 'M' });
  expect(m.ranking).toEqual([]);
  expect(n.choices.base!.stones).toEqual(m.choices.auto!.stones);
  expect(n.choices.auto!.stones).toEqual(n.choices[n.ranking![0]!.key]!.stones);
  expect(n.reference.stones).toEqual(m.reference.stones);
}, 60000);

it('offers a sparser rendering without erasing contour anchors or changing colours', async () => {
  const { lockedM } = await import('../scripts/evaluation/bankM');
  const job = lockedM().jobs.find(j => j.id === 'K103')!;
  const artwork = await sizeLayers({ type: 'svg', svg: job.source, widthMm: job.width }, true);
  const plan = await compareSizes({ ...opts, artwork, portfolio: true, design: 'balanced' });
  const lighter = plan.proposals.open, base = plan.proposals.base!;
  expect(lighter).toBeDefined();
  const positions = (list: typeof base.template.stones) => list.filter(s => s.metadata?.compositionRole === 'primary').map(s => [s.center, s.stoneSize, s.metadata?.layerColour]);
  expect(positions(lighter!.template.stones)).toEqual(positions(base.template.stones));
  expect(lighter!.template.stones.length).toBeLessThan(base.template.stones.length);
}, 60000);
