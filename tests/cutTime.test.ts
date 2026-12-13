import { describe, expect, it } from 'vitest';
import { DEFAULT_CUT_TIME_SETTINGS, describeCutTime, estimateCutTime, sweepLengthMm } from '../src/lib/rhinestone-engine/index';
import { sanitizeCutTimeSettings } from '../app/lib/cutTimeSettings';

const row = (n: number, gap: number, d = 2.9) => Array.from({ length: n }, (_, i) => ({ center: { x: i * gap, y: 0 }, holeDiameterMm: d }));

describe('cut time estimate', () => {
  it('is nothing for no stones and grows with the stones', () => {
    expect(estimateCutTime([]).seconds).toBe(0);
    const a = estimateCutTime(row(100, 5)).seconds;
    const b = estimateCutTime(row(200, 5)).seconds;
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(1.9 * a);
  });

  it('adds the circles and the moves: a longer gap or a bigger hole takes longer', () => {
    expect(estimateCutTime(row(100, 10)).seconds).toBeGreaterThan(estimateCutTime(row(100, 5)).seconds);
    expect(estimateCutTime(row(100, 5, 4)).seconds).toBeGreaterThan(estimateCutTime(row(100, 5, 2)).seconds);
    const e = estimateCutTime(row(10, 5));
    expect(e.cutLengthMm).toBeCloseTo(10 * Math.PI * 2.9, 6);
    expect(e.travelMm).toBeCloseTo(45, 6);
    expect(e.basis).toBe('estimated');
  });

  it('a measured seconds per stone replaces the model', () => {
    const e = estimateCutTime(row(120, 5), { ...DEFAULT_CUT_TIME_SETTINGS, measuredSecondsPerStone: 0.5 });
    expect(e.seconds).toBeCloseTo(60, 9);
    expect(e.basis).toBe('measured');
  });

  it('sweeps rows back and forth and is deterministic', () => {
    const grid = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => ({ center: { x: c * 10, y: r * 10 }, holeDiameterMm: 2.9 })));
    // 3 rows of 3: 2 steps along each row and a 10 mm step down between rows, because every other row is walked backwards.
    expect(sweepLengthMm(grid)).toBeCloseTo(3 * 20 + 2 * 10, 6);
    expect(estimateCutTime(grid)).toEqual(estimateCutTime([...grid].reverse()));
  });

  it('a nonsense setting falls back to the default instead of dividing by zero', () => {
    const e = estimateCutTime(row(10, 5), { cutSpeedMmPerS: 0, holeOverheadSec: -1, travelSpeedMmPerS: Number.NaN, measuredSecondsPerStone: null });
    expect(Number.isFinite(e.seconds)).toBe(true);
    expect(e.seconds).toBeGreaterThan(0);
    expect(sanitizeCutTimeSettings({ cutSpeedMmPerS: 'fast', measuredSecondsPerStone: 0 })).toEqual(DEFAULT_CUT_TIME_SETTINGS);
  });

  it('says it in minutes and hours', () => {
    expect(describeCutTime(10)).toBe('under a minute');
    expect(describeCutTime(540)).toBe('9 min');
    expect(describeCutTime(3900)).toBe('1 h 5 min');
    expect(describeCutTime(7200)).toBe('2 h');
  });
});
