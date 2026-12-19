/**
 * "All over" templates: stones covering a whole area (a jeans leg, a pocket, a jacket back) in a pattern, rather than the shape
 * of a word or a picture.
 *
 * Patterns: a square grid, a hex grid (rows offset by half), a diagonal grid, an open diamond lattice, an even random scatter, a hex grid
 * that thins out from one side, parallel and wavy lines, rows that follow the edge, and rings that thin out from the middle or the edge.
 * Any pattern can carry a few "accent" stones of another size. Every stone is at least the material's minimum centre distance from every other, so any of them
 * can be cut. The scatter is "random" but seeded: the same seed gives the same stones, as everything in the engine does.
 *
 * Pure. Lengths in millimetres.
 */

import type { RhinestoneTemplate, Stone, StoneSizeId } from '../types/index';
import { createRhinestoneTemplate } from '../template/createTemplate';
import { getDensitySpacing, type DensityPreset } from '../spacing/density';
import { getMinimumCenterDistance, getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import { findPrint, garmentPrint } from './garmentPrints';
import { isSeamlessPattern, seamlessTile } from './seamless';
import { filterKeepClear, keepClearOf } from './allOverShapes';
import { motifPoints, type MotifFill, type MotifId, type MotifLayout } from './motifs';
import { borderPoints, enforceMinDistance, linePoints, pickAccents, radialPoints, scatterPoints, seededRandom, type Point } from './allOverShapes';

export type AllOverPattern = 'grid' | 'hex' | 'diagonal' | 'diamond' | 'scatter' | 'fade' | 'lines' | 'waves' | 'border' | 'radial' | 'motifs';

export const ALL_OVER_PATTERNS: ReadonlyArray<{ id: AllOverPattern; label: string; description: string }> = [
  { id: 'grid', label: 'Grid', description: 'Straight rows and columns.' },
  { id: 'hex', label: 'Offset rows', description: 'Every second row shifted by half a stone: the most even cover.' },
  { id: 'diagonal', label: 'Diagonal', description: 'A grid turned 45 degrees.' },
  { id: 'diamond', label: 'Diamond dots', description: 'Every second row shifted by half a stone, with the rows as far apart as the stones in a row: an open diamond lattice.' },
  { id: 'scatter', label: 'Scatter', description: 'Evenly spread at random, like sparkle dust.' },
  { id: 'fade', label: 'Fade', description: 'Close together at one side, thinning out towards the other.' },
  { id: 'lines', label: 'Lines', description: 'Parallel lines of stones: across, down or at an angle.' },
  { id: 'waves', label: 'Waves', description: 'Lines that swing from side to side.' },
  { id: 'border', label: 'Border', description: 'One or more rows of stones following the edge of the area.' },
  { id: 'motifs', label: 'Motifs', description: 'A shape (a heart, a star, a butterfly, a flower...) repeated over the area.' },
  { id: 'radial', label: 'Rings', description: 'Rings round the middle, close together in the middle and thinning out (or the other way round).' },
];

/** Which side a fade starts from (where the stones are closest together). */
export type AllOverFadeFrom = 'top' | 'bottom' | 'left' | 'right';

/** The choices that only some patterns use. Every one is optional; a pattern ignores the ones that are not its own. */
export interface AllOverStyle {
  printId?: string;
  printVertical?: boolean;
  printOffset?: boolean;
  printMirror?: boolean;
  printScale?: number;
  /** `lines` and `waves`: the direction of the lines in degrees (0 across, 90 down, 45 and 135 diagonal). Default 0. */
  lineAngleDeg?: number;
  /** `lines` and `waves`: the distance between two lines (mm). Default twice the stone spacing. */
  lineGapMm?: number;
  /** `waves`: how far a line swings to each side (mm). Default 6. */
  waveAmplitudeMm?: number;
  /** `waves`: the length of one wave (mm). Default 40. */
  waveLengthMm?: number;
  /** `border`: how many rows follow the edge (1 to 8). Default 2. */
  borderRows?: number;
  /** `radial`: closest together at the middle or at the edge. Default the middle. */
  radialFrom?: 'center' | 'edge';
  /** `fade`: the side it starts from. Default the top. */
  fadeFrom?: AllOverFadeFrom;
  /** Strips along the sides of the area where no stone centre sits, in mm from that side (a seam, a hem): 0 or missing for none. */
  keepClearLeftMm?: number;
  keepClearRightMm?: number;
  keepClearTopMm?: number;
  keepClearBottomMm?: number;
  /** Lattice patterns (grid, offset rows, diamond, diagonal): a sheet that can be laid next to a copy of itself with the pattern carrying on across the seam. */
  seamless?: boolean;
  /** `motifs`: which shapes (one or more; several are mixed at random). Default a heart. */
  motifs?: MotifId[];
  /** `motifs`: how the copies are laid out. Default offset rows. */
  motifLayout?: MotifLayout;
  /** `motifs`: how big a motif is, the width of the circle it fits (mm). Default 30. */
  motifSizeMm?: number;
  /** `motifs`: the space between two motifs (mm). Default 10. */
  motifGapMm?: number;
  /** `motifs`: only the outline, or the inside filled with stones too. Default the outline. */
  motifFill?: MotifFill;
  /** `motifs`: each is turned by a random angle up to this far either way (0 to 180 degrees). Default 0. */
  motifTiltDeg?: number;
  /** `motifs`: each is bigger or smaller by up to this share of its size (0 to 0.5). Default 0. */
  motifSizeJitter?: number;
  /** `fade` and `radial`: how many times wider the spacing is where it is thinnest than where it is closest (1 to 8). Default 2. */
  fadeRatio?: number;
  /** Any pattern: a second stone size sprinkled among the others. Not used when it is the same as the main size. */
  accentSize?: StoneSizeId;
  /** The share of stones that are accents, 0 to 0.3. Default 0.08 when an accent size is set. */
  accentShare?: number;
}

/** More stones than this is refused: it would take hours to cut and the browser long to draw. */
export const ALL_OVER_MAX_STONES = 40000;

export interface CreateAllOverTemplateOptions {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  stoneSize: StoneSizeId;
  pattern: AllOverPattern;
  densityPreset?: DensityPreset;
  customSpacingMm?: number;
  /** Used by `scatter` (and the small jitter-free choices of the others). Default 1. */
  seed?: number;
  /** Space kept clear at the edge of the area (mm), so no stone sits on the seam. Default: half a hole. */
  marginMm?: number;
  /** For `fade`: how many times wider the spacing is at the bottom than at the top. Default 2. */
  fadeRatio?: number;
  /** The choices of the patterns that have some (lines, waves, border, rings, fade direction) and the accent stones. */
  style?: AllOverStyle;
  materialProfileId?: string;
}

function gridPoints(width: number, height: number, pitch: number, offsetRows: boolean, squareRows = false): Point[] {
  const points: Point[] = [];
  const rowStep = offsetRows && !squareRows ? (pitch * Math.sqrt(3)) / 2 : pitch;
  let row = 0;
  for (let y = 0; y <= height + 1e-9; y += rowStep, row++) {
    const shift = offsetRows && row % 2 === 1 ? pitch / 2 : 0;
    for (let x = shift; x <= width + 1e-9; x += pitch) points.push({ x, y });
  }
  return points;
}

/** A square grid turned 45 degrees: the points of a grid of spacing `pitch / sqrt(2)` on a checkerboard. */
function diagonalPoints(width: number, height: number, pitch: number): Point[] {
  const step = pitch / Math.SQRT2;
  const points: Point[] = [];
  let row = 0;
  for (let y = 0; y <= height + 1e-9; y += step, row++) {
    for (let x = row % 2 === 0 ? 0 : step; x <= width + 1e-9; x += step * 2) points.push({ x, y });
  }
  return points;
}

/** Offset rows whose spacing grows from `pitch` at the top to `pitch * ratio` at the bottom. */
function fadePoints(width: number, height: number, pitch: number, ratio: number, minCentre: number): Point[] {
  const points: Point[] = [];
  let y = 0;
  let row = 0;
  while (y <= height + 1e-9) {
    const along = height > 0 ? y / height : 0;
    const local = pitch * (1 + (ratio - 1) * along);
    const shift = row % 2 === 1 ? local / 2 : 0;
    for (let x = shift; x <= width + 1e-9; x += local) points.push({ x, y });
    // Rows are a hex step apart, but never closer than a stone can sit to the row above.
    y += Math.max(minCentre, (local * Math.sqrt(3)) / 2);
    row++;
  }
  return points;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const finiteOr = (value: number | undefined, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

/** The hole, the least two such holes can be apart, and the spacing a pattern is built on, for a stone size and density. */
export function resolveAllOverSpacing(stoneSize: StoneSizeId, densityPreset: DensityPreset | undefined, customSpacingMm: number | undefined, materialProfileId?: string) {
  const hole = getRecommendedHoleDiameter(stoneSize, materialProfileId);
  const minCentre = getMinimumCenterDistance(hole / 2, hole / 2, materialProfileId);
  const pitch = Math.max(
    minCentre,
    getDensitySpacing({ stoneSize, materialProfileId, preset: densityPreset ?? 'airy', customSpacingMm }).spacingMm,
  );
  return { hole, minCentre, pitch };
}

/**
 * Turns some of the points into accent stones of another size (the style's `accentSize` and `accentShare`) and leaves out the ordinary stones
 * that would sit too near an accent. Returns the points that stay and, for each, whether it is an accent. Without an accent size (or the same
 * as the main one, or a share of 0) nothing changes.
 */
export function applyAccents(
  points: Point[],
  options: { stoneSize: StoneSizeId; style?: AllOverStyle; pitch: number; seed?: number; materialProfileId?: string },
): { points: Point[]; isAccent: boolean[]; accentSize?: StoneSizeId; accentHoleMm: number } {
  const { stoneSize, style, pitch, materialProfileId } = options;
  const hole = getRecommendedHoleDiameter(stoneSize, materialProfileId);
  const accentSize = style?.accentSize && style.accentSize !== stoneSize ? style.accentSize : undefined;
  const none = { points, isAccent: points.map(() => false), accentSize, accentHoleMm: hole };
  if (!accentSize) return none;
  const accentHole = getRecommendedHoleDiameter(accentSize, materialProfileId);
  const share = clamp(finiteOr(style?.accentShare, 0.08), 0, 0.3);
  if (!(share > 0)) return { ...none, accentHoleMm: accentHole };
  const apart = getMinimumCenterDistance(hole / 2, accentHole / 2, materialProfileId);
  const accentApart = Math.max(getMinimumCenterDistance(accentHole / 2, accentHole / 2, materialProfileId), pitch * 2, (pitch * 0.5) / Math.sqrt(share));
  const flags = pickAccents(points, share, accentApart, seededRandom((options.seed ?? 1) + 7919));
  // Accents are put in buckets `apart` wide, so a stone is only measured against the accents in its own and the eight neighbouring buckets.
  const cell = Math.max(apart, 1e-6);
  const buckets = new Map<string, Point[]>();
  points.forEach((p, i) => {
    if (!flags[i]) return;
    const k = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`;
    const list = buckets.get(k);
    if (list) list.push(p);
    else buckets.set(k, [p]);
  });
  const nearAccent = (p: Point) => {
    const cx = Math.floor(p.x / cell);
    const cy = Math.floor(p.y / cell);
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        for (const a of buckets.get(`${x},${y}`) ?? []) {
          if (Math.hypot(a.x - p.x, a.y - p.y) < apart + 5e-4) return true;
        }
      }
    }
    return false;
  };
  const keep = points.map((p, i) => flags[i] || !nearAccent(p));
  return { points: points.filter((_, i) => keep[i]), isAccent: flags.filter((_, i) => keep[i]), accentSize, accentHoleMm: accentHole };
}

export function createAllOverTemplate(options: CreateAllOverTemplateOptions): RhinestoneTemplate {
  const { id, name, widthMm, heightMm, stoneSize, pattern, materialProfileId } = options;
  if (!(widthMm > 0) || !(heightMm > 0) || !Number.isFinite(widthMm) || !Number.isFinite(heightMm)) {
    throw new Error(`createAllOverTemplate: width and height must be positive numbers, got ${widthMm} x ${heightMm}.`);
  }
  const style = options.style ?? {};
  const { hole, minCentre, pitch } = resolveAllOverSpacing(stoneSize, options.densityPreset, options.customSpacingMm, materialProfileId);
  if (style.printId) {
    const design = findPrint(style.printId);
    if (!design) throw new RangeError('Unknown garment print.');
    const result = garmentPrint({
      design, widthMm, heightMm, stoneSize, pitch, materialProfileId, seed: options.seed,
      accentSize: style.accentSize, vertical: style.printVertical, offset: style.printOffset, mirror: style.printMirror, scale: style.printScale,
    });
    return createRhinestoneTemplate({
      id, name, widthMm, heightMm, stones: result.stones,
      metadata: {
        generatedBy: 'createAllOverTemplate', pattern, printId: design.id, stoneSize,
        areaWidthMm: widthMm, areaHeightMm: heightMm, resolvedSpacingMm: result.pitch,
        repeatStepX: result.stepX, repeatStepY: result.stepY, seed: options.seed ?? 1,
        materialProfileId: materialProfileId ?? 'magic-flock-cricut-maker',
      },
    });
  }
  const margin = options.marginMm ?? hole / 2;
  const width = Math.max(0, widthMm - 2 * margin);
  const height = Math.max(0, heightMm - 2 * margin);

  const lineGap = Math.max(minCentre, finiteOr(style.lineGapMm, pitch * 2));
  const fadeFrom: AllOverFadeFrom = style.fadeFrom ?? 'top';
  const fadeRatio = clamp(finiteOr(style.fadeRatio ?? options.fadeRatio, 2), 1, 8);

  // A cheap upper bound before any points are made, so a huge area does not freeze the page.
  const density = pattern === 'lines' || pattern === 'waves' ? pitch * lineGap : pitch * pitch * (pattern === 'grid' || pattern === 'diamond' ? 1 : 0.866);
  const estimate = (width * height) / density;
  if (estimate > ALL_OVER_MAX_STONES * 1.2) {
    throw new Error(`This area would need about ${Math.round(estimate)} stones. Make the area smaller or the spacing wider (the limit is ${ALL_OVER_MAX_STONES}).`);
  }

  let points: Point[];
  // For `motifs`: which copy of a motif each stone belongs to (a zone fill drops a whole copy that does not fit).
  let motifGroups: number[] | undefined;
  switch (pattern) {
    case 'grid':
      points = gridPoints(width, height, pitch, false);
      break;
    case 'hex':
      points = gridPoints(width, height, pitch, true);
      break;
    case 'diagonal':
      points = diagonalPoints(width, height, pitch);
      break;
    case 'diamond':
      points = gridPoints(width, height, pitch, true, true);
      break;
    case 'scatter':
      points = scatterPoints(width, height, pitch, seededRandom(options.seed ?? 1));
      break;
    case 'fade': {
      // The fade runs down the page; for the other sides the box is turned or flipped.
      const sideways = fadeFrom === 'left' || fadeFrom === 'right';
      const raw = fadePoints(sideways ? height : width, sideways ? width : height, pitch, fadeRatio, minCentre);
      points = raw.map((p) => {
        if (fadeFrom === 'bottom') return { x: p.x, y: height - p.y };
        if (fadeFrom === 'left') return { x: p.y, y: p.x };
        if (fadeFrom === 'right') return { x: width - p.y, y: p.x };
        return p;
      });
      break;
    }
    case 'lines':
      points = enforceMinDistance(linePoints(width, height, pitch, lineGap, finiteOr(style.lineAngleDeg, 0)), minCentre);
      break;
    case 'waves': {
      const amplitude = clamp(finiteOr(style.waveAmplitudeMm, 6), 0, 60);
      const wavelength = Math.max(pitch * 4, finiteOr(style.waveLengthMm, 40));
      points = enforceMinDistance(linePoints(width, height, pitch, lineGap, finiteOr(style.lineAngleDeg, 0), amplitude, wavelength), minCentre);
      break;
    }
    case 'border':
      points = enforceMinDistance(borderPoints(width, height, pitch, Math.round(clamp(finiteOr(style.borderRows, 2), 1, 8))), minCentre);
      break;
    case 'radial':
      points = enforceMinDistance(radialPoints(width, height, pitch, fadeRatio, style.radialFrom ?? 'center', minCentre), minCentre);
      break;
    case 'motifs': {
      const made = motifPoints({
        width,
        height,
        pitch,
        minCentre,
        motifs: style.motifs ?? ['heart'],
        layout: style.motifLayout ?? 'offset',
        sizeMm: finiteOr(style.motifSizeMm, 30),
        gapMm: finiteOr(style.motifGapMm, 10),
        fill: style.motifFill ?? 'outline',
        tiltDeg: finiteOr(style.motifTiltDeg, 0),
        sizeJitter: finiteOr(style.motifSizeJitter, 0),
        seed: options.seed ?? 1,
        maxMotifs: Math.floor((ALL_OVER_MAX_STONES * 1.2) / 5),
      });
      points = made.points;
      motifGroups = made.groups;
      break;
    }
    default:
      throw new Error(`createAllOverTemplate: unknown pattern "${String(pattern)}".`);
  }

  // Accent stones: a few of another size among the others (the ordinary stones too near one are left out).
  // (Not for motifs: leaving stones out would break the shapes.)
  // A seamless repeat replaces the points with a sheet of whole repeats, and has no margin of its own (the quarter or half spacing is the margin).
  const tile = style.seamless && isSeamlessPattern(pattern) ? seamlessTile(pattern, pitch, hole, widthMm, heightMm) : null;
  if (tile) points = tile.points;
  // Strips kept clear along the sides (a seam, a hem). A seamless sheet has none: its own edge clearance is what makes it repeat.
  const keepClear = tile ? null : keepClearOf(style);
  if (keepClear) {
    const kept = filterKeepClear(points, motifGroups, margin, widthMm, heightMm, keepClear);
    points = kept.points;
    motifGroups = kept.groups;
  }
  const accents = pattern === 'motifs' || tile ? { points, isAccent: points.map(() => false), accentSize: undefined, accentHoleMm: hole } : applyAccents(points, { stoneSize, style, pitch, seed: options.seed, materialProfileId });
  points = accents.points;
  const { isAccent, accentSize, accentHoleMm: accentHole } = accents;
  if (points.length > ALL_OVER_MAX_STONES) {
    throw new Error(`This area would need ${points.length} stones. Make the area smaller or the spacing wider (the limit is ${ALL_OVER_MAX_STONES}).`);
  }

  const origin = 10 + (tile ? 0 : margin);
  const round = (value: number) => Math.round(value * 1e4) / 1e4;
  const stones: Stone[] = points.map((p, i) => {
    const size = isAccent[i] && accentSize ? accentSize : stoneSize;
    const metadata: Record<string, string | number | boolean> = { placement: pattern };
    if (motifGroups) metadata.motif = motifGroups[i]!;
    return {
      id: `${size.toLowerCase()}-all-${i + 1}`,
      center: { x: round(origin + p.x), y: round(origin + p.y) },
      stoneSize: size,
      holeDiameterMm: isAccent[i] ? accentHole : hole,
      metadata,
    };
  });

  return createRhinestoneTemplate({
    id,
    name,
    stones,
    widthMm,
    heightMm,
    metadata: {
      generatedBy: 'createAllOverTemplate',
      pattern,
      stoneSize,
      areaWidthMm: widthMm,
      areaHeightMm: heightMm,
      resolvedSpacingMm: pitch,
      seed: options.seed ?? 1,
      materialProfileId: materialProfileId ?? 'magic-flock-cricut-maker',
    },
  });
}
