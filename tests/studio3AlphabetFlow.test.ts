import { expect, it } from 'vitest';
import { createProject, parseProject } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
import { planLetters, placeLetters } from '../app/studio3/alphabets/build';
import { initialDesign, validateLetterDesign, type LetterDesign } from '../app/studio3/alphabets/data';
import { cardSvg, splitDotAlphabet } from '../src/lib/rhinestone-engine/studio3/alphabet';

const loader = {
  async loadGlyphSvg(id: string, c: string) {
    if (id !== 'line-font' || !'LIY'.includes(c)) return null;
    const centres = [
      [180, 180],
      [180, 500],
      [180, 820],
    ];
    if (c !== 'I') centres.push([500, 820], [820, 820]);
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="0 0 1000 1000">' +
      centres.map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="120"/>').join('') +
      '</svg>'
    );
  },
};

it('runs a registered alphabet through both checks and preserves every LILLY card', async () => {
  const d: LetterDesign = {
    ...initialDesign,
    mode: 'registered',
    source: 'svg:line-font',
    ss: 'SS10',
    layout: 'cards',
  };
  const plan = await planLetters(d, loader);
  if (plan.kind !== 'cards') throw Error('cards');
  expect(plan.cards.map((c) => c.character).join('')).toBe('LILLY');
  expect(plan.dots.length).toBe(23);
  expect(plan.sheets.flatMap((s) => cardSvg(s).match(/<rect\b/g))).toHaveLength(5);
  await expect(planLetters({ ...d, word: 'LILLYQ' }, loader)).rejects.toThrow(/Q|alfabet/);
});
it('round trips a custom baseline-relative alphabet and rejects missing or malformed glyphs', async () => {
  const glyphs = splitDotAlphabet(
    'ÅÄÖЖ',
    [5, 15, 25, 35].flatMap((x) => [
      { x, y: 5 },
      { x, y: 10 },
    ]),
    [0, 10, 20, 30, 40],
    10,
    { ss: 'SS6', d: 2.54 },
  );
  const d: LetterDesign = { ...initialDesign, mode: 'own', word: 'ÅÄÖЖ', glyphs };
  const placed = await placeLetters({ ...createProject(), layers: [] }, undefined, d, await planLetters(d));
  const reopened = parseProject(JSON.stringify(placed.project));
  expect(reopened.layers[0].letterDesign).toEqual(d);
  const change = { ...d, word: 'ЖÅÅ' };
  const updated = await placeLetters(reopened, placed.id, change, await planLetters(change));
  expect(updated.project.layers).toHaveLength(1);
  expect(updated.project.layers[0].dots).toHaveLength(6);
  expect(productionPlan(updated.project).errors).toEqual([]);
  await expect(planLetters({ ...d, word: 'Ё' })).rejects.toThrow(/Ё/);
  for (const invalid of [
    { ...d, source: 'svg:broken' },
    { ...d, unexpected: 1 },
    { ...d, glyphs: [...glyphs, glyphs[0]] },
    { ...d, glyphs: [{ character: 'Å', points: [{ x: 0, y: NaN }] }] },
  ])
    expect(() => validateLetterDesign(invalid)).toThrow();
});
it('compares real script outlines then reopens a two-rail layer for editing', async () => {
  const d: LetterDesign = {
    ...initialDesign,
    mode: 'warp',
    word: 'Lilly',
    paired: true,
    second: 'Love',
    height: 74,
  };
  const plan = await planLetters(d);
  if (plan.kind !== 'warp') throw Error('warp');
  expect(plan.preview.stroke.dots.length).toBeGreaterThan(20);
  expect(plan.preview.outline.dots.length).toBeGreaterThan(plan.preview.stroke.dots.length);
  const placed = await placeLetters({ ...createProject(), layers: [] }, undefined, d, plan);
  expect(parseProject(JSON.stringify(placed.project)).layers[0].letterDesign).toEqual(d);
  const edit = { ...d, word: d.second, second: d.word, variant: 'outline' as const };
  const next = await placeLetters(placed.project, placed.id, edit, await planLetters(edit));
  expect(next.id).toBe(placed.id);
  expect(next.project.layers[0].dots).not.toEqual(placed.project.layers[0].dots);
  expect(productionPlan(next.project).errors).toEqual([]);
});

it('uses legacy whole-word settings for multiline text and retains them through reopening', async () => {
  const d: LetterDesign = {
    ...initialDesign,
    mode: 'registered',
    source: 'svg:line-font',
    word: 'LI\nLY',
    factor: 1.4,
    lineSpacing: 12,
  };
  const first = await planLetters(d, loader);
  if (first.kind !== 'cards') throw Error('word');
  expect(first.sheets).toHaveLength(0);
  expect(first.dots).toHaveLength(18);
  const next = await planLetters({ ...d, tracking: 14, lineSpacing: 20 }, loader);
  if (next.kind !== 'cards') throw Error('word');
  expect(next.dots.at(-1)!.y).toBeGreaterThan(first.dots.at(-1)!.y);
  expect(next.dots.at(-1)!.x).toBeGreaterThan(first.dots.at(-1)!.x);
  expect(next.dots.map((p) => p.d)).toEqual(first.dots.map((p) => p.d));
  const placed = await placeLetters({ ...createProject(), layers: [] }, undefined, d, first);
  expect(parseProject(JSON.stringify(placed.project)).layers[0].letterDesign).toEqual(d);
});

it('accepts a single row of dots or solid letters, allows corrections and exports only the chosen shapes', async () => {
  const { loadAlphabet, makeGlyphs, partitions, pictureDots } = await import(
    '../app/studio3/alphabets/source'
  );
  const w = 160,
    h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 6; y < h - 6; y++)
    for (let x = 0; x < w; x++) if (x % 40 >= 10 && x % 40 <= 27) rgba.set([0, 0, 0, 255], 4 * (y * w + x));
  const picture = { name: 'row.png', preview: '', reference: '', image: { widthPx: w, heightPx: h, rgba } };
  const points = pictureDots(picture, 160, 'SS6', false, 127, false);
  const boundaries = partitions('ÅÄÖЖ', 160, points, 'SS6');
  const glyphs = makeGlyphs('ÅÄÖЖ', points, boundaries, 32, 'SS6', []);
  expect(glyphs).toHaveLength(4);
  expect(glyphs.every((g) => g.points.length >= 10)).toBe(true);
  const edited = makeGlyphs('Ж', [{ x: 4, y: 10 }], [0, 10], 5, 'SS6', glyphs);
  expect(edited[3].points).toEqual([{ x: 0, y: 5 }]);
  const spec = { type: 'studio3-alphabet-1', ss: 'SS6', tracking: 2, glyphs: edited };
  expect(loadAlphabet(JSON.stringify(spec)).glyphs).toEqual(edited);
  expect(() => loadAlphabet(JSON.stringify({ ...spec, ss: 'SS99' }))).toThrow();
  expect(() =>
    loadAlphabet(JSON.stringify({ ...spec, glyphs: [{ ...edited[0], preview: 'data:image' }] })),
  ).toThrow();
  expect(() => pictureDots(picture, 160, 'SS6', true, 127, false)).toThrow();
});

it('composes missing Nordic marks from the actual A and O before spacing or cutting', async () => {
  const source = {
    async loadGlyphSvg(id: string, c: string) {
      return 'AO'.includes(c) ? loader.loadGlyphSvg(id, 'L') : null;
    },
  };
  const d: LetterDesign = { ...initialDesign, source: 'svg:line-font', word: 'ÅÄÖAO', tracking: 8 };
  const word = await planLetters(d, source);
  const cards = await planLetters({ ...d, layout: 'cards' }, source);
  if (word.kind !== 'cards' || cards.kind !== 'cards') throw Error('layout');
  expect(word.parts.map((p) => p.count)).toEqual([11, 7, 7, 5, 5]);
  expect(cards.cards.map((c) => c.character).join('')).toBe('ÅÄÖAO');
  expect(cards.cards.map((c) => c.points.length)).toEqual([11, 7, 7, 5, 5]);
  expect(cards.sheets.flatMap((s) => cardSvg(s).match(/<rect\b/g))).toHaveLength(5);
});

it('uses occurrence-specific kerning without shifting later lines, preserves width and rejects collisions', async () => {
  const d: LetterDesign = { ...initialDesign, source: 'svg:line-font', word: 'LL\nIL', tracking: 8 };
  const word = await planLetters(d, loader);
  const edit = await planLetters({ ...d, pairs: [4, 0, 0] }, loader);
  if (word.kind !== 'cards' || edit.kind !== 'cards') throw Error('layout');
  expect(edit.dots[0]).toEqual(word.dots[0]);
  expect(edit.dots[5].x - word.dots[5].x).toBeCloseTo(4);
  expect(edit.dots[10]).toEqual(word.dots[10]);
  const placed = await placeLetters({ ...createProject(), layers: [] }, undefined, d, word);
  const target = placed.project.layers[0].width * 1.25;
  const next = { ...d, widthOverride: target, word: 'LY' };
  const update = await placeLetters(placed.project, placed.id, next, await planLetters(next, loader));
  expect(update.project.layers[0].width).toBeCloseTo(target);
  await expect(planLetters({ ...d, widthOverride: 3 }, loader)).rejects.toThrow(/täta/);
});

it('retains the true writing baseline even with a tail below the line', async () => {
  const desc = {
    async loadGlyphSvg(id: string, c: string) {
      const raw = await loader.loadGlyphSvg(id, 'L');
      if (c === 'g') return raw?.replace('</svg>', '<circle cx="500" cy="1140" r="120"/></svg>') ?? null;
      return raw;
    },
  };
  const d: LetterDesign = { ...initialDesign, source: 'svg:line-font', word: 'ag', layout: 'cards' };
  const plan = await planLetters(d, desc);
  if (plan.kind !== 'cards') throw Error('cards');
  const [a, g] = plan.cards;
  expect(a.baseline).toBeCloseTo(g.baseline);
  expect(Math.max(...a.points.map((p) => p.y))).toBeLessThan(a.baseline);
  expect(Math.max(...g.points.map((p) => p.y))).toBeGreaterThan(g.baseline);
});

it('serializes a bounded seam, and a normal word update clears that placement recipe', async () => {
  const seam = {
    guide: [
      { x: 0, y: 0 },
      { x: 80, y: 60 },
    ],
    offset: 0,
    start: 0,
    tilt: 50,
    reverse: false,
    anchor: 'middle' as const,
  };
  const d: LetterDesign = { ...initialDesign, source: 'svg:line-font', seam };
  validateLetterDesign(d);
  expect(() => validateLetterDesign({ ...d, seam: { ...seam, start: 1201 } })).toThrow();
  const result = await placeLetters(
    { ...createProject(), layers: [] },
    undefined,
    d,
    await planLetters(d, loader),
  );
  expect(result.project.layers[0].letterDesign?.seam).toBeUndefined();
});

it('preserves a script baseline across whole words and cards, and keeps fixed gaps in mm at 2×', async () => {
  const source = {
    async loadGlyphSvg(id: string, c: string) {
      const raw = await loader.loadGlyphSvg(id, 'L');
      if (c === 'g') return raw?.replace('</svg>', '<circle cx="500" cy="1140" r="120"/></svg>') ?? null;
      return raw;
    },
  };
  const d: LetterDesign = {
    ...initialDesign,
    source: 'svg:line-font',
    word: 'Aag\nA',
    factor: 2,
    tracking: 4,
    lineSpacing: 7,
  };
  const word = await planLetters(d, source),
    cards = await planLetters({ ...d, layout: 'cards' }, source);
  const edited = await planLetters({ ...d, tracking: 6, lineSpacing: 12 }, source);
  if (word.kind !== 'cards' || cards.kind !== 'cards' || edited.kind !== 'cards') throw Error('layout');
  let index = 0;
  for (const card of cards.cards.slice(0, 3)) {
    for (const p of card.points) expect(word.dots[index++].y).toBeCloseTo(p.y - card.baseline);
  }
  expect(edited.dots[5].x - word.dots[5].x).toBeCloseTo(2);
  expect(edited.dots[10].x - word.dots[10].x).toBeCloseTo(4);
  expect(edited.dots.at(-1)!.x - word.dots.at(-1)!.x).toBeCloseTo(0);
  expect(edited.dots.at(-1)!.y - word.dots.at(-1)!.y).toBeCloseTo(5);
});

it('offers a safe minimum width and never truncates the word for a small stone budget', async () => {
  const { minimumWordWidth } = await import('../app/studio3/alphabets/build');
  const d: LetterDesign = { ...initialDesign, source: 'svg:line-font', factor: 2, budget: 3 };
  const plan = await planLetters(d, loader);
  if (plan.kind !== 'cards') throw Error('word');
  expect(plan.dots).toHaveLength(23);
  const base = { ...createProject(), layers: [] };
  await expect(placeLetters(base, undefined, d, plan)).rejects.toThrow(/budget/);
  const widthOverride = minimumWordWidth(plan.dots);
  const next = { ...d, widthOverride, budget: 23 };
  const placed = await placeLetters(base, undefined, next, await planLetters(next, loader));
  expect(placed.project.layers[0].width).toBeCloseTo(widthOverride);
  expect(placed.project.layers[0].dots).toHaveLength(23);
});
