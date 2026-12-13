import { describe, expect, it } from 'vitest';
import {
  FIT_TOLERANCE_MM,
  SEAMLESS_PATTERNS,
  createAllOverTemplate,
  getRecommendedHoleDiameter,
  resolveAllOverSpacing,
  seamlessTile,
  type SeamlessPattern,
  type StoneSizeId,
} from '../src/lib/rhinestone-engine/index';

const SIZES: StoneSizeId[] = ['SS6', 'SS8', 'SS10'];
/** A spacing of 2.4 stone widths, as the library's standard density: wide enough for an offset pattern to stay inside its sheet. */
const spacingFor = (size: StoneSizeId) => Math.ceil(getRecommendedHoleDiameter(size) * 2.4 * 100) / 100;
const resolve = (size: StoneSizeId) => resolveAllOverSpacing(size, 'custom', spacingFor(size));

function nearest(points: Array<{ x: number; y: number }>, p: { x: number; y: number }) {
  let best = Infinity;
  for (const q of points) {
    if (q === p) continue;
    best = Math.min(best, Math.hypot(q.x - p.x, q.y - p.y));
  }
  return best;
}

describe('seamless repeat', () => {
  for (const pattern of SEAMLESS_PATTERNS as readonly SeamlessPattern[]) {
    for (const size of SIZES) {
      it(`${pattern} in ${size}: copies laid side by side and above each other carry the pattern on, with no stone closer than one spacing`, () => {
        const { hole, pitch } = resolve(size);
        const tile = seamlessTile(pattern, pitch, hole, 70, 80);
        expect(tile, `${pattern} ${size}`).not.toBeNull();
        const t = tile!;
        expect(t.widthMm).toBeLessThanOrEqual(200 + 1e-6);
        expect(t.heightMm).toBeLessThanOrEqual(260 + 1e-6);
        // 3 x 3 copies; look at the middle one.
        const all: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (const p of t.points) all.push({ x: p.x + i * t.widthMm, y: p.y + j * t.heightMm });
        const centre = all.filter((p) => p.x >= t.widthMm && p.x < 2 * t.widthMm && p.y >= t.heightMm && p.y < 2 * t.heightMm);
        expect(centre).toHaveLength(t.points.length);
        const spacing = Math.min(...centre.map((p) => nearest(all, p)));
        // Every stone of the middle copy, including those at the seams, has its nearest neighbour one spacing away (the lattice is unbroken).
        for (const p of centre) expect(nearest(all, p)).toBeCloseTo(spacing, 4);
        expect(spacing).toBeCloseTo(pitch, 3);
        // Nothing sits closer than the lattice spacing, so the seam adds no stone that would collide.
        expect(Math.min(...all.map((p) => nearest(all, p)))).toBeGreaterThanOrEqual(pitch - 1e-3);
        // Every stone stays inside its own sheet, by at least its radius.
        for (const p of t.points) {
          expect(p.x).toBeGreaterThanOrEqual(hole / 2 - 1e-6);
          expect(p.x).toBeLessThanOrEqual(t.widthMm - hole / 2 + 1e-6);
          expect(p.y).toBeGreaterThanOrEqual(hole / 2 - 1e-6);
          expect(p.y).toBeLessThanOrEqual(t.heightMm - hole / 2 + 1e-6);
        }
      });
    }
  }

  it('asking for a sheet its own size gives the same sheet (the "fit the area" button is stable)', () => {
    for (const size of SIZES) {
      for (const pattern of SEAMLESS_PATTERNS) {
        const { hole, pitch } = resolve(size);
        const first = seamlessTile(pattern, pitch, hole, 215.9, 279.4)!;
        const again = seamlessTile(pattern, pitch, hole, first.widthMm, first.heightMm)!;
        expect([again.columns, again.rows, again.widthMm, again.heightMm]).toEqual([first.columns, first.rows, first.widthMm, first.heightMm]);
      }
    }
  });

  it('never makes a sheet bigger than the area asked for, however wide the spacing (by more than the fit tolerance)', () => {
    const hole = getRecommendedHoleDiameter('SS10');
    for (const pitch of [5, 8.24, 37.3, 120, 250.5]) {
      for (const pattern of SEAMLESS_PATTERNS) {
        for (const [w, h] of [[215.9, 279.4], [1000, 1000], [300.00001, 300]] as const) {
          const t = seamlessTile(pattern, pitch, hole, w, h);
          if (!t) continue;
          expect(t.widthMm, `${pattern} ${pitch}`).toBeLessThanOrEqual(w + FIT_TOLERANCE_MM);
          expect(t.heightMm, `${pattern} ${pitch}`).toBeLessThanOrEqual(h + FIT_TOLERANCE_MM);
        }
      }
    }
  });

  it('is whole repeats, in an even number of rows for offset patterns', () => {
    const { hole, pitch } = resolve('SS10');
    const hex = seamlessTile('hex', pitch, hole, 300, 300)!;
    expect(hex.rows % 2).toBe(0);
    expect(hex.widthMm).toBeCloseTo(hex.columns * pitch, 4);
    const grid = seamlessTile('grid', pitch, hole, 300, 300)!;
    expect(grid.widthMm).toBeCloseTo(grid.columns * pitch, 4);
    expect(grid.points).toHaveLength(grid.columns * grid.rows);
  });

  it('gives nothing when the area is smaller than a repeat or the spacing is too tight for an offset pattern', () => {
    const { hole, pitch } = resolve('SS10');
    expect(seamlessTile('grid', pitch, hole, pitch / 2, 100)).toBeNull();
    expect(seamlessTile('hex', pitch, hole, 100, pitch / 2)).toBeNull();
    // The library's tight and the engine's standard density are under two stone widths: no offset pattern, but the grid is fine.
    const tight = resolveAllOverSpacing('SS10', 'standard', undefined);
    expect(seamlessTile('hex', tight.pitch, tight.hole, 100, 100)).toBeNull();
    expect(seamlessTile('grid', tight.pitch, tight.hole, 100, 100)).not.toBeNull();
    // A spacing under two stone widths leaves a quarter spacing that is less than a stone radius.
    expect(seamlessTile('hex', hole * 1.5, hole, 100, 100)).toBeNull();
    expect(seamlessTile('grid', hole * 1.5, hole, 100, 100)).not.toBeNull();
  });

  it('createAllOverTemplate with seamless uses the sheet, deterministically, in every stone size', () => {
    for (const size of SIZES) {
      for (const pattern of SEAMLESS_PATTERNS) {
        const build = () => createAllOverTemplate({ id: 't', name: 't', widthMm: 200, heightMm: 250, stoneSize: size, pattern, style: { seamless: true }, densityPreset: 'custom', customSpacingMm: spacingFor(size) });
        const a = build();
        const b = build();
        expect(a.stones.map((s) => s.center)).toEqual(b.stones.map((s) => s.center));
        const { hole, pitch } = resolve(size);
        const tile = seamlessTile(pattern, pitch, hole, 200, 250)!;
        expect(a.stones).toHaveLength(tile.points.length);
        // No accent stones in a seamless sheet: they would differ from one sheet to the next.
        expect(new Set(a.stones.map((s) => s.stoneSize))).toEqual(new Set([size]));
        expect(getRecommendedHoleDiameter(size)).toBe(hole);
      }
    }
  });

  it('a pattern that cannot repeat (scatter) ignores the flag', () => {
    const plain = createAllOverTemplate({ id: 't', name: 't', widthMm: 120, heightMm: 120, stoneSize: 'SS10', pattern: 'scatter', style: {}, seed: 2 });
    const flagged = createAllOverTemplate({ id: 't', name: 't', widthMm: 120, heightMm: 120, stoneSize: 'SS10', pattern: 'scatter', style: { seamless: true }, seed: 2 });
    expect(flagged.stones.map((s) => s.center)).toEqual(plain.stones.map((s) => s.center));
  });
});
