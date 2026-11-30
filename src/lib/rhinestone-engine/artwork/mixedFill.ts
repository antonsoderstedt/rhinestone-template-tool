/**
 * A solid fill with two stone sizes (ADR 0076): large stones as a honeycomb where there is room for a cluster of them, small stones everywhere else.
 *
 * The small stones follow the outline and every corner, go into parts too narrow for the large ones, and run round the large ones. The first row of large
 * stones lies one minimum distance (between a small and a large stone) inside the edge, so a stone of one size never has to be told about the other: the large
 * stones are laid out on the shape with that band cut off, then the small stones on the shape with a disk cut out round each large stone.
 *
 * Pure and deterministic. Lengths in millimetres.
 */

import { layoutRows, type PlacedStone } from './rowsLayout';
import { relaxFill } from './relax';
import { buildRegionField, type RegionField } from './regionField';

/** A large stone needs this many other large stones close by, or it is left out: a lone stone or a thin row looks worse than small stones. */
const MIN_LARGE_NEIGHBOURS = 3;

export interface SizeSpec {
  holeDiameterMm: number;
  /** The distance between stone centres the fill aims for. */
  pitchMm: number;
  /** The least distance between two stones of this size. */
  minCentreDistanceMm: number;
}

export interface MixedFillOptions {
  /** The small stones along the edge. */
  edge: SizeSpec;
  /** The large stones inside. */
  inner: SizeSpec;
  /** The least distance between a small and a large stone. */
  minCentreDistanceBetweenMm: number;
  /** Give parts thinner than a small stone one row down the middle. Default true. */
  overhang?: boolean;
  exactSpacing?: boolean;
}

export interface SizedStone extends PlacedStone {
  /** Which of the two sizes the stone is. */
  size: 'edge' | 'inner';
}

/** The shape with a band of the given width cut off along its edge: what is left for the stones inside. */
export function shrinkField(field: RegionField, bandMm: number): RegionField {
  const sdf = new Float32Array(field.sdf.length);
  const mask = new Uint8Array(field.mask.length);
  for (let i = 0; i < sdf.length; i++) {
    sdf[i] = field.sdf[i]! - bandMm;
    mask[i] = field.mask[i] && sdf[i]! > 0 ? 1 : 0;
  }
  return { ...field, sdf, mask };
}

/** Leaves out the large stones that stand alone or in a thin row (a stone with fewer than `minNeighbours` others close by), until none such is left. */
function dropStrays(stones: PlacedStone[], pitchMm: number, minNeighbours: number): PlacedStone[] {
  let kept = stones;
  for (let round = 0; round < 3; round++) {
    const reach = pitchMm * 1.3;
    const next = kept.filter((p) => kept.reduce((n, q) => (q !== p && Math.hypot(q.x - p.x, q.y - p.y) < reach ? n + 1 : n), 0) >= minNeighbours);
    if (next.length === kept.length) break;
    kept = next;
  }
  return kept;
}

/** The shape with a disk cut out round every large stone: where the small stones go. */
function roomForSmallStones(field: RegionField, large: readonly PlacedStone[], diskRadiusMm: number): RegionField {
  const mask = new Uint8Array(field.mask);
  const reach = Math.ceil(diskRadiusMm / field.cell) + 1;
  for (const p of large) {
    const col = Math.floor((p.x - field.originX) / field.cell);
    const row = Math.floor((p.y - field.originY) / field.cell);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const c = col + dx;
        const r = row + dy;
        if (c < 0 || r < 0 || c >= field.cols || r >= field.rows) continue;
        const x = field.originX + (c + 0.5) * field.cell;
        const y = field.originY + (r + 0.5) * field.cell;
        if (Math.hypot(x - p.x, y - p.y) < diskRadiusMm) mask[r * field.cols + c] = 0;
      }
    }
  }
  return buildRegionField({ originX: field.originX, originY: field.originY, cell: field.cell, cols: field.cols, rows: field.rows, data: mask });
}

export function layoutMixedSolid(field: RegionField, options: MixedFillOptions): SizedStone[] {
  const { edge, inner, minCentreDistanceBetweenMm } = options;

  // 1. Large stones where there is room for a cluster of them: the first row is one minimum distance inside the edge, as if the small stones lay along it.
  const firstInnerDepth = edge.holeDiameterMm / 2 + minCentreDistanceBetweenMm;
  const insetInner = inner.holeDiameterMm / 2;
  const innerField = shrinkField(field, firstInnerDepth - insetInner);
  const laid = layoutRows(innerField, {
    holeDiameterMm: inner.holeDiameterMm,
    pitchMm: inner.pitchMm,
    minCentreDistanceMm: inner.minCentreDistanceMm,
    rows: 1,
    overhang: false,
    fillRemainder: true,
    latticeClearance: 0.92,
  });
  const relaxed = relaxFill(innerField, laid, {
    pitchMm: inner.pitchMm,
    minCentreDistanceMm: inner.minCentreDistanceMm,
    insetMm: insetInner,
    ...(options.exactSpacing ? { spread: 1 } : {}),
  });
  const large = dropStrays(relaxed, inner.pitchMm, MIN_LARGE_NEIGHBOURS);

  // 2. Small stones: a clean row along the edge, then a fill of everything else, which is the shape with a disk cut out round each large stone. A small stone is at
  // least half a hole inside that cut-out edge, so it is a whole minimum distance from every large stone; the edge row is kept as it is, so that it is as clean as without large stones.
  const edgeRow = layoutRows(field, {
    holeDiameterMm: edge.holeDiameterMm,
    pitchMm: edge.pitchMm,
    minCentreDistanceMm: edge.minCentreDistanceMm,
    rows: 1,
    overhang: options.overhang ?? true,
    fillRemainder: false,
  });
  const diskRadius = Math.max(0, minCentreDistanceBetweenMm - edge.holeDiameterMm / 2);
  const roomField = roomForSmallStones(field, large, diskRadius);
  const fillStart = layoutRows(roomField, {
    holeDiameterMm: edge.holeDiameterMm,
    pitchMm: edge.pitchMm,
    minCentreDistanceMm: edge.minCentreDistanceMm,
    rows: 0,
    overhang: false,
    fillRemainder: true,
    latticeClearance: 0.92,
  });
  const fill = relaxFill(roomField, fillStart, {
    pitchMm: edge.pitchMm,
    minCentreDistanceMm: edge.minCentreDistanceMm,
    insetMm: edge.holeDiameterMm / 2,
    ...(options.exactSpacing ? { spread: 1 } : {}),
  })
    // the edge row stays exactly as it is: the fill gives way to it, not the other way round
    .filter((p) => !edgeRow.some((e) => Math.hypot(e.x - p.x, e.y - p.y) < edge.minCentreDistanceMm - 1e-6))
    .filter((p) => !large.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < minCentreDistanceBetweenMm - 1e-6));
  const small = [...edgeRow, ...fill].filter((p) => !large.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < minCentreDistanceBetweenMm - 1e-6));

  return [
    ...small.map((p): SizedStone => ({ ...p, size: 'edge' })),
    ...large.map((p): SizedStone => ({ ...p, size: 'inner' })),
  ];
}
