import {
  areaZoneShape, countGarment, countSizeRun, packsFor, type GarmentCount, type GarmentSize,
  type RepeatableSheet, type SheetLayout, type ZoneShape,
} from '@/src/lib/rhinestone-engine/index';
import type { AREA_STARTS } from './measuredPlans';

export function printArea(area: (typeof AREA_STARTS)[number]): ZoneShape {
  const { width: w, height: h } = area;
  if (area.id === 'sleeve') return areaZoneShape('tapered', w, h)!;
  return { id: area.id, label: area.en, widthMm: w, heightMm: h, edgeClearanceMm: 4, avoid: [],
    outline: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }] };
}

/** Keep all untouched parts at their standard measures. Substitute the current part, including its adjusted joins, on both sides. */
export function countedGarment(garmentId: GarmentCount['garmentId'], size: GarmentSize, sheet: RepeatableSheet, zoneId: string, layout: SheetLayout, turned: boolean): GarmentCount {
  const standard = countGarment(garmentId, size, sheet, undefined, { turnAlternate: turned });
  const zones = standard.zones.map((zone) => zone.zoneId === zoneId ? { ...zone, layout, stones: layout.totalStones * zone.pieces } : zone);
  return { ...standard, zones, stones: zones.reduce((sum, z) => sum + z.stones, 0), presses: zones.reduce((sum, z) => sum + z.layout.pressCount * z.pieces, 0) };
}

export function countedRun(current: GarmentCount, quantities: Partial<Record<GarmentSize, number>>, sheet: RepeatableSheet, turned: boolean) {
  const units = quantities[current.size] ?? 0;
  const rest = countSizeRun(current.garmentId, { ...quantities, [current.size]: 0 }, sheet, undefined, { turnAlternate: turned });
  const stones = rest.stones + units * current.stones;
  return { garments: rest.garments + units, presses: rest.presses + current.presses * units, stones, ...packsFor(stones) };
}

export function pressRotation(press: { row: number; column: number }, columns: number, mirrored: boolean, turned: boolean) {
  const originalColumn = mirrored ? columns - 1 - press.column : press.column;
  return turned && (originalColumn + press.row) % 2 !== 0 ? 180 : 0;
}
