/**
 * "Stone cells": a square round every stone, as wide as the spacing between the stones, and the places where the next stone fits. A drawing aid for
 * the Pen tool, never exported. Pure and deterministic; millimetres.
 */

export interface CellPoint {
  x: number;
  y: number;
}

/** More stones than this and the cells are not drawn (thousands of squares slow the canvas down). */
export const MAX_CELL_STONES = 2500;

/** Angles (degrees from the direction of the nearest neighbour) where the next stone fits: the 60 degree steps of a honeycomb and the 90 degree steps of a square grid. */
const SLOT_ANGLES = [0, 60, 90, 120, 180, 240, 270, 300];

/** The typical distance between a stone and its nearest neighbour (the median), or null with fewer than two stones. */
export function typicalPitch(stones: readonly CellPoint[], sample = 300): number | null {
  if (stones.length < 2) return null;
  const step = Math.max(1, Math.floor(stones.length / sample));
  const nearest: number[] = [];
  for (let i = 0; i < stones.length; i += step) {
    const a = stones[i]!;
    let best = Infinity;
    for (let j = 0; j < stones.length; j++) {
      if (j === i) continue;
      const d = Math.hypot(a.x - stones[j]!.x, a.y - stones[j]!.y);
      if (d < best) best = d;
    }
    if (best < Infinity) nearest.push(best);
  }
  if (nearest.length === 0) return null;
  nearest.sort((p, q) => p - q);
  return nearest[Math.floor(nearest.length / 2)]!;
}

function nearestIndex(stones: readonly CellPoint[], p: CellPoint, ignore = -1): number {
  let best = -1;
  let bestDistance = Infinity;
  for (let i = 0; i < stones.length; i++) {
    if (i === ignore) continue;
    const d = Math.hypot(stones[i]!.x - p.x, stones[i]!.y - p.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  }
  return best;
}

/** The free places round the stone nearest to `point`: one pitch away in the directions of its lattice, and no nearer than `freeFraction` of a pitch to any stone. */
export function freeSlotsNear(stones: readonly CellPoint[], point: CellPoint, pitch: number, freeFraction = 0.9): CellPoint[] {
  const anchorIndex = nearestIndex(stones, point);
  if (anchorIndex < 0 || !(pitch > 0)) return [];
  const anchor = stones[anchorIndex]!;
  const neighbour = nearestIndex(stones, anchor, anchorIndex);
  const base = neighbour >= 0 ? Math.atan2(stones[neighbour]!.y - anchor.y, stones[neighbour]!.x - anchor.x) : 0;
  const slots: CellPoint[] = [];
  for (const degrees of SLOT_ANGLES) {
    const angle = base + (degrees * Math.PI) / 180;
    const slot = { x: anchor.x + pitch * Math.cos(angle), y: anchor.y + pitch * Math.sin(angle) };
    const taken = stones.some((s) => Math.hypot(s.x - slot.x, s.y - slot.y) < pitch * freeFraction);
    if (!taken) slots.push({ x: Math.round(slot.x * 1e4) / 1e4, y: Math.round(slot.y * 1e4) / 1e4 });
  }
  return slots;
}

/** The free place the point should snap to: the nearest of the free places round the nearest stone, when it is within `snapFraction` of a pitch. Otherwise null. */
export function snapToFreeSlot(stones: readonly CellPoint[], point: CellPoint, pitch: number, snapFraction = 0.6): CellPoint | null {
  let best: CellPoint | null = null;
  let bestDistance = pitch * snapFraction;
  for (const slot of freeSlotsNear(stones, point, pitch)) {
    const d = Math.hypot(slot.x - point.x, slot.y - point.y);
    if (d <= bestDistance) {
      best = slot;
      bestDistance = d;
    }
  }
  return best;
}
