import type { Point, RhinestoneTemplate, Stone, StoneSizeId } from '../types/index';
import { createAllOverTemplate } from '../allOver/allOverTemplate';
import { createRhinestoneTemplate } from '../template/createTemplate';
import { getDefaultMaterialProfile, getMinimumCenterDistance, getMinimumEdgeSpacingMm, getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import { getDensitySpacing, type DensityPreset } from '../spacing/density';

/**
 * Repeatable sheets (ADR 0072, step 2): a design the size of one sheet of flock (about 290 x 290 mm), cut once and pressed again and again,
 * edge to edge, to cover a larger area. Every stone keeps far enough from the sheet's edge for the material round its hole, and the layout is
 * fitted to the sheet, so that a copy of the sheet next to it (or another sheet made the same way) meets it at a legal distance with a gap close
 * to the pitch. A fade is not repeatable and is refused. Pure and deterministic; sizes in millimetres.
 */

export type SheetPattern = 'grid' | 'hex' | 'diagonal' | 'scatter';
export const SHEET_PATTERNS: readonly SheetPattern[] = ['grid', 'hex', 'diagonal', 'scatter'];

export const DEFAULT_SHEET_MM = 290;
/** The largest side of a sheet: a sheet bigger than this would not go in a cutter (and would take the browser long to draw). */
export const MAX_SHEET_MM = 620;

export interface CreateSheetOptions {
  holeDiameterMm?: number;
  stoneSize: StoneSizeId;
  pattern: SheetPattern;
  densityPreset?: DensityPreset;
  customSpacingMm?: number;
  seed?: number;
  widthMm?: number;
  heightMm?: number;
  materialProfileId?: string;
}

export interface RepeatableSheet {
  pattern: SheetPattern;
  stoneSize: StoneSizeId;
  widthMm: number;
  heightMm: number;
  /** The stones' centres in the sheet's own coordinates: (0, 0) is its upper left corner, y down. */
  points: Point[];
  /** The template (stones with their holes), drawn with the usual 10 mm page margin round the sheet. */
  template: RhinestoneTemplate;
  /** The spacing asked for, and the spacing of the lattice once it is fitted to the sheet (a little wider, never narrower). */
  pitchMm: number;
  fittedPitchMm: number;
  /** How far in from every edge no stone goes. */
  marginMm: number;
  stoneCount: number;
  stonesPerCm2: number;
  /** The material profile the sheet was made for: the seam check and the repeated template use the same one. */
  materialProfileId: string;
}

/** Where the sheet's corner is in a template (the same page margin the other generators use). */
const ORIGIN = 10;
const round = (v: number) => Math.round(v * 1e4) / 1e4;

function resolve(options: CreateSheetOptions) {
  const hole = options.holeDiameterMm ?? getRecommendedHoleDiameter(options.stoneSize, options.materialProfileId);
  if (!Number.isFinite(hole) || hole <= 0) throw new RangeError('Invalid hole diameter');
  const minCentre = getMinimumCenterDistance(hole / 2, hole / 2, options.materialProfileId);
  const pitch = Math.max(
    minCentre,
    getDensitySpacing({ stoneSize: options.stoneSize, materialProfileId: options.materialProfileId, preset: options.densityPreset ?? 'airy', customSpacingMm: options.customSpacingMm }).spacingMm,
  );
  // The material round a hole: its radius and the least bridge of material the profile asks for. Half a pitch is better still when there is room,
  // because then the gap across a join is a pitch.
  const margin = Math.max(pitch / 2, hole / 2 + getMinimumEdgeSpacingMm(options.materialProfileId));
  return { hole, minCentre, pitch, margin };
}

/** `count` positions from `from` to `to` (inclusive) that are at least `step` apart: as many as fit, spread evenly. */
function fitted(from: number, to: number, step: number): number[] {
  const span = to - from;
  const count = Math.floor(span / step + 1e-9) + 1;
  if (count <= 1) return [from + span / 2];
  return Array.from({ length: count }, (_, i) => from + (span * i) / (count - 1));
}

function gridPoints(w: number, h: number, m: number, pitch: number): { points: Point[]; fitted: number } {
  const xs = fitted(m, w - m, pitch);
  const ys = fitted(m, h - m, pitch);
  const points: Point[] = [];
  for (const y of ys) for (const x of xs) points.push({ x, y });
  return { points, fitted: Math.max(xs.length > 1 ? xs[1]! - xs[0]! : pitch, ys.length > 1 ? ys[1]! - ys[0]! : pitch) };
}

function hexPoints(w: number, h: number, m: number, pitch: number): { points: Point[]; fitted: number } {
  const xs = fitted(m, w - m, pitch);
  const px = xs.length > 1 ? xs[1]! - xs[0]! : pitch;
  const ys = fitted(m, h - m, (pitch * Math.sqrt(3)) / 2);
  const points: Point[] = [];
  ys.forEach((y, row) => {
    if (row % 2 === 0) for (const x of xs) points.push({ x, y });
    else for (const x of xs) if (x + px / 2 <= w - m + 1e-9) points.push({ x: x + px / 2, y });
  });
  return { points, fitted: px };
}

function diagonalPoints(w: number, h: number, m: number, pitch: number): { points: Point[]; fitted: number } {
  const step = pitch / Math.SQRT2;
  const xs = fitted(m, w - m, step);
  const ys = fitted(m, h - m, step);
  const points: Point[] = [];
  ys.forEach((y, j) => xs.forEach((x, i) => { if ((i + j) % 2 === 0) points.push({ x, y }); }));
  const sx = xs.length > 1 ? xs[1]! - xs[0]! : step;
  const sy = ys.length > 1 ? ys[1]! - ys[0]! : step;
  return { points, fitted: Math.hypot(sx, sy) };
}

export function createRepeatableSheet(options: CreateSheetOptions): RepeatableSheet {
  if ((options.pattern as string) === 'fade') throw new Error('A fade does not repeat: it is dense at one side and sparse at the other, so copies of it side by side would show a jump. Use a fade for one zone of its own.');
  if (!SHEET_PATTERNS.includes(options.pattern)) throw new Error(`createRepeatableSheet: unknown pattern "${String(options.pattern)}".`);
  const w = options.widthMm ?? DEFAULT_SHEET_MM;
  const h = options.heightMm ?? DEFAULT_SHEET_MM;
  if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) throw new Error(`createRepeatableSheet: the sheet size must be positive numbers, got ${w} x ${h}.`);
  if (w > MAX_SHEET_MM || h > MAX_SHEET_MM) throw new Error(`createRepeatableSheet: a sheet this large (${w} x ${h} mm) does not go in a cutter; the largest side is ${MAX_SHEET_MM} mm.`);

  const { hole, pitch, margin } = resolve(options);
  const materialProfileId = options.materialProfileId ?? getDefaultMaterialProfile().id;
  if (w < 2 * margin + 2 * pitch || h < 2 * margin + 2 * pitch) throw new Error(`createRepeatableSheet: a sheet of ${w} x ${h} mm is too small for stones of this size (at least ${Math.ceil(2 * margin + 2 * pitch)} mm each way).`);

  let points: Point[];
  let fittedPitch = pitch;
  if (options.pattern === 'scatter') {
    // Poisson-disc over the sheet less its margin; the margin makes every pair across a join at least a pitch apart.
    const base = createAllOverTemplate({
      id: 'sheet-scatter',
      name: 'Sheet scatter',
      widthMm: w - 2 * margin,
      heightMm: h - 2 * margin,
      stoneSize: options.stoneSize,
      pattern: 'scatter',
      densityPreset: 'custom',
      customSpacingMm: pitch,
      seed: options.seed,
      marginMm: 0,
      materialProfileId: options.materialProfileId,
    });
    points = base.stones.map((s) => ({ x: s.center.x - ORIGIN + margin, y: s.center.y - ORIGIN + margin }));
  } else {
    const made = options.pattern === 'grid' ? gridPoints(w, h, margin, pitch) : options.pattern === 'hex' ? hexPoints(w, h, margin, pitch) : diagonalPoints(w, h, margin, pitch);
    points = made.points;
    fittedPitch = made.fitted;
  }
  points = points.map((p) => ({ x: round(p.x), y: round(p.y) }));

  const stones: Stone[] = points.map((p, i) => ({
    id: `${options.stoneSize.toLowerCase()}-sheet-${i + 1}`,
    center: { x: round(ORIGIN + p.x), y: round(ORIGIN + p.y) },
    stoneSize: options.stoneSize,
    holeDiameterMm: hole,
    metadata: { placement: options.pattern },
  }));
  const template = createRhinestoneTemplate({
    id: 'repeatable-sheet',
    name: 'Repeatable sheet',
    stones,
    widthMm: w,
    heightMm: h,
    metadata: { generatedBy: 'createRepeatableSheet', pattern: options.pattern, stoneSize: options.stoneSize, sheetWidthMm: w, sheetHeightMm: h, resolvedSpacingMm: pitch, seed: options.seed ?? 1, materialProfileId },
  });
  return {
    pattern: options.pattern,
    stoneSize: options.stoneSize,
    widthMm: w,
    heightMm: h,
    points,
    template,
    pitchMm: pitch,
    fittedPitchMm: Math.max(pitch, fittedPitch),
    marginMm: margin,
    stoneCount: points.length,
    stonesPerCm2: (points.length / (w * h)) * 100,
    materialProfileId,
  };
}

// ─── Joins ────────────────────────────────────────────────────────────────────

export type JoinSide = 'right' | 'below';

function nearest(p: Point, others: readonly Point[]): number {
  let best = Infinity;
  for (const q of others) {
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < best) best = d;
  }
  return best;
}

/** The sheet `b` placed to the right of or below `a` (its corner touching): the points of `b` in `a`'s coordinates. */
function placed(a: Pick<RepeatableSheet, 'widthMm' | 'heightMm'>, b: Pick<RepeatableSheet, 'points'>, side: JoinSide): Point[] {
  return b.points.map((p) => (side === 'right' ? { x: p.x + a.widthMm, y: p.y } : { x: p.x, y: p.y + a.heightMm }));
}

/**
 * The shortest distance between a stone of `a` and a stone of `b` when `b` is pressed to the right of (or below) `a`, edges touching, the top (or
 * the left) edges level. Works for any two sheets, turned or not: it only looks at the stones near the join.
 */
export function seamAcrossJoin(a: RepeatableSheet, b: RepeatableSheet, side: JoinSide): number {
  const band = Math.max(a.pitchMm, b.pitchMm) * 3;
  const nearA = a.points.filter((p) => (side === 'right' ? p.x > a.widthMm - band : p.y > a.heightMm - band));
  const nearB = placed(a, b, side).filter((p) => (side === 'right' ? p.x < a.widthMm + band : p.y < a.heightMm + band));
  let best = Infinity;
  for (const p of nearA) best = Math.min(best, nearest(p, nearB));
  return best;
}

export interface SeamCheck {
  /** The shortest distance across a join of the sheet with a copy of itself (right, below and the diagonal). */
  minAcrossMm: number;
  /** For a stone at a join: the distance to the nearest stone across it, as a multiple of the pitch (mean and largest). 1 is a gap like the rest. */
  meanGapRatio: number;
  maxGapRatio: number;
  /** Whether no stone is closer to another across the join than a stone can be cut. */
  ok: boolean;
}

/** Checks the join of a sheet with copies of itself pressed to its right and below it. */
export function checkSheetSeam(sheet: RepeatableSheet): SeamCheck {
  const minCentre = (() => {
    const hole = sheet.template.stones[0]?.holeDiameterMm ?? getRecommendedHoleDiameter(sheet.stoneSize, sheet.materialProfileId);
    return getMinimumCenterDistance(hole / 2, hole / 2, sheet.materialProfileId);
  })();
  const band = sheet.pitchMm * 1.5;
  let min = Infinity;
  const ratios: number[] = [];
  for (const side of ['right', 'below'] as const) {
    const near = sheet.points.filter((p) => (side === 'right' ? p.x > sheet.widthMm - band : p.y > sheet.heightMm - band));
    const neighbour = placed(sheet, sheet, side).filter((p) => (side === 'right' ? p.x < sheet.widthMm + band : p.y < sheet.heightMm + band));
    for (const p of near) {
      const d = nearest(p, neighbour);
      min = Math.min(min, d);
      ratios.push(d / sheet.pitchMm);
    }
  }
  // The corner: the copy diagonally below and to the right.
  const corner = sheet.points.filter((p) => p.x > sheet.widthMm - band && p.y > sheet.heightMm - band);
  const cornerCopy = sheet.points.filter((p) => p.x < band && p.y < band).map((p) => ({ x: p.x + sheet.widthMm, y: p.y + sheet.heightMm }));
  for (const p of corner) min = Math.min(min, nearest(p, cornerCopy));
  const mean = ratios.length ? ratios.reduce((s, r) => s + r, 0) / ratios.length : 1;
  return { minAcrossMm: min, meanGapRatio: mean, maxGapRatio: ratios.length ? Math.max(...ratios) : 1, ok: min >= minCentre - 1e-6 };
}

// ─── Repeating ────────────────────────────────────────────────────────────────

export interface RepeatedSheets {
  widthMm: number;
  heightMm: number;
  points: Point[];
  template: RhinestoneTemplate;
}

/** The sheet pressed `columns` x `rows` times, edge to edge: for the 3 x 3 preview, and for counting what a larger area takes. */
export function repeatSheet(sheet: RepeatableSheet, columns: number, rows: number): RepeatedSheets {
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1 || columns * rows > 400) {
    throw new Error(`repeatSheet: columns and rows must be whole numbers of at least 1 (at most 400 sheets in all), got ${columns} x ${rows}.`);
  }
  const points: Point[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) for (const p of sheet.points) points.push({ x: p.x + c * sheet.widthMm, y: p.y + r * sheet.heightMm });
  }
  const hole = sheet.template.stones[0]?.holeDiameterMm ?? getRecommendedHoleDiameter(sheet.stoneSize, sheet.materialProfileId);
  const stones: Stone[] = points.map((p, i) => ({
    id: `${sheet.stoneSize.toLowerCase()}-sheets-${i + 1}`,
    center: { x: round(ORIGIN + p.x), y: round(ORIGIN + p.y) },
    stoneSize: sheet.stoneSize,
    holeDiameterMm: hole,
    metadata: { placement: sheet.pattern },
  }));
  const widthMm = columns * sheet.widthMm;
  const heightMm = rows * sheet.heightMm;
  const template = createRhinestoneTemplate({
    id: 'repeated-sheets',
    name: 'Repeated sheets',
    stones,
    widthMm,
    heightMm,
    metadata: { generatedBy: 'repeatSheet', pattern: sheet.pattern, stoneSize: sheet.stoneSize, columns, rows, materialProfileId: sheet.materialProfileId },
  });
  return { widthMm, heightMm, points, template };
}

// ─── Ready sheets ─────────────────────────────────────────────────────────────

export interface ReadySheet {
  id: string;
  label: string;
  description: string;
  pattern: SheetPattern;
  densityPreset: DensityPreset;
}

const PATTERN_LABEL: Record<SheetPattern, string> = { grid: 'Grid', hex: 'Offset rows', diagonal: 'Diagonal', scatter: 'Scatter' };
const PATTERN_TEXT: Record<SheetPattern, string> = {
  grid: 'Straight rows and columns.',
  hex: 'Every second row shifted by half a stone: the most even cover.',
  diagonal: 'A grid turned 45 degrees.',
  scatter: 'Evenly spread at random, like sparkle dust.',
};
const DENSITY_LABEL: Partial<Record<DensityPreset, string>> = { dense: 'dense', standard: 'medium', airy: 'sparse' };

/** The ready sheets to choose from: the four patterns in three densities. */
export const READY_SHEETS: readonly ReadySheet[] = SHEET_PATTERNS.flatMap((pattern) =>
  (['dense', 'standard', 'airy'] as const).map((densityPreset) => ({
    id: `${pattern}-${densityPreset}`,
    label: `${PATTERN_LABEL[pattern]}, ${DENSITY_LABEL[densityPreset]}`,
    description: PATTERN_TEXT[pattern],
    pattern,
    densityPreset,
  })),
);
