import { expect, it } from 'vitest';
import {
  rectangle,
  rectifiedImage,
  projection,
  checkCorners,
  measureInput,
  type Corner,
} from '../app/studio3/ideas/rectify';
import { planDots } from '../app/studio3/ideas/patterns';
import { detectDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';
import { compose, resizeOffer } from '../app/studio3/ideas/composition';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

function photo() {
  const widthPx = 160,
    heightPx = 100;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  for (let y = 0; y < heightPx; y++) {
    for (let x = 0; x < widthPx; x++) {
      rgba.set([x, y, 0, 255], (x + y * widthPx) * 4);
    }
  }
  return { widthPx, heightPx, rgba };
}
it('keeps an unmodified photo pixel exact and independent', () => {
  const original = photo();
  const copy = rectifiedImage(original, rectangle);
  expect(copy).toEqual(original);
  expect(copy.rgba).not.toBe(original.rgba);
  copy.rgba.fill(0);
  expect(original.rgba).toEqual(photo().rgba);
});
it('crops in normalized coordinates and respects known physical proportions', () => {
  const corners = [
    { x: 0.25, y: 0.25 },
    { x: 0.75, y: 0.25 },
    { x: 0.75, y: 0.75 },
    { x: 0.25, y: 0.75 },
  ];
  const crop = rectifiedImage(photo(), corners);
  expect(crop).toMatchObject({ widthPx: 80, heightPx: 50 });
  expect(Array.from(crop.rgba.slice(0, 4))).toEqual([40, 25, 0, 255]);
  expect(Array.from(crop.rgba.slice(-4))).toEqual([119, 74, 0, 255]);
  const measured = rectifiedImage(photo(), corners, { width: 200, height: 100 });
  expect(measured.widthPx / measured.heightPx).toBeCloseTo(2, 2);
});
it('projects all four corners and straight lines onto a trapezoid', () => {
  const corners = [
    { x: 0.25, y: 0.1 },
    { x: 0.8, y: 0.2 },
    { x: 0.96, y: 0.87 },
    { x: 0.05, y: 0.9 },
  ];
  const { project } = projection(1000, 800, corners);
  rectangle.forEach(({ x, y }, i) => {
    const mapped = project(x, y);
    expect(mapped.x).toBeCloseTo(corners[i].x, 9);
    expect(mapped.y).toBeCloseTo(corners[i].y, 9);
  });
  const a = project(0.5, 0),
    b = project(0.5, 0.5),
    c = project(0.5, 1);
  expect((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)).toBeCloseTo(0, 9);
});
it('rejects concave, crossed, tiny, off-canvas and invalid input', () => {
  const [a, b, c, d] = rectangle;
  for (const choice of [
    [a, c, b, d],
    [a, a, b, c],
    [a, b, { x: 0.1, y: 0.1 }, d],
    [a, b, c, { x: 0, y: NaN }],
    [a, { x: 1.01, y: 0 }, c, d],
    [a, { x: 0.005, y: 0 }, { x: 0.005, y: 0.005 }, { x: 0, y: 0.005 }],
    [],
  ] as Corner[][])
    expect(() => checkCorners(choice)).toThrow();
  expect(measureInput('', '')).toBeUndefined();
  expect(measureInput('189,5', '100')).toEqual({ width: 189.5, height: 100 });
  for (const [w, h] of [
    ['10', '10'],
    ['', '95'],
    ['120', ''],
    ['210', '3500'],
  ])
    expect(() => measureInput(w, h)).toThrow();
});
it('preserves the original dot scan and derives an explicit measured scale from a copy', () => {
  const pic = photo();
  for (let y = 0; y < pic.heightPx; y++)
    for (let x = 0; x < pic.widthPx; x++) {
      const tone = ((x % 20) - 10) ** 2 + ((y % 20) - 10) ** 2 <= 9 ? 255 : 0;
      pic.rgba.set([tone, tone, tone, 255], 4 * (x + pic.widthPx * y));
    }
  const source = detectDotPattern(pic)!;
  const copy = rectifiedImage(pic, rectangle);
  const scan = detectDotPattern(copy)!;
  expect(scan.points).toHaveLength(40);
  expect(source).toEqual(scan);
  const measured = planDots(scan, 'Bild', 'SS6', 160).find((p) => p.id === 'measured')!;
  expect(measured.item.width).toBeCloseTo(142.54, 4);
  expect(measured.item.dots.length).toBe(scan.points.length);
  expect(planDots({ ...scan, widthPx: 320 }, 'Bild', 'SS16', 40).some((p) => p.id === 'measured')).toBe(
    false
  );
});

const create = (name: string, width: number, height: number) => ({
  name,
  width,
  height,
  dots: [
    { x: 1.27, y: 1.27 },
    { x: width - 1.27, y: height - 1.27 },
  ].map((p) => ({ ...p, d: 2.54, ss: 'SS6', color: '#ffffff' })),
});
it('centres two independent images with a 10 mm gap and sends only the first layout flag', () => {
  const a = create('A', 90, 50),
    b = create('B', 65, 60);
  const row = compose(a, b, 'row');
  expect(row.items[0].pairLayout).toBe('row');
  expect(row.items[1].pairLayout).toBeUndefined();
  expect(row.items[0].dots).toEqual(a.dots);
  expect(row.items[1].dots).toEqual(b.dots);
  expect(row.preview).toMatchObject({ width: 165, height: 60 });
  expect(row.preview.dots[0].y).toBeCloseTo(6.27);
  expect(row.preview.dots[2].x).toBeCloseTo(101.27);
  expect(collisions(row.preview.dots, 0.508)).toEqual([]);
  const stack = compose(a, b, 'stack');
  expect(stack.preview).toMatchObject({ width: 90, height: 120 });
  expect(stack.preview.dots[2].y).toBeCloseTo(61.27);
  expect(stack.preview.dots[2].x).toBeCloseTo(13.77);
  expect(Object.hasOwn(a, 'pairLayout')).toBe(false);
});
it('provides safe resize suggestions and leaves locked dot patterns unchanged', () => {
  const a = create('A', 90, 50),
    b = create('B', 65, 60);
  const fit = resizeOffer([a, b], [90, 65], 'row', { width: 104, height: 95 });
  expect(fit?.[0]).toBeGreaterThanOrEqual(40);
  expect(fit?.[1]).toBeGreaterThanOrEqual(40);
  expect(fit![0]! + fit![1]! + 10).toBeLessThanOrEqual(104);
  expect(resizeOffer([a, b], [undefined, 65], 'row', { width: 104, height: 95 })).toBeNull();
  expect(resizeOffer([a, b], [90, 65], 'row', { width: 60, height: 20 })).toBeNull();
  expect(resizeOffer([a, b], [90, 65], 'stack', { width: 120, height: 140 })).toBeNull();
});

it('keeps a measured 40 × 1200 mm strip within the physical conversion limit', () => {
  const result = projection(1024, 1024, rectangle, { width: 40, height: 1200 });
  expect((result.heightPx * 40) / result.widthPx).toBe(1200);
  expect(result.heightPx).toBeGreaterThan(980);
});
