import { describe, expect, it } from 'vitest';
import { createProject, parseProject } from '../app/studio3/project';
import { productionPlan, archive } from '../app/studio3/export';
import { unzipSync, strFromU8 } from 'fflate';
import { initialDesign, sources } from '../app/studio3/alphabets/data';
import { planLetters, placeLetters, editLetters } from '../app/studio3/alphabets/build';
import { kitFiles } from '../app/studio3/alphabets/kit';
import { cardSvg } from '../src/lib/rhinestone-engine/studio3/alphabet';
import {
  originalFaces,
  originalSizes,
  originalText,
  originalTracking,
  kitCharacters,
  faceMetrics,
} from '../src/lib/rhinestone-engine/studio3/originals';

const input = [
  'Åsa',
  'Älskling',
  'Örebro',
  'LILLY',
  'Habibi',
  '08',
  '2026',
  'Åsa\nÖrebro',
  'Älskling\nLILLY\nHabibi',
  '08\n2026',
  'Åsa‑08❤️',
];
it('maintains Svala joins through size and spacing changes, and keeps manual values', () => {
  const d = editLetters(initialDesign, { source: 'original:script' });
  const larger = editLetters(d, { ss: 'SS12', factor: 1.4 });
  expect(d.tracking).toBeCloseTo(0.58);
  expect(larger.tracking + 3.8).toBeCloseTo((3.8 + 0.66) * 1.4);
  expect(editLetters({ ...d, tracking: 4 }, { ss: 'SS8' }).tracking).toBe(4);
  expect(editLetters(d, { source: initialDesign.source }).tracking).toBe(2);
});
const blank = {
  ...createProject(),
  garment: { ...createProject().garment, model: 'relaxed', size: 'XXL' },
  layers: [],
};
it('keeps existing sources alongside six new offline families', () => {
  expect(sources.filter((s) => s.id.startsWith('original:'))).toHaveLength(6);
  expect(sources.filter((s) => !s.id.startsWith('original:')).length).toBeGreaterThanOrEqual(73);
});

describe.each(originalFaces)('$label → project → stencil', (face) => {
  it.each(originalSizes)(
    '%s keeps all stones, parts and frame geometry',
    async (ss) => {
      const source = face.id;
      const d = faceMetrics(source, ss).d;
      const base = { ...initialDesign, source, ss, tracking: originalTracking(source, ss) };
      for (const word of input) {
        const design = { ...base, word };
        const [plan, preview, cards] = await Promise.all([
          planLetters(design),
          planLetters({ ...design, layout: 'preview' }),
          planLetters({ ...design, layout: 'cards' }),
        ]);
        if (plan.kind !== 'cards' || preview.kind !== 'cards' || cards.kind !== 'cards')
          throw Error('Missing letters');
        expect(plan.parts.map((p) => p.character).join('')).toBe(originalText(word).replaceAll('\n', ''));
        expect(cards.parts).toEqual(plan.parts);
        expect(preview.cards.map((c) => c.points)).toEqual(cards.cards.map((c) => c.points));
        expect(preview.cards.map((c) => c.baseline)).toEqual(cards.cards.map((c) => c.baseline));
        const svg = cards.sheets.map(cardSvg).join('');
        expect(svg.match(/<rect /g)).toHaveLength(plan.parts.length);
        expect(svg.match(/<circle /g)).toHaveLength(plan.dots.length);
        const placed = await placeLetters(blank, undefined, design, plan);
        const reopened = parseProject(JSON.stringify(placed.project));
        expect(reopened.layers[0].letterDesign).toEqual(design);
        const rebuilt = await planLetters(reopened.layers[0].letterDesign!);
        if (rebuilt.kind !== 'cards') throw Error('Missing letter layer');
        expect(rebuilt.dots).toEqual(plan.dots);
        expect(reopened.layers[0].dots).toHaveLength(plan.dots.length);
        const cut = productionPlan(reopened);
        expect(cut.errors, word).toEqual([]);
        const holes = cut.files
          .filter((f) => f.name.includes('strass/'))
          .flatMap((f) => [...f.data.matchAll(/<circle\b[^>]*? r="([\d.]+)"/g)]);
        expect(holes, word).toHaveLength(plan.dots.length);
        expect(holes.every((h) => Number(h[1]) * 2 === d)).toBe(true);
      }
      const files = kitFiles(source, ss);
      const pack = unzipSync(archive(files));
      const svgs = Object.keys(pack).filter((n) => n.endsWith('.svg'));
      const guide = strFromU8(pack['LAS-MIG.txt']);
      const asMm = (n: string) => Number(n).toLocaleString('sv-SE') + ' mm';
      for (const file of svgs) {
        const svg = strFromU8(pack[file]);
        const [, w, h] = svg.match(/width="([\d.]+)mm" height="([\d.]+)mm"/)!;
        expect(guide).toContain(file + ' · ' + asMm(w) + ' × ' + asMm(h));
        expect(guide).toContain('korthöjd ' + asMm(svg.match(/<rect [^>]*height="([\d.]+)"/)![1]));
      }
      expect(svgs.length).toBeGreaterThan(0);
      expect(svgs.flatMap((n) => strFromU8(pack[n]).match(/<rect /g) ?? [])).toHaveLength(
        kitCharacters.length,
      );
      expect(strFromU8(pack['LAS-MIG.txt'])).toContain(face.label + ' · ' + ss);
      expect(() => kitFiles(source, ss, { ...initialDesign, pad: 0 })).toThrow();
    },
    20000,
  );
});

it('refuses missing characters, undersized joins and malformed font choices', async () => {
  const d = { ...initialDesign, source: 'original:script' };
  await expect(planLetters({ ...d, word: 'Åsaλ' })).rejects.toThrow(/λ/);
  await expect(planLetters({ ...d, word: 'll', tracking: 0 })).rejects.toThrow(/tätt/);
  await expect(planLetters({ ...d, ss: 'SS20' })).rejects.toThrow();
  await expect(planLetters({ ...d, source: 'original:none' })).rejects.toThrow();
});

it.each(['cards', 'preview'] as const)(
  'updates a 100 mm word from %s without changing its geometry',
  async (layout) => {
    const d = editLetters(initialDesign, {
      source: 'original:line',
      word: 'Åsa',
      widthOverride: 100,
      bend: 5,
    });
    d.pairs = [7, 0];
    const placed = await placeLetters(blank, undefined, d, await planLetters(d));
    const other = { ...d, layout };
    const updated = await placeLetters(placed.project, placed.id, other, await planLetters(other));
    const layer = parseProject(JSON.stringify(updated.project)).layers[0];
    expect(layer.width).toBeCloseTo(100, 5);
    expect(layer.dots).toEqual(placed.project.layers[0].dots);
    expect(layer.letterDesign).toEqual(other);
  },
);

it('exports separate safe cards for a word too tight to place', async () => {
  const d = { ...initialDesign, source: 'original:line', word: 'll', layout: 'cards' as const, tracking: 0 };
  const cards = await planLetters(d);
  if (cards.kind !== 'cards') throw Error('missing cards');
  expect(cardSvg(cards.sheets[0]).match(/<rect /g)).toHaveLength(2);
  await expect(placeLetters(blank, undefined, d, cards)).rejects.toThrow(/tätt/);
});
