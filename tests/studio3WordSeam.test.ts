import { expect, it } from 'vitest';
import { followWord, splitGlyphs, type Seam } from '../src/lib/rhinestone-engine/studio3/wordSeam';
const parts = [...'LILLY'].map((character) => ({ character, count: 3 }));
const dots = parts.flatMap((_, i) =>
  [
    { x: i * 9, y: -4 },
    { x: i * 9, y: 0 },
    { x: i * 9 + 4, y: 0 },
  ].map((q, j) => ({ ...q, d: 2.54, ss: 'SS6', channel: j })),
);
const base: Seam = {
  guide: [
    { x: -40, y: 0 },
    { x: 0, y: 13 },
    { x: 40, y: 0 },
  ],
  reverse: false,
  start: 0,
  anchor: 'middle',
  tilt: 100,
  offset: 0,
};
it('keeps all five letters including repeated L and all colour channels along a V', () => {
  const result = followWord(dots, parts, base);
  expect(result.dots).toHaveLength(dots.length);
  expect(result.dots.map((p) => p.channel)).toEqual(dots.map((p) => p.channel));
  expect(result.bad).toEqual([]);
  const groups = splitGlyphs(result.dots, parts);
  expect(groups.map((g) => g.character)).toEqual([...'LILLY']);
  expect(groups[2].dots[1].y).toBeGreaterThan(groups[0].dots[1].y);
  for (const {
    dots: [a, b, c],
  } of groups) {
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(4);
    expect(Math.hypot(b.x - c.x, b.y - c.y)).toBeCloseTo(4);
  }
  expect(() => splitGlyphs(dots, parts.slice(1))).toThrow();
});
it('respects start, offset and direction without silently shortening a word', () => {
  const options = {
    ...base,
    guide: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    anchor: 'left' as const,
    start: 3,
    offset: -8,
  };
  const forward = followWord(dots, parts, options);
  const reverse = followWord(dots, parts, { ...options, reverse: true });
  expect(forward.dots[0].x).toBeCloseTo(4.27);
  expect(forward.dots[0].y).toBeCloseTo(-10);
  expect(reverse.dots[0].y).toBeCloseTo(10);
  expect(forward.dots[0].x + reverse.dots[0].x).toBeCloseTo(100);
  expect(() =>
    followWord(dots, parts, {
      ...base,
      guide: [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
      ],
    }),
  ).toThrow(/kort/);
  expect(() =>
    followWord(dots, parts, {
      ...base,
      guide: [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 0, y: 0 },
      ],
    }),
  ).toThrow(/öppen/);
  expect(() => followWord(dots, parts, { ...options, start: -2 })).toThrow();
});
it('reduces tilt before allowing holes to collide and reports unresolved conflicts', () => {
  const loaded = parts.flatMap((_, i) =>
    [-10, -5, 0, 5, 10].map((y) => ({ x: i * 5, y, d: 2.54, ss: 'SS6' })),
  );
  const many = parts.map((p) => ({ ...p, count: 5 }));
  const result = followWord(loaded, many, base);
  expect(result.tilt).toBeLessThan(100);
  expect(result.bad).toEqual([]);
  const blocked = followWord(
    loaded.map((p) => ({ ...p, y: p.y / 4 })),
    many,
    base,
  );
  expect(blocked.bad.length).toBeGreaterThan(0);
  expect(blocked.dots.length).toBe(loaded.length);
});
