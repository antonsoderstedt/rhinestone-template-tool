import { it, expect } from 'vitest';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { lockedL } from '../scripts/evaluation/bankL';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { designs } from '@/src/lib/rhinestone-engine/artwork/design';
import { negative } from '../scripts/evaluation/control';
const opts = { small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true, compose: true, balanceRows: true, structure: true, design: 'balanced' } as const;
const shape = (svg: string, widthMm: number) => sizeLayers({ type: 'svg', svg, widthMm }, true);

it('recognises the ears and paired openings from paint with no vector paths or labels', async () => {
  const j = lockedL().jobs[34]!;
  const artwork = { ...await shape(j.source, j.width), placedShapes: [] };
  const job = { ...opts, artwork };
  const k = planSizes(job), l = planSizes({ ...job, character: true });
  expect(l.landmarks.filter(m => m.kind === 'pair').length).toBeGreaterThanOrEqual(2);
  for (const x of [10, 122]) {
    expect(l.landmarks.some(m => m.kind === 'tip' && Math.hypot(m.x - x, m.y - 10) < 2)).toBe(true);
    const gap = (plan: typeof k) => Math.min(...plan.auto!.template.stones.map(s => Math.hypot(s.center.x - x, s.center.y - 10) - spec(s.stoneSize).visible / 2));
    expect(gap(l)).toBeLessThan(gap(k) - .35);
  }
  expect(l.auto!.template.stones).toEqual(planSizes({ ...job, character: true }).auto!.template.stones);
  expect(k.landmarks).toEqual([]);
}, 30000);

it('preserves size requests, accents, locked centres and bounds across styles', async () => {
  const artwork = await shape('<svg><path fill-rule="evenodd" d="M0 0L42 18L84 0V58H0Z M36 32H48V44H36Z"/><circle cx="95" cy="33" r="2" fill="#bb3344"/></svg>', 97);
  const original = planSizes({ ...opts, artwork }).required!.template.stones;
  for (const design of designs) {
    const request = { ...opts, artwork, design, character: true };
    const plan = await compareSizes(request);
    expect(plan.landmarks.some(m => m.kind === 'accent')).toBe(true);
    const list = plan.required!.template.stones;
    expect(new Set(list.map(s => s.stoneSize)).size).toBe(2);
    expect(minimumHoleGap(list)).toBeGreaterThanOrEqual(.508);
    expect(list.every(s => Math.hypot(s.center.x - 52, s.center.y - 48) > 5 + spec(s.stoneSize).visible / 2)).toBe(true);
    const locks = planSizes({ ...request, locks: original }).required!.template.stones;
    expect(locks.map(s => [s.id, s.center, s.stoneSize])).toEqual(original.map(s => [s.id, s.center, s.stoneSize]));
    expect(negative(true, true, true, true, design, true).filter(r => r.blocked)).toHaveLength(12);
  }
}, 60000);

it('compares the same style to frozen K and leaves Solid and J alone', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const { openProject } = await import('@/src/lib/rhinestone-engine/project/autoProject');
  const { source, name, width } = lockedL().jobs[37]!;
  const recipe = { source, name, width, profile: opts.profile, mode: 'auto' as const, pair: ['SS6', 'SS10'] as ['SS6', 'SS10'], design: 'elegant' as const };
  const l = await compute(recipe), k = await compute({ ...recipe, comparison: 'K' }), j = await compute({ ...recipe, comparison: 'J' });
  expect(l.landmarks.some(m => m.kind === 'tip')).toBe(true);
  expect(k.landmarks).toEqual([]);
  expect(k.choices.auto!.recipe).toEqual(recipe);
  expect(j.choices.auto!.recipe.design).toBeUndefined();
  expect(l.reference.stones).toEqual(k.reference.stones);
  expect(openProject(JSON.stringify(l.choices.auto)).stones).toEqual(l.choices.auto!.stones);
  const frozen = await compareSizes({ ...opts, design: 'elegant', artwork: await shape(source, width) });
  expect(k.choices.auto!.stones).toEqual(frozen.auto!.template.stones);
}, 60000);
