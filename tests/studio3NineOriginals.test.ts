import { describe, expect, it } from 'vitest';
import { buildLetterCards, cardSvg } from '../src/lib/rhinestone-engine/studio3/alphabet';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';
import {
  originalFaces,
  originalSizes,
  originalText,
  originalGlyphs,
  kitSections,
  originalKit,
  faceMetrics,
  originalTracking,
} from '../src/lib/rhinestone-engine/studio3/originals';

const text = Object.values(kitSections).join('');
const samples = [
  'Åsa',
  'Älskling',
  'Örebro',
  'LILLY',
  'Habibi',
  '08',
  '2026',
  'Åä\nÖg',
  'Ta-VA.A’♥',
  'iilljfö',
];
const holes: Record<string, number> = { SS6: 2.54, SS8: 3, SS10: 3.43, SS12: 3.8 };

it('has twelve distinct original alphabets and normalizes marks without losing unsupported letters', () => {
  expect(new Set(originalFaces.map((f) => f.id)).size).toBe(12);
  expect(new Set(text).size).toBe(text.length);
  expect(text).toContain('ÅÄÖ');
  expect(text).toContain('åäö');
  expect(text).toContain('0123456789');
  expect(originalText("A\u030Asa ❤️ X‑Y ’ö'")).toBe("Åsa ♥ X-Y 'ö'");
  expect(originalText('ÅΩ')).toBe('ÅΩ');
  expect(() => originalGlyphs('original:nope', 'SS6', 'K')).toThrow();
  expect(() => originalGlyphs('original:line', 'SS20', 'K')).toThrow();
  expect(originalGlyphs('original:line', 'SS6', 'ÅΩ').map((g) => g.character)).toEqual(['Å', 'Ω']);
  expect(() => originalGlyphs('original:line', 'SS6', 'Å漢')).toThrow(/漢/);
  expect(() => originalGlyphs('original:line', 'SS6', 'X', 0.99)).toThrow();
  expect(() => originalGlyphs('original:script', 'SS6', 'Y', NaN)).toThrow();
});

describe.each(originalFaces)('$label on reusable cards', (face) => {
  it.each(originalSizes)(
    '%s has complete distinct glyphs, safe pairs, openings, marks and consistent alignment',
    (ss) => {
      const { d, capHeight, pitch } = faceMetrics(face.id, ss);
      expect(d).toBe(holes[ss]);
      const glyphs = originalGlyphs(face.id, ss, text);
      const map = new Map(glyphs.map((g) => [g.character, g.points]));
      expect(map.size).toBe(text.length);
      expect(capHeight).toBeCloseTo(d - Math.min(...map.get('H')!.map((p) => p.y)), 4);
      expect(pitch - d).toBeGreaterThan(0.51);
      const steps = Math.floor((capHeight - d) / pitch + 1e-8);
      expect(map.get('/')!.length).toBe(steps + 1);
      expect(map.get('!')!.length).toBe(steps);
      for (const g of glyphs) {
        expect(g.points.length).toBeGreaterThan(0);
        expect(
          collisions(
            g.points.map((p) => ({ ...p, ss, d })),
            0.51,
          ),
          g.character,
        ).toEqual([]);
      }
      for (const c of 'ÅÄÖåäö') {
        const raw = map.get(c.normalize('NFD')[0])!;
        expect(map.get(c)!.slice(0, raw.length)).toEqual(raw);
        expect(map.get(c)!.length - raw.length).toBe(/[Åå]/.test(c) ? 6 : 2);
      }
      for (const c of 'abcdefghijklmnopqrstuvwxyz') expect(map.get(c)).not.toEqual(map.get(c.toUpperCase()));
      const settings = { ss, d, pad: 3, tracking: originalTracking(face.id, ss), familyFrames: true };
      const sheets = originalKit(face.id, ss);
      const cards = sheets.flatMap((s) => s.cards);
      expect(cards.map((c) => c.character).join('')).toBe(text);
      expect(new Set(cards.map((c) => c.baseline)).size).toBe(1);
      expect(new Set(cards.map((c) => c.height)).size).toBe(1);
      for (const sheet of sheets) {
        expect(Math.max(sheet.width, sheet.height)).toBeLessThanOrEqual(287);
        const svg = cardSvg(sheet);
        const [, w, h] = svg.match(/width="([\d.]+)mm" height="([\d.]+)mm"/)!;
        const frames = [
          ...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g),
        ];
        expect(frames).toHaveLength(sheet.cards.length);
        expect(
          frames.every(([, x, y, width, height]) => +x + +width <= +w + 1e-8 && +y + +height <= +h + 1e-8),
        ).toBe(true);
        expect(svg).not.toMatch(/<(?:path|image|use)\b/);
        expect(svg.match(/<rect /g)).toHaveLength(sheet.cards.length);
        const circles = [...svg.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)];
        const expected = sheet.cards.flatMap((c) => c.points.map((p) => [c.x + p.x, c.y + p.y]));
        expect(circles).toHaveLength(expected.length);
        expect(
          circles.every(
            (m, i) =>
              Number(m[3]) * 2 === d &&
              Math.abs(Number(m[1]) - expected[i][0]) <= 0.00051 &&
              Math.abs(Number(m[2]) - expected[i][1]) <= 0.00051,
          ),
        ).toBe(true);
      }
      for (const input of samples) {
        const word = originalText(input);
        const read = buildLetterCards(word, glyphs, { ...settings, layout: 'word' });
        const packed = buildLetterCards(word, glyphs, settings);
        expect(packed.cards.map((c) => c.character).join('')).toBe(word.replaceAll('\n', ''));
        expect(packed.dots).toHaveLength(read.dots.length);
        expect(packed.cards.every((c) => c.baseline === cards[0].baseline)).toBe(true);
        for (const sheet of packed.sheets) expect(cardSvg(sheet)).toContain('mm" height="');
      }
    },
  );
});

it('keeps reusable cards on one baseline even if they come from separate orders', () => {
  const id = 'original:line',
    ss = 'SS6';
  const settings = { ss, d: 2.54, pad: 3, tracking: 2, familyFrames: true };
  const family = originalGlyphs(id, ss, text);
  const cut = (word: string) => buildLetterCards(word, family, settings).cards[0];
  expect(cut('Å').baseline).toBe(cut('g').baseline);
  expect(cut('g').height).toBe(cut('.').height);
  expect(() => buildLetterCards('a'.repeat(65), family, settings)).toThrow();
  expect(() =>
    originalKit(id, ss, { pad: 3, minWidth: 12, extraHeight: 0, radius: 2, cardGap: 0 }).map(cardSvg),
  ).toThrow(/mellan korten/);
});
