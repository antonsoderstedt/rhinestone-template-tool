import { describe, expect, it } from 'vitest';
import { detectDotPattern, fitDotPattern, type DotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';
import { collisions, type Dot } from '../src/lib/rhinestone-engine/studio3/spacing';

const config = { ss: 'SS6', d: 2.54, gap: 0.513 };
const repeat = (n: number) => Array.from({ length: n }, (_, i) => i);
const centers = repeat(40).map(i => ({ x: 6 + 14 * (i % 8), y: 6 + 14 * Math.floor(i / 8) }));
function raster(ink: (x: number, y: number) => boolean, inverted = false, transparent = false) {
  const w = 144, h = 85;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
    const hit = ink(x, y);
    const tone = hit === inverted ? 242 : 14;
    rgba.set([tone, tone, tone, transparent && !hit ? 0 : 255], (x + w * y) * 4);
  }
  return { widthPx: w, heightPx: h, rgba };
}
function design(x: number, y: number) {
  return centers.some((p, i) => (p.x - x) ** 2 + (p.y - y) ** 2 <= (i % 3 === 0 ? 4 : 9));
}
const pattern: DotPattern = {
  widthPx: 144, heightPx: 85, diameter: 5, inverted: false,
  points: centers.map(({ x, y }, i) => ({ x: i === 9 ? x + 5 : x, y })),
};
function rounded(dots: Dot[]) {
  return dots.map(p => ({ ...p, x: +p.x.toFixed(3), y: +p.y.toFixed(3) }));
}

describe('Read existing dot artwork', () => {
  it('recovers individual centres in either polarity, on opaque or transparent backgrounds', () => {
    for (const transparent of [false, true]) for (const inverted of [false, true]) {
      const input = raster(design, inverted, transparent);
      const copy = input.rgba.slice();
      const result = detectDotPattern(input)!;
      expect(result.inverted).toBe(inverted);
      expect(result.points).toEqual(centers.map(p => ({ x: p.x + 0.5, y: p.y + 0.5 })));
      expect(result.diameter).toBeCloseTo(Math.sqrt(4 * 29 / Math.PI), 1);
      expect(input.rgba).toEqual(copy);
    }
  });
  it('allows small dots and rejects isolated specks, type, punctuation and diagonal strokes', () => {
    const input = raster((x, y) => design(x, y) || (x === 10 && y === 16) ||
      (x >= 120 && x < 123 && ((y >= 15 && y <= 27) || (y >= 10 && y <= 12))) ||
      (x >= 120 && x <= 132 && (y === x - 80 || y === x - 81)));
    expect(detectDotPattern(input)!.points).toHaveLength(centers.length);
    const tiny = raster((x, y) => centers.some(p => y === p.y && (x === p.x || x === p.x + 1)));
    expect(detectDotPattern(tiny)!.points[0]).toEqual({ x: 7, y: 6.5 });
  });
  it('treats diagonally touching samples as one component and weights centroids by contrast', () => {
    const image = raster((x, y) => centers.some(p => y === p.y && (x === p.x || x === p.x + 1)), true);
    const index = 4 * (7 + 6 * image.widthPx);
    image.rgba.fill(185, index, index + 3);
    const result = detectDotPattern(image)!;
    expect(result.points[0].x).toBeCloseTo(6.5 + 0.75 / 1.75, 2);
    const linked = raster((x, y) => centers.some(p =>
      (x === p.x || x === p.x + 1) && y === p.y ||
      (x === p.x + 2 || x === p.x + 3) && y === p.y + 1));
    expect(detectDotPattern(linked)).toBeNull();
  });
  it('does not promote a solid illustration, noise, rings or stripes to a dot layout', () => {
    expect(detectDotPattern(raster((x, y) => design(x, y) || x > 74 && y < 60))).toBeNull();
    expect(detectDotPattern(raster((x, y) => x % 7 === 3 && y % 3 === 1))).toBeNull();
    expect(detectDotPattern(raster((x, y) => centers.some(p => Math.abs(Math.hypot(x-p.x, y-p.y)-5) < 0.6)))).toBeNull();
    expect(detectDotPattern(raster((x, y) => centers.some(p => {
      const r = Math.hypot(x - p.x, y - p.y);
      return r >= 2 && r <= 5.5;
    })))).toBeNull();
    expect(detectDotPattern(raster(x => x % 8 < 3))).toBeNull();
  });
  it('guards the source size, RGBA channels and layout counts', () => {
    const input = raster(design);
    expect(() => detectDotPattern({ ...input, heightPx: 20_000 })).toThrow();
    expect(() => detectDotPattern({ ...input, rgba: [] })).toThrow();
    const bad = Array.from(input.rgba);
    bad[100] = NaN;
    expect(() => detectDotPattern({ ...input, rgba: bad })).toThrow();
    expect(() => fitDotPattern({ ...pattern, points: Array(40001).fill(centers[1]) }, config)).toThrow();
    expect(() => fitDotPattern({ ...pattern, points: [centers[0], centers[0]] }, config)).toThrow();
    expect(() => fitDotPattern(pattern, { ...config, width: NaN })).toThrow();
  });
});

describe('Fit a recovered dot pattern to physical stock', () => {
  it('uses the true nearest pair and preserves the exact aspect and positions at every safe scale', () => {
    const fit = fitDotPattern(pattern, { ...config, width: 5 });
    expect(fit.minWidth).toBeCloseTo(2.54 + 98 / 9 * (2.54 + 0.513 + 0.002), 1);
    expect(fit.width).toEqual(fit.minWidth);
    expect(fit.maxMove).toBe(0);
    expect(fit.compact).toBe(false);
    expect(fit.faithfulWidth).toBeCloseTo(2.54 + 98 * 2.54 / 5, 1);
    expect(fit).toEqual(fitDotPattern(pattern, config));
    const larger = fitDotPattern(pattern, { ...config, width: fit.faithfulWidth });
    expect(larger.faithfulDiameter).toBeCloseTo(2.54, 2);
    for (const { width, height, dots } of [fit, larger]) {
      const scale = (width - 2.54) / 98;
      expect(dots).toHaveLength(40);
      dots.forEach((p, i) => {
        expect(p.d).toBe(2.54);
        expect(p.x).toBeCloseTo(1.27 + (pattern.points[i].x - 6) * scale, 9);
        expect(p.y).toBeCloseTo(1.27 + (pattern.points[i].y - 6) * scale, 9);
      });
      expect(height).toBeCloseTo(2.54 + 56 * scale, 9);
      expect(collisions(rounded(dots), config.gap)).toEqual([]);
    }
  });
  it('can nudge a close pair for a smaller mat and reports the movement without changing the source', () => {
    const copy = structuredClone(pattern);
    const options = { ...config, width: 40, maxHeight: 18, compact: true };
    const fit = fitDotPattern(pattern, options);
    expect(fit.width).toBeLessThan(fit.minWidth);
    expect(fit.height).toBeCloseTo(18, 4);
    expect(fit.compact).toBe(true);
    expect(fit.maxMove).toBeGreaterThan(0);
    expect(fit.maxMove).toBeLessThan(1);
    expect(fit.dots).toHaveLength(40);
    expect(collisions(rounded(fit.dots), config.gap)).toEqual([]);
    expect(fitDotPattern(pattern, options)).toEqual(fit);
    expect(pattern).toEqual(copy);
  });
  it('finds the closest pair across a partition and checks diagonal, vertical and horizontal rows', () => {
    const shapes = [
      centers.map((_, i) => ({ x: 30, y: 1 + 2 * i })),
      centers.map((_, i) => ({ x: 1 + 3 * i, y: 30 })),
      centers.map((_, i) => ({ x: 1 + 2 * i, y: 1 + 2 * i })),
      centers.map((p, i) => i === 3 ? { x: 59, y: 4 } : p),
    ];
    for (const points of shapes) {
      const fit = fitDotPattern({ ...pattern, points }, config);
      const nearest = Math.min(...fit.dots.flatMap((p, i) =>
        fit.dots.slice(i + 1).map(q => Math.hypot(p.x - q.x, p.y - q.y))));
      expect(nearest).toBeGreaterThanOrEqual(config.d + config.gap);
      expect(nearest).toBeLessThan(config.d + config.gap + 0.01);
      expect(collisions(rounded(fit.dots), config.gap)).toEqual([]);
    }
  });
  it('increases an impossible size and keeps every hole with the calibrated minimum after rounding', () => {
    const fit = fitDotPattern(pattern, { ...config, gap: 0, width: 2, compact: true });
    expect(fit.dots).toHaveLength(40);
    expect(fit.width).toBeGreaterThan(18);
    expect(fit.width).toBeLessThanOrEqual(fit.minWidth);
    expect(collisions(rounded(fit.dots), 0.508)).toEqual([]);
    expect(fit.dots.every(p => p.x >= 1.27 && p.x <= fit.width - 1.27 + 1e-8 &&
      p.y >= 1.27 && p.y <= fit.height - 1.27 + 1e-8)).toBe(true);
  });
});
