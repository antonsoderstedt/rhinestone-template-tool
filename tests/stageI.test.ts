import { it, expect } from 'vitest';
import { lockedI } from '../scripts/evaluation/bankI';
import { sizeLayers } from '../app/editor/sizeComparison';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { analyseParts, dist } from '@/src/lib/rhinestone-engine/artwork/partMap';
import { spec, inside, fits, type Dot } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { balance } from '@/src/lib/rhinestone-engine/artwork/balance';
import { isolatedCount } from '@/src/lib/rhinestone-engine/artwork/composition';

const pair = { small: spec('SS6'), large: spec('SS10'), gap: .508 };
async function band() {
  const a = await sizeLayers({ type: 'svg', svg: '<svg><path d="M0 0H63V4H0Z"/></svg>', widthMm: 63 }, true);
  const field = buildRegionField(a.layers[0]!.mask);
  return analyseParts({ field, shapes: [], pitch: pair.small.pitchMm, minimum: pair.small.minCentreDistanceMm, hole: pair.small.holeDiameterMm })[0]!;
}
it('pins the two disjoint sets and five physical trial jobs', () => {
  const { jobs } = lockedI();
  expect(new Set(jobs.map(j => j.source)).size).toBe(20);
  expect(jobs.filter(j => j.physical).map(j => j.id)).toEqual(['I103', 'I203', 'I303', 'I403', 'I503']);
});
const row = (): Dot[] => Array.from({ length: 18 }, (_, i) => ({ x: 12 + i * 3.46, y: i % 2 ? 11.55 : 12.45, fixed: true, size: pair.small }));
it('centres a wavering row deterministically while keeping the same stones and cut gap', async () => {
  const part = await band(), a = row(), b = balance(part, pair, a);
  expect(a).toEqual(row());
  expect(b).toEqual(balance(part, pair, a));
  expect(b.map(p => p.size)).toEqual(a.map(p => p.size));
  expect(b.reduce((s, p) => s + Math.abs(p.y - 12), 0)).toBeLessThan(6);
  expect(isolatedCount(b)).toBe(0);
  b.forEach((p, i) => {
    expect(inside(part, p)).toBe(true);
    expect(dist(p, a[i]!)).toBeLessThanOrEqual(.55);
    expect(b.every(q => q === p || fits(p, q, pair.gap))).toBe(true);
  });
});
it('leaves locked designs and detached accents unchanged', async () => {
  const part = await band(), a = row();
  a[5]!.lockId = 'lock';
  expect(balance(part, pair, a)).toEqual(a);
  expect(balance(part, pair, a.slice(0, 1))).toEqual(a.slice(0, 1));
});
it('preserves the H reference, stone sizes and cut proof across a balanced layout', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const { proof, verifyProof } = await import('@/src/lib/rhinestone-engine/exportQa/autoProof');
  const j = lockedI().jobs[4]!;
  const recipe = { source: j.source, name: j.name, width: j.width, profile: 'magic-flock-cricut-maker',
    mode: 'auto' as const, pair: ['SS6','SS10'] as ['SS6','SS10'] };
  const i = await compute({ ...recipe, comparison: 'I' }), h = await compute({ ...recipe, comparison: 'H' });
  const a = i.choices.auto!, b = h.choices.auto!;
  expect(a.recipe).toEqual(b.recipe);
  expect(i.reference.stones).toEqual(h.reference.stones);
  expect(a.stones).not.toEqual(b.stones);
  const old = new Map(b.stones.map(s=>[s.id,s]));
  expect(a.stones.length).toBe(b.stones.length);
  for (const s of a.stones) {
    expect(s.stoneSize).toBe(old.get(s.id)!.stoneSize);
    expect(dist(s.center,old.get(s.id)!.center)).toBeLessThan(.55);
  }
  expect(verifyProof(a,proof(a)).count).toBe(a.stones.length);
}, 60000);
it('still blocks every negative control', async () => {
  const { negative } = await import('../scripts/evaluation/control');
  expect(negative(true,true,true).filter(r=>r.blocked)).toHaveLength(12);
});
