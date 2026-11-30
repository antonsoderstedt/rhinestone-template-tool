/**
 * How big an uploaded artwork should be made so it looks good with the chosen stone, instead of a fixed 100 mm that can leave a thin script or a fine
 * logo with half its detail missing (ADR 0075).
 *
 * The artwork is measured (how much of it is thinner than a stone), and the size is the smallest one that keeps the detail, never below the default and never
 * above what fits the mat. When even the biggest size would lose detail with this stone, a smaller stone that does fit is suggested.
 *
 * Pure and deterministic. Lengths in millimetres.
 */

import type { StoneSizeId } from '../types/index';
import { analyseFeasibility } from './feasibility';
import type { ArtworkLayer } from './layers';

/** Stone sizes from the smallest to the largest. */
export const STONE_SIZES_SMALL_TO_LARGE: readonly StoneSizeId[] = ['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'];

export interface AutoSizeOptions {
  stoneSize: StoneSizeId;
  materialProfileId?: string;
  /** The size an artwork that needs nothing special gets, on its longer side. Default 100 mm. */
  defaultLongestSideMm?: number;
  /** The longest side the mat takes. Default 280 mm. */
  maxLongestSideMm?: number;
}

export interface AutoSize {
  widthMm: number;
  heightMm: number;
  /** The stone the size was worked out for: the chosen one, or a smaller one when the chosen one cannot keep the detail on the mat. */
  stoneSize: StoneSizeId;
  /** Why: `default` the artwork needs nothing special, `grown` it was made bigger to keep its detail, `smaller-stone` a smaller stone is needed, `limit` it is as big as fits and still loses detail. */
  reason: 'default' | 'grown' | 'smaller-stone' | 'limit';
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Works out the size from the artwork's layers at any scale (only their proportions and how thin they are matter, measured as they are). */
export function chooseArtworkSize(layers: readonly ArtworkLayer[], options: AutoSizeOptions): AutoSize | null {
  const { stoneSize, materialProfileId, defaultLongestSideMm = 100, maxLongestSideMm = 280 } = options;
  const chosenIndex = Math.max(0, STONE_SIZES_SMALL_TO_LARGE.indexOf(stoneSize));
  // the chosen stone first, then the smaller ones, biggest first
  const candidates = STONE_SIZES_SMALL_TO_LARGE.slice(0, chosenIndex + 1).reverse();
  const report = analyseFeasibility(layers, { stoneSizes: candidates, materialProfileId });
  if (!report) return null;

  const longest = Math.max(report.widthMm, report.heightMm);
  const at = (longestMm: number) => ({ widthMm: round1((report.widthMm * longestMm) / longest), heightMm: round1((report.heightMm * longestMm) / longest) });
  /** The longest side this stone needs: the default if the detail already fits, else the suggested width, rounded up to 10 mm. */
  const needed = (entry: (typeof report.perSize)[number]) => {
    if (entry.verdict === 'good' || entry.suggestedWidthMm === null) return defaultLongestSideMm;
    return Math.max(defaultLongestSideMm, Math.ceil(((entry.suggestedWidthMm * longest) / report.widthMm) / 10) * 10);
  };

  for (const [i, size] of candidates.entries()) {
    const entry = report.perSize.find((e) => e.stoneSize === size)!;
    const longestMm = needed(entry);
    if (longestMm <= maxLongestSideMm) {
      const reason: AutoSize['reason'] = i > 0 ? 'smaller-stone' : longestMm > defaultLongestSideMm ? 'grown' : 'default';
      return { ...at(longestMm), stoneSize: size, reason };
    }
  }
  // not even the smallest stone fits it on the mat: as big as the mat takes, with the stone that was chosen
  return { ...at(maxLongestSideMm), stoneSize, reason: 'limit' };
}
