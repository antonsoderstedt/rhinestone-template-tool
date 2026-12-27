import { describe, expect, it } from 'vitest';
import { portrait } from '../src/lib/rhinestone-engine/studio3/portrait';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

const config = { width: 90, ss: 'SS6', d: 2.54, gap: 0.508, threshold: 165, invert: false };
function picture(w: number, h: number, luminance: (x: number, y: number) => number) {
  const rgba = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = luminance(x, y);
    rgba.set([v, v, v, 255], 4 * (x + y * w));
  }
  return { widthPx: w, heightPx: h, rgba };
}

describe('Studio 3 high-contrast portrait', () => {
  it('reserves room on both sides of pale seams, including each cross-stitch', () => {
    const input = picture(300, 160, (x, y) =>
      y === 79 || (x % 20 === 10 && Math.abs(y - 79) < 12) ? 142 : 17);
    const dots = portrait(input, config);
    expect(dots.length).toBeGreaterThan(275);
    const count = (x: number, y: number, r: number) => dots.filter(p => Math.hypot(p.x - x, p.y - y) < r).length;
    let shoulders = 0;
    for (let x = 10; x <= 290; x += 20) {
      const px = (x + 0.5) * 0.3;
      expect(count(px, 23.85, 1.45)).toBe(0);
      for (const dy of [-2.25, 2.25]) {
        expect(count(px, 23.85 + dy, 1.18)).toBe(0);
        if (x < 290 && count(px + 3, 23.85 + dy, 1.85)) shoulders++;
      }
    }
    expect(shoulders).toBeGreaterThan(17);
  });
  it('retains single-pixel ink arcs, a separate pupil and an open lip highlight, ignoring isolated flecks', () => {
    const input = picture(300, 160, (x, y) => {
      if (x > 32 && x < 268 && y === Math.round(46 - 22 * Math.cos((x - 150) / 88))) return 30;
      if (Math.hypot(x - 150, y - 58) <= 4) return 30;
      if (x > 86 && x < 214 && y > 94 && y < 132 && y !== 112) return 30;
      if (x === 10 && y === 5) return 0;
      return 244;
    });
    const dots = portrait(input, config);
    expect(dots.filter(p => p.y < 15).length).toBeGreaterThan(16);
    expect(dots.some(p => Math.hypot(p.x - 45.15, p.y - 17.55) < 1)).toBe(true);
    expect(dots.some(p => p.x < 5)).toBe(false);
    expect(dots.some(p => Math.abs(p.y - 33.75) < 1.29)).toBe(false);
    expect(dots.filter(p => p.y > 30 && p.y < 32.5).length).toBeGreaterThan(5);
    expect(dots.filter(p => p.y > 35 && p.y < 39).length).toBeGreaterThan(5);
  });
  it('keeps calibrated holes inside the image, deterministic and collision-free after rounding', () => {
    const input = picture(94, 127, (x, y) => (x + y) % 13 < 6 ? 0 : 255);
    const copy = input.rgba.slice();
    for (const invert of [true, false]) {
      const options = { ...config, width: 242, gap: 1.15, invert };
      const dots = portrait(input, options);
      expect(dots.length).toBeGreaterThan(500);
      expect(dots.every(({ x, y, ss, d }) => d === 2.54 && ss === 'SS6' && x >= d / 2 && y >= d / 2 &&
        x <= options.width - d / 2 && y <= options.width * 127 / 94 - d / 2)).toBe(true);
      expect(collisions(dots.map(p => ({ ...p, x: +p.x.toFixed(3), y: +p.y.toFixed(3) })), 1.15)).toEqual([]);
      expect(portrait(input, options)).toEqual(dots);
    }
    expect(input.rgba).toEqual(copy);
  });
  it('rejects bad dimensions, channels and excessive counts without producing a partial motif', () => {
    const input = picture(50, 100, () => 0);
    expect(() => portrait({ ...input, widthPx: 0 }, config)).toThrow();
    expect(() => portrait({ ...input, rgba: [0, 0] }, config)).toThrow();
    expect(() => portrait(input, { ...config, threshold: NaN })).toThrow();
    expect(() => portrait(input, { ...config, width: 550 })).toThrow();
    input.rgba.fill(0);
    expect(portrait(input, config)).toEqual([]);
    expect(portrait(input, { ...config, invert: true })).toEqual([]);
  });
});

describe('Portrait contrast and feature scale', () => {
  it('suppresses isolated pinholes in a solid field while respecting transparent regions', () => {
    const solid = picture(220, 180, () => 16);
    const noisy = picture(220, 180, (x, y) => (x % 23 === 7 && y % 27 === 5 ? 245 : 16));
    const expected = portrait(solid, config);
    expect(portrait(noisy, config).length).toBe(expected.length);
    for (let x = 90; x <= 130; x++) for (let y = 64; y <= 116; y++)
      noisy.rgba[(x + 220 * y) * 4 + 3] = 0;
    const carved = portrait(noisy, config);
    expect(carved.length).toBeLessThan(expected.length);
    expect(carved.some(p => p.x > 38 && p.x < 52 && p.y > 27 && p.y < 47)).toBe(false);
  });
  it('lets a pale stroke on dark ink and its inverse share the same centre track', () => {
    const stroke = (x: number, y: number) => x > 15 && x < 310 && Math.abs(y - Math.round(x * 0.4 + 4)) < 1;
    const f = picture(326, 154, (x, y) => stroke(x, y) ? 22 : 235);
    const b = picture(326, 154, (x, y) => stroke(x, y) ? 233 : 20);
    const normal = portrait(f, config);
    expect(normal.length).toBeGreaterThan(22);
    expect(normal.length).toBeLessThan(34);
    expect(portrait(b, { ...config, invert: true })).toEqual(normal);
  });
  it('accepts fine detail and enforces the profile minimum even with a requested zero gap', () => {
    const input = picture(301, 211, (x, y) => ((x + y) % 43 > 2 && x % 19 < 16) ? 15 : 232);
    for (const width of [210, 270, 340]) {
      const dots = portrait(input, { ...config, width, gap: 0 });
      expect(dots.length).toBeGreaterThan(1100);
      expect(collisions(dots, 0.508)).toHaveLength(0);
    }
  });
});
