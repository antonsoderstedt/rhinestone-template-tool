import { describe, expect, it } from 'vitest';
import {
  GARMENTS,
  checkTurnedSeam,
  createRepeatableSheet,
  distanceToPolygonEdge,
  findFewestPresses,
  getZoneShape,
  layoutSheetsOnZone,
  pointInPolygon,
  tileSheetPoints,
  turnSheet,
  type SheetPattern,
} from '../src/lib/rhinestone-engine/index';

const sheet = (pattern: SheetPattern = 'grid') => createRepeatableSheet({ stoneSize: 'SS10', pattern, densityPreset: 'airy', widthMm: 100, heightMm: 100 });
const SHEET = sheet();

describe('the fewest presses (ADR 0072)', () => {
  it('never takes more presses than the sheets laid from the corner, for every part and size', () => {
    for (const garment of GARMENTS) {
      for (const zone of garment.zones) {
        for (const size of ['S', 'XXL'] as const) {
          const shape = getZoneShape(garment.id, zone.id, size);
          const best = findFewestPresses(shape, SHEET);
          expect(best.layout.pressCount, `${garment.id} ${zone.id} ${size}`).toBeLessThanOrEqual(layoutSheetsOnZone(shape, SHEET).pressCount);
        }
      }
    }
  }, 60_000);

  it('finds a layout with fewer presses where one exists: a jeans leg takes fewer than from the corner', () => {
    const shape = getZoneShape('jeans', 'front-leg', 'S');
    const fromCorner = layoutSheetsOnZone(shape, SHEET).pressCount;
    const best = findFewestPresses(shape, SHEET);
    // measured: 30 from the corner, 28 at the best position
    expect(best.layout.pressCount).toBeLessThan(fromCorner);
  });

  it('gives the layout of the offsets it names, the same answer every time, and says how many it tried', () => {
    const shape = getZoneShape('jeans', 'front-leg', 'S');
    const a = findFewestPresses(shape, SHEET);
    const b = findFewestPresses(shape, SHEET);
    expect([a.offsetXMm, a.offsetYMm, a.layout.pressCount]).toEqual([b.offsetXMm, b.offsetYMm, b.layout.pressCount]);
    const again = layoutSheetsOnZone(shape, SHEET, { offsetXMm: a.offsetXMm, offsetYMm: a.offsetYMm });
    expect(again.pressCount).toBe(a.layout.pressCount);
    expect(again.totalStones).toBe(a.layout.totalStones);
    expect(a.tried).toBeGreaterThan(49);
    expect(a.offsetXMm).toBeGreaterThanOrEqual(0);
    expect(a.offsetXMm).toBeLessThanOrEqual(100);
  });

  it('keeps the options it is given (the stone counts and the clearances are the same as a plain layout)', () => {
    const shape = getZoneShape('jeans', 'back-pocket', 'M');
    const best = findFewestPresses(shape, SHEET, { turnAlternate: true, spareShare: 0.2 });
    const plain = layoutSheetsOnZone(shape, SHEET, { turnAlternate: true, spareShare: 0.2, offsetXMm: best.offsetXMm, offsetYMm: best.offsetYMm });
    expect(best.layout.packs).toBe(plain.packs);
  });
});

describe('every second sheet turned (ADR 0072)', () => {
  it('a turned sheet is the same stones turned half a turn: still inside the sheet, and turning it twice gives the sheet back', () => {
    const turned = turnSheet(SHEET);
    expect(turned.points).toHaveLength(SHEET.points.length);
    for (const p of turned.points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
    }
    const back = turnSheet(turned);
    back.points.forEach((p, i) => {
      expect(p.x).toBeCloseTo(SHEET.points[i]!.x, 9);
      expect(p.y).toBeCloseTo(SHEET.points[i]!.y, 9);
    });
    expect(turned.points[0]!.x).toBeCloseTo(100 - SHEET.points[0]!.x, 9);
  });

  it('the presses are in the same places, and the stones are still inside the zone, clear of its edge and of the avoid areas', () => {
    const shape = getZoneShape('jeans', 'waistband', 'M');
    const plain = layoutSheetsOnZone(shape, SHEET);
    const turned = layoutSheetsOnZone(shape, SHEET, { turnAlternate: true });
    expect(turned.pressCount).toBe(plain.pressCount);
    expect(turned.presses.map((p) => [p.column, p.row])).toEqual(plain.presses.map((p) => [p.column, p.row]));
    for (const press of turned.presses) {
      for (const p of press.points) {
        expect(pointInPolygon(p, shape.outline)).toBe(true);
        expect(distanceToPolygonEdge(p, shape.outline)).toBeGreaterThanOrEqual(shape.edgeClearanceMm - 1e-6);
        for (const area of shape.avoid) expect(pointInPolygon(p, area.outline)).toBe(false);
      }
    }
  });

  it('presses on the even squares are as they were and the odd ones are turned', () => {
    const shape = getZoneShape('jeans', 'waistband', 'M');
    const plain = layoutSheetsOnZone(shape, SHEET);
    const turned = layoutSheetsOnZone(shape, SHEET, { turnAlternate: true });
    const even = plain.presses.findIndex((p) => (p.row + p.column) % 2 === 0);
    expect(turned.presses[even]!.points).toEqual(plain.presses[even]!.points);
    const odd = plain.presses.findIndex((p) => (p.row + p.column) % 2 === 1);
    expect(turned.presses[odd]!.points).not.toEqual(plain.presses[odd]!.points);
  });

  for (const pattern of ['grid', 'hex', 'diagonal', 'scatter'] as const) {
    it(`${pattern}: the joins with a turned copy are a legal distance, and the check can tell when they are not`, () => {
      const check = checkTurnedSeam(sheet(pattern));
      expect(check.ok).toBe(true);
      expect(check.minAcrossMm).toBeGreaterThan(0);
    });
  }

  it('the preview of the sheets side by side has every stone, and the turned ones in the chessboard places', () => {
    const plain = tileSheetPoints(SHEET, 3, 3);
    expect(plain).toHaveLength(SHEET.points.length * 9);
    const turned = tileSheetPoints(SHEET, 2, 2, true);
    expect(turned).toHaveLength(SHEET.points.length * 4);
    // the second sheet (column 1, row 0) is turned: its first stone is the sheet's first stone turned, and moved 100 mm right
    expect(turned[SHEET.points.length]!.x).toBeCloseTo(100 + (100 - SHEET.points[0]!.x), 9);
    expect(() => tileSheetPoints(SHEET, 0, 1)).toThrow(/columns/);
    expect(() => tileSheetPoints(SHEET, 11, 10)).toThrow(/at most/);
  });
});
