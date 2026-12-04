import { describe, expect, it } from 'vitest';
import { areaZoneShape, fillZone, createAllOverTemplate } from '../src/lib/rhinestone-engine/index';
import { getPlacementZoneSizeMm } from '../app/htv/htvPlacementZones';

describe('areaZoneShape', () => {
  it('is null for a rectangle, which the plain generator fills', () => {
    expect(areaZoneShape('rectangle', 130, 140)).toBeNull();
  });

  it('stretches the back pocket to the typed size and gives it a point at the bottom', () => {
    const shape = areaZoneShape('back-pocket', 130, 140)!;
    expect(shape.widthMm).toBeCloseTo(130, 6);
    expect(shape.heightMm).toBeCloseTo(140, 6);
    expect(shape.outline).toHaveLength(5);
    const lowest = Math.max(...shape.outline.map((p) => p.y));
    expect(shape.outline.filter((p) => p.y === lowest)).toHaveLength(1);
  });

  it('puts fewer stones in a pocket than in the rectangle round it, and none outside the outline', () => {
    const shape = areaZoneShape('back-pocket', 130, 140)!;
    const pocket = fillZone(shape, { stoneSize: 'SS10', pattern: 'hex', densityPreset: 'airy' });
    const box = createAllOverTemplate({ id: 'b', name: 'b', widthMm: 130, heightMm: 140, stoneSize: 'SS10', pattern: 'hex', densityPreset: 'airy' });
    expect(pocket.stoneCount).toBeGreaterThan(0);
    expect(pocket.stoneCount).toBeLessThan(box.stones.length);
    // The bottom corners of the box are cut off: no stone near the bottom left corner.
    expect(pocket.template.stones.some((s) => s.center.x < 20 && s.center.y > 10 + 125)).toBe(false);
  });

  it('is deterministic', () => {
    const a = fillZone(areaZoneShape('front-pocket', 110, 130)!, { stoneSize: 'SS10', pattern: 'hex' });
    const b = fillZone(areaZoneShape('front-pocket', 110, 130)!, { stoneSize: 'SS10', pattern: 'hex' });
    expect(a.template).toEqual(b.template);
  });

  it('a tapered strip is narrower at the bottom', () => {
    const shape = areaZoneShape('tapered', 100, 450)!;
    const top = shape.outline.filter((p) => p.y === 0).map((p) => p.x);
    const bottom = shape.outline.filter((p) => p.y > 0).map((p) => p.x);
    expect(Math.max(...top) - Math.min(...top)).toBeGreaterThan(Math.max(...bottom) - Math.min(...bottom));
  });
});

describe('print area by garment size', () => {
  it('is the table value for M and grows with the size', () => {
    expect(getPlacementZoneSizeMm('cropped-tee', 'full-front', 'M')).toEqual({ widthMm: 260, heightMm: 280 });
    const s = getPlacementZoneSizeMm('cropped-tee', 'full-front', 'S');
    const xxl = getPlacementZoneSizeMm('cropped-tee', 'full-front', 'XXL');
    expect(s.widthMm).toBeLessThan(260);
    expect(xxl.widthMm).toBeGreaterThan(260);
    expect(xxl.heightMm).toBeGreaterThan(280);
  });

  it('without a size it stays the table value', () => {
    expect(getPlacementZoneSizeMm('tee', 'left-chest')).toEqual({ widthMm: 120, heightMm: 120 });
  });
});
