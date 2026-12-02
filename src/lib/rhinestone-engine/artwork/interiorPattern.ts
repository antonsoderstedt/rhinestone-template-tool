/**
 * Pattern fills for the inside of a big area (plan phase 4).
 *
 * The default solid look follows the edge in rings and evens the middle out. For a big area a printed pattern is often wanted instead: straight rows, offset rows,
 * a diagonal grid or an even scatter. This lays such a pattern over the inside of a shape, after the edge row. Pure and deterministic: the scatter uses a seeded
 * generator (the same seed gives the same stones), never `Math.random()`.
 */

import type { RegionField } from './regionField';
import { sampleField } from './regionField';
import type { PlacedStone } from './rowsLayout';

export type InteriorPattern = 'rows' | 'square' | 'hex' | 'diagonal' | 'scatter' | 'stripes' | 'stars';
/** `rows` is the existing ring-by-ring fill; the others are the patterns made here. */
export const INTERIOR_PATTERNS: readonly InteriorPattern[] = ['rows', 'square', 'hex', 'diagonal', 'scatter', 'stripes', 'stars'];

export interface InteriorPatternOptions {
  pattern: Exclude<InteriorPattern, 'rows'>;
  pitchMm: number;
  /** Hard floor between two centres (mm); never broken. */
  minCentreDistanceMm: number;
  /** How far inside the edge a stone's centre must lie (mm). */
  insetMm: number;
  /** For `scatter`. Default 1. */
  seed?: number;
  /** A pattern stone may not be closer than this share of the pitch to another stone, so it does not squeeze against the edge row. Default 0.85. */
  clearance?: number;
}

/** A small seeded generator (mulberry32): the same seed gives the same numbers. */
function seeded(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Hash {
  private readonly cells = new Map<string, Array<[number, number]>>();
  constructor(private readonly size: number) {}
  add(x: number, y: number) {
    const k = `${Math.floor(x / this.size)},${Math.floor(y / this.size)}`;
    const l = this.cells.get(k);
    if (l) l.push([x, y]);
    else this.cells.set(k, [[x, y]]);
  }
  /** Whether no stone is closer than `d` (d must not exceed the cell size). */
  clear(x: number, y: number, d: number): boolean {
    const cx = Math.floor(x / this.size);
    const cy = Math.floor(y / this.size);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      for (const [px, py] of this.cells.get(`${cx + dx},${cy + dy}`) ?? []) if (Math.hypot(px - x, py - y) < d) return false;
    }
    return true;
  }
}

function latticePoints(field: RegionField, pattern: 'square' | 'hex' | 'diagonal' | 'stripes' | 'stars', pitch: number): Array<{ x: number; y: number }> {
  const x0 = field.originX;
  const y0 = field.originY;
  const w = field.cols * field.cell;
  const h = field.rows * field.cell;
  const out: Array<{ x: number; y: number }> = [];
  if (pattern === 'square') {
    for (let y = y0 + pitch / 2; y < y0 + h; y += pitch) for (let x = x0 + pitch / 2; x < x0 + w; x += pitch) out.push({ x, y });
  } else if (pattern === 'stripes') {
    // two rows of stones, then one empty row: stripes
    let row = 0;
    for (let y = y0 + pitch / 2; y < y0 + h; y += pitch, row++) {
      if (row % 3 === 2) continue;
      for (let x = x0 + pitch / 2; x < x0 + w; x += pitch) out.push({ x, y });
    }
  } else if (pattern === 'stars') {
    // snow stars: a stone with six around it, the stars on an offset grid with room between them
    const gap = pitch * 3.2;
    const rowStep = (gap * Math.sqrt(3)) / 2;
    let row = 0;
    for (let y = y0 + gap / 2; y < y0 + h + gap; y += rowStep, row++) {
      for (let x = x0 + gap / 2 + (row % 2 ? gap / 2 : 0); x < x0 + w + gap; x += gap) {
        out.push({ x, y });
        for (let k = 0; k < 6; k++) out.push({ x: x + pitch * Math.cos((k * Math.PI) / 3), y: y + pitch * Math.sin((k * Math.PI) / 3) });
      }
    }
  } else if (pattern === 'hex') {
    const rowStep = (pitch * Math.sqrt(3)) / 2;
    let row = 0;
    for (let y = y0 + rowStep / 2; y < y0 + h; y += rowStep, row++) for (let x = x0 + pitch / 2 + (row % 2 ? pitch / 2 : 0); x < x0 + w; x += pitch) out.push({ x, y });
  } else {
    const step = pitch / Math.SQRT2;
    let j = 0;
    for (let y = y0 + step / 2; y < y0 + h; y += step, j++) {
      let i = 0;
      for (let x = x0 + step / 2; x < x0 + w; x += step, i++) if ((i + j) % 2 === 0) out.push({ x, y });
    }
  }
  return out;
}

/**
 * The pattern stones for the inside of `field`, given the stones already placed (the edge row). Every returned stone lies at least `insetMm` inside the edge and at
 * least `minCentreDistanceMm` (and the clearance share of the pitch) from every other stone.
 */
export function layoutInteriorPattern(field: RegionField, existing: readonly PlacedStone[], options: InteriorPatternOptions): PlacedStone[] {
  const { pattern, pitchMm, minCentreDistanceMm, insetMm } = options;
  if (!(pitchMm > 0)) return [];
  const wanted = Math.max(minCentreDistanceMm, pitchMm * (options.clearance ?? 0.85));
  const hash = new Hash(Math.max(pitchMm, minCentreDistanceMm, wanted));
  for (const s of existing) hash.add(s.x, s.y);
  const baseRow = existing.reduce((m, s) => Math.max(m, s.row), 0) + 1;
  const placed: PlacedStone[] = [];
  const accept = (x: number, y: number) => {
    if (sampleField(field, x, y) < insetMm) return;
    if (!hash.clear(x, y, wanted)) return;
    hash.add(x, y);
    placed.push({ x: Math.round(x * 1e4) / 1e4, y: Math.round(y * 1e4) / 1e4, row: baseRow, kind: 'fill' });
  };
  if (pattern === 'scatter') {
    // dart throwing over the shape's cells, in a seeded order: even like sparkle dust, never closer than `wanted`
    const rand = seeded(options.seed ?? 1);
    const inside: Array<[number, number]> = [];
    for (let r = 0; r < field.rows; r++) for (let c = 0; c < field.cols; c++) {
      if (field.sdf[r * field.cols + c]! >= insetMm) inside.push([field.originX + (c + 0.5) * field.cell, field.originY + (r + 0.5) * field.cell]);
    }
    for (let i = inside.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [inside[i], inside[j]] = [inside[j]!, inside[i]!];
    }
    for (const [x, y] of inside) accept(x + (rand() - 0.5) * field.cell, y + (rand() - 0.5) * field.cell);
  } else {
    for (const p of latticePoints(field, pattern, pitchMm)) accept(p.x, p.y);
  }
  return placed;
}
