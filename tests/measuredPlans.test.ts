import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkTurnedSeam, countGarment, createRepeatableSheet, findFewestPresses, getZoneShape, layoutSheetsOnZone,
  mirrorLayout, packsFor, shapeWithOwnMeasures,
} from '../src/lib/rhinestone-engine/index';
import { AREA_STARTS, PLAN_STORAGE_KEY, measurement, readPlans, updatePlans, type SavedPlan } from '../app/garment/measuredPlans';
import { countedGarment, countedRun, pressRotation, printArea } from '../app/garment/planGeometry';

const sheet = createRepeatableSheet({ stoneSize: 'SS10', pattern: 'grid', widthMm: 100, heightMm: 100 });

describe('press plans and measured hole diameters', () => {
  it('uses the calibrated hole at a panel edge, an excluded seam and a turned join', () => {
    const source = createRepeatableSheet({ stoneSize: 'SS6', pattern: 'grid', holeDiameterMm: 4.8, widthMm: 50, heightMm: 50 });
    const panel = shapeWithOwnMeasures(printArea(AREA_STARTS[0]), 50, 50);
    const test = { ...source, points: [{ x: 2, y: 25 }], stoneCount: 1 };
    const close = layoutSheetsOnZone(panel, test, { edgeClearanceMm: 0 });
    expect(close.leftOutByEdge).toBe(1);
    expect(close.totalStones).toBe(0);
    const seam = { id: 'seam', label: 'Seam', outline: [{ x: 22, y: 0 }, { x: 26, y: 0 }, { x: 26, y: 50 }, { x: 22, y: 50 }] };
    expect(layoutSheetsOnZone({ ...panel, avoid: [seam] }, { ...test, points: [{ x: 20, y: 25 }] }).leftOutByAvoid).toBe(1);
    expect(checkTurnedSeam(test)).toEqual({ ok: false, minAcrossMm: 4 });
    expect(checkTurnedSeam(source).ok).toBe(true);
  });

  it('keeps decimal sheet dimensions in range and never favours an empty press over a nonempty one', () => {
    const small = shapeWithOwnMeasures(printArea(AREA_STARTS[0]), 10, 10);
    const fractional = createRepeatableSheet({ stoneSize: 'SS10', pattern: 'grid', widthMm: 40.57, heightMm: 40.57 });
    expect(findFewestPresses(small, fractional).layout.totalStones).toBeGreaterThan(0);
  });

  it('counts adjusted pockets in pairs, then applies the measured size only where chosen in a run', () => {
    const area = shapeWithOwnMeasures(getZoneShape('jeans', 'back-pocket', 'M'), 174, 143.5);
    const layout = layoutSheetsOnZone(area, sheet, { offsetXMm: 15, offsetYMm: 8 });
    const standard = countGarment('jeans', 'M', sheet);
    const adjusted = countedGarment('jeans', 'M', sheet, 'back-pocket', layout, false);
    const other = countGarment('jeans', 'S', sheet);
    const pocket = standard.zones.find((z) => z.zoneId === 'back-pocket')!;
    expect(adjusted.stones).toBe(standard.stones - pocket.stones + layout.totalStones * 2);
    expect(adjusted.presses).toBe(standard.presses + 2 * (layout.pressCount - pocket.layout.pressCount));
    const total = 3 * adjusted.stones + other.stones;
    expect(countedRun(adjusted, { M: 3, S: 1 }, sheet, false)).toEqual({
      garments: 4, stones: total, presses: 3 * adjusted.presses + other.presses, ...packsFor(total),
    });
  });

  it('preserves the original press rotation when a layout with an even number of columns is mirrored', () => {
    const zone = shapeWithOwnMeasures(printArea(AREA_STARTS[0]), 178, 200);
    const layout = layoutSheetsOnZone(zone, sheet, { turnAlternate: true });
    const flipped = mirrorLayout(layout, zone.widthMm);
    expect(layout.columns).toBe(2);
    expect(flipped.presses.map((p) => pressRotation(p, flipped.columns, true, true))).toEqual([0, 180, 0, 180]);
  });

  it('accepts one measured side and Swedish decimals and rejects invalid dimensions', () => {
    expect(measurement('', 190)).toEqual(190);
    expect(measurement(' 127,5 ', 190)).toEqual(127.5);
    for (const raw of ['0', 'NaN', '34.5.2', '9999', '-2', '1e3']) expect(measurement(raw, 190)).toBeNull();
  });
});

describe('saved local plans', () => {
  afterEach(() => vi.unstubAllGlobals());
  const plan: SavedPlan = {
    id: 'test', updatedAt: '2026-03-26T14:00:00.000Z', name: 'Tote 1', areaId: 'tote', copies: 4,
    garmentId: 'jeans', size: 'M', zoneId: 'back-pocket', ownW: '200', ownH: '213,5',
    pattern: 'grid', density: 'standard', stoneSize: 'SS10', sheetW: 290, sheetH: 290,
    offsetX: 24.7, offsetY: 0, seed: 1, mirrored: false, turned: true, quantities: { M: 3 },
  };
  it('round-trips choices without storing a photo, and leaves malformed or unknown data untouched', () => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => items.get(key), setItem: (k: string, v: string) => items.set(k, v) });
    expect(updatePlans(plan)).toEqual([plan]);
    expect(readPlans()).toEqual([plan]);
    expect(updatePlans({ ...plan, id: 'bad', offsetX: -1 })).toBeNull();
    expect(updatePlans({ ...plan, id: 'bad', ownH: 'NaN' })).toBeNull();
    expect(updatePlans(plan)).toBeNull();
    expect(readPlans()).toEqual([plan]);
    expect(updatePlans(plan.id)).toEqual([]);
    items.set(PLAN_STORAGE_KEY, 'broken');
    expect(updatePlans(plan)).toBeNull();
    expect(items.get(PLAN_STORAGE_KEY)).toBe('broken');
  });
});
