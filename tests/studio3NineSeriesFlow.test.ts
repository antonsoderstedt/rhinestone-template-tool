import { it, expect } from 'vitest';
import { createProject, parseProject } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
import { initialDesign } from '../app/studio3/alphabets/data';
import { planLetters, placeLetters, editLetters } from '../app/studio3/alphabets/build';
import { kitFiles } from '../app/studio3/alphabets/kit';
import { daggSeries, originalSizes, originalText } from '../src/lib/rhinestone-engine/studio3/originals';

it.each(originalSizes)(
  'preserves Dagg multilingual cards and lettering after reopening at %s',
  async (ss) => {
    const p = createProject();
    p.layers = [];
    const source = 'original:line';
    for (const s of daggSeries) {
      const bundle = kitFiles(source, ss, undefined, 1, s.id);
      const guide = bundle.find((f) => f.name === 'LAS-MIG.txt')!.data;
      const sheets = bundle.filter((f) => f.name.endsWith('.svg'));
      expect(guide).toContain(s.label);
      expect(sheets.every((f) => guide.includes(f.name))).toBe(true);
      expect(sheets.flatMap((f) => f.data.match(/<rect /gu) ?? [])).toHaveLength(s.groups.join('').length);
      const list = guide.split('Kort i läsordning från övre vänstra hörnet\n')[1];
      expect(
        list
          .trim()
          .split('\n')
          .map((row) => row.split(' · ').at(-1)!.replaceAll(' ', ''))
          .join(''),
      ).toBe(s.groups.join(''));
    }
    for (const word of [
      'Σοφία',
      'Марія',
      'Ήλιος\nКиїв',
      'Åsa ♥ Ω',
      'Їжак',
      'Маїна',
      'Ελένη'.normalize('NFD'),
    ]) {
      const design = editLetters(initialDesign, { word, source, ss });
      const plan = await planLetters(design);
      const cards = await planLetters({ ...design, layout: 'cards' });
      if (plan.kind !== 'cards' || cards.kind !== 'cards') throw Error('missing cards');
      expect(cards.dots).toEqual(plan.dots);
      expect(cards.cards.map((c) => c.character).join('')).toBe(originalText(word).replace(/\s/g, ''));
      const added = await placeLetters(p, undefined, design, plan);
      const reopened = parseProject(JSON.stringify(added.project));
      const stored = reopened.layers[0].letterDesign!;
      expect(stored).toEqual(design);
      expect(await planLetters(stored)).toEqual(plan);
      expect(productionPlan(reopened).errors).toEqual([]);
    }
  },
);
