import type { Point } from '@/src/lib/rhinestone-engine/index';

/** Drawing helpers for the garment view: plain strings for SVG, no React. Millimetres in, SVG user units (mm) out. */

const r2 = (v: number) => Math.round(v * 100) / 100;

/** A closed outline as an SVG path. */
export function outlinePath(points: readonly Point[]): string {
  if (points.length === 0) return '';
  return `${points.map((p, i) => `${i === 0 ? 'M' : 'L'}${r2(p.x)} ${r2(p.y)}`).join(' ')} Z`;
}

/** Many round stones as ONE path (a thousand circles are one element, so a whole leg stays quick to draw). */
export function stonesPath(points: readonly Point[], radiusMm: number): string {
  const r = r2(radiusMm);
  return points.map((p) => `M${r2(p.x - r)} ${r2(p.y)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`).join('');
}

/** The box to draw: the zone with a little air. Sheets that hang over the zone are cut off by the edge of the drawing. */
export function viewBoxFor(zoneWidthMm: number, zoneHeightMm: number): { x: number; y: number; width: number; height: number } {
  const pad = Math.max(zoneWidthMm, zoneHeightMm) * 0.03;
  return { x: r2(-pad), y: r2(-pad), width: r2(zoneWidthMm + pad * 2), height: r2(zoneHeightMm + pad * 2) };
}

/** Where to write a sheet's number along one axis: the middle of the part of the sheet that is over the zone. */
export function labelAt(startMm: number, lengthMm: number, zoneLengthMm: number): number {
  const from = Math.max(0, startMm);
  const to = Math.min(zoneLengthMm, startMm + lengthMm);
  return r2((from + to) / 2);
}

/** What to tell the person about the joins from the measured gap ratio (the nearest stone across a join as a multiple of the pitch). */
export function seamVerdict(ok: boolean, meanGapRatio: number): 'illegal' | 'even' | 'lighter-line' {
  if (!ok) return 'illegal';
  return meanGapRatio <= 1.25 ? 'even' : 'lighter-line';
}

export interface PhotoPlacementInput {
  photoWidth: number;
  photoHeight: number;
  /** Where the middle of the part is, as a share (0 to 1) of the photo's width and height. */
  centreXShare: number;
  centreYShare: number;
  /** How wide the part is on the photo, as a share of the photo's width. */
  partWidthShare: number;
  rotationDeg: number;
  zoneWidthMm: number;
  zoneHeightMm: number;
}

/** The SVG transform that puts a part drawn in millimetres onto a photo, and a line width in mm that is about one pixel wide on the photo. */
export function photoPlacement(input: PhotoPlacementInput): { transform: string; pxPerMm: number; hairlineMm: number } {
  const pxPerMm = input.zoneWidthMm > 0 ? (input.photoWidth * input.partWidthShare) / input.zoneWidthMm : 1;
  const cx = r2(input.photoWidth * input.centreXShare);
  const cy = r2(input.photoHeight * input.centreYShare);
  return {
    transform: `translate(${cx} ${cy}) rotate(${r2(input.rotationDeg)}) scale(${Math.round(pxPerMm * 1e6) / 1e6}) translate(${r2(-input.zoneWidthMm / 2)} ${r2(-input.zoneHeightMm / 2)})`,
    pxPerMm,
    hairlineMm: pxPerMm > 0 ? Math.max(2 / pxPerMm, 0.1) : 0.1,
  };
}
