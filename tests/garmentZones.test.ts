import { describe, expect, it } from 'vitest';
import {
  arcBand,
  checkExportReadiness,
  distanceToPolygonEdge,
  fillZone,
  GARMENTS,
  GARMENT_SIZES,
  getGarment,
  getMinimumCenterDistance,
  getRecommendedHoleDiameter,
  getZoneShape,
  mirrorShape,
  pointInPolygon,
  polygonArea,
  polygonBounds,
  shapeWithOwnMeasures,
  type FillZoneOptions,
  type ZoneShape,
} from '../src/lib/rhinestone-engine/index';

const NOT_CUTTABLE = new Set(['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP']);
const ORIGIN = 10; // the all-over generator puts the area's corner at (10, 10) in the template

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];
const lShape = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 4 },
  { x: 4, y: 4 },
  { x: 4, y: 10 },
  { x: 0, y: 10 },
];

describe('polygon helpers', () => {
  it('point in polygon, including a polygon that is not convex', () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 11, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: 2, y: 8 }, lShape)).toBe(true);
    expect(pointInPolygon({ x: 8, y: 8 }, lShape)).toBe(false); // in the notch of the L
  });

  it('distance to the edge is measured to the nearest side, inside and outside', () => {
    expect(distanceToPolygonEdge({ x: 5, y: 5 }, square)).toBeCloseTo(5, 9);
    expect(distanceToPolygonEdge({ x: 1, y: 5 }, square)).toBeCloseTo(1, 9);
    expect(distanceToPolygonEdge({ x: 13, y: 14 }, square)).toBeCloseTo(5, 9); // 3 and 4 from the corner
  });

  it('area and bounds', () => {
    expect(polygonArea(square)).toBeCloseTo(100, 9);
    expect(polygonArea(lShape)).toBeCloseTo(10 * 4 + 4 * 6, 9);
    expect(polygonBounds(lShape)).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });

  it('an arc band is a curved strip between two radii', () => {
    const band = arcBand({ x: 0, y: 0 }, 60, 190, 0, 90, 12);
    const b = polygonBounds(band);
    expect(b.maxX).toBeCloseTo(190, 6);
    expect(b.maxY).toBeCloseTo(190, 6);
    expect(b.minX).toBeCloseTo(0, 6);
    // a quarter annulus: pi/4 * (R^2 - r^2), a little less because the sides are straight
    const exact = (Math.PI / 4) * (190 * 190 - 60 * 60);
    expect(polygonArea(band)).toBeGreaterThan(exact * 0.97);
    expect(polygonArea(band)).toBeLessThanOrEqual(exact);
  });
});

describe('garments and their zones', () => {
  it('there are jeans and joggers, each with zones and the standard sizes', () => {
    expect(GARMENTS.map((g) => g.id)).toEqual(['jeans', 'joggers']);
    expect(GARMENT_SIZES).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
    expect(getGarment('jeans').zones.map((z) => z.id)).toEqual(['back-pocket', 'front-pocket', 'side-leg', 'front-leg', 'waistband']);
    expect(getGarment('joggers').zones.map((z) => z.id)).toEqual(['pocket-cascade', 'side-leg', 'front-leg']);
  });

  it('every zone of every garment in every size is a real shape: it starts at 0, has an area and keeps its avoid areas inside', () => {
    for (const garment of GARMENTS) {
      for (const zone of garment.zones) {
        for (const size of GARMENT_SIZES) {
          const shape = getZoneShape(garment.id, zone.id, size);
          const label = `${garment.id}/${zone.id}/${size}`;
          const b = polygonBounds(shape.outline);
          expect(b.minX, label).toBeCloseTo(0, 6);
          expect(b.minY, label).toBeCloseTo(0, 6);
          expect(shape.widthMm, label).toBeCloseTo(b.maxX, 6);
          expect(shape.heightMm, label).toBeCloseTo(b.maxY, 6);
          expect(polygonArea(shape.outline), label).toBeGreaterThan(1000);
          expect(shape.outline.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), label).toBe(true);
          for (const avoid of shape.avoid) {
            for (const p of avoid.outline) {
              expect(p.x, `${label} ${avoid.id}`).toBeGreaterThanOrEqual(-1e-6);
              expect(p.x, `${label} ${avoid.id}`).toBeLessThanOrEqual(shape.widthMm + 1e-6);
            }
          }
        }
      }
    }
  });

  it('a medium back pocket is 130 x 140 mm and a pentagon: the bottom corners are cut away', () => {
    const shape = getZoneShape('jeans', 'back-pocket', 'M');
    expect(shape.widthMm).toBeCloseTo(130, 6);
    expect(shape.heightMm).toBeCloseTo(140, 6);
    expect(pointInPolygon({ x: 4, y: 136 }, shape.outline)).toBe(false); // the lower left corner of the box is outside
    expect(pointInPolygon({ x: 65, y: 130 }, shape.outline)).toBe(true); // the point of the pocket is inside
    expect(polygonArea(shape.outline)).toBeLessThan(130 * 140);
  });

  it('a bigger size is bigger, a smaller one smaller', () => {
    const area = (size: (typeof GARMENT_SIZES)[number]) => polygonArea(getZoneShape('jeans', 'front-leg', size).outline);
    for (let i = 1; i < GARMENT_SIZES.length; i++) expect(area(GARMENT_SIZES[i]!)).toBeGreaterThan(area(GARMENT_SIZES[i - 1]!));
  });

  it('the waistband has avoid areas for the belt loops and the button', () => {
    const shape = getZoneShape('jeans', 'waistband', 'M');
    expect(shape.avoid.length).toBeGreaterThanOrEqual(6);
    expect(shape.avoid.map((a) => a.id)).toContain('button');
  });

  it('an unknown garment, zone or size is a clear error', () => {
    expect(() => getZoneShape('jeans', 'nope', 'M')).toThrow(/zone/i);
    expect(() => getZoneShape('nope' as never, 'back-pocket', 'M')).toThrow(/garment/i);
    expect(() => getZoneShape('jeans', 'back-pocket', 'XXXL' as never)).toThrow(/size/i);
  });

  it('own measures scale the shape to the width and height the person measured', () => {
    const own = shapeWithOwnMeasures(getZoneShape('jeans', 'back-pocket', 'M'), 150, 120);
    expect(own.widthMm).toBeCloseTo(150, 6);
    expect(own.heightMm).toBeCloseTo(120, 6);
    expect(polygonBounds(own.outline).maxX).toBeCloseTo(150, 6);
    expect(() => shapeWithOwnMeasures(getZoneShape('jeans', 'back-pocket', 'M'), 0, 120)).toThrow();
  });

  it('mirroring a zone (the other pocket) flips it left to right and keeps the area', () => {
    const shape = getZoneShape('joggers', 'pocket-cascade', 'M');
    const mirrored = mirrorShape(shape);
    expect(polygonArea(mirrored.outline)).toBeCloseTo(polygonArea(shape.outline), 6);
    expect(polygonBounds(mirrored.outline).minX).toBeCloseTo(0, 6);
    const p = shape.outline[0]!;
    expect(mirrored.outline[0]!.x).toBeCloseTo(shape.widthMm - p.x, 6);
    expect(mirrored.outline[0]!.y).toBeCloseTo(p.y, 6);
  });
});

describe('filling a zone', () => {
  const back = () => getZoneShape('jeans', 'back-pocket', 'M');
  const options = (over: Partial<FillZoneOptions> = {}): FillZoneOptions => ({ stoneSize: 'SS10', pattern: 'hex', densityPreset: 'airy', ...over });
  const local = (fill: ReturnType<typeof fillZone>) => fill.template.stones.map((s) => ({ x: s.center.x - ORIGIN, y: s.center.y - ORIGIN }));

  it('keeps every stone inside the shape and away from its edge', () => {
    const shape = back();
    const fill = fillZone(shape, options({ edgeClearanceMm: 6 }));
    expect(fill.stoneCount).toBeGreaterThan(100);
    expect(fill.stoneCount).toBe(fill.template.stones.length);
    for (const p of local(fill)) {
      expect(pointInPolygon(p, shape.outline)).toBe(true);
      expect(distanceToPolygonEdge(p, shape.outline)).toBeGreaterThanOrEqual(6 - 1e-6);
    }
  });

  it('is cuttable: no overlapping or too tight stones', () => {
    const fill = fillZone(back(), options({ pattern: 'scatter' }));
    const hole = getRecommendedHoleDiameter('SS10');
    const stones = fill.template.stones;
    let closest = Infinity;
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) closest = Math.min(closest, Math.hypot(stones[i]!.center.x - stones[j]!.center.x, stones[i]!.center.y - stones[j]!.center.y));
    }
    expect(closest).toBeGreaterThanOrEqual(getMinimumCenterDistance(hole / 2, hole / 2) - 1e-6);
    expect(checkExportReadiness(fill.template).issues.filter((i) => NOT_CUTTABLE.has(i.code))).toEqual([]);
  });

  it('puts no stone in an avoid area, and keeps its distance from it', () => {
    const shape = getZoneShape('jeans', 'waistband', 'M');
    const fill = fillZone(shape, options({ stoneSize: 'SS6', pattern: 'grid', edgeClearanceMm: 3, avoidClearanceMm: 3 }));
    expect(fill.stoneCount).toBeGreaterThan(50);
    expect(fill.removedByAvoid).toBeGreaterThan(0);
    for (const p of local(fill)) {
      for (const avoid of shape.avoid) {
        expect(pointInPolygon(p, avoid.outline), avoid.id).toBe(false);
        expect(distanceToPolygonEdge(p, avoid.outline), avoid.id).toBeGreaterThanOrEqual(3 - 1e-6);
      }
    }
  });

  it('is deterministic, and a scatter changes with its seed', () => {
    const a = fillZone(back(), options({ pattern: 'scatter', seed: 3 }));
    const b = fillZone(back(), options({ pattern: 'scatter', seed: 3 }));
    const c = fillZone(back(), options({ pattern: 'scatter', seed: 4 }));
    expect(JSON.stringify(a.template.stones)).toBe(JSON.stringify(b.template.stones));
    expect(JSON.stringify(a.template.stones)).not.toBe(JSON.stringify(c.template.stones));
  });

  it('a denser setting gives more stones than a sparser one', () => {
    const dense = fillZone(back(), options({ densityPreset: 'dense' })).stoneCount;
    const airy = fillZone(back(), options({ densityPreset: 'airy' })).stoneCount;
    const sparse = fillZone(back(), options({ densityPreset: 'custom', customSpacingMm: 9 })).stoneCount;
    expect(dense).toBeGreaterThan(airy);
    expect(airy).toBeGreaterThan(sparse);
  });

  it('a fade is dense at the side it starts from, in all four directions', () => {
    const shape = getZoneShape('jeans', 'front-leg', 'M');
    const third = (axis: 'x' | 'y', size: number) => (fill: ReturnType<typeof fillZone>) => {
      const ps = local(fill);
      return { low: ps.filter((p) => p[axis] < size / 3).length, high: ps.filter((p) => p[axis] > (2 * size) / 3).length };
    };
    const top = third('y', shape.heightMm)(fillZone(shape, options({ pattern: 'fade', fadeFrom: 'top', fadeRatio: 3 })));
    expect(top.low).toBeGreaterThan(top.high * 1.3);
    const bottom = third('y', shape.heightMm)(fillZone(shape, options({ pattern: 'fade', fadeFrom: 'bottom', fadeRatio: 3 })));
    expect(bottom.high).toBeGreaterThan(bottom.low * 1.3);
    const left = third('x', shape.widthMm)(fillZone(shape, options({ pattern: 'fade', fadeFrom: 'left', fadeRatio: 3 })));
    expect(left.low).toBeGreaterThan(left.high * 1.3);
    const right = third('x', shape.widthMm)(fillZone(shape, options({ pattern: 'fade', fadeFrom: 'right', fadeRatio: 3 })));
    expect(right.high).toBeGreaterThan(right.low * 1.3);
  });

  it('every pattern fills every zone of both garments without an error', () => {
    for (const garment of GARMENTS) {
      for (const zone of garment.zones) {
        const shape = getZoneShape(garment.id, zone.id, 'M');
        for (const pattern of ['grid', 'hex', 'diagonal', 'scatter', 'fade'] as const) {
          const fill = fillZone(shape, options({ stoneSize: 'SS10', pattern, densityPreset: 'airy' }));
          expect(fill.stoneCount, `${garment.id}/${zone.id}/${pattern}`).toBeGreaterThan(0);
        }
      }
    }
  }, 60_000);

  it('a mirrored zone takes about as many stones as the original (a lattice meets the other side a little differently)', () => {
    const shape = getZoneShape('joggers', 'pocket-cascade', 'M');
    const a = fillZone(shape, options({ pattern: 'grid' })).stoneCount;
    const b = fillZone(mirrorShape(shape), options({ pattern: 'grid' })).stoneCount;
    expect(Math.abs(a - b) / a).toBeLessThan(0.03);
  });

  it('a zone too small for a stone gives no stones and no error', () => {
    const tiny: ZoneShape = { id: 'tiny', label: 'Tiny', outline: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }], avoid: [], widthMm: 2, heightMm: 2, edgeClearanceMm: 2 };
    const fill = fillZone(tiny, options());
    expect(fill.stoneCount).toBe(0);
  });

  it('reports the area and the number of stones per square centimetre', () => {
    const fill = fillZone(back(), options());
    expect(fill.areaMm2).toBeCloseTo(polygonArea(back().outline), 6);
    expect(fill.stonesPerCm2).toBeCloseTo((fill.stoneCount / fill.areaMm2) * 100, 6);
  });

  it('refuses a stone size or clearance that is not a number', () => {
    expect(() => fillZone(back(), options({ edgeClearanceMm: Number.NaN }))).toThrow();
  });
});
