import { expect, it } from 'vitest';
import { fitBend } from '../app/studio3/alphabets/bendFit';
import { initialDesign, type LetterDesign } from '../app/studio3/alphabets/data';
import { planLetters, wordDots } from '../app/studio3/alphabets/build';
import { dotBounds } from '../app/studio3/scene';

const base: LetterDesign = {
  ...initialDesign,
  mode: 'own',
  ss: 'SS10',
  word: 'AA',
  glyphs: [
    {
      character: 'A',
      points: [
        { x: 0, y: 0 },
        { x: 2.9, y: 2.8 },
        { x: 10, y: 0 },
      ],
    },
  ],
  bend: 30,
};

it('proposes the first safe setting in steps of 0.05 without moving or deleting holes in the source', async () => {
  const copy = structuredClone(base);
  await expect(planLetters(base)).rejects.toThrow(/tätt/);
  const { design, plan, widened } = await fitBend(base);
  expect(design).toMatchObject({ bend: 30, factor: 1.25, ss: 'SS10', widthOverride: 0 });
  expect(widened).toBe(true);
  const points = wordDots(plan, design);
  expect(points).toHaveLength(6);
  expect(points.every((p) => p.d === 3.43)).toBe(true);
  expect(await planLetters(design)).toEqual(plan);
  expect(base).toEqual(copy);
});

it('keeps an existing safe width and reports the minimum for a narrower request', async () => {
  const wide = await fitBend({ ...base, widthOverride: 48 });
  expect(dotBounds(wordDots(wide.plan, wide.design)).w).toBeCloseTo(48, 4);
  expect(wide.design.widthOverride).toBe(48);
  const small = await fitBend({ ...base, widthOverride: 9 });
  expect(small.design.widthOverride).toEqual(small.minimum);
  expect(small.minimum).toBeGreaterThan(9);
  expect(small.widened).toBe(true);
  expect(await planLetters(small.design)).toEqual(small.plan);
});

it('does not hide missing glyphs, accidental overlaps, or touching holes in a straight word', async () => {
  const straight = { ...base, bend: 0 };
  expect((await fitBend(straight)).design).toEqual(straight);
  await expect(fitBend({ ...base, word: 'B' })).rejects.toThrow(/saknar/);
  const overlap = [
    {
      character: 'A',
      points: [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ],
    },
  ];
  await expect(fitBend({ ...base, glyphs: overlap })).rejects.toThrow(/tätt/);
  await expect(fitBend({ ...straight, glyphs: overlap })).rejects.toThrow(/tätt/);
});
