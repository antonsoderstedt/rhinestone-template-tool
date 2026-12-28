import { describe, expect, it } from 'vitest';
import {
  adjustWord,
  buildLetterCards,
  type LetterGlyph,
} from '../src/lib/rhinestone-engine/studio3/alphabet';
import {
  faceMetrics,
  originalFaces,
  originalGlyphs,
  originalTracking,
  originalSizes,
} from '../src/lib/rhinestone-engine/studio3/originals';

const families = ['signature', 'blackletter', 'varsity', 'deco', 'retro', 'monogram'];
const names = [
  'Zoë',
  'José',
  'Renée',
  'Søren',
  'İpek',
  'Łódź',
  'Åsa',
  'Stella',
  'Lilly',
  'Maja',
  'Alva',
  'Nova',
  'Bo',
  'Mia',
  'Anna',
  'Elsa',
  'Emma',
  'León',
  'Lola',
  'Moa',
  'David',
  'Leo',
  'Lars',
  'Olle',
  'Örjan',
];
function layout(id: string, word: string, ss = 'SS10') {
  const { d } = faceMetrics(id, ss);
  const glyphs = originalGlyphs(id, ss, word);
  return buildLetterCards(word, glyphs, {
    ss,
    d,
    pad: 3,
    layout: 'word',
    tracking: originalTracking(id, ss),
  });
}
function width(id: string, word: string) {
  const { dots } = layout('original:' + id, word);
  return Math.max(...dots.map((p) => p.x)) - Math.min(...dots.map((p) => p.x)) + dots[0].d;
}
function shape({ points }: LetterGlyph) {
  const left = Math.min(...points.map((p) => p.x));
  return points
    .map((p) => [Math.round((p.x - left) * 100), Math.round(p.y * 100)].join('/'))
    .sort()
    .join(' ');
}

it('registers six distinct new hands and preserves previous ids and ordering', () => {
  expect(originalFaces.map((f) => f.id)).toEqual(
    ['line', 'script', 'sport', 'bubble', 'serif', 'double', ...families].map((f) => 'original:' + f),
  );
  const drawings = originalFaces.map((f) => originalGlyphs(f.id, 'SS10', 'Hao08').map(shape).join('|'));
  expect(new Set(drawings).size).toBe(12);
});

it('meets the pocket and jersey targets with the profile hole sizes', () => {
  expect(width('signature', 'Habibi')).toBeLessThanOrEqual(120);
  expect(width('varsity', 'STHLM 08')).toBeLessThanOrEqual(280);
  const { dots } = layout('original:varsity', '08');
  expect(new Set(dots.map((p) => p.channel ?? 0))).toEqual(new Set([0, 1]));
});

describe.each(families)('%s', (family) => {
  it.each(originalSizes)('distinguishes forms, case, names and marks in %s', (ss) => {
    const id = 'original:' + family;
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÅÄÖåäöÉéèëêáàãçñóíİøØŁłź';
    const glyphs = originalGlyphs(id, ss, chars);
    expect(glyphs.map((g) => g.character).join('')).toBe(chars);
    const seen = new Map<string, string>();
    for (const g of glyphs) {
      const key = shape(g);
      expect(seen.get(key), g.character).toBeUndefined();
      seen.set(key, g.character);
    }
    for (const word of [
      ...names,
      'Åsa & Bo',
      'Zoë José Renée Søren İpek Łódź',
      'Av VA LY Ja No',
      'Baby Lola älska',
    ]) {
      expect(
        layout(id, word, ss)
          .cards.map((c) => c.character)
          .join(''),
      ).toBe(word.replaceAll(' ', ''));
    }
    expect(originalGlyphs(id, ss, 'Jose\u0301')).toEqual(originalGlyphs(id, ss, 'José'));
  });
});

it('rejects collision-free reversal before bending and resets anchors after line breaks', () => {
  const word = 'Li\nLi';
  const { cards, dots } = layout('original:line', word, 'SS6');
  const parts = cards.map((c) => ({ character: c.character, count: c.points.length }));
  expect(() => adjustWord(word, parts, dots, [-45], 4)).toThrow(/läsordning/);
  expect(() => adjustWord(word, parts, dots, [0, 0, -45], 0)).toThrow(/läsordning/);
  expect(adjustWord(word, parts, dots, [-0.2, -45, -0.1], 0)).toHaveLength(dots.length);
});
