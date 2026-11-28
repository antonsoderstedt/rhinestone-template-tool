import type { Point } from '../types/index';
import { arcBand, polygonBounds } from './polygon';

/**
 * Garments with the parts a design can go on (ADR 0072). Every zone is a shape in millimetres whose corner is at (0, 0) (y down), made for a
 * garment size. The measures are APPROXIMATE standard ones, a starting point: measure the real garment and use `shapeWithOwnMeasures`.
 * Pure and deterministic.
 */

export type GarmentSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
export const GARMENT_SIZES: readonly GarmentSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export type GarmentId = 'jeans' | 'joggers';

/** A part of the zone where no stone goes: a seam, a belt loop, a button. */
export interface AvoidArea {
  id: string;
  label: string;
  outline: Point[];
}

export interface ZoneShape {
  id: string;
  label: string;
  outline: Point[];
  avoid: AvoidArea[];
  widthMm: number;
  heightMm: number;
  /** How far in from the edge of the zone a stone's centre stays (the stitching of a pocket, a seam). */
  edgeClearanceMm: number;
}

export interface GarmentZone {
  id: string;
  label: string;
  description: string;
}

export interface GarmentDefinition {
  id: GarmentId;
  label: string;
  zones: readonly GarmentZone[];
}

export const GARMENTS: readonly GarmentDefinition[] = [
  {
    id: 'jeans',
    label: 'Jeans',
    zones: [
      { id: 'back-pocket', label: 'Back pocket', description: 'The pocket on the seat: a pentagon with its point down.' },
      { id: 'front-pocket', label: 'Front pocket', description: 'The pocket at the front: rounded at the lower corner.' },
      { id: 'side-leg', label: 'Side of the leg', description: 'A long strip along the outer seam, narrower towards the hem.' },
      { id: 'front-leg', label: 'Front of the leg', description: 'The whole front of one leg, from the hip to the hem.' },
      { id: 'waistband', label: 'Waistband', description: 'The band round the waist, with the belt loops and the button left clear.' },
    ],
  },
  {
    id: 'joggers',
    label: 'Joggers',
    zones: [
      { id: 'pocket-cascade', label: 'Pocket cascade', description: 'A curved band round the pocket opening, from the waist to the side.' },
      { id: 'side-leg', label: 'Side of the leg', description: 'A long strip along the side seam.' },
      { id: 'front-leg', label: 'Front of the leg', description: 'The whole front of one leg, from the hip to the cuff.' },
    ],
  },
];

/** How much wider and how much longer than a medium each size is (approximate, a guess to start from). */
const SIZE_SCALE: Record<GarmentSize, { w: number; l: number }> = {
  XS: { w: 0.9, l: 0.94 },
  S: { w: 0.95, l: 0.97 },
  M: { w: 1, l: 1 },
  L: { w: 1.05, l: 1.03 },
  XL: { w: 1.1, l: 1.06 },
  XXL: { w: 1.15, l: 1.09 },
};

export function getGarment(id: GarmentId): GarmentDefinition {
  const garment = GARMENTS.find((g) => g.id === id);
  if (!garment) throw new Error(`Unknown garment "${String(id)}". Choose one of: ${GARMENTS.map((g) => g.id).join(', ')}.`);
  return garment;
}

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

/** A quarter ellipse from (cx + rx, cy) round to (cx, cy + ry), the lower right corner of a shape. */
function quarterEllipse(cx: number, cy: number, rx: number, ry: number, steps = 10): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (Math.PI / 2) * (i / steps);
    out.push({ x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) });
  }
  return out;
}

/** A strip that is `top` wide at the top and `bottom` wide at the bottom, `length` long, centred. */
const taper = (top: number, bottom: number, length: number): Point[] => [
  { x: 0, y: 0 },
  { x: top, y: 0 },
  { x: top - (top - bottom) / 2, y: length },
  { x: (top - bottom) / 2, y: length },
];

/** Moves a shape so that its bounding box starts at (0, 0). */
function normalised(outline: Point[], avoid: AvoidArea[]): { outline: Point[]; avoid: AvoidArea[]; widthMm: number; heightMm: number } {
  const b = polygonBounds(outline);
  const shift = (p: Point): Point => ({ x: p.x - b.minX, y: p.y - b.minY });
  return { outline: outline.map(shift), avoid: avoid.map((a) => ({ ...a, outline: a.outline.map(shift) })), widthMm: b.maxX - b.minX, heightMm: b.maxY - b.minY };
}

type ZoneBuilder = (w: number, l: number) => { outline: Point[]; avoid?: AvoidArea[]; edgeClearanceMm: number };

const BUILDERS: Record<GarmentId, Record<string, ZoneBuilder>> = {
  jeans: {
    'back-pocket': (w, l) => {
      const W = 130 * w;
      const H = 140 * l;
      return {
        outline: [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H * 0.72 }, { x: W / 2, y: H }, { x: 0, y: H * 0.72 }],
        edgeClearanceMm: 7,
      };
    },
    'front-pocket': (w, l) => {
      const W = 110 * w;
      const H = 130 * l;
      return {
        outline: [{ x: 0, y: 0 }, { x: W, y: 0 }, ...quarterEllipse(0, 0.4 * H, W, 0.6 * H), { x: 0, y: H }].filter((p, i, all) => i === 0 || p.x !== all[i - 1]!.x || p.y !== all[i - 1]!.y),
        edgeClearanceMm: 7,
      };
    },
    'side-leg': (w, l) => ({ outline: taper(70 * w, 56 * w, 900 * l), edgeClearanceMm: 4 }),
    'front-leg': (w, l) => ({ outline: taper(250 * w, 190 * w, 1000 * l), edgeClearanceMm: 5 }),
    waistband: (w, l) => {
      const W = 840 * w;
      const H = 38;
      // Five belt loops across the band and the button at the left end are left clear (positions are a starting point).
      const avoid: AvoidArea[] = [0.12, 0.3, 0.5, 0.7, 0.88].map((at, i) => ({ id: `loop-${i + 1}`, label: `Belt loop ${i + 1}`, outline: rect(at * W - 7, 0, 14, H) }));
      avoid.push({ id: 'button', label: 'Button', outline: rect(0.03 * W, 7, 24, 24) });
      void l;
      return { outline: rect(0, 0, W, H), avoid, edgeClearanceMm: 3 };
    },
  },
  joggers: {
    'pocket-cascade': (w, l) => ({ outline: arcBand({ x: 0, y: 0 }, 60 * Math.min(w, l), 190 * Math.min(w, l), 0, 90, 14), edgeClearanceMm: 3 }),
    'side-leg': (w, l) => ({ outline: taper(60 * w, 46 * w, 800 * l), edgeClearanceMm: 4 }),
    'front-leg': (w, l) => ({ outline: taper(220 * w, 170 * w, 800 * l), edgeClearanceMm: 5 }),
  },
};

/** The shape of one zone of a garment, for a size. Throws a clear error for a garment, zone or size that does not exist. */
export function getZoneShape(garmentId: GarmentId, zoneId: string, size: GarmentSize): ZoneShape {
  const garment = getGarment(garmentId);
  const zone = garment.zones.find((z) => z.id === zoneId);
  if (!zone) throw new Error(`Unknown zone "${zoneId}" on ${garment.label}. Choose one of: ${garment.zones.map((z) => z.id).join(', ')}.`);
  const scale = SIZE_SCALE[size];
  if (!scale) throw new Error(`Unknown size "${String(size)}". Choose one of: ${GARMENT_SIZES.join(', ')}.`);
  const built = BUILDERS[garmentId][zoneId]!(scale.w, scale.l);
  const n = normalised(built.outline, built.avoid ?? []);
  return { id: zone.id, label: zone.label, outline: n.outline, avoid: n.avoid, widthMm: n.widthMm, heightMm: n.heightMm, edgeClearanceMm: built.edgeClearanceMm };
}

/** The same shape stretched to the width and height the person measured on the real garment. */
export function shapeWithOwnMeasures(shape: ZoneShape, widthMm: number, heightMm: number): ZoneShape {
  if (!(widthMm > 0) || !(heightMm > 0) || !Number.isFinite(widthMm) || !Number.isFinite(heightMm)) {
    throw new Error(`Own measures must be positive numbers, got ${widthMm} x ${heightMm}.`);
  }
  const sx = widthMm / shape.widthMm;
  const sy = heightMm / shape.heightMm;
  const scale = (p: Point): Point => ({ x: p.x * sx, y: p.y * sy });
  return { ...shape, outline: shape.outline.map(scale), avoid: shape.avoid.map((a) => ({ ...a, outline: a.outline.map(scale) })), widthMm, heightMm };
}

/** The same shape flipped left to right: the other pocket, the other leg. */
export function mirrorShape(shape: ZoneShape): ZoneShape {
  const flip = (p: Point): Point => ({ x: shape.widthMm - p.x, y: p.y });
  return { ...shape, outline: shape.outline.map(flip), avoid: shape.avoid.map((a) => ({ ...a, outline: a.outline.map(flip) })) };
}
