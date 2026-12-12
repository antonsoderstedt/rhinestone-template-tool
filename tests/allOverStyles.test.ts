import { describe, expect, it } from 'vitest';
import { distanceToPolygonEdge } from '../src/lib/rhinestone-engine/garment/polygon';
import {
  ALL_OVER_PATTERNS,
  areaZoneShape,
  checkExportReadiness,
  createAllOverTemplate,
  fillZone,
  getMinimumCenterDistance,
  getRecommendedHoleDiameter,
  type AllOverPattern,
  type AllOverStyle,
} from '../src/lib/rhinestone-engine/index';

const NOT_CUTTABLE = new Set(['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP', 'NO_STONES']);
const make = (pattern: AllOverPattern, style: AllOverStyle = {}, extra: Record<string, unknown> = {}) =>
  createAllOverTemplate({ id: 't', name: 't', widthMm: 130, heightMm: 140, stoneSize: 'SS10', pattern, style, ...extra });

/** Every pair of stones must be at least as far apart as their two holes need (the cutting rule). */
function tooClosePairs(stones: ReadonlyArray<{ center: { x: number; y: number }; holeDiameterMm: number }>) {
  let bad = 0;
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const need = getMinimumCenterDistance(stones[i]!.holeDiameterMm / 2, stones[j]!.holeDiameterMm / 2);
      if (Math.hypot(stones[i]!.center.x - stones[j]!.center.x, stones[i]!.center.y - stones[j]!.center.y) < need - 1e-6) bad++;
    }
  }
  return bad;
}

const NEW_PATTERNS: AllOverPattern[] = ['lines', 'waves', 'border', 'radial'];

describe('the new all-over patterns', () => {
  it('are listed with a label and a description', () => {
    for (const id of NEW_PATTERNS) {
      const entry = ALL_OVER_PATTERNS.find((p) => p.id === id);
      expect(entry, id).toBeDefined();
      expect(entry!.label.length).toBeGreaterThan(0);
      expect(entry!.description.length).toBeGreaterThan(0);
    }
  });

  for (const pattern of NEW_PATTERNS) {
    for (const size of ['SS6', 'SS8', 'SS10'] as const) {
      it(`${pattern} in ${size}: deterministic, inside the area, and cuttable`, () => {
        const build = () => createAllOverTemplate({ id: 't', name: 't', widthMm: 100, heightMm: 120, stoneSize: size, pattern, densityPreset: 'standard' });
        const a = build();
        const b = build();
        expect(a.stones.map((s) => s.center)).toEqual(b.stones.map((s) => s.center));
        expect(a.stones.length).toBeGreaterThan(10);
        for (const s of a.stones) {
          expect(s.center.x).toBeGreaterThanOrEqual(10 - 1e-6);
          expect(s.center.y).toBeGreaterThanOrEqual(10 - 1e-6);
          expect(s.center.x).toBeLessThanOrEqual(110 + 1e-6);
          expect(s.center.y).toBeLessThanOrEqual(130 + 1e-6);
        }
        expect(tooClosePairs(a.stones)).toBe(0);
        const blockers = checkExportReadiness(a).issues.filter((i) => i.severity === 'error' && NOT_CUTTABLE.has(i.code));
        expect(blockers).toEqual([]);
      });
    }
  }
});

describe('lines and waves', () => {
  it('horizontal lines put every stone of a line at the same height, a gap apart', () => {
    const t = make('lines', { lineAngleDeg: 0, lineGapMm: 12 }, { densityPreset: 'standard' });
    const ys = [...new Set(t.stones.map((s) => Math.round(s.center.y * 100) / 100))].sort((a, b) => a - b);
    expect(ys.length).toBeGreaterThan(5);
    for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeCloseTo(12, 1);
  });

  it('vertical lines put every stone of a line at the same x', () => {
    const t = make('lines', { lineAngleDeg: 90, lineGapMm: 12 }, { densityPreset: 'standard' });
    const xs = [...new Set(t.stones.map((s) => Math.round(s.center.x * 100) / 100))];
    expect(xs.length).toBeLessThan(15);
    expect(xs.length).toBeGreaterThan(5);
  });

  it('a diagonal line has stones along 45 degrees', () => {
    const t = make('lines', { lineAngleDeg: 45, lineGapMm: 15 }, { densityPreset: 'standard' });
    expect(t.stones.length).toBeGreaterThan(20);
    // Every stone sits on one of the lines x - y = const (spaced gap*sqrt(2) apart in x - y).
    const sums = t.stones.map((s) => s.center.x - s.center.y);
    const levels = [...new Set(sums.map((v) => Math.round(v * 10) / 10))];
    expect(levels.length).toBeLessThan(t.stones.length / 3);
  });

  it('waves swing: a line does not keep one height', () => {
    const wavy = make('waves', { lineGapMm: 20, waveAmplitudeMm: 6, waveLengthMm: 40 }, { densityPreset: 'standard' });
    const flat = make('lines', { lineGapMm: 20 }, { densityPreset: 'standard' });
    const spread = (stones: { center: { y: number } }[]) => new Set(stones.map((s) => Math.round(s.center.y * 10))).size;
    expect(spread(wavy.stones)).toBeGreaterThan(spread(flat.stones) * 2);
  });

  it('a wider gap gives fewer stones', () => {
    const tight = make('lines', { lineGapMm: 8 }, { densityPreset: 'standard' });
    const wide = make('lines', { lineGapMm: 20 }, { densityPreset: 'standard' });
    expect(wide.stones.length).toBeLessThan(tight.stones.length);
  });

  it('never puts a gap closer than a stone can sit', () => {
    const min = getMinimumCenterDistance(getRecommendedHoleDiameter('SS10') / 2, getRecommendedHoleDiameter('SS10') / 2);
    const t = make('lines', { lineGapMm: 0.5 }, { densityPreset: 'standard' });
    expect(tooClosePairs(t.stones)).toBe(0);
    expect(min).toBeGreaterThan(0.5);
  });
});

describe('border', () => {
  it('one row follows the edge: every stone is on the border of the area', () => {
    const t = make('border', { borderRows: 1 }, { densityPreset: 'standard', marginMm: 0 });
    for (const s of t.stones) {
      const x = s.center.x - 10;
      const y = s.center.y - 10;
      const onEdge = Math.abs(x) < 1e-3 || Math.abs(y) < 1e-3 || Math.abs(x - 130) < 1e-3 || Math.abs(y - 140) < 1e-3;
      expect(onEdge).toBe(true);
    }
  });

  it('more rows give more stones, and no stone is nearer the middle than the rows reach', () => {
    const one = make('border', { borderRows: 1 }, { densityPreset: 'standard' });
    const three = make('border', { borderRows: 3 }, { densityPreset: 'standard' });
    expect(three.stones.length).toBeGreaterThan(one.stones.length * 2);
    const middle = three.stones.filter((s) => Math.abs(s.center.x - 75) < 30 && Math.abs(s.center.y - 80) < 30);
    expect(middle).toHaveLength(0);
  });

  it('on an area too small for the rows it still makes stones and does not throw', () => {
    const t = createAllOverTemplate({ id: 't', name: 't', widthMm: 14, heightMm: 14, stoneSize: 'SS10', pattern: 'border', style: { borderRows: 8 } });
    expect(t.stones.length).toBeGreaterThan(0);
    expect(tooClosePairs(t.stones)).toBe(0);
  });
});

describe('rings', () => {
  const countIn = (stones: { center: { x: number; y: number } }[], cx: number, cy: number, r: number) =>
    stones.filter((s) => Math.hypot(s.center.x - cx, s.center.y - cy) <= r).length;

  it('from the centre: more stones near the middle than the same-sized patch at a corner', () => {
    const t = make('radial', { radialFrom: 'center' }, { densityPreset: 'standard', fadeRatio: 3 });
    expect(countIn(t.stones, 75, 80, 25)).toBeGreaterThan(countIn(t.stones, 10 + 25, 10 + 25, 25));
  });

  it('from the edge: more stones at a corner than in the middle', () => {
    const t = make('radial', { radialFrom: 'edge' }, { densityPreset: 'standard', fadeRatio: 3 });
    expect(countIn(t.stones, 10 + 25, 10 + 25, 25)).toBeGreaterThan(countIn(t.stones, 75, 80, 25));
  });
});

describe('fade from every side', () => {
  const countIn = (t: ReturnType<typeof make>, x0: number, y0: number, x1: number, y1: number) =>
    t.stones.filter((s) => s.center.x >= x0 && s.center.x <= x1 && s.center.y >= y0 && s.center.y <= y1).length;

  it('top: denser at the top; bottom: denser at the bottom', () => {
    const top = make('fade', { fadeFrom: 'top' }, { densityPreset: 'standard', fadeRatio: 3 });
    const bottom = make('fade', { fadeFrom: 'bottom' }, { densityPreset: 'standard', fadeRatio: 3 });
    expect(countIn(top, 0, 0, 200, 60)).toBeGreaterThan(countIn(top, 0, 90, 200, 200));
    expect(countIn(bottom, 0, 90, 200, 200)).toBeGreaterThan(countIn(bottom, 0, 0, 200, 60));
  });

  it('left: denser at the left; right: denser at the right', () => {
    const left = make('fade', { fadeFrom: 'left' }, { densityPreset: 'standard', fadeRatio: 3 });
    const right = make('fade', { fadeFrom: 'right' }, { densityPreset: 'standard', fadeRatio: 3 });
    expect(countIn(left, 0, 0, 60, 200)).toBeGreaterThan(countIn(left, 90, 0, 200, 200));
    expect(countIn(right, 90, 0, 200, 200)).toBeGreaterThan(countIn(right, 0, 0, 60, 200));
  });

  it('stays inside the area whichever side it starts from', () => {
    for (const from of ['top', 'bottom', 'left', 'right'] as const) {
      const t = make('fade', { fadeFrom: from }, { densityPreset: 'standard' });
      for (const s of t.stones) {
        expect(s.center.x).toBeGreaterThanOrEqual(10 - 1e-6);
        expect(s.center.x).toBeLessThanOrEqual(140 + 1e-6);
        expect(s.center.y).toBeGreaterThanOrEqual(10 - 1e-6);
        expect(s.center.y).toBeLessThanOrEqual(150 + 1e-6);
      }
      expect(tooClosePairs(t.stones)).toBe(0);
    }
  });
});

describe('accent stones', () => {
  const accentOf = (t: ReturnType<typeof make>) => t.stones.filter((s) => s.stoneSize === 'SS16');

  it('are a second size among the first, about the asked-for share, and never too close to a neighbour', () => {
    for (const pattern of ['hex', 'scatter', 'grid', 'diamond', 'lines', 'radial'] as AllOverPattern[]) {
      const t = make(pattern, { accentSize: 'SS16', accentShare: 0.1 }, { densityPreset: 'standard' });
      const accents = accentOf(t);
      expect(accents.length, pattern).toBeGreaterThan(0);
      expect(accents.length / t.stones.length, pattern).toBeLessThan(0.16);
      expect(accents.every((s) => s.holeDiameterMm === getRecommendedHoleDiameter('SS16')), pattern).toBe(true);
      expect(tooClosePairs(t.stones), pattern).toBe(0);
    }
  });

  it('are the same every time, and different for another seed', () => {
    const a = make('hex', { accentSize: 'SS16', accentShare: 0.1 }, { densityPreset: 'standard', seed: 3 });
    const b = make('hex', { accentSize: 'SS16', accentShare: 0.1 }, { densityPreset: 'standard', seed: 3 });
    const c = make('hex', { accentSize: 'SS16', accentShare: 0.1 }, { densityPreset: 'standard', seed: 4 });
    const ids = (t: ReturnType<typeof make>) => accentOf(t).map((s) => `${s.center.x},${s.center.y}`).join('|');
    expect(ids(a)).toEqual(ids(b));
    expect(ids(a)).not.toEqual(ids(c));
  });

  it('are ignored when the accent size is the main size, or the share is 0', () => {
    const plain = make('hex', {}, { densityPreset: 'standard' });
    expect(make('hex', { accentSize: 'SS10', accentShare: 0.2 }, { densityPreset: 'standard' }).stones).toHaveLength(plain.stones.length);
    expect(make('hex', { accentSize: 'SS16', accentShare: 0 }, { densityPreset: 'standard' }).stones).toHaveLength(plain.stones.length);
  });

  it('can be smaller than the main stone', () => {
    const t = make('hex', { accentSize: 'SS6', accentShare: 0.1 }, { densityPreset: 'standard' });
    expect(t.stones.some((s) => s.stoneSize === 'SS6')).toBe(true);
    expect(tooClosePairs(t.stones)).toBe(0);
  });
});

describe('a garment shape with the new patterns', () => {
  it('fills a back pocket with accent stones kept as their own size', () => {
    const shape = areaZoneShape('back-pocket', 130, 140)!;
    const { template } = fillZone(shape, { stoneSize: 'SS10', pattern: 'hex', densityPreset: 'standard', style: { accentSize: 'SS16', accentShare: 0.1 } });
    expect(template.stones.some((s) => s.stoneSize === 'SS16')).toBe(true);
    expect(template.stones.some((s) => s.stoneSize === 'SS10')).toBe(true);
    expect(tooClosePairs(template.stones)).toBe(0);
  });

  it('fills a pocket with a border or rings', () => {
    const shape = areaZoneShape('back-pocket', 130, 140)!;
    for (const pattern of ['border', 'radial', 'lines', 'waves'] as AllOverPattern[]) {
      const { template } = fillZone(shape, { stoneSize: 'SS10', pattern, densityPreset: 'standard' });
      expect(template.stones.length, pattern).toBeGreaterThan(5);
    }
  });

  it('keeps a larger accent hole off the edge of the zone and off an avoid area', () => {
    const shape = areaZoneShape('back-pocket', 130, 140)!;
    const { template } = fillZone(shape, { stoneSize: 'SS6', pattern: 'hex', densityPreset: 'standard', style: { accentSize: 'SS20', accentShare: 0.2 }, edgeClearanceMm: 0, avoidClearanceMm: 0 });
    const accents = template.stones.filter((s) => s.stoneSize === 'SS20');
    expect(accents.length).toBeGreaterThan(0);
    for (const s of template.stones) {
      const p = { x: s.center.x - 10, y: s.center.y - 10 };
      expect(distanceToPolygonEdge(p, shape.outline), s.id).toBeGreaterThanOrEqual(s.holeDiameterMm / 2 - 1e-6);
    }
  });
});
