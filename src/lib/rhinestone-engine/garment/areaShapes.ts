import type { Point } from '../types/index';
import { getZoneShape, shapeWithOwnMeasures, type ZoneShape } from './garments';
import { polygonBounds } from './polygon';

/**
 * The shape an "all over" area in the Grid tool has: the plain rectangle, or one of the garment shapes of ADR 0072 stretched to the width and
 * height typed in. Pure and deterministic; millimetres.
 */
export type AreaShape = 'rectangle' | 'back-pocket' | 'front-pocket' | 'tapered';

export const AREA_SHAPES: ReadonlyArray<{ id: AreaShape; label: string }> = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'back-pocket', label: 'Back pocket shape' },
  { id: 'front-pocket', label: 'Front pocket shape' },
  { id: 'tapered', label: 'Tapered strip' },
];

export const AREA_SHAPE_IDS: ReadonlySet<string> = new Set(AREA_SHAPES.map((s) => s.id));

/** The zone to fill for a shape and a size, or null for a rectangle (which the plain generator fills). */
export function areaZoneShape(shape: AreaShape, widthMm: number, heightMm: number): ZoneShape | null {
  if (shape === 'rectangle') return null;
  if (shape === 'tapered') {
    // A leg or a sleeve: full width at the top, about three quarters of it at the bottom.
    const inset = widthMm * 0.125;
    const outline: Point[] = [{ x: 0, y: 0 }, { x: widthMm, y: 0 }, { x: widthMm - inset, y: heightMm }, { x: inset, y: heightMm }];
    const b = polygonBounds(outline);
    return { id: 'tapered', label: 'Tapered strip', outline, avoid: [], widthMm: b.maxX - b.minX, heightMm: b.maxY - b.minY, edgeClearanceMm: 4 };
  }
  const base = getZoneShape('jeans', shape, 'M');
  return shapeWithOwnMeasures(base, widthMm, heightMm);
}
