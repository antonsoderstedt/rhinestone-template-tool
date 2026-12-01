/**
 * Which setup suits an artwork: what the tool picks for a freshly uploaded file, so the first thing the user sees is a good result (ADR 0077).
 *
 * The decision is made from measurements, not taste: how deep the artwork is (is there room for a cluster of large stones inside a row of small ones?)
 * and how much of it is thinner than the stone. Pure and deterministic.
 */

import type { StoneSizeId } from '../types/index';
import { getMinimumCenterDistance, getRecommendedCenterDistance, getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import { analyseFeasibility } from './feasibility';
import type { ArtworkLayer } from './layers';
import type { ArtworkLook } from './artworkTemplate';
import { buildRegionField } from './regionField';
import { STONE_SIZES_SMALL_TO_LARGE } from './autoSize';

export interface ArtworkSetup {
  look: ArtworkLook;
  /** The smaller stone along the edge (two sizes), or null for one size. */
  edgeStoneSize: StoneSizeId | null;
  /** Why: `two-sizes` there is room inside for large stones; `fill` an ordinary fill; `outline` nearly all of it is thinner than a stone. */
  reason: 'two-sizes' | 'fill' | 'outline';
}

/** The smaller stone to put along the edge by default: two steps down (SS10 gets SS6), as far down as there is. Null when nothing is smaller. */
export function defaultEdgeStoneSize(stoneSize: StoneSizeId): StoneSizeId | null {
  const smaller = STONE_SIZES_SMALL_TO_LARGE.slice(0, STONE_SIZES_SMALL_TO_LARGE.indexOf(stoneSize));
  return smaller.length === 0 ? null : smaller[Math.max(0, smaller.length - 2)]!;
}

/** The deepest point of the artwork inside the shapes that get stones (mm from the edge). */
function deepestPoint(layers: readonly ArtworkLayer[]): number {
  let deepest = 0;
  for (const layer of layers) {
    if (layer.role !== 'stones') continue;
    const field = buildRegionField(layer.mask);
    for (let i = 0; i < field.sdf.length; i++) if (field.mask[i] && field.sdf[i]! > deepest) deepest = field.sdf[i]!;
  }
  return deepest;
}

/** Large stones need at least this many pitches of room inside the first row of them for a cluster, or small stones do the whole job. */
const CLUSTER_PITCHES = 1.5;
/** Above this share of the artwork thinner than the stone, with no smaller stone to turn to, only the outline is worth making. */
const OUTLINE_THIN_SHARE = 0.5;

/** The setup for artwork at the size it will be made. Null for an artwork with nothing to fill. */
export function recommendSetup(layers: readonly ArtworkLayer[], options: { stoneSize: StoneSizeId; materialProfileId?: string }): ArtworkSetup | null {
  const { stoneSize, materialProfileId } = options;
  const deepest = deepestPoint(layers);
  if (deepest <= 0) return null;

  const edge = defaultEdgeStoneSize(stoneSize);
  if (edge) {
    // the first row of large stones lies one minimum distance inside the small row (see mixedFill.ts); a cluster needs room beyond that
    const edgeHole = getRecommendedHoleDiameter(edge, materialProfileId);
    const innerHole = getRecommendedHoleDiameter(stoneSize, materialProfileId);
    const firstLargeDepth = edgeHole / 2 + getMinimumCenterDistance(edgeHole / 2, innerHole / 2, materialProfileId);
    if (deepest >= firstLargeDepth + CLUSTER_PITCHES * getRecommendedCenterDistance(stoneSize, materialProfileId)) return { look: 'solid', edgeStoneSize: edge, reason: 'two-sizes' };
  } else {
    const report = analyseFeasibility(layers, { stoneSizes: [stoneSize], materialProfileId });
    const share = report?.perSize[0]?.thinAreaShare ?? 0;
    if (share > OUTLINE_THIN_SHARE) return { look: 'outline', edgeStoneSize: null, reason: 'outline' };
  }
  return { look: 'solid', edgeStoneSize: null, reason: 'fill' };
}
