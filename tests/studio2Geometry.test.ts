import { describe, expect, it } from 'vitest';
import { studioHole, spacingScale, thinStones } from '../src/lib/rhinestone-engine/project/studioGeometry';

describe('Studio 2.0 cut measurements', () => {
  const values = new Map([['SS6', 2.65]]);
  const approved = { d: 2.7, approved: true, profile: 'flock', confirmation: 'flock/SS6/2.7' };
  it('uses the same measured hole for display and cut', () => {
    expect(studioHole('SS6', 2.54, 'flock', values)).toEqual({ d: 2.65, ok: true });
    expect(studioHole('SS8', 2.9, 'flock', values)).toEqual({ d: 2.9, ok: false });
    expect(studioHole('SS6', 2.54, 'flock', values, approved)).toEqual({ d: 2.7, ok: true });
  });
  it('does not silently approve other sizes, material, changed values or fixed imports', () => {
    expect(studioHole('SS6', 2.54, 'flock', values, approved, 2.88)).toEqual({ d: 2.88, ok: false });
    expect(studioHole('SS8', 2.9, 'flock', values, approved).ok).toBe(false);
    expect(studioHole('SS6', 2.54, 'other', values, approved).ok).toBe(false);
    expect(studioHole('SS6', 2.54, 'flock', values, { ...approved, d: 2.9 }).ok).toBe(false);
    expect(studioHole('SS6', 2.54, 'flock', new Map(), { ...approved, confirmation: undefined }).ok).toBe(false);
  });
  it('uniform expansion respects mixed radii, detects duplicates and keeps correct input', () => {
    const p = { x: 0, y: 0, d: 3 };
    expect(spacingScale([p, { ...p, x: 3, d: 4 }], 0.55)).toBeCloseTo(1.35);
    expect(spacingScale([p, { ...p, x: 6 }], 0.55, 0.8)).toBeCloseTo(0.8);
    expect(spacingScale([p, { ...p, x: 4 }], 0.55, 0.8)).toBeCloseTo(3.55 / 4);
    expect(spacingScale([p, p], 0.55)).toBe(Infinity);
    expect(spacingScale([p, { ...p, x: 6 }], 0.55)).toBe(1);
  });
  it('removes evenly in dense interiors before isolated accents and keeps order', () => {
    const pts = Array.from({ length: 81 }, (_, i) => ({ x: (i % 9) * 4, y: Math.floor(i / 9) * 4, d: 3 }));
    pts.push({ x: 1000, y: 1000, d: 3 });
    const result = thinStones(pts, 64);
    expect(result).toHaveLength(64);
    expect(result).toEqual([...result].sort((a, b) => a - b));
    expect(result).toContain(81);
    expect(result).toContain(0);
    expect(result).toEqual(thinStones(pts, 64));
  });
});
