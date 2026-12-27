import { describe, expect, it } from 'vitest';
import { buildLetterCards } from '../src/lib/rhinestone-engine/studio3/alphabet';
import { faceMetrics, kitCharacters, originalGlyphs } from '../src/lib/rhinestone-engine/studio3/originals';
import { greek } from '../src/lib/rhinestone-engine/studio3/originals/greek';
import { line } from '../src/lib/rhinestone-engine/studio3/originals/lines';

const capitals = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ';
const lowercase = 'αβγδεζηθικλμνξοπρσςτυφχψω';
const accented = 'ΆΈΉΊΌΎΏΪΫάέήίόύώϊϋΐΰ';
const alphabet = capitals + lowercase + accented;

describe.each(['SS6', 'SS8', 'SS10', 'SS12'])('Dagg Greek %s', (ss) => {
  const { pitch, d } = faceMetrics('original:line', ss);
  const draw = (c: string) => greek(c, pitch, ss);

  it('has 69 distinct repeatable drawings with at least one pitch between centres', () => {
    const shapes = new Set<string>();
    for (const c of alphabet) {
      const points = draw(c);
      expect(points.length, c).toBeGreaterThan(3);
      expect(points, c).toEqual(draw(c));
      const left = Math.min(...points.map(p => p.x));
      shapes.add(points.map(p => [(p.x - left).toFixed(5), p.y.toFixed(5)].join(',')).sort().join('/'));
      let closest = Infinity;
      points.forEach((p, i) => {
        for (const q of points.slice(0, i)) closest = Math.min(closest, Math.hypot(p.x - q.x, p.y - q.y));
      });
      expect(closest, c).toBeGreaterThanOrEqual(pitch - 1e-8);
    }
    expect(shapes.size).toBe(69);
  });

  it('keeps the baseline, ascenders, descenders and continuous strokes except the three bars of Ξ', () => {
    for (const c of capitals + lowercase) {
      const points = draw(c);
      const ys = points.map(p => p.y / pitch);
      expect(Math.min(...ys), c).toBeCloseTo(capitals.includes(c) || 'βδζθλξ'.includes(c) ? -6 : -4);
      if ('βγζημξρςφχψ'.includes(c)) expect(Math.max(...ys), c).toBeGreaterThan(1);
      else expect(Math.max(...ys), c).toBeCloseTo(0);
      const remaining = new Set(points);
      let strokes = 0;
      for (const start of remaining) {
        strokes++;
        const stroke = new Set([start]);
        for (const p of stroke) {
          remaining.delete(p);
          for (const q of remaining) if (Math.hypot(p.x - q.x, p.y - q.y) <= 1.5 * pitch) stroke.add(q);
        }
      }
      expect(strokes, c).toBe(c === 'Ξ' ? 3 : 1);
    }
    for (const [i, c] of [...'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧνο'].entries()) {
      expect(draw(c)).toEqual(line('ABEZHIKMNOPTYXvo'[i], pitch, ss));
    }
  });

  it('leaves the base intact and separates tonos, dialytika and the combined marks', () => {
    for (const c of accented) {
      const [letter, ...marks] = c.normalize('NFD');
      const base = draw(letter);
      const points = draw(c);
      expect(points.slice(0, base.length), c).toEqual(base);
      const extras = points.slice(base.length);
      expect(extras, c).toHaveLength(marks.length * 2);
      for (const p of extras) {
        expect(Math.min(...base.map(q => Math.hypot(q.x - p.x, q.y - p.y))), c).toBeGreaterThan(1.5 * pitch);
      }
      if ('ΆΈΉΊΌΎΏ'.includes(c)) expect(Math.max(...extras.map(p => p.x)), c).toBeLessThan(pitch);
      else expect(Math.max(...extras.map(p => p.y)), c).toBeLessThan(Math.min(...base.map(p => p.y)));
    }
  });

  it('fits the existing Dagg cards and reads decomposed accents and final sigma in order', () => {
    const dagg = originalGlyphs('original:line', ss, kitCharacters);
    const glyphs = [...alphabet].map(character => ({ character, points: draw(character) }));
    const settings = { ss, d, pad: 3, tracking: 2, familyFrames: true };
    const reference = buildLetterCards('Åg', dagg, settings).cards[0];
    const text = 'Άρης\nΜαΐου\nΤαΰγετος';
    const { cards } = buildLetterCards(text.normalize('NFD'), [...dagg, ...glyphs], settings);
    expect(cards.map(c => c.character).join('')).toBe(text.replaceAll('\n', ''));
    for (const card of cards) {
      expect(card.baseline).toBe(reference.baseline);
      expect(card.height).toBe(reference.height);
    }
  });
});

it('leaves non-monotonic characters, Latin, symbols and invalid pitches to the caller', () => {
  for (const c of ['', 'ΑΒ', 'ἀ', 'ᾶ', 'ϑ', 'ϒ', 'ϲ', 'A', 'Å', '1', '?', ' ']) {
    expect(greek(c, 4, 'SS10')).toEqual([]);
  }
  for (const p of [0, -1, NaN, Infinity]) expect(greek('ΐ', p, 'SS10')).toEqual([]);
});
