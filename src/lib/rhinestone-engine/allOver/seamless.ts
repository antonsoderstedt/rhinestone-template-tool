/**
 * Seamless repeat: a sheet of stones that can be laid next to a copy of itself, left, right, above or below, with the pattern carrying on
 * unbroken across the seam (the stones either side are exactly one spacing apart).
 *
 * Works for the lattice patterns (grid, offset rows, diamond dots, diagonal). The sheet is a whole number of repeats wide and tall:
 * - grid: a stone in the middle of every cell, so half a spacing to each edge;
 * - offset rows ("brick"): even rows sit a quarter of a spacing from the left edge and odd rows three quarters, so the stone that would sit on
 *   the seam is kept by the sheet on one side, and the sheet has an even number of rows so the rows alternate across a top/bottom seam too.
 *   That leaves a quarter spacing to one edge, so it needs a spacing of at least two stone widths (the stone must stay inside the sheet).
 *
 * Pure and deterministic. Millimetres. Points are in sheet coordinates (0, 0 is the sheet's corner).
 */

import type { Point } from './allOverShapes';

export type SeamlessPattern = 'grid' | 'hex' | 'diamond' | 'diagonal';
export const SEAMLESS_PATTERNS: readonly SeamlessPattern[] = ['grid', 'hex', 'diamond', 'diagonal'];

export interface SeamlessTile {
  /** The sheet, a whole number of repeats (mm). It is no bigger than the area asked for. */
  widthMm: number;
  heightMm: number;
  columns: number;
  rows: number;
  /** The distance after which the pattern repeats along x and y (mm). */
  repeatXMm: number;
  repeatYMm: number;
  points: Point[];
}

export function isSeamlessPattern(pattern: string): pattern is SeamlessPattern {
  return (SEAMLESS_PATTERNS as readonly string[]).includes(pattern);
}

const EPS = 1e-9;
/**
 * How much bigger than the area a sheet may come out (mm). The sheet size is rounded to a millionth of a millimetre (`round`), so asking for a
 * sheet its own size again can be a few millionths short; ten millionths of slack keeps that request giving the same sheet.
 */
export const FIT_TOLERANCE_MM = 1e-5;
const round = (v: number) => Math.round(v * 1e6) / 1e6;

/**
 * The largest seamless sheet that fits in `widthMm` x `heightMm`, or null when none does (the area is smaller than one repeat, or the spacing is
 * too tight for an offset pattern to stay inside the sheet).
 */
export function seamlessTile(pattern: SeamlessPattern, pitch: number, hole: number, widthMm: number, heightMm: number): SeamlessTile | null {
  let px = pitch;
  let rowStep = pitch;
  let brick = false;
  if (pattern === 'hex') {
    rowStep = (pitch * Math.sqrt(3)) / 2;
    brick = true;
  } else if (pattern === 'diamond') {
    brick = true;
  } else if (pattern === 'diagonal') {
    px = pitch * Math.SQRT2;
    rowStep = pitch / Math.SQRT2;
    brick = true;
  }
  if (!(px > 0) || !(rowStep > 0)) return null;
  // A quarter spacing to one edge (offset patterns) or half a spacing (grid) has to leave room for the stone itself.
  if (brick ? px / 4 < hole / 2 - EPS : px / 2 < hole / 2 - EPS) return null;
  if (rowStep / 2 < hole / 2 - EPS) return null;

  const columns = Math.floor((widthMm + FIT_TOLERANCE_MM) / px);
  let rows = Math.floor((heightMm + FIT_TOLERANCE_MM) / rowStep);
  if (brick) rows -= rows % 2;
  if (columns < 1 || rows < 1) return null;

  const points: Point[] = [];
  for (let r = 0; r < rows; r++) {
    const left = brick ? (r % 2 === 0 ? px / 4 : (3 * px) / 4) : px / 2;
    for (let c = 0; c < columns; c++) points.push({ x: round(left + c * px), y: round((r + 0.5) * rowStep) });
  }
  return { widthMm: round(columns * px), heightMm: round(rows * rowStep), columns, rows, repeatXMm: round(px), repeatYMm: round(brick ? 2 * rowStep : rowStep), points };
}
