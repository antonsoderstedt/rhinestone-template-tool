import { expect, it } from 'vitest';
import { createProject, parseProject, fitsProjectText } from '../app/studio3/project';
import { readKit, kitFiles } from '../app/studio3/alphabets/kit';
import { matchFace } from '../app/studio3/alphabets/categories';
import { initialDesign, sources } from '../app/studio3/alphabets/data';
import {
  daggSeries,
  originalFaces,
  originalSizes,
  originalKit,
} from '../src/lib/rhinestone-engine/studio3/originals';
import { editLetters, planLetters } from '../app/studio3/alphabets/build';
import { dotBounds } from '../app/studio3/scene';

it('applies the same byte limit at rename, download and open, including exactly 25 MB', () => {
  const p = { ...createProject(), name: 'Å'.repeat(36) };
  const raw = JSON.stringify(p);
  const full = raw + ' '.repeat(25000000 - new TextEncoder().encode(raw).length);
  expect(fitsProjectText(full)).toBe(true);
  expect(parseProject(full).name).toBe(p.name);
  expect(fitsProjectText(full + ' ')).toBe(false);
  expect(() => parseProject(full + ' '.repeat(31))).toThrow(/stor/);
});
it('filters by actual size, origin and style independently', () => {
  expect(sources.filter((f) => matchFace(f, 'small line', '', 'SS10'))).toHaveLength(3);
  expect(sources.filter((f) => matchFace(f, '', 'Enkelrad')).some((f) => /outline/i.test(f.label))).toBe(
    false,
  );
  expect(sources.filter((f) => matchFace(f, 'SS1'))).toHaveLength(0);
  for (const [label, category] of [
    ['Spira', 'Gotisk'],
    ['Gala', 'Art déco'],
    ['Signatur', 'Handstil'],
    ['Läktare', 'Siffror'],
    ['Initial', 'Monogram'],
    ['Rök', 'Retro'],
  ]) {
    const face = sources.find((f) => f.label === label)!;
    expect(matchFace(face, '', category, 'SS10')).toBe(true);
    expect(matchFace(face, '', category, 'SS20')).toBe(false);
  }
});
it('round trips all card frames, hole positions and baselines, without private draft data', () => {
  let oldCards = 0,
    oldHoles = 0,
    added = 0;
  for (const [index, face] of originalFaces.entries())
    for (const ss of originalSizes) {
      const editions =
        face.id === 'original:line' ? [undefined, ...daggSeries.map((s) => s.id)] : [undefined];
      for (const series of editions) {
        const frame = { ...initialDesign, word: 'PRIVAT TESTNAMN' };
        const pack = kitFiles(face.id, ss, frame, 1, series);
        const raw = pack.find((f) => f.name === 'alfabet.studio3.json')!.data;
        expect(raw).not.toContain(frame.word);
        const read = readKit(raw);
        expect(JSON.stringify(read.sheets)).toEqual(
          JSON.stringify(originalKit(face.id, ss, frame, 1, series)),
        );
        const cards = read.sheets.flatMap((s) => s.cards);
        if (index < 6) {
          oldCards += cards.length;
          oldHoles += cards.reduce((sum, c) => sum + c.points.length, 0);
        } else added += cards.length;
      }
    }
  expect([oldCards, oldHoles, added]).toEqual([2492, 90557, 1920]);
}, 30000);
it('rejects changed card proofs and handles custom settings', () => {
  const data = JSON.parse(
    kitFiles('original:script', 'SS10', { ...initialDesign, pad: 4 }, 1.12).find((f) =>
      f.name.endsWith('.json'),
    )!.data,
  );
  expect(readKit(JSON.stringify(data)).settings.pad).toBe(4);
  data.proof[0][2][0][6] += 1;
  expect(() => readKit(JSON.stringify(data))).toThrow(/avviker/);
});
it('measures reusable LILLY and Älskling cards separately from the word on the garment', async () => {
  for (const word of ['LILLY', 'Älskling']) {
    const d = editLetters(initialDesign, { source: 'original:signature', word });
    const a = await planLetters(d),
      b = await planLetters({ ...d, layout: 'cards' });
    if (a.kind !== 'cards' || b.kind !== 'cards') throw Error();
    expect(b.cards).toHaveLength(word.length);
    expect(b.dots).toEqual(a.dots);
    expect(b.sheets[0].width).toBeGreaterThan(dotBounds(a.dots).w);
  }
});
