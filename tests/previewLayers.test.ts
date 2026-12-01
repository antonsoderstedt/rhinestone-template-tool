import { describe, expect, it } from 'vitest';
import { CRYSTAL_HEX, DEFAULT_FLOCK_HEX, FLOCK_COLOURS, isLightColour, shadowPath, sparkPath } from '../app/editor/canvas/previewLayers';

const stones = [
  { center: { x: 10, y: 10 }, holeDiameterMm: 3.43 },
  { center: { x: 20, y: 10 }, holeDiameterMm: 2.54 },
];

describe('the preview of the finished pressing (plan 1.1)', () => {
  it('draws one disc per stone in a single path, a shadow a little down and to the right, a spark up and to the left', () => {
    const shadow = shadowPath(stones);
    const spark = sparkPath(stones);
    expect(shadow.match(/M/g)).toHaveLength(2);
    expect(spark.match(/M/g)).toHaveLength(2);
    // the shadow of the first stone starts left of its centre moved right by 0.14 r
    const r = 3.43 / 2;
    const first = /^M([\d.-]+) ([\d.-]+)a([\d.-]+) /.exec(shadow)!;
    expect(Number(first[1])).toBeCloseTo(10 + r * 0.14 - r, 2);
    expect(Number(first[2])).toBeCloseTo(10 + r * 0.24, 2);
    expect(Number(first[3])).toBeCloseTo(r, 2);
    // the spark is a small disc (a fifth of the stone) up and to the left of the centre
    const s = /^M([\d.-]+) ([\d.-]+)a([\d.-]+) /.exec(spark)!;
    expect(Number(s[3])).toBeCloseTo(r * 0.2, 2);
    expect(Number(s[2])).toBeLessThan(10);
  });

  it('is nothing for no stones, and the size follows the stone (two sizes in one design)', () => {
    expect(shadowPath([])).toBe('');
    expect(sparkPath([])).toBe('');
    const radii = [...shadowPath(stones).matchAll(/a([\d.]+) /g)].map((m) => Number(m[1]));
    expect(new Set(radii)).toEqual(new Set([1.715, 1.27]));
  });

  it('has flock colours that are valid, different, and a default that is the first', () => {
    expect(FLOCK_COLOURS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(FLOCK_COLOURS.map((c) => c.hex)).size).toBe(FLOCK_COLOURS.length);
    for (const c of FLOCK_COLOURS) expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(DEFAULT_FLOCK_HEX).toBe(FLOCK_COLOURS[0]!.hex);
    expect(CRYSTAL_HEX).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('tells a light flock from a dark one, so the shadow can be chosen', () => {
    expect(isLightColour('#f1eee8')).toBe(true);
    expect(isLightColour('#e39ab8')).toBe(true);
    expect(isLightColour('#141414')).toBe(false);
    expect(isLightColour('#1c2a52')).toBe(false);
    expect(isLightColour('#a8232b')).toBe(false);
  });
});
