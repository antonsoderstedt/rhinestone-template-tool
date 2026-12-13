import type { RhinestoneTemplate, Stone, StoneSizeId } from '../types/index';
import { applyAccents, createAllOverTemplate, resolveAllOverSpacing, type AllOverPattern, type AllOverStyle } from '../allOver/allOverTemplate';
import { enforceMinDistance, inKeepClear, keepClearOf } from '../allOver/allOverShapes';
import { createRhinestoneTemplate } from '../template/createTemplate';
import { getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import type { DensityPreset } from '../spacing/density';
import type { ZoneShape } from './garments';
import { distanceToPolygonEdge, polygonArea, pointInPolygon } from './polygon';

/**
 * Fills a garment zone with stones in its own shape (ADR 0072): a pattern is made over the box round the zone, and every stone that is outside
 * the shape, too near its edge or inside or too near an avoid area is left out. Pure and deterministic; sizes in millimetres.
 */

/** The side a fade starts from (where the stones are closest together). */
export type FadeFrom = 'top' | 'bottom' | 'left' | 'right';

export interface FillZoneOptions {
  stoneSize: StoneSizeId;
  pattern: AllOverPattern;
  densityPreset?: DensityPreset;
  customSpacingMm?: number;
  seed?: number;
  /** For `fade`: how many times wider the spacing is at the far side than at the start. Default 2. */
  fadeRatio?: number;
  fadeFrom?: FadeFrom;
  /** The choices of the patterns that have some (lines, waves, border, rings) and the accent stones. `fadeFrom` here is the fade's own. */
  style?: AllOverStyle;
  /** How far in from the edge of the zone a stone's centre stays. Default: the zone's own. */
  edgeClearanceMm?: number;
  /** How far from an avoid area a stone's centre stays. Default 2. */
  avoidClearanceMm?: number;
  materialProfileId?: string;
}

export interface ZoneFill {
  template: RhinestoneTemplate;
  stoneCount: number;
  areaMm2: number;
  stonesPerCm2: number;
  /** Stones of the pattern that fell outside the zone or too near its edge, and stones left out for an avoid area. */
  removedByEdge: number;
  removedByAvoid: number;
}

/** How far in from the edge and from an avoid area a stone's centre stays: the asked-for values (or the zone's own), never less than the hole's radius. */
export function zoneClearances(shape: ZoneShape, holeDiameterMm: number, edgeMm?: number, avoidMm?: number): { edge: number; avoid: number } {
  const one = (value: number | undefined, fallback: number, name: string): number => {
    const v = value ?? fallback;
    if (!Number.isFinite(v) || v < 0) throw new Error(`fillZone: ${name} must be a number of at least 0, got ${String(value)}.`);
    // A stone's hole must never reach the edge, whatever was asked for.
    return Math.max(v, holeDiameterMm / 2);
  };
  return { edge: one(edgeMm, shape.edgeClearanceMm, 'edgeClearanceMm'), avoid: one(avoidMm, 2, 'avoidClearanceMm') };
}

/** Whether a stone centre may stay in the zone: 'edge' if it is outside or too near the edge, 'avoid' if it is in or too near an avoid area. */
export function classifyZonePoint(shape: ZoneShape, p: { x: number; y: number }, edgeClearance: number, avoidClearance: number): 'ok' | 'edge' | 'avoid' {
  if (!pointInPolygon(p, shape.outline) || distanceToPolygonEdge(p, shape.outline) < edgeClearance - 1e-9) return 'edge';
  for (const area of shape.avoid) {
    if (pointInPolygon(p, area.outline) || distanceToPolygonEdge(p, area.outline) < avoidClearance - 1e-9) return 'avoid';
  }
  return 'ok';
}

/** The point of the template where the area's corner is (the all-over generator puts it at (10, 10) with no margin). */
const ORIGIN = 10;


/**
 * Rows of stones that follow the outline of a zone inwards (the `border` pattern, which for a shape must follow the shape and not the box round
 * it): the outline is walked `pitch` apart, and each row is moved inwards a further `pitch`. The first row is `firstInset` in from the edge.
 */
function outlineBorderPoints(outline: { x: number; y: number }[], pitch: number, rows: number, firstInset: number): { x: number; y: number }[] {
  const n = outline.length;
  if (n < 3) return [];
  const lengths = outline.map((a, i) => {
    const b = outline[(i + 1) % n]!;
    return Math.hypot(b.x - a.x, b.y - a.y);
  });
  const total = lengths.reduce((sum, v) => sum + v, 0);
  if (!(total > 0)) return [];
  const count = Math.max(1, Math.floor(total / pitch));
  const step = total / count;
  const points: { x: number; y: number }[] = [];
  for (let row = 0; row < rows; row++) {
    const inset = firstInset + row * pitch;
    for (let i = 0; i < count; i++) {
      let d = (i * step + (row % 2 === 1 ? step / 2 : 0)) % total;
      let seg = 0;
      while (seg < n - 1 && d > lengths[seg]!) {
        d -= lengths[seg]!;
        seg++;
      }
      const a = outline[seg]!;
      const b = outline[(seg + 1) % n]!;
      const len = lengths[seg]! || 1;
      const t = d / len;
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const tx = (b.x - a.x) / len;
      const ty = (b.y - a.y) / len;
      // The inward side is the one a small step from the edge is inside the shape.
      const probe = { x: p.x - ty * 0.5, y: p.y + tx * 0.5 };
      const sign = pointInPolygon(probe, outline) ? 1 : -1;
      const q = { x: p.x - ty * inset * sign, y: p.y + tx * inset * sign };
      if (pointInPolygon(q, outline) && distanceToPolygonEdge(q, outline) >= inset * 0.8 - 1e-6) points.push(q);
    }
  }
  return points;
}

export function fillZone(shape: ZoneShape, options: FillZoneOptions): ZoneFill {
  const hole = getRecommendedHoleDiameter(options.stoneSize, options.materialProfileId);
  const { edge: edgeClearance, avoid: avoidClearance } = zoneClearances(shape, hole, options.edgeClearanceMm, options.avoidClearanceMm);

  // The fade runs down the page in the generator; for the other sides the box is turned or flipped.
  const from: FadeFrom = options.fadeFrom ?? 'top';
  const sideways = options.pattern === 'fade' && (from === 'left' || from === 'right');
  const isBorder = options.pattern === 'border';
  const spacing = resolveAllOverSpacing(options.stoneSize, options.densityPreset, options.customSpacingMm, options.materialProfileId);
  type Placed = { x: number; y: number; stoneSize: StoneSizeId; holeDiameterMm: number; group?: number };
  let placed: Placed[];
  let resolvedSpacingMm: number;
  if (isBorder) {
    const rows = Math.round(Math.min(8, Math.max(1, options.style?.borderRows ?? 2)));
    const ring = enforceMinDistance(outlineBorderPoints(shape.outline, spacing.pitch, rows, edgeClearance), spacing.minCentre);
    const accents = applyAccents(ring, { stoneSize: options.stoneSize, style: options.style, pitch: spacing.pitch, seed: options.seed, materialProfileId: options.materialProfileId });
    placed = accents.points.map((p, i) => ({
      x: p.x,
      y: p.y,
      stoneSize: accents.isAccent[i] && accents.accentSize ? accents.accentSize : options.stoneSize,
      holeDiameterMm: accents.isAccent[i] ? accents.accentHoleMm : spacing.hole,
    }));
    resolvedSpacingMm = spacing.pitch;
  } else {
    const base = createAllOverTemplate({
      id: 'zone-pattern',
      name: 'Zone pattern',
      widthMm: sideways ? shape.heightMm : shape.widthMm,
      heightMm: sideways ? shape.widthMm : shape.heightMm,
      stoneSize: options.stoneSize,
      pattern: options.pattern,
      densityPreset: options.densityPreset,
      customSpacingMm: options.customSpacingMm,
      seed: options.seed,
      fadeRatio: options.fadeRatio,
      // The side of a fade is turned below, for the zone as a whole, so the generator makes it from the top.
      // The strips kept clear are applied to the zone's box below, after a fade has been turned back, not inside the generator.
      style: options.style ? { ...options.style, fadeFrom: 'top', keepClearLeftMm: undefined, keepClearRightMm: undefined, keepClearTopMm: undefined, keepClearBottomMm: undefined } : undefined,
      marginMm: 0,
      materialProfileId: options.materialProfileId,
    });
    resolvedSpacingMm = Number(base.metadata?.['resolvedSpacingMm'] ?? 0);
    placed = base.stones.map((s) => {
      const x = s.center.x - ORIGIN;
      const y = s.center.y - ORIGIN;
      const motif = s.metadata?.['motif'];
      const rest = { stoneSize: s.stoneSize, holeDiameterMm: s.holeDiameterMm, ...(typeof motif === 'number' ? { group: motif } : {}) };
      if (options.pattern !== 'fade') return { x, y, ...rest };
      if (from === 'bottom') return { x, y: shape.heightMm - y, ...rest };
      if (from === 'left') return { x: y, y: x, ...rest };
      if (from === 'right') return { x: shape.widthMm - y, y: x, ...rest };
      return { x, y, ...rest };
    });
  }

  let removedByEdge = 0;
  let removedByAvoid = 0;
  const keepClear = keepClearOf(options.style ?? {});
  const verdicts = placed.map((p) => {
    // An accent stone's larger hole needs its own clearance: the centre must be at least its radius from an edge.
    const radius = p.holeDiameterMm / 2;
    const verdict = classifyZonePoint(shape, p, Math.max(edgeClearance, radius), Math.max(avoidClearance, radius));
    // A strip kept clear along a side of the zone's box (a seam): counted with the edge.
    return verdict === 'ok' && keepClear && inKeepClear(p.x, p.y, shape.widthMm, shape.heightMm, keepClear) ? 'edge' : verdict;
  });
  // A motif is kept whole or not at all: one stone that does not fit takes its copy with it (no half hearts at the edge).
  const groupVerdict = new Map<number, 'edge' | 'avoid'>();
  placed.forEach((p, i) => {
    const verdict = verdicts[i]!;
    if (p.group !== undefined && verdict !== 'ok' && !groupVerdict.has(p.group)) groupVerdict.set(p.group, verdict);
  });
  const kept = placed.filter((p, i) => {
    const verdict = verdicts[i]!;
    const lost = verdict !== 'ok' ? verdict : p.group !== undefined ? groupVerdict.get(p.group) : undefined;
    if (lost === 'edge') removedByEdge++;
    if (lost === 'avoid') removedByAvoid++;
    return lost === undefined;
  });

  const round = (v: number) => Math.round(v * 1e4) / 1e4;
  const stones: Stone[] = kept.map((p, i) => ({
    id: `${p.stoneSize.toLowerCase()}-zone-${i + 1}`,
    center: { x: round(ORIGIN + p.x), y: round(ORIGIN + p.y) },
    stoneSize: p.stoneSize,
    holeDiameterMm: p.holeDiameterMm,
    metadata: { placement: options.pattern, zone: shape.id },
  }));
  const template = createRhinestoneTemplate({
    id: `zone-${shape.id}`,
    name: shape.label,
    stones,
    widthMm: shape.widthMm,
    heightMm: shape.heightMm,
    metadata: {
      generatedBy: 'fillZone',
      zone: shape.id,
      pattern: options.pattern,
      stoneSize: options.stoneSize,
      resolvedSpacingMm,
      seed: options.seed ?? 1,
    },
  });
  const areaMm2 = polygonArea(shape.outline);
  return { template, stoneCount: stones.length, areaMm2, stonesPerCm2: areaMm2 > 0 ? (stones.length / areaMm2) * 100 : 0, removedByEdge, removedByAvoid };
}
