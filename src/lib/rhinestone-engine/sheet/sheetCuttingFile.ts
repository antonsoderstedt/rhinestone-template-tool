import type { RhinestoneTemplate, Stone } from '../types/index';
import { createBasicSvgExport } from '../export/svgExport';
import type { SheetLayout, SheetPress } from '../garment/sheetLayout';
import type { RepeatableSheet } from './repeatableSheet';

/**
 * The cutting file for a repeatable sheet, and the mirror image of a sheet or a layout (ADR 0072, step 4). Pure and deterministic; millimetres.
 *
 * The sheet is cut ONCE and pressed many times, so there is one file per sheet, not one per press. It carries a cut line round the sheet: the flock
 * is cut to the exact size, so its edges are the reference for laying one press against the last (a chalk line on the garment, or the edge of the
 * press before). Small marks in the margin were tried on paper and do not fit: the material round a hole needs the margin.
 */

/** Where a sheet's corner is in its template (the same page margin the other generators use). */
const ORIGIN = 10;

/** The sheet's template with a cut line round it, ready to export. */
export function createSheetCuttingTemplate(sheet: RepeatableSheet): RhinestoneTemplate {
  return {
    ...sheet.template,
    id: `${sheet.template.id}-cut`,
    cutShapes: [{ id: 'sheet-edge', type: 'rect', x: ORIGIN, y: ORIGIN, widthMm: sheet.widthMm, heightMm: sheet.heightMm }],
  };
}

export interface SheetCuttingFileOptions {
  /** Mark the file as made without an approved calibration (the usual override of the export). */
  uncalibratedOverride?: boolean;
}

/** The SVG for the sheet: every hole a circle, the sheet's edge a rect, width and height in mm (the same rules as every export). */
export function createSheetCuttingSvg(sheet: RepeatableSheet, options: SheetCuttingFileOptions = {}): string {
  return createBasicSvgExport(createSheetCuttingTemplate(sheet), { paddingMm: 5, uncalibratedOverride: options.uncalibratedOverride ?? false });
}

/** A name for the file that says what is in it. */
export function sheetFileName(sheet: RepeatableSheet, mirrored: boolean, uncalibrated: boolean): string {
  const size = `${Math.round(sheet.widthMm)}x${Math.round(sheet.heightMm)}`;
  return `sheet-${sheet.pattern}-${sheet.stoneSize.toLowerCase()}-${size}${mirrored ? '-mirrored' : ''}${uncalibrated ? '-uncalibrated' : ''}.svg`;
}

const round = (v: number) => Math.round(v * 1e4) / 1e4;

/** The sheet turned over left to right: the pattern as a mirror sees it (turn the cut flock over to press it for the other side). */
export function mirrorSheet(sheet: RepeatableSheet): RepeatableSheet {
  const w = sheet.widthMm;
  const points = sheet.points.map((p) => ({ x: round(w - p.x), y: p.y }));
  const stones: Stone[] = sheet.template.stones.map((s) => ({ ...s, center: { x: round(ORIGIN + w - (s.center.x - ORIGIN)), y: s.center.y } }));
  return { ...sheet, points, template: { ...sheet.template, id: `${sheet.template.id}-mirrored`, stones } };
}

/**
 * The finished layout seen in a mirror, for the other side of the garment (the other leg, the other pocket): every stone and every press is
 * flipped across the middle of the zone, and the pressing order is kept, so the work goes the same way on both sides.
 */
export function mirrorLayout(layout: SheetLayout, zoneWidthMm: number): SheetLayout {
  const presses: SheetPress[] = layout.presses.map((p) => ({
    ...p,
    column: layout.columns - 1 - p.column,
    xMm: round(zoneWidthMm - p.xMm - layout.sheetWidthMm),
    points: p.points.map((q) => ({ x: round(zoneWidthMm - q.x), y: q.y })),
  }));
  return { ...layout, presses };
}
