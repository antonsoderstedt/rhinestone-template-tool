import { svgStringToPolylines } from '@/src/lib/rhinestone-engine/index';
import { exportPdf } from '@/src/lib/papercraft-engine/export/pdf';
import type { PageDrawing } from '@/src/lib/papercraft-engine/export/render';
import { readSvgSizeMm } from '../components/exportDialogHelpers';
import type { HtvSizeSummary } from './htvSizeCheck';

/** Draw the final SVG cut lines, preserving its transform, millimetre frame and any optional marks. */
export function htvCheckDrawing(svg: string, sv: boolean): PageDrawing | null {
  const size = readSvgSizeMm(svg);
  if (!size || !(size.widthMm > 0 && size.heightMm > 0)) return null;
  const heightMm = size.heightMm + 80;
  const cut: PageDrawing['cut'] = svgStringToPolylines(svg, { cleanup: false }).map(line => ({
    points: line.points.map(({ x, y }) => [10 + x, heightMm - 10 - y]),
    closed: !!line.closed,
  }));
  cut.push({ points: [[10,10],[60,10],[60,60],[10,60]], closed: true });
  return {
    widthMm: Math.max(160, size.widthMm + 20), heightMm, cut, folds: [], text: [], fills: [],
    texts: [
      { x: 67, y: 51, sizeMm: 4, bold: true, text: sv ? 'HTV · Skärlinjer' : 'HTV · Cut lines' },
      { x: 67, y: 42, sizeMm: 3.5, text: sv ? 'Skriv ut i 100 %. Mät rutan på 50 mm.' : 'Print at 100%. Measure the 50 mm square.' },
      { x: 67, y: 35, sizeMm: 3.5, text: sv ? 'Använd SVG-filen i skärmaskinen.' : 'Use the SVG file for cutting.' },
    ],
  };
}

export function htvPdf(svg: string, sv: boolean) {
  const drawing = htvCheckDrawing(svg, sv);
  return drawing ? exportPdf([drawing]) : null;
}

export function htvProduction(summary: HtvSizeSummary, visible: number, excluded: number, mirror: boolean, sv: boolean) {
  const size = summary.designSizeMm;
  const zone = summary.zoneSizeMm;
  if (summary.measuring) return { state: 'blocked' as const, detail: sv ? 'Mäter texten. Kontrollera typsnittet om måtten saknas.' : 'Measuring text. Check the font if no dimensions appear.' };
  if (!visible || !size) return { state: 'blocked' as const, detail: sv ? 'Visa ett lager med skärlinjer på den valda placeringen.' : 'Show a layer with cut lines on the active placement.' };
  const issues = new Set(summary.issues.map(item => item.id));
  const mm = new Intl.NumberFormat(sv ? 'sv-SE' : 'en-US', { maximumFractionDigits: 3, useGrouping: false });
  const detail = [
    `${visible} ${sv ? 'lager' : visible === 1 ? 'layer' : 'layers'} · ${mm.format(size.widthMm)} × ${mm.format(size.heightMm)} mm`,
    issues.has('exceeds-placement') && (sv ? `Minska till ${zone.widthMm} × ${zone.heightMm} mm` : `Reduce to ${zone.widthMm} × ${zone.heightMm} mm`),
    issues.has('exceeds-mat') && (sv ? 'Filen är för stor för mattan' : 'File exceeds mat size'),
    issues.has('needs-large-mat') && (sv ? 'Använd 12 × 24 tum' : 'Use a 12 × 24 in mat'),
    mirror ? sv ? 'Spegelvänd' : 'Mirrored' : sv ? 'Kontrollera spegelvändning' : 'Check mirroring',
    excluded > 0 && (sv ? `${excluded} lager utelämnas` : `${excluded} layers excluded`),
  ].filter(Boolean).join(' · ');
  return { state: !mirror || summary.issues.some(i => i.severity === 'warning') ? 'trial' as const : 'ready' as const, detail };
}
