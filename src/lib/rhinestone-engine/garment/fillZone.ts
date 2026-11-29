import type { RhinestoneTemplate, Stone, StoneSizeId } from '../types/index';
import { createAllOverTemplate, type AllOverPattern } from '../allOver/allOverTemplate';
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

export function fillZone(shape: ZoneShape, options: FillZoneOptions): ZoneFill {
  const hole = getRecommendedHoleDiameter(options.stoneSize, options.materialProfileId);
  const { edge: edgeClearance, avoid: avoidClearance } = zoneClearances(shape, hole, options.edgeClearanceMm, options.avoidClearanceMm);

  // The fade runs down the page in the generator; for the other sides the box is turned or flipped.
  const from: FadeFrom = options.fadeFrom ?? 'top';
  const sideways = options.pattern === 'fade' && (from === 'left' || from === 'right');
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
    marginMm: 0,
    materialProfileId: options.materialProfileId,
  });

  const placed = base.stones.map((s) => {
    const x = s.center.x - ORIGIN;
    const y = s.center.y - ORIGIN;
    if (options.pattern !== 'fade') return { x, y };
    if (from === 'bottom') return { x, y: shape.heightMm - y };
    if (from === 'left') return { x: y, y: x };
    if (from === 'right') return { x: shape.widthMm - y, y: x };
    return { x, y };
  });

  let removedByEdge = 0;
  let removedByAvoid = 0;
  const kept = placed.filter((p) => {
    const verdict = classifyZonePoint(shape, p, edgeClearance, avoidClearance);
    if (verdict === 'edge') removedByEdge++;
    if (verdict === 'avoid') removedByAvoid++;
    if (verdict !== 'ok') return false;
    return true;
  });

  const round = (v: number) => Math.round(v * 1e4) / 1e4;
  const stones: Stone[] = kept.map((p, i) => ({
    id: `${options.stoneSize.toLowerCase()}-zone-${i + 1}`,
    center: { x: round(ORIGIN + p.x), y: round(ORIGIN + p.y) },
    stoneSize: options.stoneSize,
    holeDiameterMm: hole,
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
      resolvedSpacingMm: Number(base.metadata?.['resolvedSpacingMm'] ?? 0),
      seed: options.seed ?? 1,
    },
  });
  const areaMm2 = polygonArea(shape.outline);
  return { template, stoneCount: stones.length, areaMm2, stonesPerCm2: areaMm2 > 0 ? (stones.length / areaMm2) * 100 : 0, removedByEdge, removedByAvoid };
}
