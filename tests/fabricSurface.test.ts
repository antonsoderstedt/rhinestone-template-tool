import { describe, expect, it } from 'vitest';
import { drapePoints } from '../studio2/fabricSurface';
describe('Gem placement on sewn meshes', () => {
  const front = { positions: [-10, -20, 1, 10, -20, 3, 10, 0, 3, -10, 0, 1], indices: [0, 1, 2, 2, 3, 0] };
  const back = { positions: [-10, -20, -7, 0, 0, -7, 10, -20, -7] };
  const stones = [
    { x: 0, y: -10 },
    { x: 6, y: -11 },
    { x: 12, y: -2 },
  ];
  it('uses the nearest visible face and slope, regardless of winding', () => {
    const [a, b, c] = drapePoints(stones, [front, back], 1);
    expect(a?.z).toBeCloseTo(2);
    expect(a?.nx).toBeCloseTo(-0.0995);
    expect(b?.z).toBeCloseTo(2.6);
    expect(c).toBeUndefined();
    const [d] = drapePoints(stones, [front, back], -1);
    expect(d?.z).toBe(-7);
    expect(d?.nz).toBe(-1);
  });
  it('skips collapsed triangles and leaves the design coordinates unchanged', () => {
    const before = structuredClone(stones);
    expect(drapePoints(stones, [{ positions: Array(9).fill(0) }], 1).filter(Boolean)).toHaveLength(0);
    expect(stones).toEqual(before);
  });
  it('rejects occluded sleeves, body stones on sleeves, opposite faces and missing panel metadata', () => {
    const body = { ...front, panel: 'body' as const };
    const sleeve = { ...back, panel: 'sleeve' as const };
    const pts = [body, sleeve].map(({ panel }) => ({ ...stones[0], panel }));
    const [a, b] = drapePoints(pts, [body, sleeve], 1);
    expect(a?.surface).toBe(0);
    expect(b).toBeUndefined();
    const [c, d] = drapePoints(pts, [body, sleeve], -1);
    expect(c).toBeUndefined();
    expect(d?.surface).toBe(1);
    expect(drapePoints(pts, [{ ...body, face: -1 }], 1)[0]).toBeUndefined();
    expect(drapePoints(pts, [front], 1)[1]).toBeUndefined();
  });
});
