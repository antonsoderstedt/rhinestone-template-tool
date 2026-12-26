import { expect, it } from 'vitest';
import {
  bendLetters,
  buildLetterCards,
  splitDotAlphabet,
  cardSvg,
  type LetterGlyph,
} from '../src/lib/rhinestone-engine/studio3/alphabet';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';
const size = { ss: 'SS6', d: 2.54 };
const options = { ...size, width: 180, height: 72, upper: -12, lower: 9, opening: 15 };
const upper = [
  [
    { x: 0, y: 0 },
    { x: 35, y: 0 },
    { x: 35, y: 10 },
    { x: 0, y: 10 },
  ],
];
const lower = [
  [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 7 },
    { x: 28, y: 7 },
    { x: 28, y: 10 },
    { x: 0, y: 10 },
  ],
];

it('warps the outer rails independently and keeps the requested opening during exchange', () => {
  for (const [a, b] of [
    [upper, lower],
    [lower, upper],
  ]) {
    const test = bendLetters(a, b, options);
    for (const result of [test.stroke, test.outline]) {
      expect(result.dots.length).toBeGreaterThan(10);
      expect(
        result.dots.every((p) => Math.abs(p.y - options.height / 2) >= (options.opening + p.d) / 2 - 1e-8),
      ).toBe(true);
      expect(collisions(result.dots, 0.508)).toEqual([]);
    }
    expect(Math.min(...test.outline.dots.map((p) => p.y))).toBeLessThan(-8);
    expect(Math.max(...test.outline.dots.map((p) => p.y))).toBeGreaterThan(77);
  }
  expect(() => bendLetters(upper, lower, { ...options, upper: 44 })).toThrow();
});
it('retains one medial row through a crossing, leaving both outputs collision-free', () => {
  const cross = [
    [
      [4, 0],
      [6, 0],
      [6, 4],
      [10, 4],
      [10, 6],
      [6, 6],
      [6, 10],
      [4, 10],
      [4, 6],
      [0, 6],
      [0, 4],
      [4, 4],
    ].map(([x, y]) => ({ x, y })),
  ];
  const { stroke, outline } = bendLetters(cross, [], {
    ...options,
    width: 80,
    height: 80,
    upper: 0,
    lower: 0,
  });
  expect(stroke.dots.filter((p) => Math.hypot(p.x - 40, p.y - 40) < 2)).toHaveLength(1);
  expect(stroke.dots.length).toBeLessThan(outline.dots.length);
  expect(stroke.junctions).toBeGreaterThan(0);
  expect(collisions(stroke.dots, 0.508)).toEqual([]);
  expect(collisions(outline.dots, 0.508)).toEqual([]);
});
const glyphs: LetterGlyph[] = Array.from('LIY', (character, i) => ({
  character,
  points: [{ x: 0, y: -10 }, { x: 0, y: 0 }, ...(i === 1 ? [] : [{ x: 6, y: 0 }])],
}));
it('retains LILLY occurrences, a shared baseline, card frames and cut diameters after packing', () => {
  const result = buildLetterCards('LILLY', glyphs, { ...size, pad: 3, tracking: 2 });
  expect(result.cards.map((c) => c.character).join('')).toBe('LILLY');
  expect(new Set(result.cards.map((c) => c.height)).size).toBe(1);
  expect(new Set(result.cards.map((c) => c.baseline)).size).toBe(1);
  expect(result.dots).toHaveLength(14);
  const svg = cardSvg(result.sheets[0]);
  expect(svg.match(/<rect\b/g)).toHaveLength(5);
  expect(svg.match(/<circle\b/g)).toHaveLength(14);
  expect(svg.match(/r="1.27"/g)).toHaveLength(14);
  expect(svg).toContain('mm"');
  expect(svg).not.toMatch(/<use|<path|opacity/);
  expect(collisions(result.dots, 0.508)).toEqual([]);
});
it('preserves the baseline of custom Swedish and Cyrillic glyphs, rejecting gaps or clipped marks', () => {
  const points = Array.from({ length: 4 }, (_, i) => [
    { x: 4 + i * 20, y: 4 + i },
    { x: 8 + i * 20, y: 12 + i },
  ]).flat();
  const letters = splitDotAlphabet('ÅÄÖЖ', points, [0, 20, 40, 60, 80], 15, size);
  expect(letters[3].points[1].y).toBe(0);
  const built = buildLetterCards('ÖÅЖÄ', letters, { ...size, pad: 3, tracking: 2 });
  expect(built.cards[2].points[1].y).toBe(built.cards[2].baseline);
  expect(() => buildLetterCards('ÅЖQ', letters, { ...size, pad: 3, tracking: 2 })).toThrow(/Q/);
  expect(() => splitDotAlphabet('ÅÅÖЖ', points, [0, 20, 40, 60, 80], 15, size)).toThrow();
  expect(() => splitDotAlphabet('ÅÄÖЖ', points, [0, 24, 40, 60, 80], 15, size)).toThrow();
});
it('rejects unsafe patterns without silently dropping stones, bounds each mat and retains every frame', () => {
  expect(() =>
    buildLetterCards(
      'A',
      [
        {
          character: 'A',
          points: [
            { x: 0, y: 0 },
            { x: 2, y: 0 },
          ],
        },
      ],
      { ...size, pad: 3, tracking: 2 },
    ),
  ).toThrow();
  const result = buildLetterCards(
    'A'.repeat(22),
    [
      {
        character: 'A',
        points: [
          { x: 0, y: 0 },
          { x: 180, y: -140 },
        ],
      },
    ],
    { ...size, pad: 3, tracking: 2 },
  );
  expect(result.sheets.length).toBeGreaterThan(1);
  expect(result.sheets.flatMap((s) => s.cards)).toHaveLength(22);
  for (const sheet of result.sheets) {
    expect(sheet.width).toBeLessThanOrEqual(287);
    expect(sheet.height).toBeLessThanOrEqual(287);
  }
});

it('keeps line spacing independent of frame options and previews adjacent cards separately from cutting', () => {
  const options = {
    ...size,
    pad: 4,
    tracking: 6,
    lineSpacing: 7,
    extraHeight: 8,
    radius: 2.75,
    minWidth: 19,
    cardGap: 4,
  };
  const layout = buildLetterCards('LI\nYL', glyphs, options);
  expect(layout.cards).toHaveLength(4);
  const a = layout.cards[0],
    b = layout.cards[1];
  expect(b.width).toBe(19);
  expect(b.x - a.width).toBeCloseTo(4);
  expect(a.height).toBeCloseTo(10 + size.d + 2 * 4 + 8);
  expect(layout.cards[2].y).toBeCloseTo(layout.cards[0].height + 4);
  const word = buildLetterCards('LI\nYL', glyphs, { ...options, layout: 'word' });
  expect(word.dots[5].y - word.dots[0].y).toBeCloseTo(10 + size.d + 7);
  expect(word.dots[3].x - word.dots[1].x).toBeCloseTo(6 + size.d + 6);
  expect(cardSvg(layout.sheets[0])).toContain('rx="2.75"');
  const preview = buildLetterCards('LI\nYL', glyphs, { ...options, layout: 'preview' }).sheets[0];
  expect(preview.cards[1].x).toBeCloseTo(preview.cards[0].width);
  expect(preview.cards[2].x).toBe(0);
  expect(preview.cards[2].y).toBeCloseTo(preview.cards[0].height);
  expect(() => cardSvg(preview)).toThrow(/Klippark/);
  expect(() => cardSvg(buildLetterCards('LI', glyphs, { ...options, cardGap: 0.1 }).sheets[0])).toThrow(
    /mellan korten/,
  );
  expect(() =>
    cardSvg(buildLetterCards('L', glyphs, { ...options, pad: 0, extraHeight: 0, minWidth: 0 }).sheets[0]),
  ).toThrow(/ramen/);
  expect(() =>
    cardSvg(
      buildLetterCards('L', glyphs, { ...options, pad: 1, extraHeight: 0, minWidth: 0, radius: 15 })
        .sheets[0],
    ),
  ).toThrow(/ramen/);
});

it('keeps card word spaces and explicit newlines even when hidden word settings would overlap', () => {
  const a = buildLetterCards('L I\nLY', glyphs, {
    ...size,
    pad: 3,
    tracking: 0,
    lineSpacing: 0,
    layout: 'cards',
  });
  const b = buildLetterCards('L I\nLY', glyphs, {
    ...size,
    pad: 3,
    tracking: 35,
    lineSpacing: 60,
    layout: 'cards',
  });
  expect(a.sheets.map(cardSvg)).toEqual(b.sheets.map(cardSvg));
  expect(a.cards[1].x).toBeGreaterThan(a.cards[0].width + 3);
  expect(a.cards[2].y).toBeCloseTo(a.cards[0].height + 3);
  expect(a.cards[2].x).toBe(0);
  expect(cardSvg(a.sheets[0]).match(/<rect\b/g)).toHaveLength(4);
});

it('preserves a colour channel and the source advance in both layouts', () => {
  const glyph = {
    character: 'A',
    advance: 30,
    points: [
      { x: 4, y: -10, channel: 1 },
      { x: 11, y: 3, channel: 2 },
    ],
  };
  const { cards, dots } = buildLetterCards('AA', [glyph], { ...size, pad: 4, tracking: 2, layout: 'cards' });
  expect(cards[0].width).toBe(38);
  expect(cards[0].points[1].y - cards[0].baseline).toBeCloseTo(3);
  expect(cards[1].points[0].x).toBeCloseTo(8);
  expect(dots.map((p) => p.channel)).toEqual([1, 2, 1, 2]);
});
