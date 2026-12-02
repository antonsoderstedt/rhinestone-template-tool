/**
 * Arc/wave warp for text polylines ("curved text").
 *
 * Pure geometry transform: takes laid-out text polylines (mm space, as
 * produced by the outline-text or HTV text-layout pipelines) and bends them
 * along a circular arc. Used by both Rhinestone Studio's outline-text
 * generator and HTV Studio's text layers — kept here, not in either studio's
 * app code, so both can share one implementation.
 */

import type { Polyline, PolylinePoint } from '../path/polyline';

export interface WarpPolylinesOnArcOptions {
  /**
   * Bend strength. 0 leaves the text straight (identity transform).
   * Positive values bow the text into a dome/rainbow (ends droop toward the
   * baseline, matching a common "arc up" badge style); negative values bow
   * it into a valley/smile (ends lift away from the baseline). Recommended
   * range is -1..1 — 1 wraps the text across a half circle — but values
   * outside that range are accepted and simply curl tighter.
   */
  curveAmount: number;
}

/** curveAmount = ±1 sweeps the text across this many radians (a half circle). */
const MAX_BEND_RADIANS = Math.PI;

function cloneStraight(polylines: readonly Polyline[]): Polyline[] {
  return polylines.map((polyline) => ({
    points: polyline.points.map((point) => ({ x: point.x, y: point.y })),
    closed: polyline.closed,
  }));
}

/**
 * Groups polylines into text lines: polylines whose vertical extents overlap or touch belong to the same line (touching counts, so parts of one glyph that share an edge are never split into two lines). Returns, for every polyline, the index of
 * its line (lines numbered from the top). Pure and deterministic.
 */
function lineIndexOfEachPolyline(polylines: readonly Polyline[]): number[] {
  const extents = polylines.map((polyline, index) => {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of polyline.points) {
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }
    return { index, minY, maxY };
  });
  const order = [...extents].sort((a, b) => a.minY - b.minY || a.index - b.index);
  const lineOf = new Array<number>(polylines.length).fill(0);
  let line = -1;
  let lineMaxY = -Infinity;
  for (const extent of order) {
    if (line < 0 || extent.minY > lineMaxY) {
      line += 1;
      lineMaxY = extent.maxY;
    } else {
      lineMaxY = Math.max(lineMaxY, extent.maxY);
    }
    lineOf[extent.index] = line;
  }
  return lineOf;
}

/**
 * Bends text polylines along a circular arc.
 *
 * Every line of text is bent on its own arc, measured across that line's own width: a long line and a short line both sweep the same angle,
 * so each keeps its length and none is crushed. (One arc shared by all lines made the lower lines of multi-line text collapse into a blob,
 * because they sat closer to the centre of the circle.) Each point's own y-offset from the line's top is kept as a radial offset, so stroke
 * thickness survives the warp. Lines stay at their own height: the first line is placed exactly as a single line would be, and lines below it
 * keep their distance from it at the centre of the text.
 *
 * @throws if curveAmount is not a finite number.
 */
export function warpPolylinesOnArc(
  polylines: readonly Polyline[],
  options: WarpPolylinesOnArcOptions,
): Polyline[] {
  const { curveAmount } = options;

  if (typeof curveAmount !== 'number' || !isFinite(curveAmount)) {
    throw new Error(`warpPolylinesOnArc: "curveAmount" must be a finite number, got ${curveAmount}.`);
  }

  if (curveAmount === 0 || polylines.length === 0) {
    return cloneStraight(polylines);
  }

  const allPoints = polylines.flatMap((polyline) => polyline.points);
  if (allPoints.length === 0) {
    return cloneStraight(polylines);
  }

  const lineOf = lineIndexOfEachPolyline(polylines);
  const lineCount = Math.max(...lineOf) + 1;
  const globalMinY = Math.min(...allPoints.map((point) => point.y));
  const totalAngleRadians = curveAmount * MAX_BEND_RADIANS;

  // For each line: its own horizontal extent and how far below the top line it starts.
  // One pass: collect each line's points by line index (instead of rescanning every polyline for every line).
  const pointsByLine: PolylinePoint[][] = Array.from({ length: lineCount }, () => []);
  polylines.forEach((polyline, i) => {
    const bucket = pointsByLine[lineOf[i]!]!;
    for (const point of polyline.points) bucket.push(point);
  });
  const lines = pointsByLine.map((points) => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    for (const point of points) {
      if (point.x < minX) minX = point.x;
      if (point.x > maxX) maxX = point.x;
      if (point.y < minY) minY = point.y;
    }
    return { minX, maxX, widthMm: maxX - minX, centerX: (minX + maxX) / 2, dropMm: minY - globalMinY };
  });

  const warpPoint = (point: PolylinePoint, line: number): PolylinePoint => {
    const l = lines[line]!;
    if (l.widthMm <= 0) return { x: point.x, y: point.y };
    // Signed radius: positive for a dome (curveAmount > 0), negative for a valley (curveAmount < 0). Carrying the sign through keeps the
    // point formula below identical for both directions instead of branching.
    const signedRadiusMm = l.widthMm / totalAngleRadians;
    const t = (point.x - l.centerX) / l.widthMm; // -0.5..0.5 across this line
    const theta = t * totalAngleRadians;
    const localY = point.y - l.dropMm;
    const effectiveRadius = signedRadiusMm - localY;
    return {
      x: l.centerX + effectiveRadius * Math.sin(theta),
      y: signedRadiusMm - effectiveRadius * Math.cos(theta) + l.dropMm,
    };
  };

  return polylines.map((polyline, i) => ({
    points: polyline.points.map((point) => warpPoint(point, lineOf[i]!)),
    closed: polyline.closed,
  }));
}
