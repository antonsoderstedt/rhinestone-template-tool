import { expect, it } from 'vitest';
import { dotTechnique } from '../app/studio3/ideas/dotTechnique';
import { detectDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';

function grid(hex = false) {
  return Array.from({ length: 100 }, (_, i) => {
    const row = Math.floor(i / 10);
    return {
      x: 13 + ((i % 10) + (hex ? (row % 2) / 2 : 0)) * 15,
      y: 12 + row * 15 * (hex ? Math.sqrt(3) / 2 : 1),
    };
  });
}
function ring(n: number) {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: 8 * (i + 1) }, (_, k) => ({
      x: 100 + 12 * (i + 1) * Math.cos((Math.PI * k) / (4 * (i + 1))),
      y: 100 + 12 * (i + 1) * Math.sin((Math.PI * k) / (4 * (i + 1))),
    }))
  ).flat();
}
it('identifies measured square, diagonal and hexagonal directions independently of scale', () => {
  expect(dotTechnique(grid())?.first).toBe('grid');
  expect(dotTechnique(grid().map(({ x, y }) => ({ x: 5 * (x - y), y: 5 * (x + y) })))?.first).toBe(
    'diagonal'
  );
  expect(dotTechnique(grid(true))?.first).toBe('hex');
});
it('distinguishes repeated rings from outlines and does not guess from missing or invalid points', () => {
  expect(dotTechnique(ring(6))).toMatchObject({ first: 'rings', second: 'spiral', count: 168 });
  expect(dotTechnique(ring(2))?.first).toBe('double');
  expect(dotTechnique(ring(4).slice(-32))?.first).toBe('contour');
  expect(dotTechnique([])).toBeUndefined();
  expect(dotTechnique(grid().map(() => ({ x: NaN, y: 7 })))).toBeUndefined();
});
it('reads a rounded reference using the same spot detector as upload', () => {
  for (const points of [ring(6), grid(true)]) {
    const rgba = new Uint8ClampedArray(200 * 200 * 4);
    for (let y = 0; y < 200; y++)
      for (let x = 0; x < 200; x++) {
        const shade = points.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 8) ? 255 : 0;
        rgba.set([shade, shade, shade, 255], (y * 200 + x) * 4);
      }
    const pattern = detectDotPattern({ rgba, widthPx: 200, heightPx: 200 });
    expect(dotTechnique(pattern!.points)?.first).toBe(points.length === 100 ? 'hex' : 'rings');
  }
});
