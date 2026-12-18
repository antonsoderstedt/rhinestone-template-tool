import { it, expect } from 'vitest';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { analyseParts, dist } from '@/src/lib/rhinestone-engine/artwork/partMap';
import { spec, inside, fits } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { rhythm } from '@/src/lib/rhinestone-engine/artwork/guidedRows';
import { flowRows, designs } from '@/src/lib/rhinestone-engine/artwork/design';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { negative } from '../scripts/evaluation/control';
const opts = { small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true, compose: true, balanceRows: true, structure: true } as const;
const small = spec('SS6'), pair = { small, large: spec('SS10'), gap: .508 };
const shape = (body: string, widthMm: number) => sizeLayers({ type: 'svg', svg: '<svg>' + body + '</svg>', widthMm }, true);

it('evens the step through a long bend without shifting terminals or mutating input', async () => {
  const artwork = await shape('<path d="M0 0H82V30H0Z"/>', 82);
  const field = buildRegionField(artwork.layers[0]!.mask);
  const part = analyseParts({ field, shapes: [], pitch: small.pitchMm, hole: small.holeDiameterMm, minimum: small.minCentreDistanceMm })[0]!;
  const dots = Array.from({ length: 20 }, (_, i) => ({ x: 16 + i * 3.48 + (i % 2 ? .24 : 0), y: 24 + 4 * Math.sin(i / 6), size: small, fixed: true }));
  const copy = structuredClone(dots);
  const next = flowRows(part, pair, dots);
  expect(rhythm(next)).toBeLessThan(rhythm(dots) * .75);
  expect(next[0]).toEqual(dots[0]); expect(next.at(-1)).toEqual(dots.at(-1));
  expect(dots).toEqual(copy);
  next.forEach((p, i) => {
    expect(inside(part, p)).toBe(true);
    expect(dist(p, dots[i]!)).toBeLessThan(.65);
    expect(next.every(q => q === p || fits(p, q, pair.gap))).toBe(true);
  });
});
it('keeps the outline and produces ordered open, balanced and dense fills', async () => {
  const artwork = await shape('<path fill-rule="evenodd" d="M0 0H102V66H0Z M38 25H64V41H38Z"/>', 102);
  const cases = designs.map(design => planSizes({ ...opts, artwork, design }).alternatives.small!.template.stones);
  const [open, mid, dense] = cases;
  expect(open!.length).toBeLessThan(mid!.length);
  expect(dense!.length).toBeGreaterThan(mid!.length);
  for (const stones of cases) {
    expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
    expect(stones.every(s => s.center.x <= 48 || s.center.x >= 74 || s.center.y <= 35 || s.center.y >= 51)).toBe(true);
    for (const x of [10, 112]) for (const y of [10, 76]) expect(stones.some(s => dist(s.center, { x, y }) < 4.2)).toBe(true);
    expect(stones.every(s => s.stoneSize === 'SS6')).toBe(true);
  }
}, 30000);
it('preserves locked geometry, distinct accents and required mixes for all styles', async () => {
  const artwork = await shape('<path d="M0 0H76V36H0Z"/><circle cx="87" cy="18" r="2"/>', 89);
  const mixed = (await compareSizes({ ...opts, artwork })).required!.template.stones;
  for (const design of designs) {
    const job = { ...opts, artwork, design };
    const trial = (await compareSizes(job)).required!.template.stones;
    expect(new Set(trial.map(s => s.stoneSize)).size).toBe(2);
    expect(trial.some(s => s.center.x > 93)).toBe(true);
    const frozen = planSizes({ ...job, locks: mixed }).required!.template.stones;
    expect(frozen.map(s => [s.id, s.center, s.stoneSize]).sort()).toEqual(mixed.map(s => [s.id, s.center, s.stoneSize]).sort());
    expect(negative(true, true, true, true, design).filter(r => r.blocked)).toHaveLength(12);
  }
}, 30000);
it('saves K style in the frozen project, keeps J unchanged and restores the default', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const { openProject } = await import('@/src/lib/rhinestone-engine/project/autoProject');
  const { proof, verifyProof } = await import('@/src/lib/rhinestone-engine/exportQa/autoProof');
  const recipe = { source: '<svg><path d="M0 0H82V48H0Z"/></svg>', name: 'K', width: 82, profile: opts.profile, mode: 'auto' as const, pair: ['SS6', 'SS10'] as ['SS6', 'SS10'] };
  const prev = await compute({ ...recipe, comparison: 'J', design: 'elegant' });
  const current = await compute(recipe);
  expect(current.choices.auto!.recipe.design).toBe('balanced');
  expect(prev.choices.auto!.recipe).toEqual(recipe);
  expect(prev.reference.stones).toEqual(current.reference.stones);
  const p = (await compute({ ...recipe, design: 'elegant' })).choices.auto!;
  const reopened = openProject(JSON.stringify(p));
  expect(reopened.recipe.design).toBe('elegant');
  expect(reopened.stones).toEqual(p.stones);
  expect(verifyProof(reopened, proof(p)).count).toBe(p.stones.length);
  expect(() => openProject(JSON.stringify({ ...p, recipe: { ...p.recipe, design: 'other' } }))).toThrow();
}, 60000);
