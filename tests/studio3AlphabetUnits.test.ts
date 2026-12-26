import * as opentype from 'opentype.js';
import { afterEach, expect, it, vi } from 'vitest';
import { planLetters } from '../app/studio3/alphabets/build';
import { initialDesign } from '../app/studio3/alphabets/data';
import { clearRhinestoneFontCacheForTests } from '../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontLoader';
import { cardSvg } from '../src/lib/rhinestone-engine/studio3/alphabet';

afterEach(() => {
  vi.unstubAllGlobals();
  clearRhinestoneFontCacheForTests();
});

// Each alias maps to exactly the same glyph index as its unaccented base.
// A separate Ö glyph lets us check that real marks survive unchanged.
function glyph(name: string, characters: string, centres: number[][]) {
  const path = new opentype.Path();
  for (const [x, y] of centres) {
    path.moveTo(x + 50, y);
    path.curveTo(x + 50, y + 28, x + 28, y + 50, x, y + 50);
    path.curveTo(x - 28, y + 50, x - 50, y + 28, x - 50, y);
    path.curveTo(x - 50, y - 28, x - 28, y - 50, x, y - 50);
    path.curveTo(x + 28, y - 50, x + 50, y - 28, x + 50, y);
    path.close();
  }
  const result = new opentype.Glyph({ name, unicode: characters.charCodeAt(0), advanceWidth: 500, path });
  for (const c of characters.slice(1)) result.addUnicode(c.charCodeAt(0));
  return result;
}

it.each(['SS6', 'SS10'])('adds Nordic marks to OpenType aliases only at %s', async (ss) => {
  const base = [[100, 100], [300, 100]];
  const bytes = new opentype.Font({
    familyName: 'Aliases', styleName: 'Regular', unitsPerEm: 1000, ascender: 800, descender: -200,
    glyphs: [
      glyph('.notdef', '\0', []),
      glyph('A', 'AÅÄaåä', base),
      glyph('O', 'Ooö', base),
      glyph('Odieresis', 'Ö', [...base, [100, 350], [300, 350]]),
    ],
  }).toArrayBuffer();
  vi.stubGlobal('window', {});
  vi.stubGlobal('fetch', async () => new Response(bytes));
  const design = { ...initialDesign, ss, source: 'font:cheer-block', word: 'AÅÄÖåäöÅ' };
  for (const layout of ['word', 'cards'] as const) {
    const plan = await planLetters({ ...design, layout });
    if (plan.kind !== 'cards') throw Error('Expected letters');
    expect(plan.missing).toEqual(['Å', 'Ä', 'å', 'ä', 'ö']);
    expect(plan.parts.map((p) => p.count)).toEqual([2, 8, 4, 4, 8, 4, 4, 8]);
    if (layout === 'cards')
      expect(plan.sheets.flatMap((s) => cardSvg(s).match(/<circle\b/g))).toHaveLength(42);
  }
});

// A mix of millimetres and hundredths of a millimetre in separate SVG files.
// Test both dominant units because the reference median depends on the word.
it.each(['LILLY', 'LXYZ'])('matches glyph scales before placing %s on a common baseline', async (word) => {
  const loader = {
    async loadGlyphSvg(_id: string, c: string) {
      const unit = 'XYZ'.includes(c) ? 1 : 100;
      const side = unit * 10;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="0 0 ${side} ${side}">` +
        [[2, 2], [2, 8], [8, 8]].map(([x, y]) =>
          `<circle cx="${x * unit}" cy="${y * unit}" r="${unit}"/>`,
        ).join('') + '</svg>';
    },
  };
  for (const layout of ['word', 'cards'] as const) {
    const plan = await planLetters({ ...initialDesign, source: 'svg:big-bold', ss: 'SS10', word, layout }, loader);
    if (plan.kind !== 'cards') throw Error('Expected letters');
    expect(plan.cards.map((c) => c.character).join('')).toBe(word);
    expect(plan.factor).toBe(1);
    for (const card of plan.cards) {
      expect(card.width).toBeCloseTo(plan.cards[0].width);
      expect(card.points[1].y - card.points[0].y).toBeCloseTo(3 * card.points[0].d);
      expect(card.points[1].y + card.points[1].d / 2).toBeCloseTo(card.baseline);
    }
    if (layout === 'cards')
      expect(plan.sheets.flatMap((s) => cardSvg(s).match(/<circle\b/g))).toHaveLength(word.length * 3);
  }
});
