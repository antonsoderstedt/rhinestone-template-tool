import { describe, expect, it } from 'vitest';
import { ZODIAC_SIGN_IDS, addZodiacSymbolAbove, createStoneGridTemplate, getMinimumCenterDistance, zodiacSignOfText } from '../src/lib/rhinestone-engine/index';

const textLike = () => createStoneGridTemplate({ id: 'text', name: 'text', stoneSize: 'SS10', columns: 30, rows: 3, densityPreset: 'dense' });

describe('a star sign above its name', () => {
  it('knows a sign from the text, whatever the case or spaces, and nothing else', () => {
    expect(zodiacSignOfText(' Aries ')).toBe('aries');
    expect(zodiacSignOfText('SAGITTARIUS')).toBe('sagittarius');
    expect(zodiacSignOfText('Aries\nTaurus')).toBeNull();
    expect(zodiacSignOfText('Hello')).toBeNull();
  });

  it('puts the symbol above the text, centred, with the text moved down and nothing too close', () => {
    for (const sign of ZODIAC_SIGN_IDS) {
      const base = textLike();
      const out = addZodiacSymbolAbove(base, sign);
      const added = out.stones.filter((s) => s.metadata?.placement === 'zodiac-sign');
      expect(added.length, sign).toBeGreaterThan(30);
      expect(out.stones.length).toBe(base.stones.length + added.length);
      const textStones = out.stones.filter((s) => s.metadata?.placement !== 'zodiac-sign');
      const baseTop = Math.min(...base.stones.map((s) => s.center.y));
      expect(Math.max(...added.map((s) => s.center.y)), sign).toBeLessThan(Math.min(...textStones.map((s) => s.center.y)));
      expect(Math.min(...added.map((s) => s.center.y)), sign).toBeCloseTo(baseTop, 3);
      const mid = (xs: number[]) => (Math.min(...xs) + Math.max(...xs)) / 2;
      expect(mid(added.map((s) => s.center.x)), sign).toBeCloseTo(mid(base.stones.map((s) => s.center.x)), 2);
      const hole = out.stones[0]!.holeDiameterMm;
      const min = getMinimumCenterDistance(hole / 2, hole / 2);
      for (let i = 0; i < added.length; i++) {
        for (let j = i + 1; j < added.length; j++) {
          expect(Math.hypot(added[i]!.center.x - added[j]!.center.x, added[i]!.center.y - added[j]!.center.y)).toBeGreaterThanOrEqual(min - 1e-6);
        }
      }
    }
  });

  it('is deterministic and leaves an empty template alone', () => {
    expect(addZodiacSymbolAbove(textLike(), 'leo')).toEqual(addZodiacSymbolAbove(textLike(), 'leo'));
    const empty = { ...textLike(), stones: [] };
    expect(addZodiacSymbolAbove(empty, 'leo')).toBe(empty);
  });
});
