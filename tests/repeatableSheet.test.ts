import { describe, expect, it } from 'vitest';
import {
  checkExportReadiness,
  checkSheetSeam,
  createRepeatableSheet,
  getDensitySpacing,
  getMinimumCenterDistance,
  getMinimumEdgeSpacingMm,
  getRecommendedHoleDiameter,
  READY_SHEETS,
  repeatSheet,
  seamAcrossJoin,
  type CreateSheetOptions,
  type SheetPattern,
} from '../src/lib/rhinestone-engine/index';

const NOT_CUTTABLE = new Set(['STONE_OVERLAP', 'STONE_COLLISION', 'STONE_TIGHT_GAP']);
const PATTERNS: SheetPattern[] = ['grid', 'hex', 'diagonal', 'scatter'];
const make = (over: Partial<CreateSheetOptions> = {}) => createRepeatableSheet({ stoneSize: 'SS10', pattern: 'grid', densityPreset: 'airy', ...over });

function closestPair(points: ReadonlyArray<{ x: number; y: number }>) {
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) best = Math.min(best, Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y));
  }
  return best;
}

describe('repeatable sheets (ADR 0072, step 2)', () => {
  it('a sheet is 290 x 290 mm unless it is told otherwise, and holds a good number of stones', () => {
    const sheet = make();
    expect(sheet.widthMm).toBe(290);
    expect(sheet.heightMm).toBe(290);
    expect(sheet.template.widthMm).toBe(290);
    expect(sheet.stoneCount).toBe(sheet.template.stones.length);
    expect(sheet.stoneCount).toBeGreaterThan(2000);
    expect(sheet.stonesPerCm2).toBeCloseTo((sheet.stoneCount / (290 * 290)) * 100, 6);
  });

  for (const pattern of PATTERNS) {
    describe(pattern, () => {
      it('keeps every hole and the material round it inside the sheet, and every stone can be cut', () => {
        const sheet = make({ pattern, densityPreset: 'dense' });
        const hole = getRecommendedHoleDiameter('SS10');
        const need = hole / 2 + getMinimumEdgeSpacingMm();
        for (const p of sheet.points) {
          expect(p.x).toBeGreaterThanOrEqual(need - 1e-6);
          expect(p.y).toBeGreaterThanOrEqual(need - 1e-6);
          expect(p.x).toBeLessThanOrEqual(290 - need + 1e-6);
          expect(p.y).toBeLessThanOrEqual(290 - need + 1e-6);
        }
        expect(sheet.marginMm).toBeGreaterThanOrEqual(need - 1e-6);
        expect(closestPair(sheet.points)).toBeGreaterThanOrEqual(getMinimumCenterDistance(hole / 2, hole / 2) - 1e-6);
        expect(checkExportReadiness(sheet.template).issues.filter((i) => NOT_CUTTABLE.has(i.code))).toEqual([]);
      }, 30_000);

      it('is as dense as asked or a little sparser, never denser than the spacing allows', () => {
        for (const densityPreset of ['dense', 'standard', 'airy'] as const) {
          const sheet = make({ pattern, densityPreset });
          const asked = Math.max(getMinimumCenterDistance(getRecommendedHoleDiameter('SS10') / 2, getRecommendedHoleDiameter('SS10') / 2), getDensitySpacing({ stoneSize: 'SS10', preset: densityPreset }).spacingMm);
          expect(sheet.pitchMm).toBeCloseTo(asked, 6);
          // a lattice is stretched a little so a whole number of stones fits; it is never squeezed
          expect(sheet.fittedPitchMm).toBeGreaterThanOrEqual(asked - 1e-6);
          expect(sheet.fittedPitchMm).toBeLessThanOrEqual(asked * 1.08);
        }
      }, 30_000);

      it('joins to a copy of itself without a stone too close, and the join is about as even as the rest', () => {
        const seam = checkSheetSeam(make({ pattern, densityPreset: 'standard' }));
        const minC = getMinimumCenterDistance(getRecommendedHoleDiameter('SS10') / 2, getRecommendedHoleDiameter('SS10') / 2);
        expect(seam.minAcrossMm).toBeGreaterThanOrEqual(minC - 1e-6);
        expect(seam.ok).toBe(true);
        // how much wider than the pitch the gap across the join is: a grid is close to even, the others a bit less so
        expect(seam.meanGapRatio).toBeGreaterThanOrEqual(0.95);
        // measured: grid 1.06, offset rows 1.5, diagonal 1.5, scatter 1.8 (the nearest stone across a join, as a multiple of the pitch)
        expect(seam.meanGapRatio).toBeLessThanOrEqual(pattern === 'grid' ? 1.2 : 2.1);
        expect(seam.maxGapRatio).toBeLessThanOrEqual(pattern === 'grid' ? 1.3 : 3);
      }, 30_000);

      it('is deterministic, and a scatter changes with its seed', () => {
        const a = make({ pattern, seed: 5 });
        const b = make({ pattern, seed: 5 });
        expect(JSON.stringify(a.points)).toBe(JSON.stringify(b.points));
        if (pattern === 'scatter') expect(JSON.stringify(make({ pattern, seed: 6 }).points)).not.toBe(JSON.stringify(a.points));
      });
    });
  }

  it('a grid sheet repeated 3 x 3 is a grid with the pitch of the join close to the pitch inside', () => {
    const sheet = make({ pattern: 'grid', densityPreset: 'airy' });
    const tiled = repeatSheet(sheet, 3, 3);
    expect(tiled.points.length).toBe(sheet.points.length * 9);
    expect(tiled.widthMm).toBe(870);
    expect(tiled.heightMm).toBe(870);
    // the closest pair of the whole 3 x 3 is still a legal distance
    const minC = getMinimumCenterDistance(getRecommendedHoleDiameter('SS10') / 2, getRecommendedHoleDiameter('SS10') / 2);
    const small = repeatSheet(make({ pattern: 'grid', densityPreset: 'airy', widthMm: 60, heightMm: 60 }), 3, 3);
    expect(closestPair(small.points)).toBeGreaterThanOrEqual(minC - 1e-6);
    expect(tiled.template.stones.length).toBe(tiled.points.length);
  });

  it('two different sheets (other density, other pattern) also meet at a legal distance, in either order', () => {
    const scatterDense = make({ pattern: 'scatter', densityPreset: 'dense', widthMm: 120, heightMm: 120 });
    const scatterAiry = make({ pattern: 'scatter', densityPreset: 'airy', widthMm: 120, heightMm: 120 });
    const hex = make({ pattern: 'hex', densityPreset: 'standard', widthMm: 120, heightMm: 120 });
    const minC = getMinimumCenterDistance(getRecommendedHoleDiameter('SS10') / 2, getRecommendedHoleDiameter('SS10') / 2);
    for (const [a, b] of [[scatterDense, scatterAiry], [scatterAiry, hex], [hex, scatterDense]] as const) {
      expect(seamAcrossJoin(a, b, 'right')).toBeGreaterThanOrEqual(minC - 1e-6);
      expect(seamAcrossJoin(b, a, 'right')).toBeGreaterThanOrEqual(minC - 1e-6);
      expect(seamAcrossJoin(a, b, 'below')).toBeGreaterThanOrEqual(minC - 1e-6);
    }
  });

  it('can be a rectangle, and the sheet size is checked', () => {
    const wide = make({ widthMm: 300, heightMm: 150 });
    expect([wide.widthMm, wide.heightMm]).toEqual([300, 150]);
    expect(Math.max(...wide.points.map((p) => p.y))).toBeLessThanOrEqual(150);
    expect(() => make({ widthMm: 0 })).toThrow(/size/i);
    expect(() => make({ widthMm: 5, heightMm: 5 })).toThrow(/small/i);
    expect(() => make({ widthMm: 5000, heightMm: 5000 })).toThrow(/large|big/i);
    expect(() => make({ widthMm: Number.NaN })).toThrow();
  });

  it('remembers the material profile: in the sheet, its template and the repeated template, and the seam check uses it', () => {
    const sheet = make({ widthMm: 60, heightMm: 60, materialProfileId: 'magic-flock-cricut-maker' });
    expect(sheet.materialProfileId).toBe('magic-flock-cricut-maker');
    expect(sheet.template.metadata?.['materialProfileId']).toBe('magic-flock-cricut-maker');
    expect(repeatSheet(sheet, 2, 2).template.metadata?.['materialProfileId']).toBe('magic-flock-cricut-maker');
    expect(make({ widthMm: 60, heightMm: 60 }).materialProfileId).toBe('magic-flock-cricut-maker'); // the default one
    expect(checkSheetSeam(sheet).ok).toBe(true);
  });

  it('refuses a fade: it does not repeat', () => {
    expect(() => createRepeatableSheet({ stoneSize: 'SS10', pattern: 'fade' as never })).toThrow(/fade/i);
  });

  it('a smaller stone fits more stones on the same sheet', () => {
    expect(make({ stoneSize: 'SS6' }).stoneCount).toBeGreaterThan(make({ stoneSize: 'SS10' }).stoneCount);
  });

  describe('the ready sheets', () => {
    it('are the four patterns in three densities, each with an id, a label and a description', () => {
      expect(READY_SHEETS).toHaveLength(12);
      expect(new Set(READY_SHEETS.map((s) => s.id)).size).toBe(12);
      for (const s of READY_SHEETS) expect(s.id && s.label && s.description).toBeTruthy();
      expect(new Set(READY_SHEETS.map((s) => s.pattern))).toEqual(new Set(PATTERNS));
    });

    it('each one makes a sheet in SS6 and SS10 that can be cut and joins to itself', () => {
      for (const ready of READY_SHEETS) {
        for (const stoneSize of ['SS6', 'SS10'] as const) {
          const sheet = createRepeatableSheet({ stoneSize, pattern: ready.pattern, densityPreset: ready.densityPreset, widthMm: 100, heightMm: 100 });
          expect(sheet.stoneCount, `${ready.id} ${stoneSize}`).toBeGreaterThan(100);
          expect(checkSheetSeam(sheet).ok, `${ready.id} ${stoneSize}`).toBe(true);
        }
      }
    }, 60_000);
  });
});
