/**
 * Mirror and rotate a selection of stones as one piece.
 *
 * Pure and deterministic, all in millimetres. The selection moves rigidly around the middle of its own bounding
 * box, so the gaps between the selected stones stay exactly as they were. The collision floor is never broken: if
 * the moved stones would overlap a stone that was not selected (or the edge of the page, when a page is given), the
 * change is refused and the stones come back unchanged, with the reason.
 */

import type { Point } from '../types/index';

export interface TransformableStone {
  id: string;
  center: Point;
  holeDiameterMm: number;
}

export interface SelectionTransformResult<T extends TransformableStone> {
  stones: T[];
  /** False when nothing changed: the selection was empty, the result would collide or leave the page, or there was nothing to do (see `reason`). */
  changed: boolean;
  /** Why nothing changed, when `changed` is false. */
  reason: 'empty-selection' | 'would-collide' | 'outside-page' | 'no-change' | null;
}

export interface SelectionTransformOptions {
  /** Page size; a stone whose hole would leave the page refuses the change. Optional. */
  page?: { widthMm: number; heightMm: number };
}

export type MirrorAxis = 'horizontal' | 'vertical';

const round = (value: number): number => Math.round(value * 1e6) / 1e6;

function boundsCentre(stones: readonly TransformableStone[]): Point {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const stone of stones) {
    minX = Math.min(minX, stone.center.x);
    maxX = Math.max(maxX, stone.center.x);
    minY = Math.min(minY, stone.center.y);
    maxY = Math.max(maxY, stone.center.y);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

function apply<T extends TransformableStone>(
  stones: readonly T[],
  selectedIds: ReadonlySet<string>,
  move: (point: Point, centre: Point) => Point,
  options: SelectionTransformOptions,
): SelectionTransformResult<T> {
  const selected = stones.filter((stone) => selectedIds.has(stone.id));
  if (selected.length === 0) return { stones: [...stones], changed: false, reason: 'empty-selection' };

  const centre = boundsCentre(selected);
  const moved = stones.map((stone) => (selectedIds.has(stone.id)
    ? { ...stone, center: (() => { const p = move(stone.center, centre); return { x: round(p.x), y: round(p.y) }; })() }
    : stone));

  if (options.page) {
    const { widthMm, heightMm } = options.page;
    for (const stone of moved) {
      if (!selectedIds.has(stone.id)) continue;
      const r = stone.holeDiameterMm / 2;
      if (stone.center.x - r < -1e-9 || stone.center.y - r < -1e-9 || stone.center.x + r > widthMm + 1e-9 || stone.center.y + r > heightMm + 1e-9) {
        return { stones: [...stones], changed: false, reason: 'outside-page' };
      }
    }
  }

  // Only selected-versus-unselected pairs can be new: the selection kept its shape.
  const movedSelected = moved.filter((stone) => selectedIds.has(stone.id));
  const others = stones.filter((stone) => !selectedIds.has(stone.id));
  for (const a of movedSelected) {
    for (const b of others) {
      const limit = (a.holeDiameterMm + b.holeDiameterMm) / 2;
      const dx = a.center.x - b.center.x;
      const dy = a.center.y - b.center.y;
      if (dx * dx + dy * dy < limit * limit - 1e-9) {
        // Any moved stone that overlaps an unselected stone after the move refuses the change, even when that pair
        // already overlapped before it: the collision floor is never accepted as broken.
        return { stones: [...stones], changed: false, reason: 'would-collide' };
      }
    }
  }
  return { stones: moved, changed: true, reason: null };
}

/** Flip the selection left-right (`horizontal`) or top-bottom (`vertical`) around its own middle. */
export function mirrorSelection<T extends TransformableStone>(
  stones: readonly T[],
  selectedIds: ReadonlySet<string>,
  axis: MirrorAxis,
  options: SelectionTransformOptions = {},
): SelectionTransformResult<T> {
  return apply(stones, selectedIds, (p, c) => (axis === 'horizontal' ? { x: 2 * c.x - p.x, y: p.y } : { x: p.x, y: 2 * c.y - p.y }), options);
}

/** Turn the selection clockwise by `degrees` (screen coordinates, y down) around its own middle. */
export function rotateSelection<T extends TransformableStone>(
  stones: readonly T[],
  selectedIds: ReadonlySet<string>,
  degrees: number,
  options: SelectionTransformOptions = {},
): SelectionTransformResult<T> {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return apply(stones, selectedIds, (p, c) => {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
  }, options);
}
