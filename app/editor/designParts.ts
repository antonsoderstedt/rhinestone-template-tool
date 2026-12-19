/**
 * A design made of several parts.
 *
 * The tool on screen produces one piece at a time (a name, a number, a logo). "Add to design" keeps that piece as a part:
 * its stones are frozen and it can be moved and removed on its own, while the tool goes on to make the next piece. The
 * design that is exported, estimated and checked is every part plus the piece being worked on.
 *
 * Pure functions on plain data. Lengths in millimetres.
 */

import type { RhinestoneTemplate, Stone, StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import type { Outline } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';

export interface DesignPart {
  id: string;
  name: string;
  /** Where the part is: the stones' own coordinates plus this offset. */
  offsetX: number;
  offsetY: number;
  /** A locked part cannot be moved, turned, flipped, aligned, spread, taken back to edit or removed until it is unlocked. */
  locked?: boolean;
  /** A hidden part stays in the design and in the layer list but is not drawn, snapped to, exported or counted. */
  hidden?: boolean;
  /** Parts with the same group id move, lock, hide and are removed together. */
  groupId?: string;
  /** The name of the group, kept on every member. */
  groupName?: string;
  /**
   * The groups this part was in before it was grouped again, nearest first: a group of groups keeps the inner groups, so
   * Ungroup takes one level off at a time. Everything else treats `groupId` (the outermost group) as the layer.
   */
  innerGroups?: { id: string; name?: string }[];
  /**
   * The outline the stones were filled into (before the offset), for shapes and the results of Combine. A part with an outline
   * can be combined with others, and is refilled when it is resized or turned. Parts made from a tool have none.
   */
  outline?: Outline;
  /**
   * Where a shape came from, so it can be taken back to its tool and edited again ("Edit text"). `settings` is what the tool had
   * (the text tool's state), `origin` where the top-left of the shape was in the tool's own coordinates. After reflow, restoring the original requires confirmation.
   */
  source?: { tool: 'text' | 'svg'; settings: Record<string, unknown>; origin: { x: number; y: number } };
  originalSource?: DesignPart['source'];
  /** How an outline is filled with stones. */
  fill?: { stoneSize: StoneSizeId; spacingMm?: number };
  /** The part's stones as they were when it was added (before the offset). */
  stones: Stone[];
}

export interface Point2 {
  x: number;
  y: number;
}

export const PART_ID_PREFIX = 'part';

export function translateStones<T extends { center: { x: number; y: number } }>(stones: readonly T[], dx: number, dy: number): T[] {
  if (dx === 0 && dy === 0) return stones.map((stone) => ({ ...stone, center: { ...stone.center } }));
  return stones.map((stone) => ({ ...stone, center: { x: round(stone.center.x + dx), y: round(stone.center.y + dy) } }));
}

/** A template moved by (dx, dy), cut shapes included. A new object; the input is left alone. */
export function translateTemplate(template: RhinestoneTemplate, dx: number, dy: number): RhinestoneTemplate {
  if (dx === 0 && dy === 0) return template;
  return {
    ...template,
    stones: translateStones(template.stones, dx, dy),
    cutShapes: template.cutShapes?.map((shape) => ({ ...shape, x: round(shape.x + dx), y: round(shape.y + dy) })),
  };
}

const round = (value: number) => Math.round(value * 1e4) / 1e4 + 0; // + 0 turns -0 into 0

/** The stones of a part where they are shown: offset applied, ids made unique to the part, tagged with its id. */
export function placedPartStones(part: DesignPart): Stone[] {
  return part.stones.map((stone) => ({
    ...stone,
    id: `${part.id}:${stone.id}`,
    center: { x: round(stone.center.x + part.offsetX), y: round(stone.center.y + part.offsetY) },
    metadata: { ...stone.metadata, partId: part.id },
  }));
}

/** The stones that are in the design: hidden parts are left out. */
export function partsStones(parts: readonly DesignPart[]): Stone[] {
  return parts.filter((part) => part.hidden !== true).flatMap(placedPartStones);
}

/** The ids of the part and everything grouped with it (just the part when it is not in a group). */
export function groupMemberIds(parts: readonly DesignPart[], id: string): string[] {
  const part = parts.find((candidate) => candidate.id === id);
  if (!part) return [];
  if (!part.groupId) return [part.id];
  return parts.filter((candidate) => candidate.groupId === part.groupId).map((candidate) => candidate.id);
}

let groupCounter = 0;
export function nextGroupId(parts: readonly DesignPart[]): string {
  const used = new Set(parts.flatMap((part) => [part.groupId, ...(part.innerGroups ?? []).map((inner) => inner.id)]));
  let id: string;
  do {
    groupCounter += 1;
    id = `group-${groupCounter}`;
  } while (used.has(id));
  return id;
}

/** The whole design: the piece being worked on (`working`, already in place) with every part added. */
export function composeDesign(working: RhinestoneTemplate | null, parts: readonly DesignPart[], name: string): RhinestoneTemplate | null {
  if (parts.length === 0) return working;
  const base: RhinestoneTemplate = working ?? { id: 'composed-design', name, unit: 'mm', stones: [] };
  return { ...base, name, stones: [...base.stones, ...partsStones(parts)] };
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function boundsOfStones(stones: readonly Stone[]): Bounds | null {
  if (stones.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stone of stones) {
    const r = stone.holeDiameterMm / 2;
    minX = Math.min(minX, stone.center.x - r);
    minY = Math.min(minY, stone.center.y - r);
    maxX = Math.max(maxX, stone.center.x + r);
    maxY = Math.max(maxY, stone.center.y + r);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Where the next piece goes so that it does not land on what is already there: directly below the parts, left edges
 * aligned, with a gap. `working` is the piece that was just kept (it becomes a part), so the next one starts below it.
 */
export function offsetBelow(existing: readonly Stone[], nextTop: number, nextLeft: number, gapMm = 10): Point2 {
  const bounds = boundsOfStones(existing);
  if (!bounds) return { x: 0, y: 0 };
  return { x: round(bounds.minX - nextLeft), y: round(bounds.maxY + gapMm - nextTop) };
}

let counter = 0;
/** A part id that does not collide with the ones already in use. */
export function nextPartId(parts: readonly DesignPart[]): string {
  const used = new Set(parts.map((part) => part.id));
  let id: string;
  do {
    counter += 1;
    id = `${PART_ID_PREFIX}-${counter}`;
  } while (used.has(id));
  return id;
}

export type PartTransform = 'rotate-cw' | 'rotate-ccw' | 'flip-horizontal' | 'flip-vertical';

/**
 * Rotates a quarter turn or mirrors the stones about the middle of their bounding box, so the part stays where it is.
 * Stones are round, so nothing else changes: sizes and spacing are exactly as before.
 */
export function transformStones(stones: readonly Stone[], op: PartTransform): Stone[] {
  const bounds = boundsOfStones(stones);
  if (!bounds) return [];
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  return stones.map((stone) => {
    const dx = stone.center.x - cx;
    const dy = stone.center.y - cy;
    let x = dx;
    let y = dy;
    switch (op) {
      case 'rotate-cw': x = -dy; y = dx; break;
      case 'rotate-ccw': x = dy; y = -dx; break;
      case 'flip-horizontal': x = -dx; break;
      case 'flip-vertical': y = -dy; break;
    }
    return { ...stone, center: { x: round(cx + x), y: round(cy + y) } };
  });
}

export type HorizontalAlign = 'left' | 'center' | 'right';

/**
 * How far a piece with bounds `own` has to move sideways to line up with `others` (the left edges, the middles or the right
 * edges). Zero when there is nothing to line up with.
 */
export function alignDelta(own: Bounds | null, others: Bounds | null, align: HorizontalAlign): number {
  if (!own || !others) return 0;
  const pick = (b: Bounds) => (align === 'left' ? b.minX : align === 'right' ? b.maxX : (b.minX + b.maxX) / 2);
  return round(pick(others) - pick(own));
}

/** Turns the stones by any angle (degrees, clockwise on screen) about the middle of their bounding box. Spacing is unchanged. */
export function rotateStonesBy(stones: readonly Stone[], degrees: number): Stone[] {
  const bounds = boundsOfStones(stones);
  if (!bounds || !Number.isFinite(degrees)) return stones.map((stone) => ({ ...stone, center: { ...stone.center } }));
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return stones.map((stone) => {
    const dx = stone.center.x - cx;
    const dy = stone.center.y - cy;
    return { ...stone, center: { x: round(cx + dx * cos - dy * sin), y: round(cy + dx * sin + dy * cos) } };
  });
}

/** Smallest factor "spread out" accepts: stones keep their size, so bringing them closer could make them touch. */
export const MIN_SPREAD_FACTOR = 1;
export const MAX_SPREAD_FACTOR = 5;

/**
 * Moves the stones apart (or leaves them) about the middle of their bounding box. The stones keep their size, so the part gets
 * bigger and more open, never tighter: a factor below 1 is treated as 1.
 */
export function spreadStones(stones: readonly Stone[], factor: number): Stone[] {
  const f = Math.min(MAX_SPREAD_FACTOR, Math.max(MIN_SPREAD_FACTOR, Number.isFinite(factor) ? factor : 1));
  const bounds = boundsOfStones(stones);
  if (!bounds || f === 1) return stones.map((stone) => ({ ...stone, center: { ...stone.center } }));
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  return stones.map((stone) => ({ ...stone, center: { x: round(cx + (stone.center.x - cx) * f), y: round(cy + (stone.center.y - cy) * f) } }));
}

export type VerticalAlign = 'top' | 'middle' | 'bottom';
export type PartAlign = HorizontalAlign | VerticalAlign;
export const isVerticalAlign = (align: PartAlign): align is VerticalAlign => align === 'top' || align === 'middle' || align === 'bottom';

/** Like `alignDelta`, for the top edges, the middles or the bottom edges. */
export function alignDeltaY(own: Bounds | null, others: Bounds | null, align: VerticalAlign): number {
  if (!own || !others) return 0;
  const pick = (b: Bounds) => (align === 'top' ? b.minY : align === 'bottom' ? b.maxY : (b.minY + b.maxY) / 2);
  return round(pick(others) - pick(own));
}

/**
 * How far to nudge a piece being dragged so that an edge or the middle of it lines up with the edge or middle of another piece,
 * when they are within `thresholdMm`. Each axis is decided on its own; 0 where nothing is close enough.
 */
export function snapOffset(own: Bounds, others: readonly Bounds[], thresholdMm: number): Point2 {
  const best = (ownLines: number[], otherLines: number[]) => {
    let result = 0;
    let distance = thresholdMm + 1e-9;
    for (const a of ownLines) {
      for (const b of otherLines) {
        const d = Math.abs(b - a);
        if (d < distance) {
          distance = d;
          result = b - a;
        }
      }
    }
    return round(result);
  };
  const xs = (b: Bounds) => [b.minX, (b.minX + b.maxX) / 2, b.maxX];
  const ys = (b: Bounds) => [b.minY, (b.minY + b.maxY) / 2, b.maxY];
  return { x: best(xs(own), others.flatMap(xs)), y: best(ys(own), others.flatMap(ys)) };
}
export const PART_SNAP_MM = 2;

export const MIN_OBJECT_SCALE = 0.25;
export const MAX_OBJECT_SCALE = 8;

/** Points scaled and turned (degrees, clockwise on screen) about `centre`. Stones keep their size; only their places change. */
export function transformAbout<T extends { center: { x: number; y: number } }>(stones: readonly T[], centre: Point2, change: { scale?: number; scaleX?: number; scaleY?: number; degrees?: number; flip?: 'horizontal' | 'vertical' }): T[] {
  const scaleX = (change.scale ?? 1) * (change.scaleX ?? 1);
  const scaleY = (change.scale ?? 1) * (change.scaleY ?? 1);
  const angle = ((change.degrees ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return stones.map((stone) => {
    const dx = (stone.center.x - centre.x) * scaleX * (change.flip === 'horizontal' ? -1 : 1);
    const dy = (stone.center.y - centre.y) * scaleY * (change.flip === 'vertical' ? -1 : 1);
    return { ...stone, center: { x: round(centre.x + dx * cos - dy * sin), y: round(centre.y + dx * sin + dy * cos) } };
  });
}

/** The tightest edge-to-edge gap between any two of the stones (Infinity for fewer than two). */
export function tightestGap(stones: readonly Stone[]): number {
  const sorted = [...stones].sort((a, b) => a.center.x - b.center.x);
  const reach = sorted.reduce((m, stone) => Math.max(m, stone.holeDiameterMm), 0) * 2;
  let worst = Infinity;
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const dx = sorted[j]!.center.x - sorted[i]!.center.x;
      if (dx > reach) break;
      worst = Math.min(worst, Math.hypot(dx, sorted[j]!.center.y - sorted[i]!.center.y) - (sorted[i]!.holeDiameterMm + sorted[j]!.holeDiameterMm) / 2);
    }
  }
  return worst;
}

/**
 * The smallest factor an object can be scaled to (about any point) before two holes come closer than `minGapMm` edge to edge.
 * Never below `MIN_OBJECT_SCALE`; 1 when the stones are already at the limit, so it cannot shrink at all.
 */
export function minScaleFactor(stones: readonly Stone[], minGapMm: number): number {
  const sorted = [...stones].sort((a, b) => a.center.x - b.center.x);
  let need = MIN_OBJECT_SCALE;
  const reach = sorted.reduce((m, stone) => Math.max(m, stone.holeDiameterMm), 0) + minGapMm;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!;
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j]!;
      const dx = b.center.x - a.center.x;
      if (dx * need > reach) break; // too far apart to matter at any factor above `need`
      const dist = Math.hypot(dx, b.center.y - a.center.y);
      if (dist === 0) return 1;
      const required = (a.holeDiameterMm + b.holeDiameterMm) / 2 + minGapMm;
      need = Math.max(need, required / dist);
    }
  }
  return Math.min(1, need);
}

/** Find a blocking stone using local cells, including mixed diameters. Parts only need a check against nearby layers. */
export function worstNeighbour(own: readonly Stone[], others: readonly Stone[], minGap: number) {
  let gap = Infinity, neighbour: Stone | undefined;
  if (!own.length || !others.length) return { gap, neighbour };
  const maxDiameter = (set: readonly Stone[]) => set.reduce((m, s) => Math.max(m, s.holeDiameterMm), 0);
  const cell = (maxDiameter(own) + maxDiameter(others)) / 2 + minGap;
  const buckets = new Map<string, Stone[]>();
  for (const other of others) {
    const key = Math.floor(other.center.x / cell) + ',' + Math.floor(other.center.y / cell);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(other);
    else buckets.set(key, [other]);
  }
  for (const stone of own) {
    const col = Math.floor(stone.center.x / cell), row = Math.floor(stone.center.y / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const bucket = buckets.get((col + dx) + ',' + (row + dy));
      if (!bucket) continue;
      for (const other of bucket) {
        const d = Math.hypot(stone.center.x - other.center.x, stone.center.y - other.center.y)
          - (stone.holeDiameterMm + other.holeDiameterMm) / 2;
        if (d < minGap && d < gap) {
          gap = d;
          neighbour = other;
        }
      }
    }
  }
  return { gap, neighbour };
}

/** Size between the outer edges of real holes, including a change in which size is outermost after scaling. */
export function holeSpan(stones: readonly Stone[], axis: 'x' | 'y', factor: number) {
  let min = Infinity, max = -Infinity;
  for (const stone of stones) {
    const centre = stone.center[axis] * factor;
    min = Math.min(min, centre - stone.holeDiameterMm / 2);
    max = Math.max(max, centre + stone.holeDiameterMm / 2);
  }
  return stones.length ? max - min : 0;
}

export function factorForSpan(stones: readonly Stone[], axis: 'x' | 'y', target: number) {
  if (!Number.isFinite(target) || target <= 0 || !stones.length) return null;
  let lo = 0, hi = MAX_OBJECT_SCALE;
  if (holeSpan(stones, axis, hi) + 1e-8 < target || holeSpan(stones, axis, lo) >= target) return null;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    if (holeSpan(stones, axis, mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}
