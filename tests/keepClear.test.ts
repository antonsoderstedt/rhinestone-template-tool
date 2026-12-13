import { describe, expect, it } from 'vitest';
import { areaZoneShape, createAllOverTemplate, fillZone, getRecommendedHoleDiameter, checkExportReadiness, type AllOverStyle, type StoneSizeId } from '../src/lib/rhinestone-engine/index';

const ORIGIN = 10;
const area = (style: AllOverStyle, extra: Record<string, unknown> = {}) =>
  createAllOverTemplate({ id: 't', name: 't', widthMm: 200, heightMm: 240, stoneSize: 'SS10', pattern: 'hex', style, densityPreset: 'standard', ...extra });

describe('strips kept clear along the sides', () => {
  it('leaves nothing in a strip and keeps the rest of the pattern as it was', () => {
    const plain = area({});
    const clear = area({ keepClearLeftMm: 30, keepClearRightMm: 20, keepClearTopMm: 10, keepClearBottomMm: 40 });
    const margin = getRecommendedHoleDiameter('SS10') / 2;
    for (const s of clear.stones) {
      const x = s.center.x - ORIGIN;
      const y = s.center.y - ORIGIN;
      expect(x).toBeGreaterThanOrEqual(30 - 1e-3);
      expect(x).toBeLessThanOrEqual(200 - 20 + 1e-3);
      expect(y).toBeGreaterThanOrEqual(10 - 1e-3);
      expect(y).toBeLessThanOrEqual(240 - 40 + 1e-3);
    }
    expect(margin).toBeGreaterThan(0);
    // Every stone of the cleared design is a stone of the plain one: the rest of the pattern did not move.
    const key = (s: { center: { x: number; y: number } }) => `${s.center.x},${s.center.y}`;
    const plainKeys = new Set(plain.stones.map(key));
    for (const s of clear.stones) expect(plainKeys.has(key(s))).toBe(true);
    expect(clear.stones.length).toBeLessThan(plain.stones.length);
    expect(clear.stones.length).toBeGreaterThan(0);
  });

  it('zero or missing strips change nothing', () => {
    expect(area({ keepClearLeftMm: 0 }).stones.map((s) => s.center)).toEqual(area({}).stones.map((s) => s.center));
  });

  it('is deterministic, in every stone size, and cuttable', () => {
    for (const size of ['SS6', 'SS8', 'SS10'] as StoneSizeId[]) {
      const build = () => createAllOverTemplate({ id: 't', name: 't', widthMm: 150, heightMm: 150, stoneSize: size, pattern: 'diamond', style: { keepClearLeftMm: 25, keepClearRightMm: 25 }, densityPreset: 'standard' });
      const a = build();
      expect(a.stones.map((s) => s.center)).toEqual(build().stones.map((s) => s.center));
      expect(checkExportReadiness(a).issues.filter((i) => i.severity === 'error' && ['STONE_OVERLAP', 'STONE_COLLISION'].includes(i.code))).toEqual([]);
    }
  });

  it('a motif that would touch a strip is left out whole', () => {
    const style: AllOverStyle = { motifs: ['heart'], motifLayout: 'grid', motifSizeMm: 30, motifGapMm: 10, keepClearLeftMm: 22 };
    const open = area({ ...style, keepClearLeftMm: 0 }, { pattern: 'motifs' });
    const clear = area(style, { pattern: 'motifs' });
    const perCopy = (t: ReturnType<typeof area>) => {
      const m = new Map<unknown, number>();
      for (const s of t.stones) m.set(s.metadata?.['motif'], (m.get(s.metadata?.['motif']) ?? 0) + 1);
      return m;
    };
    const maxOpen = Math.max(...perCopy(open).values());
    // Every copy that is left has all its stones.
    for (const n of perCopy(clear).values()) expect(n).toBe(maxOpen);
    expect(perCopy(clear).size).toBeLessThan(perCopy(open).size);
    for (const s of clear.stones) expect(s.center.x - ORIGIN).toBeGreaterThanOrEqual(22 - 1e-3);
  });

  it('works in a garment zone too (a fade turned sideways included), measured on the zone box', () => {
    for (const fadeFrom of ['top', 'left', 'right'] as const) {
      const shape = areaZoneShape('tapered', 250, 500)!;
      const style: AllOverStyle = { keepClearLeftMm: 40, keepClearRightMm: 40, fadeFrom };
      const { template } = fillZone(shape, { stoneSize: 'SS10', pattern: 'fade', densityPreset: 'standard', style, fadeFrom });
      expect(template.stones.length, fadeFrom).toBeGreaterThan(0);
      for (const s of template.stones) {
        const x = s.center.x - ORIGIN;
        expect(x, fadeFrom).toBeGreaterThanOrEqual(40 - 1e-3);
        expect(x, fadeFrom).toBeLessThanOrEqual(250 - 40 + 1e-3);
      }
    }
  });

  it('a seamless sheet ignores the strips', () => {
    const a = createAllOverTemplate({ id: 't', name: 't', widthMm: 200, heightMm: 200, stoneSize: 'SS10', pattern: 'grid', style: { seamless: true }, densityPreset: 'standard' });
    const b = createAllOverTemplate({ id: 't', name: 't', widthMm: 200, heightMm: 200, stoneSize: 'SS10', pattern: 'grid', style: { seamless: true, keepClearLeftMm: 50 }, densityPreset: 'standard' });
    expect(b.stones.map((s) => s.center)).toEqual(a.stones.map((s) => s.center));
  });
});
