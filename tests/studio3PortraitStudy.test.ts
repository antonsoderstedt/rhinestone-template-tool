import { describe, expect, it } from 'vitest';
import { portraitStudy } from '../src/lib/rhinestone-engine/studio3/portraitStudy';
import { portrait } from '../src/lib/rhinestone-engine/studio3/portrait';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

const options = { ss: 'SS6', d: 2.54, width: 180, gap: 0.513, threshold: 150, invert: false };
function specimen(light: (x: number, y: number) => number, invert = false) {
  const widthPx = 360,
    heightPx = 250;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  for (let y = 0; y < heightPx; y++)
    for (let x = 0; x < widthPx; x++) {
      const color = light(x, y);
      const v = invert ? 255 - color : color;
      rgba.set([v, v, v, color < 0 ? 0 : 255], 4 * (x + y * widthPx));
    }
  return { widthPx, heightPx, rgba };
}
const graphic = (x: number, y: number) => {
  if (y < 80) return x > 18 && x < 342 && Math.abs(y - 41 - 10 * Math.sin(x / 50)) < 1 ? 10 : 245;
  if (y === 124) return 240;
  if (y > 100 && y < 224 && x > 10 && x < 350) return x < 180 ? 10 : 119;
  return 245;
};

describe('portrait tone and physical comparison', () => {
  it('keeps a whole narrow curved line and open seam, gives darker fill more stones and retains physical holes', () => {
    const image = specimen(graphic);
    const source = portrait(image, options),
      snapshot = structuredClone(source);
    const study = portraitStudy(image, options);
    const result = study.shade(source, 60, 40000);
    expect(result.filter((p) => p.y < 40)).toEqual(source.filter((p) => p.y < 40));
    expect(result.filter((p) => p.x < 80 && p.y > 70).length).toBeGreaterThan(
      1.35 * result.filter((p) => p.x > 100 && p.y > 70).length
    );
    expect(result.length).toBeLessThan(source.length * 0.8);
    expect(result.every((p) => source.includes(p))).toBe(true);
    expect(
      collisions(
        result.map((p) => ({ ...p, x: +p.x.toFixed(3), y: +p.y.toFixed(3) })),
        0.508
      )
    ).toEqual([]);
    expect(study.shade(source, 60, 40000)).toEqual(result);
    expect(source).toEqual(snapshot);
    const quality = study.inspect(result);
    expect(quality.lines!.lost).toBeLessThanOrEqual(quality.lines!.samples);
    const blank = study.inspect([]);
    expect(blank.lines!.lost).toBe(blank.lines!.samples);
    expect(blank.open!.lost).toBe(0);
    expect(quality.lines!.percent).toBeGreaterThan(90);
    expect(quality.open!.percent).toBeGreaterThan(90);
    const missing = study.inspect(result.filter((p) => p.y > 40)).lines!;
    expect(missing.percent).toBeLessThan(15);
    expect(missing.missed.length).toBeLessThanOrEqual(128);
    expect(missing.missed.length).toBeGreaterThan(40);
    expect(missing.missed.every((p) => p.x > 0 && p.x < 1 && p.y > 0.1 && p.y < 0.23)).toBe(true);
    const cross = Array.from({ length: 54 }, (_, i) => ({
      x: 8 + i * 3.1,
      y: 62.25,
      d: options.d,
      ss: options.ss,
    }));
    expect(study.inspect(cross).open!.percent).toBeLessThan(40);
  });
  it('balances a limited stock across the face, favours selected details and respects inverse light art', () => {
    const image = specimen(graphic);
    const focus = [{ x: 0.25, y: 0.71, rx: 0.15, ry: 0.11 }];
    const source = portrait(image, options);
    const plain = portraitStudy(image, options).shade(source, 60, 180);
    const study = portraitStudy(image, { ...options, focus });
    const result = study.shade(source, 60, 180);
    const inside = (points: typeof result) =>
      points.filter((p) => Math.hypot((p.x - 45) / 27, (p.y - 88.75) / 13.75) <= 1).length;
    expect(result).toHaveLength(180);
    expect(inside(result)).toBeGreaterThan(inside(plain));
    expect(result.some((p) => p.x > 130 && p.y > 80)).toBe(true);
    const inverted = portraitStudy(specimen(graphic, true), {
      ...options,
      invert: true,
      threshold: 105,
      focus,
    });
    expect(inverted.shade(source, 60, 180)).toEqual(result);
    expect(inverted.inspect(result)).toEqual(study.inspect(result));
  });
  it('excludes transparent areas from evidence and avoids spurious percentages with no thin lines', () => {
    const blank = specimen(() => -1);
    expect(portraitStudy(blank, { ...options, invert: true }).inspect([])).toEqual({
      lines: null,
      open: null,
    });
    expect(
      portraitStudy(
        specimen(() => 50),
        options
      ).inspect([]).lines
    ).toBeNull();
    const source = portrait(specimen(graphic), options);
    const study = portraitStudy(blank, options);
    expect(study.shade(source, 60, 180)).toEqual([]);
    expect(() => study.shade(source, 0, 100)).toThrow();
    expect(() => study.shade(source, 75, 0)).toThrow();
    expect(() => study.shade([source[0], source[0]], 70, 300)).toThrow();
    expect(() => portraitStudy({ ...blank, widthPx: 1 }, options)).toThrow();
    expect(() => portraitStudy(blank, { ...options, width: NaN })).toThrow();
  });
});
