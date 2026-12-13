/**
 * How long the cutter takes for a template: every hole is a small circle to cut, plus the moves between them.
 *
 * An estimate, not a measurement: the speeds are typical for a hobby cutter and are inputs the owner can change; with a measured
 * "seconds per stone" (timed on a test patch) the estimate is simply that times the stones. The path between holes is a row-by-row
 * sweep (every other row backwards), which is what a cutter's own path optimiser does about as well for an even pattern.
 *
 * Pure and deterministic. Lengths in millimetres, times in seconds.
 */

export interface CutTimeSettings {
  /** How fast the blade follows a curve (mm per second). */
  cutSpeedMmPerS: number;
  /** Per hole: the blade lifts, turns, drops and gets up to speed (seconds). */
  holeOverheadSec: number;
  /** How fast the blade carriage moves between holes (mm per second). */
  travelSpeedMmPerS: number;
  /** Seconds per stone timed on the owner's own cutter; when set it replaces the model. */
  measuredSecondsPerStone: number | null;
}

export const DEFAULT_CUT_TIME_SETTINGS: CutTimeSettings = {
  cutSpeedMmPerS: 40,
  holeOverheadSec: 0.25,
  travelSpeedMmPerS: 150,
  measuredSecondsPerStone: null,
};

export interface CutTimeStone {
  center: { x: number; y: number };
  holeDiameterMm: number;
}

export interface CutTimeEstimate {
  stones: number;
  /** The length of all the circles (mm). */
  cutLengthMm: number;
  /** The length of the moves between holes (mm). */
  travelMm: number;
  seconds: number;
  minutes: number;
  basis: 'estimated' | 'measured';
}

const positive = (value: number, fallback: number) => (Number.isFinite(value) && value > 0 ? value : fallback);

/** The length of a row-by-row sweep through the points (every other row walked backwards). */
export function sweepLengthMm(stones: ReadonlyArray<CutTimeStone>): number {
  if (stones.length < 2) return 0;
  const bandMm = Math.max(5, 2 * Math.max(...stones.map((s) => s.holeDiameterMm)));
  const banded = stones.map((s) => ({ x: s.center.x, y: s.center.y, band: Math.floor(s.center.y / bandMm) }));
  // Every other row that has stones is walked backwards (by its place among the rows, not its number, so an empty row does not break the turn).
  const rank = new Map([...new Set(banded.map((b) => b.band))].sort((a, b) => a - b).map((band, i) => [band, i]));
  const order = banded.sort((a, b) => a.band - b.band || (rank.get(a.band)! % 2 === 0 ? a.x - b.x : b.x - a.x) || a.y - b.y);
  let length = 0;
  for (let i = 1; i < order.length; i++) length += Math.hypot(order[i]!.x - order[i - 1]!.x, order[i]!.y - order[i - 1]!.y);
  return length;
}

export function estimateCutTime(stones: ReadonlyArray<CutTimeStone>, settings: CutTimeSettings = DEFAULT_CUT_TIME_SETTINGS): CutTimeEstimate {
  const cutLengthMm = stones.reduce((sum, s) => sum + Math.PI * s.holeDiameterMm, 0);
  const travelMm = sweepLengthMm(stones);
  const measured = settings.measuredSecondsPerStone;
  if (measured !== null && Number.isFinite(measured) && measured > 0) {
    const seconds = stones.length * measured;
    return { stones: stones.length, cutLengthMm, travelMm, seconds, minutes: seconds / 60, basis: 'measured' };
  }
  const d = DEFAULT_CUT_TIME_SETTINGS;
  const seconds = stones.length * positive(settings.holeOverheadSec, d.holeOverheadSec)
    + cutLengthMm / positive(settings.cutSpeedMmPerS, d.cutSpeedMmPerS)
    + travelMm / positive(settings.travelSpeedMmPerS, d.travelSpeedMmPerS);
  return { stones: stones.length, cutLengthMm, travelMm, seconds, minutes: seconds / 60, basis: 'estimated' };
}

/** "9 min", "1 h 5 min", "under a minute". */
export function describeCutTime(seconds: number): string {
  if (seconds < 30) return stonesFree(seconds);
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const stonesFree = (seconds: number) => (seconds <= 0 ? '0 min' : 'under a minute');
