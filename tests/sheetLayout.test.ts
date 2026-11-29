import { describe, expect, it } from 'vitest';
import {
  GARMENT_SIZES,
  STONES_PER_PACK,
  countGarment,
  countSizeRun,
  createRepeatableSheet,
  getZoneShape,
  layoutSheetsOnZone,
  packsFor,
  pointInPolygon,
  distanceToPolygonEdge,
  ZONE_PIECES,
  GARMENTS,
} from '../src/lib/rhinestone-engine/index';

const sheet = (over: Partial<Parameters<typeof createRepeatableSheet>[0]> = {}) => createRepeatableSheet({ stoneSize: 'SS10', pattern: 'grid', densityPreset: 'airy', ...over });
const SMALL = sheet({ widthMm: 100, heightMm: 100 });

describe('sheets laid out on a garment zone (ADR 0072, step 3)', () => {
  it('a back pocket smaller than the sheet takes one press, and counts only the stones inside the pocket', () => {
    const shape = getZoneShape('jeans', 'back-pocket', 'M');
    const layout = layoutSheetsOnZone(shape, sheet());
    expect(layout.pressCount).toBe(1);
    expect(layout.presses[0]!.order).toBe(1);
    expect(layout.totalStones).toBeGreaterThan(0);
    expect(layout.totalStones).toBeLessThan(layout.stonesPerSheet); // the rest of the sheet hangs over the pocket
    expect(layout.presses[0]!.fillShare).toBeLessThan(0.5);
  });

  it('every counted stone is inside its zone, clear of the edge and of the avoid areas', () => {
    const shape = getZoneShape('jeans', 'waistband', 'M');
    const layout = layoutSheetsOnZone(shape, SMALL);
    expect(layout.presses.length).toBeGreaterThan(1);
    for (const press of layout.presses) {
      for (const p of press.points) {
        expect(pointInPolygon(p, shape.outline)).toBe(true);
        expect(distanceToPolygonEdge(p, shape.outline)).toBeGreaterThanOrEqual(shape.edgeClearanceMm - 1e-6);
        for (const area of shape.avoid) expect(pointInPolygon(p, area.outline)).toBe(false);
      }
    }
    expect(layout.leftOutByAvoid).toBeGreaterThan(0); // belt loops and the button
  });

  it('the stones are the sheet repeated: the same pattern in every press, shifted by the sheet size', () => {
    const shape = getZoneShape('jeans', 'front-leg', 'M');
    const layout = layoutSheetsOnZone(shape, SMALL);
    const inner = layout.presses.find((p) => p.fillShare > 0.99);
    expect(layout.presses.length).toBeGreaterThan(4);
    for (const press of layout.presses) {
      const key = (x: number, y: number) => `${Math.round(x * 1e3)},${Math.round(y * 1e3)}`;
      const own = new Set(SMALL.points.map((p) => key(p.x + press.xMm, p.y + press.yMm)));
      for (const p of press.points) expect(own.has(key(p.x, p.y))).toBe(true);
    }
    if (inner) expect(inner.stoneCount).toBe(SMALL.stoneCount);
  });

  it('numbers the presses row by row, back and forth, with no gaps, and skips a sheet with nothing on the zone', () => {
    const layout = layoutSheetsOnZone(getZoneShape('jeans', 'front-leg', 'M'), SMALL);
    expect(layout.presses.map((p) => p.order)).toEqual(layout.presses.map((_, i) => i + 1));
    for (let i = 1; i < layout.presses.length; i++) {
      const a = layout.presses[i - 1]!;
      const b = layout.presses[i]!;
      // the next press is next to the one before, or the first of the next row, straight below the last one when the rows go back and forth
      expect(b.row - a.row).toBeLessThanOrEqual(1);
      if (a.row === b.row) expect(Math.abs(b.column - a.column)).toBe(1);
      else expect(Math.abs(b.column - a.column)).toBeLessThanOrEqual(1);
    }
    expect(layout.presses.every((p) => p.stoneCount > 0)).toBe(true);
  });

  it('the total is the sum of the presses, and the stones left out explain the rest of the sheets', () => {
    const layout = layoutSheetsOnZone(getZoneShape('joggers', 'pocket-cascade', 'M'), SMALL);
    expect(layout.totalStones).toBe(layout.presses.reduce((s, p) => s + p.stoneCount, 0));
    // every stone of every sheet in the grid is either counted or left out
    expect(layout.totalStones + layout.leftOutByEdge + layout.leftOutByAvoid).toBeLessThanOrEqual(layout.columns * layout.rows * SMALL.stoneCount);
  });

  it('sliding the sheet grid moves where the joins fall, and keeps the count about the same', () => {
    const shape = getZoneShape('jeans', 'front-leg', 'M');
    const a = layoutSheetsOnZone(shape, SMALL);
    const b = layoutSheetsOnZone(shape, SMALL, { offsetXMm: 40, offsetYMm: 55 });
    expect(b.presses[0]!.xMm).toBe(-40);
    expect(JSON.stringify(a.presses.map((p) => [p.xMm, p.yMm]))).not.toBe(JSON.stringify(b.presses.map((p) => [p.xMm, p.yMm])));
    expect(Math.abs(a.totalStones - b.totalStones) / a.totalStones).toBeLessThan(0.05);
    expect(() => layoutSheetsOnZone(shape, SMALL, { offsetXMm: 101 })).toThrow(/offsetXMm/);
    expect(() => layoutSheetsOnZone(shape, SMALL, { offsetYMm: -1 })).toThrow(/offsetYMm/);
  });

  it('a bigger zone needs more presses and more stones, and a smaller sheet needs more presses', () => {
    const small = layoutSheetsOnZone(getZoneShape('jeans', 'front-leg', 'XS'), sheet());
    const big = layoutSheetsOnZone(getZoneShape('jeans', 'front-leg', 'XXL'), sheet());
    expect(big.totalStones).toBeGreaterThan(small.totalStones);
    expect(big.pressCount).toBeGreaterThanOrEqual(small.pressCount);
    expect(layoutSheetsOnZone(getZoneShape('jeans', 'front-leg', 'M'), SMALL).pressCount).toBeGreaterThan(layoutSheetsOnZone(getZoneShape('jeans', 'front-leg', 'M'), sheet()).pressCount);
  });

  it('is deterministic', () => {
    const shape = getZoneShape('joggers', 'front-leg', 'L');
    const a = layoutSheetsOnZone(shape, sheet({ pattern: 'scatter', seed: 3, widthMm: 150, heightMm: 150 }));
    const b = layoutSheetsOnZone(shape, sheet({ pattern: 'scatter', seed: 3, widthMm: 150, heightMm: 150 }));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  describe('packs', () => {
    it('are whole packs of 144 with a 10 % spare, and none for no stones', () => {
      expect(STONES_PER_PACK).toBe(144);
      expect(packsFor(0)).toEqual({ stonesToBuy: 0, packs: 0 });
      expect(packsFor(100)).toEqual({ stonesToBuy: 144, packs: 1 });
      expect(packsFor(130)).toEqual({ stonesToBuy: 144, packs: 1 }); // 130 x 1.1 = 143
      expect(packsFor(131)).toEqual({ stonesToBuy: 288, packs: 2 }); // 131 x 1.1 = 144.1, just over one pack
      expect(packsFor(1000, 0)).toEqual({ stonesToBuy: 1008, packs: 7 });
      expect(packsFor(1000).packs).toBe(8); // 1100 / 144 = 7.6
    });
    it('check their input', () => {
      expect(() => packsFor(-1)).toThrow();
      expect(() => packsFor(10, 2)).toThrow(/spare/);
      expect(() => packsFor(Number.NaN)).toThrow();
    });
  });

  describe('counting a garment and a run', () => {
    it('counts every zone with its pieces: a pair of jeans has two back pockets and one waistband', () => {
      const count = countGarment('jeans', 'M', sheet());
      expect(count.zones.map((z) => z.zoneId)).toEqual(GARMENTS.find((g) => g.id === 'jeans')!.zones.map((z) => z.id));
      const back = count.zones.find((z) => z.zoneId === 'back-pocket')!;
      expect(back.pieces).toBe(2);
      expect(back.stones).toBe(back.layout.totalStones * 2);
      expect(count.zones.find((z) => z.zoneId === 'waistband')!.pieces).toBe(1);
      expect(count.stones).toBe(count.zones.reduce((s, z) => s + z.stones, 0));
      expect(count.presses).toBe(count.zones.reduce((s, z) => s + z.layout.pressCount * z.pieces, 0));
    });

    it('counts only the zones asked for, and refuses a zone the garment does not have', () => {
      const one = countGarment('jeans', 'M', sheet(), ['side-leg']);
      expect(one.zones).toHaveLength(1);
      expect(() => countGarment('jeans', 'M', sheet(), ['pocket-cascade'])).toThrow(/no zone/);
    });

    it('every zone of every garment has a piece count', () => {
      for (const garment of GARMENTS) for (const zone of garment.zones) expect(ZONE_PIECES[garment.id][zone.id], `${garment.id}/${zone.id}`).toBeGreaterThan(0);
    });

    it('a run adds up the sizes times the number of garments, and says the packs', () => {
      const s = sheet();
      const run = countSizeRun('jeans', { S: 2, M: 3, XL: 1, L: 0 }, s, ['back-pocket']);
      expect(run.sizes.map((x) => x.size)).toEqual(['S', 'M', 'XL']); // a size with none is left out
      expect(run.garments).toBe(6);
      const m = countGarment('jeans', 'M', s, ['back-pocket']);
      expect(run.sizes.find((x) => x.size === 'M')!.stones).toBe(m.stones * 3);
      expect(run.stones).toBe(run.sizes.reduce((sum, x) => sum + x.stones, 0));
      expect(run.packs).toBe(packsFor(run.stones).packs);
      expect(run.stonesToBuy).toBe(run.packs * 144);
      // bigger sizes take more stones each
      const per = (size: (typeof GARMENT_SIZES)[number]) => countGarment('jeans', size, s, ['front-leg']).stones;
      expect(per('XXL')).toBeGreaterThan(per('XS'));
    });

    it('lists the sizes in the order XS to XXL whatever order they were given in', () => {
      const s = sheet({ widthMm: 100, heightMm: 100 });
      const a = countSizeRun('jeans', { XL: 1, S: 1, M: 1 }, s, ['back-pocket']);
      const b = countSizeRun('jeans', { M: 1, XL: 1, S: 1 }, s, ['back-pocket']);
      expect(a.sizes.map((x) => x.size)).toEqual(['S', 'M', 'XL']);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it('an empty run is nothing, and a wrong number is refused', () => {
      expect(countSizeRun('jeans', {}, sheet())).toMatchObject({ garments: 0, stones: 0, packs: 0 });
      expect(() => countSizeRun('jeans', { M: 1.5 }, sheet())).toThrow(/whole number/);
      expect(() => countSizeRun('jeans', { M: -1 }, sheet())).toThrow(/whole number/);
    });
  });
});
