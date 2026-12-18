import { it, expect } from 'vitest';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { lockedM } from '../scripts/evaluation/bankM';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { designs } from '@/src/lib/rhinestone-engine/artwork/design';
import { negative } from '../scripts/evaluation/control';
const opts = { small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true, compose: true, balanceRows: true, structure: true, design: 'balanced', character: true } as const;
const art = (svg: string, widthMm: number) => sizeLayers({ type: 'svg', svg, widthMm }, true);

it('reads outer and enclosed edges, fill and open slots from combined paint without paths', async () => {
  const source = '<svg><path fill-rule="evenodd" d="M0 0H82V59H0Z M25 19H57V40H25Z"/><path fill="#ae3755" d="M85 2H110V56H85Z"/></svg>';
  const artwork = { ...await art(source, 110), placedShapes: [] };
  const job = { ...opts, artwork, scene: true }, plan = planSizes(job), list = plan.auto!.template.stones;
  const roles = new Set(list.map(s => s.metadata?.compositionRole));
  expect(roles).toEqual(new Set(['primary', 'secondary', 'fill']));
  expect(plan.spaces.some(s => s.x > 35 && s.x < 67 && s.y > 29 && s.y < 50)).toBe(true);
  expect(plan.spaces.some(s => s.x > 92 && s.x < 95 && s.y > 16 && s.y < 64)).toBe(true);
  expect(minimumHoleGap(list)).toBeGreaterThanOrEqual(.508);
  expect(planSizes(job).auto!.template.stones).toEqual(list);
  expect(planSizes({ ...job, scene: false }).auto!.template.stones.every(s => !s.metadata?.compositionRole)).toBe(true);
}, 45000);

it('keeps L tips, explicit locks and valid size choices for every style', async () => {
  const j = lockedM().jobs[34]!, artwork = await art(j.source, j.width);
  const previous = planSizes({ ...opts, artwork }).auto!.template.stones;
  const next = (await compareSizes({ ...opts, artwork, scene: true })).auto!.template.stones;
  for (const x of [10, 122]) {
    const gap = (list: typeof next) => Math.min(...list.map(s => Math.hypot(s.center.x - x, s.center.y - 10) - spec(s.stoneSize).visible / 2));
    expect(gap(next)).toBeLessThanOrEqual(gap(previous) + .001);
  }
  const small = await art('<svg><path d="M0 0H70V42H0Z"/><circle cx="80" cy="21" r="2"/></svg>', 82);
  for (const design of designs) {
    const job = { ...opts, design, artwork: small, scene: true };
    const plan = planSizes(job), mixed = plan.required!.template.stones;
    expect(new Set(mixed.map(s => s.stoneSize)).size).toBe(2);
    expect(plan.alternatives.small!.template.stones.every(s => s.stoneSize === 'SS6')).toBe(true);
    const frozen = planSizes({ ...job, locks: mixed }).required!.template.stones;
    expect(frozen.map(s => [s.id, s.center, s.stoneSize])).toEqual(mixed.map(s => [s.id, s.center, s.stoneSize]));
    expect(negative(true, true, true, true, design, true, true).filter(r => r.blocked)).toHaveLength(12);
  }
}, 60000);

it('compares M with the same L style, preserves the baseline and survives proof export', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const { openProject } = await import('@/src/lib/rhinestone-engine/project/autoProject');
  const { proof, verifyProof } = await import('@/src/lib/rhinestone-engine/exportQa/autoProof');
  const recipe = { source: '<svg><path fill-rule="evenodd" d="M0 0H82V54H0Z M25 19H57V39H25Z"/></svg>', name: 'M', width: 82, profile: opts.profile, mode: 'auto' as const, pair: ['SS6', 'SS10'] as ['SS6', 'SS10'], design: 'elegant' as const };
  const m = await compute(recipe), l = await compute({ ...recipe, comparison: 'L' });
  const prev = await compareSizes({ ...opts, design: 'elegant', artwork: await art(recipe.source, recipe.width) });
  expect(l.choices.auto!.stones).toEqual(prev.auto!.template.stones);
  expect(m.reference.stones).toEqual(l.reference.stones);
  expect(l.spaces).toEqual([]);
  expect(m.spaces.length).toBeGreaterThan(0);
  const frozen = openProject(JSON.stringify(m.choices.auto));
  expect(frozen.stones.every(s => s.metadata?.compositionRole)).toBe(true);
  expect(verifyProof(frozen, proof(frozen)).count).toBe(frozen.stones.length);
}, 60000);

it('coordinates fill rows while keeping colour ownership and the source openings', async () => {
  const j = lockedM().jobs[41]!, artwork = await art(j.source, j.width);
  const old = planSizes({ ...opts, artwork }).auto!;
  const proposal = planSizes({ ...opts, artwork, scene: true }).auto!;
  expect(proposal.selections.some(c => c.layout?.includes('sharedRows'))).toBe(true);
  const colours = (list: typeof proposal.template.stones) => [...new Set(list.map(s => s.metadata?.layerColour))].sort();
  const stones = proposal.template.stones;
  expect(colours(stones)).toEqual(colours(old.template.stones));
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
  for (const [, x, y] of lockedM().checks[j.id]!) {
    expect(stones.every(s => Math.hypot(s.center.x-x-10, s.center.y-y-10) > spec(s.stoneSize).visible/2)).toBe(true);
  }
}, 45000);
