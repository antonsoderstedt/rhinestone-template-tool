import { expect, it } from 'vitest';
import { createProject, parseProject } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
import { editLetters, planLetters, placeLetters, wordDots } from '../app/studio3/alphabets/build';
import { initialDesign, validateLetterDesign, type LetterDesign } from '../app/studio3/alphabets/data';
import { loadAlphabet } from '../app/studio3/alphabets/source';

const alphabet = {
  type: 'studio3-alphabet-1',
  ss: 'SS10',
  tracking: 1.3,
  glyphs: [...'Åby'].map((character) => ({ character, points: [{ x: 2, y: -3 }] })),
};
const kerning = { ss: 'SS10', tracking: 1.3, pairs: { Åb: -0.4, bb: -0.6, by: -0.2 }, triples: { Åby: 0.7 } };
const plain: LetterDesign = {
  ...initialDesign,
  mode: 'own',
  word: 'Åby',
  ...loadAlphabet(JSON.stringify(alphabet)),
};
const d: LetterDesign = { ...plain, ...loadAlphabet(JSON.stringify({ ...alphabet, kerning })) };
it('keeps an imported accent channel in editable text, in cards and in the cut layers', async () => {
  const file = (channel: unknown) =>
    JSON.stringify({
      ...alphabet,
      glyphs: [
        {
          character: 'A',
          points: [
            { x: 2, y: -3 },
            { x: 2, y: -8, channel },
          ],
        },
      ],
    });
  for (const invalid of [-1, 4, null, false, 1.5, '1']) expect(() => loadAlphabet(file(invalid))).toThrow();
  const spec = { ...plain, ...loadAlphabet(file(1)), word: 'AA', color: '#ff0077' };
  const plan = await planLetters(spec);
  expect(wordDots(plan, spec).map((p) => p.channel)).toEqual([undefined, 1, undefined, 1]);
  const cards = await planLetters({ ...spec, layout: 'cards' });
  if (cards.kind !== 'cards') throw Error('cards');
  expect(cards.cards[0].points[1].channel).toBe(1);
  const placed = await placeLetters({ ...createProject(), layers: [] }, undefined, spec, plan);
  const reopened = parseProject(JSON.stringify(placed.project));
  expect(reopened.layers[0].letterDesign?.glyphs).toEqual(spec.glyphs);
  const prod = productionPlan(reopened);
  expect(prod.errors).toEqual([]);
  expect(prod.stock.map((r) => r.count)).toEqual([2, 2]);
  expect(new Set(prod.stock.map((r) => r.color))).toEqual(new Set(['#ff0077', '#b69bff']));
});

async function steps(design: LetterDesign) {
  const dots = wordDots(await planLetters(design), design);
  return dots.slice(1).map((dot, i) => +(dot.x - dots[i].x).toFixed(4));
}

it('uses the alphabet across edits and resets only the old word’s manual adjustments', async () => {
  expect(await steps(plain)).toEqual([4.73, 4.73]);
  expect(await steps(d)).toEqual([4.33, 5.23]);
  const manual = editLetters(d, { pairs: [0.25, -0.2] });
  expect(await steps(manual)).toEqual([4.58, 5.03]);
  const changed = editLetters(manual, { word: 'A\u030Abbb' });
  expect(changed.pairs).toEqual([]);
  expect(await steps(changed)).toEqual([4.33, 4.13, 4.13]);
  expect(await steps(editLetters(d, { word: 'Å by' }))).toEqual([16.32, 4.53]);
  expect(await steps(editLetters(d, { word: 'Åb\nby' }))).toEqual([4.33, -4.33, 4.53]);
  expect(await steps(editLetters(d, { tracking: 2.3 }))).toEqual([5.33, 6.23]);
  expect(await steps(editLetters(d, { factor: 2 }))).toEqual([8.66, 10.46]);
  expect(await steps(editLetters(manual, loadAlphabet(JSON.stringify(alphabet))))).toEqual([4.73, 4.73]);
});

it('keeps the kerning in an editable layer and its re-export, leaving individual cards untouched', async () => {
  const plan = await planLetters(d);
  const placed = await placeLetters({ ...createProject(), layers: [] }, undefined, d, plan);
  const reopened = parseProject(JSON.stringify(placed.project));
  const stored = reopened.layers[0].letterDesign!;
  expect(stored.kerning).toEqual(kerning);
  const next = editLetters(stored, { word: 'bby' });
  expect(await steps(next)).toEqual([4.13, 4.53]);
  const updated = await placeLetters(reopened, placed.id, next, await planLetters(next));
  expect(productionPlan(updated.project).errors).toEqual([]);
  const cards = await planLetters({ ...d, layout: 'cards' });
  const old = await planLetters({ ...plain, layout: 'cards' });
  if (cards.kind !== 'cards' || old.kind !== 'cards') throw Error('cards');
  expect(cards.sheets).toEqual(old.sheets);
  expect(cards.dots).toEqual(wordDots(plan, d));
});

it('rejects unknown characters and unsafe settings while still checking the final physical positions', async () => {
  for (const invalid of [
    null,
    {},
    { ...kerning, ss: 'SS0' },
    { ...kerning, tracking: -1 },
    { ...kerning, pairs: [] },
    { ...kerning, pairs: { Åx: 2 } },
    { ...kerning, pairs: { bb: '2' } },
    { ...kerning, pairs: { Åby: 1 } },
    { ...kerning, triples: { bbb: -1 } },
    { ...kerning, pairs: { yy: 51 } },
  ]) {
    expect(() => loadAlphabet(JSON.stringify({ ...alphabet, kerning: invalid }))).toThrow();
    expect(() => validateLetterDesign({ ...d, kerning: invalid })).toThrow();
  }
  expect(() => validateLetterDesign({ ...initialDesign, kerning })).toThrow();
  await expect(planLetters({ ...d, pairs: [-1] })).rejects.toThrow();
  await expect(planLetters({ ...d, kerning: { ...kerning, pairs: { Åb: -3 } } })).rejects.toThrow();
});

const joined: LetterDesign = {
  ...plain,
  word: 'Åbb',
  kerning: {
    ss: 'SS10',
    tracking: 1.3,
    pairs: { Åb: 4.07, bb: -0.4 },
    joins: { Åb: [{ x: 6.4, y: -3 }] },
  },
};

it('inserts a joining stroke only when both neighbours are present and gives it to the left part', async () => {
  const plan = await planLetters(joined);
  if (plan.kind !== 'cards') throw Error('cards');
  expect(plan.parts.map((p) => p.count)).toEqual([2, 1, 1]);
  expect(await steps(joined)).toEqual([4.4, 4.4, 4.33]);
  expect(await steps(editLetters(joined, { word: 'bA\u030Ab' }))).toEqual([4.73, 4.4, 4.4]);
  expect(await steps(editLetters(joined, { word: 'Å b' }))).toEqual([16.32]);
  expect(await steps(editLetters(joined, { word: 'Å\nb' }))).toEqual([0]);
  expect(await steps(editLetters(joined, { word: 'Å' }))).toEqual([]);
  expect(await steps(editLetters(joined, { pairs: [1] }))).toEqual([4.9, 4.9, 4.33]);
  expect(await steps(editLetters(joined, { factor: 2 }))).toEqual([8.8, 8.8, 8.66]);
  const cards = await planLetters({ ...joined, layout: 'cards' });
  if (cards.kind !== 'cards') throw Error('cards');
  expect(cards.cards.map((c) => c.points.length)).toEqual([1, 1, 1]);
  expect(cards.dots).toEqual(plan.dots);
});

it('saves and reflows joins, counts them towards the budget and still checks collisions', async () => {
  const raw = JSON.stringify({ ...alphabet, kerning: joined.kerning });
  const data = loadAlphabet(raw);
  const spec = { ...joined, ...data };
  const p = { ...createProject(), layers: [] };
  const plan = await planLetters(spec);
  const placed = await placeLetters(p, undefined, spec, plan);
  const reopened = parseProject(JSON.stringify(placed.project));
  expect(reopened.layers[0].dots).toHaveLength(4);
  expect(reopened.layers[0].letterDesign).toEqual(spec);
  expect(productionPlan(reopened).stock.reduce((n, lot) => n + lot.count, 0)).toBe(4);
  await expect(placeLetters(p, undefined, { ...spec, budget: 3 }, plan)).rejects.toThrow(/stenbudgeten/);
  await expect(planLetters({ ...spec, pairs: [-2] })).rejects.toThrow(/tätt/);
  for (const joins of [
    null,
    [],
    { Åb: [] },
    { Åb: [null] },
    { Åb: [{ x: '3', y: 0 }] },
    { Åb: [{ x: 3, y: 0, d: 4 }] },
    { Åx: [{ x: 3, y: 0 }] },
    { by: [{ x: 3, y: 0 }] },
    { Åb: Array(17).fill({ x: 3, y: 0 }) },
  ]) {
    expect(() =>
      loadAlphabet(JSON.stringify({ ...alphabet, kerning: { ...spec.kerning, joins } }))
    ).toThrow();
  }
});
