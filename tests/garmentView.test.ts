import { describe, expect, it } from 'vitest';
import { labelAt, photoPlacement, outlinePath, seamVerdict, stonesPath, viewBoxFor } from '../app/garment/garmentView';

describe('garment view helpers', () => {
  it('draws an outline as one closed path, and nothing for no points', () => {
    expect(outlinePath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 8.123 }])).toBe('M0 0 L10 0 L5 8.12 Z');
    expect(outlinePath([])).toBe('');
  });

  it('draws all the stones as one path, two arcs each, centred on the point', () => {
    const d = stonesPath([{ x: 10, y: 5 }, { x: 20, y: 5 }], 1.5);
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d.match(/a/g)).toHaveLength(4);
    expect(d.startsWith('M8.5 5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0')).toBe(true);
    expect(stonesPath([], 1)).toBe('');
  });

  it('fits the view to the zone with a little air round it', () => {
    expect(viewBoxFor(100, 200)).toEqual({ x: -6, y: -6, width: 112, height: 212 });
  });

  it('writes a number in the middle of the part of the sheet that is over the zone', () => {
    expect(labelAt(0, 290, 140)).toBe(70); // a sheet bigger than the zone: the middle of the zone
    expect(labelAt(-40, 100, 500)).toBe(30); // a sheet hanging over the start: 0 to 60
    expect(labelAt(200, 290, 500)).toBe(345); // a sheet ending inside the zone's edge: 200 to 490
    expect(labelAt(100, 100, 500)).toBe(150);
  });

  it('says what the joins will look like', () => {
    expect(seamVerdict(false, 1)).toBe('illegal');
    expect(seamVerdict(true, 1.06)).toBe('even');
    expect(seamVerdict(true, 1.5)).toBe('lighter-line');
  });

  it('places the part on a photo: the middle of the part at the chosen spot, the part as wide as chosen, turned as asked', () => {
    const p = photoPlacement({ photoWidth: 2000, photoHeight: 3000, centreXShare: 0.5, centreYShare: 0.25, partWidthShare: 0.2, rotationDeg: 10, zoneWidthMm: 100, zoneHeightMm: 200 });
    expect(p.pxPerMm).toBe(4); // 20 % of 2000 px over 100 mm
    expect(p.transform).toBe('translate(1000 750) rotate(10) scale(4) translate(-50 -100)');
    expect(p.hairlineMm).toBe(0.5); // two photo pixels
    expect(photoPlacement({ photoWidth: 100, photoHeight: 100, centreXShare: 0, centreYShare: 0, partWidthShare: 1, rotationDeg: 0, zoneWidthMm: 0, zoneHeightMm: 0 }).pxPerMm).toBe(1);
  });
});
