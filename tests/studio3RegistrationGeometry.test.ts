import { expect, it } from 'vitest';
import {
  commonFrame,
  vinylRings,
  vinylOrder,
  placeByGap,
  registrationMarks,
  projectToSheet,
} from '../src/lib/rhinestone-engine/studio3/registration';

const square = (d: number) => [
  { x: -d, y: -d },
  { x: d, y: -d },
  { x: d, y: d },
  { x: -d, y: d },
];
it('preserves a non-zero counter and unions same-winding contours before even-odd output', () => {
  expect(vinylRings([square(10), square(3).reverse()])).toHaveLength(2);
  expect(vinylRings([square(10), square(3)])).toHaveLength(1);
  expect(() =>
    vinylRings([
      [
        { x: 1, y: 2 },
        { x: 4, y: 7 },
      ],
    ]),
  ).toThrow();
  expect(() => vinylRings([square(Infinity)])).toThrow();
});
it('uses the garment reference for all files and reverses only the vinyl', () => {
  const sheet = { x: -100, y: 50, w: 60, h: 40 };
  const second = { x: -40, y: 75, w: 40, h: 90 };
  const frame = commonFrame([sheet, second]);
  const marks = registrationMarks(frame);
  expect(marks).toHaveLength(3);
  expect(marks[0].x).toBeLessThan(-130);
  expect(marks[1].x).toBeGreaterThan(-20);
  expect(marks[2].y).toBeGreaterThan(120);
  for (const mark of marks) {
    const upright = projectToSheet(mark, sheet, false),
      flipped = projectToSheet(mark, sheet, true);
    expect(flipped.x + upright.x).toBeCloseTo(sheet.w);
    expect(flipped.y).toBeCloseTo(upright.y);
    expect(upright.x - sheet.w / 2 + sheet.x).toBeCloseTo(mark.x);
  }
  expect(() => commonFrame([])).toThrow();
  expect(() => commonFrame([{ ...sheet, w: -1 }])).toThrow();
});
it('uses outer edges to position a group on any side without scaling', () => {
  const fixed = { x: 10, y: 20, w: 80, h: 70 },
    moving = { x: -60, y: -30, w: 10, h: 30 };
  expect(placeByGap(fixed, moving, 8, 'above')).toEqual({ x: 70, y: -8 });
  expect(placeByGap(fixed, moving, 8, 'below')).toEqual({ x: 70, y: 108 });
  expect(placeByGap(fixed, moving, 8, 'left')).toEqual({ x: 17, y: 50 });
  expect(placeByGap(fixed, moving, 8, 'right')).toEqual({ x: 123, y: 50 });
  expect(() => placeByGap(fixed, moving, NaN, 'left')).toThrow();
});
it('orders interleaved colours by actual overlap and blocks impossible instructions', () => {
  const a = { color: '#FFFFFF', rings: [square(5)] };
  const b = { color: '#112233', rings: [square(20)] };
  const last = { ...a, rings: [square(5).map((q) => ({ ...q, x: q.x + 12 }))] };
  expect(vinylOrder([{ ...a, rings: [square(5).map((q) => ({ ...q, x: q.x - 50 }))] }, b, last])).toEqual([
    '#112233',
    '#ffffff',
  ]);
  expect(vinylOrder([a, { ...b, rings: [...b.rings, square(6)] }, last])).toEqual(['#112233', '#ffffff']);
  expect(() => vinylOrder([a, b, last])).toThrow(/färgordning/);
});
