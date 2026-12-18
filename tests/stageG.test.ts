import { negative } from '../scripts/evaluation/control';
import { it, expect } from 'vitest';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { bank } from '../scripts/evaluation/bank';
import { decode } from '../scripts/evaluation/run';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { rhythm, junctionPaths } from '@/src/lib/rhinestone-engine/artwork/guidedRows';
import { autoProject } from '@/src/lib/rhinestone-engine/project/autoProject';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
const pair = { small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true } as const;
it('paints implicit SVG closures with counters and leaves the stroke open', async () => {
  const shape = (z: string) => '<svg><path fill-rule="evenodd" d="M0 0 H60 V40 H0' + z + ' M10 10 H40 V20 H10' + z + '"/><path stroke="#fe1257" stroke-width="2" fill="none" d="M0 0 H20 V20"/></svg>';
  const get = (z: string) => sizeLayers({ type: 'svg', svg: shape(z), widthMm: 60 }, true);
  const a = await get(''), b = await get('Z');
  expect(a.layers.map(l => l.areaMm2)).toEqual(b.layers.map(l => l.areaMm2));
  expect(a.layers[0]!.areaMm2).toBeGreaterThan(1800);
  expect(a.placedShapes?.[1]?.polylines[0]?.closed).toBeFalsy();
});
it('splits interior crossings at one shared anchor without changing closed rings', () => {
  const paths = junctionPaths([{ points: [{ x: 0, y: 8 }, { x: 16, y: 8 }] }, { points: [{ x: 8, y: 0 }, { x: 8, y: 16 }] }]);
  expect(paths.length).toBe(4);
  expect(paths.every(l => l.points.some(p => p.x === 8 && p.y === 8))).toBe(true);
  const ring = [{ closed: true, points: [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 8, y: 2 }] }];
  expect(junctionPaths(ring)).toEqual(ring);
});
it('recognises balanced runs and penalises interrupted spacing', () => {
  const size = spec('SS10');
  const lane = (xs: number[]) => xs.map(x => ({ x: x * size.pitchMm, y: 5, size, fixed: true }));
  expect(rhythm(lane([0, 1, 2, 3, 4]))).toBeLessThan(rhythm(lane([0, 1, 2.4, 3.8, 4.8])));
});
it.each(['F101', 'F501', 'F601', 'F604', 'F605', 'F610'])('produces a verified first proposal for %s without losing colours', async id => {
  const j = (await bank()).find(r => r.id === id)!;
  const artwork = await sizeLayers(await decode(j), true), p = await compareSizes({ artwork, ...pair });
  expect(p.auto).toBeDefined();
  const stones = p.auto!.template.stones;
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
  expect(new Set(stones.map(s => s.metadata?.layerColour))).toEqual(new Set(artwork.layers.filter(l => l.role === 'stones').map(l => l.colour)));
  const doc = autoProject({ width: j.width, source: j.source, name: j.name, profile: pair.profile, pair: ['SS6', 'SS10'], mode: 'auto' }, stones, 'auto');
  expect(verifyProof(doc, proof(doc)).count).toBe(stones.length);
}, 30000);
it('keeps the previous Auto import available for read-only comparison', async () => {
  const { compute } = await import('../app/editor/auto/compute');
  const input = { source: '<svg><path d="M0 0 H60 V40 H0 M10 10 H40 V20 H10" fill-rule="evenodd"/></svg>', name: 'Open', pair: ['SS6', 'SS10'] as ['SS6', 'SS10'], profile: pair.profile, width: 65, mode: 'auto' as const };
  await expect(compute({ ...input, comparison: 'F' })).rejects.toThrow(/Ingen giltig/);
  const next = await compute(input);
  expect(next.choices.auto!.stones.length).toBeGreaterThan(10);
  expect(next.reference.stones.length).toBe(0);
  expect(next.choices.auto!.recipe).toEqual({ ...input, design: 'balanced' });
  const historical = await compute({ ...input, comparison: 'G' });
  expect(historical.choices.auto!.recipe).toEqual(input);
});
it('prefers an uninterrupted contour over a sparse broken stroke at tight bends', async () => {
  const j = (await bank()).find(r => r.id === 'F203')!;
  const artwork = await sizeLayers(await decode(j), true), p = await compareSizes({ artwork, ...pair });
  expect(p.auto!.selections.every(s => s.grade.coverage >= .9)).toBe(true);
});

it('rejects all twelve negative controls with G enabled', () => {
  const controls = negative(true);
  expect(controls).toHaveLength(12);
  expect(controls.filter(r => !r.blocked)).toEqual([]);
});
it('preserves locked positions and sizes under guided placement', async () => {
  const artwork = await sizeLayers({ type: 'svg', svg: '<svg><circle r="15" cx="30" cy="30"/></svg>', widthMm: 32 }, true);
  const original = await compareSizes({ artwork, ...pair });
  const locks = original.auto!.template.stones;
  const replay = await compareSizes({ artwork, ...pair, locks });
  expect(replay.auto!.template.stones.map(s => [s.id, s.center, s.stoneSize])).toEqual(locks.map(s => [s.id, s.center, s.stoneSize]));
});
