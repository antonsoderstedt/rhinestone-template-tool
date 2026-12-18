import { it, expect } from 'vitest';
import { lockedJ } from '../scripts/evaluation/bankJ';
import { sizeLayers, compareSizes } from '../app/editor/sizeComparison';
import { analyseParts, dist } from '@/src/lib/rhinestone-engine/artwork/partMap';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { throughRows, reflectPairs, matchMask } from '@/src/lib/rhinestone-engine/artwork/structure';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { negative } from '../scripts/evaluation/control';
const small = spec('SS6'), large = spec('SS10'), pair = { small, large, gap: .508 };
const shape = (body: string, widthMm: number) => sizeLayers({ type: 'svg', svg: '<svg>' + body + '</svg>', widthMm }, true);
async function parts(body: string, width: number) {
  const a = await shape(body, width);
  return analyseParts({ field: buildRegionField(a.layers[0]!.mask), shapes: a.placedShapes ?? [], pitch: small.pitchMm, hole: small.holeDiameterMm, minimum: small.minCentreDistanceMm });
}
it('joins separate strokes on one crossing centre and four continuous arms', async () => {
  const part = (await parts('<path d="M0 30H60" fill="none" stroke="#111" stroke-width="3"/><path d="M30 0V60" fill="none" stroke="#111" stroke-width="3"/>', 63))[0]!;
  const dots = throughRows(part, small);
  const p = part.sources[0]!.polylines[0]!.points[0]!;
  const center = { x: part.sources[1]!.polylines[0]!.points[0]!.x, y: p.y };
  expect(dots.filter(d => dist(d, center) < .01)).toHaveLength(1);
  expect(dots.filter(d => dist(d, center) < 4)).toHaveLength(5);
  expect(dots.every(d => Math.min(Math.abs(d.x - center.x), Math.abs(d.y - center.y)) < .002)).toBe(true);
});
it('balances opposite pairs and preserves a user lock', async () => {
  const part = (await parts('<path d="M0 0H44V24H0Z"/>', 44))[0]!;
  const x = part.field.originX + part.field.cols * part.field.cell / 2;
  const a = [-13, -9, -5, 5.4, 9.4, 13.4].map(dx => ({ x: x + dx, y: 20, size: small, fixed: true }));
  const b = reflectPairs(part, pair, a);
  expect(Math.abs(b[0]!.x + b[5]!.x - 2 * x)).toBeLessThan(.01);
  const pinned = a.map(p => ({ ...p, lockId: 'p' }));
  expect(reflectPairs(part, pair, pinned)).toEqual(pinned);
});
it('matches a reflected repeat from visible geometry and rejects a different mask', async () => {
  const [a, b, c] = await parts('<path d="M0 0H20V6H6V24H0Z M35 0H55V24H49V6H35Z M70 0H90V24H70Z"/>', 90);
  expect(matchMask(a!, b!)).toBeDefined();
  expect(matchMask(a!, c!)).toBeUndefined();
});
it.each([18, 19])('recovers all visible colours of prior failure %i with valid spacing', async k => {
  const j = lockedJ().jobs[k]!;
  const artwork = await sizeLayers({ type: 'svg', svg: j.source, widthMm: j.width }, true);
  const job = { artwork, small: 'SS6', large: 'SS10', profile: 'magic-flock-cricut-maker', guided: true, compose: true, balanceRows: true, structure: true } as const;
  const r = await compareSizes(job);
  const stones = r.auto!.template.stones;
  expect(new Set(stones.map(s => s.metadata?.layerColour))).toEqual(new Set(artwork.layers.filter(l => l.role === 'stones').map(l => l.colour)));
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508 - 1e-8);
  expect(r.warnings.length).toBeGreaterThan(0);
}, 90000);
it('retains a warning and cannot omit the only detail of a colour', async () => {
  const artwork = await shape('<circle cx="8" cy="8" r="8" fill="#222"/><circle cx="30" cy="8" r=".2" fill="#b21"/>', 30);
  const job = { artwork, small: 'SS6', large: 'SS10', guided: true, compose: true, balanceRows: true, structure: true } as const;
  const r = await compareSizes(job);
  expect(r.auto).toBeUndefined();
  expect(r.warnings.length).toBeGreaterThan(0);
});
it('blocks all negative controls', () => expect(negative(true, true, true, true).filter(n => n.blocked)).toHaveLength(12));
