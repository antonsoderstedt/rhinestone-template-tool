import { describe, expect, it } from 'vitest';
import { PATTERN_PACK_SIZES, PATTERN_PRESETS, buildPatternPack, getMinimumCenterDistance } from '../src/lib/rhinestone-engine/index';

describe('pattern pack: one pattern in every stone size', () => {
  it('makes a sheet for SS6, SS8 and SS10 of the same size, for every library entry', () => {
    for (const preset of PATTERN_PRESETS) {
      const pack = buildPatternPack({ presetId: preset.id, density: 'standard', widthMm: 220, heightMm: 220, seed: 1 });
      expect(pack.map((e) => e.stoneSize), preset.id).toEqual([...PATTERN_PACK_SIZES]);
      for (const { stoneSize, template } of pack) {
        expect(template.stones.length, `${preset.id} ${stoneSize}`).toBeGreaterThan(0);
        expect(new Set(template.stones.map((s) => s.stoneSize))).toEqual(new Set(stoneSize === 'SS6' || stoneSize === 'SS8' || stoneSize === 'SS10' ? [stoneSize, ...(preset.accentShare ? template.stones.map((s) => s.stoneSize) : [])] : [stoneSize]));
      }
    }
  });

  it('is the same every time, and a smaller stone gives more stones on the same sheet', () => {
    const a = buildPatternPack({ presetId: 'hearts', density: 'standard', widthMm: 200, heightMm: 200, seed: 3 });
    expect(buildPatternPack({ presetId: 'hearts', density: 'standard', widthMm: 200, heightMm: 200, seed: 3 })).toEqual(a);
    const count = (id: string) => a.find((e) => e.stoneSize === id)!.template.stones.length;
    expect(count('SS6')).toBeGreaterThan(count('SS10'));
  });

  it('keeps the minimum distance for each size and carries the keep-clear strips over', () => {
    const pack = buildPatternPack({ presetId: 'scatter', density: 'standard', widthMm: 200, heightMm: 200, seed: 1, baseStyle: { keepClearLeftMm: 20, motifSizeMm: 999 } });
    for (const { stoneSize, template } of pack) {
      const hole = template.stones[0]!.holeDiameterMm;
      const min = getMinimumCenterDistance(hole / 2, hole / 2);
      const xs = template.stones.map((s) => s.center.x - 10);
      expect(Math.min(...xs), stoneSize).toBeGreaterThanOrEqual(20 - 1e-6);
      const s = template.stones;
      for (let i = 0; i < Math.min(s.length, 200); i++) for (let j = i + 1; j < Math.min(s.length, 200); j++) {
        expect(Math.hypot(s[i]!.center.x - s[j]!.center.x, s[i]!.center.y - s[j]!.center.y)).toBeGreaterThanOrEqual(min - 1e-6);
      }
    }
  });

  it('refuses an unknown entry', () => {
    expect(() => buildPatternPack({ presetId: 'nope', density: 'standard', widthMm: 100, heightMm: 100, seed: 1 })).toThrow();
  });
});
