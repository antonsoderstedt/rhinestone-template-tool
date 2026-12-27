import type { Point } from '../types/index';
import { getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import { seamAcrossJoin, type RepeatableSheet } from '../sheet/repeatableSheet';
import { getMinimumCenterDistance } from '../profiles/materialProfiles';
import { classifyZonePoint, zoneClearances } from './fillZone';
import { GARMENT_SIZES, getGarment, getZoneShape, type GarmentId, type GarmentSize, type ZoneShape } from './garments';

/**
 * Lays one repeatable sheet out over a garment zone, the way it is pressed: the same sheet again and again, edge to edge, one at a time (ADR 0072).
 * Each press is numbered in the order a person would work (row by row, back and forth), and counts the stones that belong to the zone: stones
 * that fall outside the shape, too near its edge or on an avoid area (a seam, a button) are left in the sheet's holes unfilled, never placed.
 * Pure and deterministic; millimetres, y down, the zone's corner at (0, 0).
 */

/** A pack of rhinestones is a gross: 144. */
export const STONES_PER_PACK = 144;
/** Spare stones to buy over what is counted (a few get lost or chipped), as a share. */
export const DEFAULT_SPARE_SHARE = 0.1;

export interface SheetPress {
  /** 1, 2, 3 ... in the order to press. */
  order: number;
  column: number;
  row: number;
  /** The sheet's upper left corner in the zone's coordinates (can be negative: the sheet may hang over the zone's edge). */
  xMm: number;
  yMm: number;
  /** The stones of this press that belong to the zone, in the zone's coordinates. */
  points: Point[];
  stoneCount: number;
  /** The share of the sheet's own stones this press uses (1 = the whole sheet is on the zone). */
  fillShare: number;
}

export interface SheetLayoutOptions {
  /** Slide the sheet grid left and up by this much (0 up to the sheet's size) to choose where the joins fall. Default 0. */
  offsetXMm?: number;
  offsetYMm?: number;
  /** Spare stones to buy, as a share of the count. Default 10 %. */
  spareShare?: number;
  edgeClearanceMm?: number;
  avoidClearanceMm?: number;
  /**
   * Turn every second sheet half a turn (like a chessboard: the sheet is turned round, never over, so it is the same cut file). The joins then
   * meet a turned copy, which `checkTurnedSeam` checks. Default false.
   */
  turnAlternate?: boolean;
}

export interface SheetLayout {
  sheetWidthMm: number;
  sheetHeightMm: number;
  presses: SheetPress[];
  /** How many presses (the sheet is cut once and pressed this many times). */
  pressCount: number;
  columns: number;
  rows: number;
  /** Stones in the zone, all presses together. */
  totalStones: number;
  /** The stones to buy: the count plus the spare, in whole packs of 144. */
  stonesToBuy: number;
  packs: number;
  /** Stones in one whole sheet, for reference. */
  stonesPerSheet: number;
  /** Stones left out because of the zone's edge, and because of an avoid area. */
  leftOutByEdge: number;
  leftOutByAvoid: number;
}

function checkNumber(value: number | undefined, fallback: number, name: string, max: number): number {
  const v = value ?? fallback;
  if (!Number.isFinite(v) || v < 0 || v > max) throw new Error(`layoutSheetsOnZone: ${name} must be a number from 0 to ${max}, got ${String(value)}.`);
  return v;
}

export function packsFor(stones: number, spareShare = DEFAULT_SPARE_SHARE): { stonesToBuy: number; packs: number } {
  if (!Number.isFinite(stones) || stones < 0) throw new Error(`packsFor: the stone count must be a number of at least 0, got ${String(stones)}.`);
  if (!Number.isFinite(spareShare) || spareShare < 0 || spareShare > 1) throw new Error(`packsFor: the spare share must be from 0 to 1, got ${String(spareShare)}.`);
  const packs = stones === 0 ? 0 : Math.ceil((stones * (1 + spareShare)) / STONES_PER_PACK - 1e-9);
  return { stonesToBuy: packs * STONES_PER_PACK, packs };
}

export function layoutSheetsOnZone(shape: ZoneShape, sheet: RepeatableSheet, options: SheetLayoutOptions = {}): SheetLayout {
  const w = sheet.widthMm;
  const h = sheet.heightMm;
  const offsetX = checkNumber(options.offsetXMm, 0, 'offsetXMm', w);
  const offsetY = checkNumber(options.offsetYMm, 0, 'offsetYMm', h);
  const hole = sheet.template.stones[0]?.holeDiameterMm ?? getRecommendedHoleDiameter(sheet.stoneSize, sheet.materialProfileId);
  const { edge, avoid } = zoneClearances(shape, hole, options.edgeClearanceMm, options.avoidClearanceMm);

  // The sheets start at -offset and go on until the whole box round the zone is covered.
  const startX = -offsetX;
  const startY = -offsetY;
  const columns = Math.max(1, Math.ceil((shape.widthMm - startX) / w - 1e-9));
  const rows = Math.max(1, Math.ceil((shape.heightMm - startY) / h - 1e-9));

  let leftOutByEdge = 0;
  let leftOutByAvoid = 0;
  const turned = options.turnAlternate === true;
  const found: Array<Omit<SheetPress, 'order'>> = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const xMm = startX + column * w;
      const yMm = startY + row * h;
      const points: Point[] = [];
      const turn = turned && (row + column) % 2 === 1;
      for (const p of sheet.points) {
        const q = turn ? { x: xMm + (w - p.x), y: yMm + (h - p.y) } : { x: xMm + p.x, y: yMm + p.y };
        // a quick reject: far outside the box round the zone
        if (q.x < -edge || q.y < -edge || q.x > shape.widthMm + edge || q.y > shape.heightMm + edge) continue;
        const verdict = classifyZonePoint(shape, q, edge, avoid);
        if (verdict === 'ok') points.push(q);
        else if (verdict === 'avoid') leftOutByAvoid++;
        else leftOutByEdge++;
      }
      if (points.length > 0) found.push({ column, row, xMm, yMm, points, stoneCount: points.length, fillShare: sheet.stoneCount > 0 ? points.length / sheet.stoneCount : 0 });
    }
  }

  // Pressing order: row by row, left to right then right to left, so the next press is always next to the one before.
  const presses: SheetPress[] = found
    .slice()
    .sort((a, b) => a.row - b.row || (a.row % 2 === 0 ? a.column - b.column : b.column - a.column))
    .map((press, i) => ({ ...press, order: i + 1 }));
  const totalStones = presses.reduce((sum, press) => sum + press.stoneCount, 0);
  const { stonesToBuy, packs } = packsFor(totalStones, options.spareShare);
  return { sheetWidthMm: w, sheetHeightMm: h, presses, pressCount: presses.length, columns, rows, totalStones, stonesToBuy, packs, stonesPerSheet: sheet.stoneCount, leftOutByEdge, leftOutByAvoid };
}

/** The sheet turned half a turn in its own plane: the same cut file, pressed the other way round. */
export function turnSheet(sheet: RepeatableSheet): RepeatableSheet {
  return { ...sheet, points: sheet.points.map((p) => ({ x: sheet.widthMm - p.x, y: sheet.heightMm - p.y })) };
}

export interface TurnedSeamCheck {
  /** The shortest distance across a join between the sheet and a turned copy (right and below, either way round). */
  minAcrossMm: number;
  /** Whether no stone is closer to another across such a join than a stone can be cut. */
  ok: boolean;
}

/** Checks the joins of a chessboard of sheets, every second one turned: each sheet meets a turned copy to its right and below it. */
export function checkTurnedSeam(sheet: RepeatableSheet): TurnedSeamCheck {
  const other = turnSheet(sheet);
  const hole = sheet.template.stones[0]?.holeDiameterMm ?? getRecommendedHoleDiameter(sheet.stoneSize, sheet.materialProfileId);
  const minCentre = getMinimumCenterDistance(hole / 2, hole / 2, sheet.materialProfileId);
  const minAcrossMm = Math.min(
    seamAcrossJoin(sheet, other, 'right'),
    seamAcrossJoin(other, sheet, 'right'),
    seamAcrossJoin(sheet, other, 'below'),
    seamAcrossJoin(other, sheet, 'below'),
  );
  return { minAcrossMm, ok: minAcrossMm >= minCentre - 1e-6 };
}

/** The sheet pressed `columns` x `rows` times edge to edge, optionally every second one turned: the points only, for a quick preview. */
export function tileSheetPoints(sheet: RepeatableSheet, columns: number, rows: number, turnAlternate = false): Point[] {
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1 || columns * rows > 100) {
    throw new Error(`tileSheetPoints: columns and rows must be whole numbers of at least 1 (at most 100 sheets in all), got ${columns} x ${rows}.`);
  }
  const turnedPoints = turnAlternate ? turnSheet(sheet).points : sheet.points;
  const out: Point[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const source = (r + c) % 2 === 1 ? turnedPoints : sheet.points;
      for (const p of source) out.push({ x: c * sheet.widthMm + p.x, y: r * sheet.heightMm + p.y });
    }
  }
  return out;
}

export interface FewestPresses {
  offsetXMm: number;
  offsetYMm: number;
  layout: SheetLayout;
  /** How many positions of the sheet grid were tried. */
  tried: number;
}

/** A press that uses less than this share of the sheet is a sliver: a whole press for a few stones. */
const SLIVER_SHARE = 0.1;

/**
 * Looks for where to put the joins so the part takes the fewest presses: the fewest sheets, then the fewest slivers (a press for only a few
 * stones), then the smallest offset, so the answer is always the same. Tries a coarse grid of positions, then a finer one round the best.
 */
export function findFewestPresses(shape: ZoneShape, sheet: RepeatableSheet, options: Omit<SheetLayoutOptions, 'offsetXMm' | 'offsetYMm'> = {}): FewestPresses {
  const score = (l: SheetLayout) => [l.pressCount, l.presses.filter((p) => p.fillShare < SLIVER_SHARE).length] as const;
  const rounded = (v: number) => Math.round(v * 10) / 10;
  const found: { best: FewestPresses | null; tried: number } = { best: null, tried: 0 };
  const consider = (offsetXMm: number, offsetYMm: number) => {
    const x = Math.min(sheet.widthMm, rounded(Math.max(0, offsetXMm)));
    const y = Math.min(sheet.heightMm, rounded(Math.max(0, offsetYMm)));
    found.tried++;
    const layout = layoutSheetsOnZone(shape, sheet, { ...options, offsetXMm: x, offsetYMm: y });
    const current = found.best;
    // An empty press plan is not a better way of covering a narrow part.
    if (current && !layout.totalStones) return;
    if (current?.layout.totalStones) {
      const [a1, a2] = score(layout);
      const [b1, b2] = score(current.layout);
      if (!(a1 < b1 || (a1 === b1 && a2 < b2))) return;
    }
    found.best = { offsetXMm: x, offsetYMm: y, layout, tried: 0 };
  };
  const coarseX = sheet.widthMm / 6;
  const coarseY = sheet.heightMm / 6;
  for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) consider(i * coarseX, j * coarseY);
  const centre = found.best!;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i !== 0 || j !== 0) consider(centre.offsetXMm + (i * coarseX) / 4, centre.offsetYMm + (j * coarseY) / 4);
  return { ...found.best!, tried: found.tried };
}

/** How many of each zone one garment has (a pair of jeans has two back pockets and two legs). The waistband is one. */
export const ZONE_PIECES: Readonly<Record<GarmentId, Readonly<Record<string, number>>>> = {
  jeans: { 'back-pocket': 2, 'front-pocket': 2, 'side-leg': 2, 'front-leg': 2, waistband: 1 },
  joggers: { 'pocket-cascade': 2, 'side-leg': 2, 'front-leg': 2 },
};

export interface ZoneCount {
  zoneId: string;
  label: string;
  /** How many of this zone the garment has. */
  pieces: number;
  layout: SheetLayout;
  /** Stones for all the pieces of the zone. */
  stones: number;
}

export interface GarmentCount {
  garmentId: GarmentId;
  size: GarmentSize;
  zones: ZoneCount[];
  /** Stones for one garment: all the chosen zones, all their pieces. */
  stones: number;
  /** Presses for one garment (each piece is pressed on its own). */
  presses: number;
}

/** Counts the stones and presses for one garment in one size, for the zones chosen (all of them if none are named). */
export function countGarment(garmentId: GarmentId, size: GarmentSize, sheet: RepeatableSheet, zoneIds?: readonly string[], options: SheetLayoutOptions = {}): GarmentCount {
  const garment = getGarment(garmentId);
  const chosen = zoneIds ?? garment.zones.map((z) => z.id);
  const zones: ZoneCount[] = chosen.map((zoneId) => {
    const def = garment.zones.find((z) => z.id === zoneId);
    if (!def) throw new Error(`countGarment: ${garmentId} has no zone "${zoneId}". Choose one of: ${garment.zones.map((z) => z.id).join(', ')}.`);
    const layout = layoutSheetsOnZone(getZoneShape(garmentId, zoneId, size), sheet, options);
    const pieces = ZONE_PIECES[garmentId][zoneId] ?? 1;
    return { zoneId, label: def.label, pieces, layout, stones: layout.totalStones * pieces };
  });
  return { garmentId, size, zones, stones: zones.reduce((sum, z) => sum + z.stones, 0), presses: zones.reduce((sum, z) => sum + z.layout.pressCount * z.pieces, 0) };
}

export interface SizeRunCount {
  /** One entry per size with at least one garment. */
  sizes: Array<{ size: GarmentSize; garments: number; count: GarmentCount; stones: number; presses: number }>;
  garments: number;
  stones: number;
  presses: number;
  stonesToBuy: number;
  packs: number;
}

/** Counts a run of garments in several sizes (how many of each) and says how many packs of stones that takes. */
export function countSizeRun(garmentId: GarmentId, quantities: Partial<Record<GarmentSize, number>>, sheet: RepeatableSheet, zoneIds?: readonly string[], options: SheetLayoutOptions = {}): SizeRunCount {
  const sizes: SizeRunCount['sizes'] = [];
  // always in the order XS to XXL, whatever order the quantities were given in
  for (const size of GARMENT_SIZES) {
    const quantity = quantities[size];
    if (quantity === undefined) continue;
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 10000) throw new Error(`countSizeRun: the number of ${size} must be a whole number from 0 to 10000, got ${String(quantity)}.`);
    if (quantity === 0) continue;
    const count = countGarment(garmentId, size, sheet, zoneIds, options);
    sizes.push({ size, garments: quantity, count, stones: count.stones * quantity, presses: count.presses * quantity });
  }
  const stones = sizes.reduce((sum, s) => sum + s.stones, 0);
  const { stonesToBuy, packs } = packsFor(stones, options.spareShare);
  return { sizes, garments: sizes.reduce((sum, s) => sum + s.garments, 0), stones, presses: sizes.reduce((sum, s) => sum + s.presses, 0), stonesToBuy, packs };
}
