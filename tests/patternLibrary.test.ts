import { describe, expect, it } from 'vitest';
import {
  PATTERN_CATEGORIES,
  PATTERN_DENSITIES,
  PATTERN_DENSITY_FACTORS,
  PATTERN_PRESETS,
  PATTERN_SHEETS,
  accentSizeFor,
  checkExportReadiness,
  createAllOverTemplate,
  getMinimumCenterDistance,
  getRecommendedHoleDiameter,
  resolvePatternPreset,
  type PatternDensity,
  type StoneSizeId,
} from '../src/lib/rhinestone-engine/index';

const NOT_CUTTABLE = new Set(['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP', 'NO_STONES']);
const SIZES: StoneSizeId[] = ['SS6', 'SS8', 'SS10'];
const DENSITIES = PATTERN_DENSITIES.map((d) => d.id);

const build = (presetId: string, size: StoneSizeId, density: PatternDensity, widthMm = 100, heightMm = 120) => {
  const preset = PATTERN_PRESETS.find((p) => p.id === presetId)!;
  const r = resolvePatternPreset(preset, size, density);
  return createAllOverTemplate({
    id: 't', name: 't', widthMm, heightMm, stoneSize: size, pattern: r.pattern, style: r.style, densityPreset: 'custom', customSpacingMm: r.customSpacingMm, seed: 1,
  });
};

describe('the pattern library', () => {
  it('has unique ids, a known category and a label for every entry', () => {
    const ids = PATTERN_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const categories = new Set(PATTERN_CATEGORIES.map((c) => c.id));
    for (const p of PATTERN_PRESETS) {
      expect(categories.has(p.category), p.id).toBe(true);
      expect(p.label.length, p.id).toBeGreaterThan(0);
    }
    for (const c of PATTERN_CATEGORIES) expect(PATTERN_PRESETS.some((p) => p.category === c.id), c.id).toBe(true);
    expect(PATTERN_PRESETS.length).toBeGreaterThanOrEqual(20);
  });

  it('orders the densities from open to tight', () => {
    expect(PATTERN_DENSITY_FACTORS.open).toBeGreaterThan(PATTERN_DENSITY_FACTORS.standard);
    expect(PATTERN_DENSITY_FACTORS.standard).toBeGreaterThan(PATTERN_DENSITY_FACTORS.tight);
  });

  it('every entry in SS6, SS8 and SS10 and every density makes a cuttable template, the same every time', () => {
    for (const preset of PATTERN_PRESETS) {
      for (const size of SIZES) {
        for (const density of DENSITIES) {
          const a = build(preset.id, size, density);
          const b = build(preset.id, size, density);
          const label = `${preset.id} ${size} ${density}`;
          expect(a.stones.length, label).toBeGreaterThan(4);
          expect(a.stones.map((s) => s.center), label).toEqual(b.stones.map((s) => s.center));
          const blockers = checkExportReadiness(a).issues.filter((i) => i.severity === 'error' && NOT_CUTTABLE.has(i.code));
          expect(blockers, label).toEqual([]);
        }
      }
    }
  });

  it('a tighter density gives more stones, for every entry', () => {
    for (const preset of PATTERN_PRESETS) {
      const open = build(preset.id, 'SS10', 'open').stones.length;
      const standard = build(preset.id, 'SS10', 'standard').stones.length;
      const tight = build(preset.id, 'SS10', 'tight').stones.length;
      expect(tight, preset.id).toBeGreaterThanOrEqual(standard);
      expect(standard, preset.id).toBeGreaterThanOrEqual(open);
      expect(tight, preset.id).toBeGreaterThan(open);
    }
  });

  it('the spacing is the same number of hole widths in every size (the same look), unless a size cannot go closer', () => {
    const preset = PATTERN_PRESETS.find((p) => p.id === 'offset')!;
    for (const density of DENSITIES) {
      const ratios = SIZES.map((size) => resolvePatternPreset(preset, size, density).customSpacingMm / getRecommendedHoleDiameter(size));
      expect(Math.max(...ratios) - Math.min(...ratios), density).toBeLessThan(0.06);
    }
  });

  it('never asks for a spacing under what two stones need', () => {
    for (const preset of PATTERN_PRESETS) {
      for (const size of SIZES) {
        const hole = getRecommendedHoleDiameter(size);
        const min = getMinimumCenterDistance(hole / 2, hole / 2);
        for (const density of DENSITIES) {
          expect(resolvePatternPreset(preset, size, density).customSpacingMm, `${preset.id} ${size} ${density}`).toBeGreaterThanOrEqual(min);
        }
      }
    }
  });

  it('sparkle entries carry an accent size one step up; others carry none', () => {
    for (const preset of PATTERN_PRESETS) {
      const r = resolvePatternPreset(preset, 'SS10', 'standard');
      if (preset.accentShare) {
        expect(r.style.accentSize, preset.id).toBe('SS16');
        expect(r.style.accentShare, preset.id).toBe(preset.accentShare);
      } else {
        expect(r.style.accentSize, preset.id).toBeUndefined();
      }
    }
    expect(accentSizeFor('SS6')).toBe('SS10');
    expect(accentSizeFor('SS8')).toBe('SS12');
    expect(accentSizeFor('SS20')).not.toBe('SS20');
  });

  it('a sparkle entry really has a second size in the template', () => {
    for (const id of ['scatter-sparkle', 'offset-sparkle', 'fade-sparkle']) {
      const t = build(id, 'SS10', 'standard', 150, 170);
      expect(new Set(t.stones.map((s) => s.stoneSize)).size, id).toBe(2);
    }
  });

  it('line entries set a gap wider than the stone spacing', () => {
    for (const id of ['stripes-across', 'stripes-down', 'stripes-diagonal', 'waves']) {
      const preset = PATTERN_PRESETS.find((p) => p.id === id)!;
      const r = resolvePatternPreset(preset, 'SS10', 'standard');
      expect(r.style.lineGapMm!, id).toBeGreaterThan(r.customSpacingMm);
    }
  });

  it('fills a full letter sheet in SS6 at the tightest density without hitting the stone limit', () => {
    const letter = PATTERN_SHEETS.find((s) => s.id === 'letter')!;
    for (const preset of PATTERN_PRESETS) {
      const t = build(preset.id, 'SS6', 'tight', letter.widthMm, letter.heightMm);
      expect(t.stones.length, preset.id).toBeGreaterThan(50);
    }
  });

  it('has the sheet sizes of the usual magnetic templates and mats', () => {
    const letter = PATTERN_SHEETS.find((s) => s.id === 'letter')!;
    expect(letter.widthMm).toBeCloseTo(8.5 * 25.4, 0);
    expect(letter.heightMm).toBeCloseTo(11 * 25.4, 0);
    expect(PATTERN_SHEETS.map((s) => s.id)).toEqual(expect.arrayContaining(['test-patch', 'letter', 'a4', 'mat-12']));
  });

  it('a 15 x 15 cm test patch gives every entry a small piece to press first, with several copies of a motif', () => {
    const patch = PATTERN_SHEETS.find((s) => s.id === 'test-patch')!;
    expect([patch.widthMm, patch.heightMm]).toEqual([150, 150]);
    for (const preset of PATTERN_PRESETS) {
      for (const size of ['SS6', 'SS8', 'SS10'] as const) {
        const r = resolvePatternPreset(preset, size, 'standard');
        const t = createAllOverTemplate({
          id: 't', name: 't', widthMm: patch.widthMm, heightMm: patch.heightMm, stoneSize: size,
          pattern: r.pattern, style: r.style, densityPreset: 'custom', customSpacingMm: r.customSpacingMm,
        });
        expect(t.stones.length, `${preset.id} ${size}`).toBeGreaterThan(0);
        if (preset.pattern === 'motifs') expect(new Set(t.stones.map((s) => s.metadata?.['motif'])).size, `${preset.id} ${size}`).toBeGreaterThanOrEqual(2);
        for (const s of t.stones) {
          expect(s.center.x).toBeLessThanOrEqual(patch.widthMm + 20 + 1e-6);
          expect(s.center.y).toBeLessThanOrEqual(patch.heightMm + 20 + 1e-6);
        }
      }
    }
  });
});

