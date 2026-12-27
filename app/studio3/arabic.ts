import type { Font } from 'opentype.js';
import ClipperLib from 'clipper-lib';
import { parsePath } from '@/src/lib/rhinestone-engine/svg/svgImport';
import type { Polyline } from '@/src/lib/rhinestone-engine/path/polyline';
import { applyArcCurve, centerPolylines } from '../htv/htvGeometry';
import { isArabicName } from './project';

const emMm = 48;
const scale = 10000;

export function normalizeArabic(text: string) {
  const word = text.normalize('NFC');
  if (!isArabicName(word))
    throw Error(
      'Skriv bara arabiska grundbokstäver och mellanslag, utan vokaltecken. Lägg siffror och svensk text i egna lager. För annan skrift kan du använda Egen bild.'
    );
  return word;
}

/** Tajawal Bold glyph origins in font units. OpenType.js shapes and reorders
 * each Arabic run. Isolate word separators and both non-joining boundaries it
 * misses, then place runs in visual order. Kerning pairs are indexed RTL. */
export function arabicRun(font: Font, text: string) {
  const runs = normalizeArabic(text).split(/(?<=ة)|(?=ء)|(?= )|(?<= )/u);
  const glyphs = runs.reverse().flatMap((word) => font.stringToGlyphs(word));
  let pen = 0;
  return glyphs.map((glyph, i) => {
    if (!glyph.index || !glyph.advanceWidth)
      throw Error('Det arabiska typsnittet saknar ett tecken. Använd Egen bild för den här texten.');
    if (i) pen += font.getKerningValue(glyph, glyphs[i - 1]);
    const x = pen;
    pen += glyph.advanceWidth;
    return { glyph, x };
  });
}

// OpenType contours use non-zero winding. Adjacent forms in Tajawal overlap
// at the baseline. Weld them before the editor applies even-odd fill.
export function arabicLayout(font: Font, text: string, curve: number): Polyline[] {
  const paths = arabicRun(font, text).flatMap(({ glyph, x }) => {
    const path = glyph.getPath((x * emMm) / font.unitsPerEm, 0, emMm);
    return parsePath(path.toPathData(5), 10, 12);
  });
  return weldLettering(paths, curve);
}

export function weldLettering(paths: Polyline[], curve: number): Polyline[] {
  if (paths.reduce((sum, p) => sum + p.points.length, 0) > 42000)
    throw Error('För många detaljer. Dela upp orden i flera lager.');
  const union = new ClipperLib.Clipper();
  const parts: ClipperLib.Paths = [];
  // TrueType outlines are closed implicitly. getPath may omit Z.
  const outlines = paths
    .filter((p) => p.points.length >= 3)
    .map((p) => p.points.map(({ x, y }) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) })));
  union.AddPaths(outlines, ClipperLib.PolyType.ptSubject, true);
  union.Execute(
    ClipperLib.ClipType.ctUnion,
    parts,
    ClipperLib.PolyFillType.pftNonZero,
    ClipperLib.PolyFillType.pftNonZero
  );
  if (!parts.length) throw Error('Kunde inte skapa bokstäver. Prova ett annat typsnitt eller Egen bild.');
  const { polylines, widthMm, heightMm } = centerPolylines(
    parts.map((p) => ({
      closed: true,
      points: p.map((v) => ({ x: v.X / scale, y: v.Y / scale })),
    }))
  );
  if (!curve) return polylines;
  if (!Number.isFinite(curve) || Math.abs(curve) > 70 || (heightMm * Math.abs(curve)) / 100 >= widthMm)
    throw Error('Bågen är för skarp för namnet. Minska bågen eller välj rak text.');
  // A baseline may contain long straight sections. Subdivide before bending
  // so the visible and cut edges follow the same arc as the letter shapes.
  const dense = polylines.map(({ points }) => ({
    closed: true,
    points: points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length];
      const n = Math.max(1, Math.ceil((100 * Math.abs(b.x - a.x)) / widthMm));
      return Array.from({ length: n }, (_, j) => ({
        x: a.x + ((b.x - a.x) * j) / n,
        y: a.y + ((b.y - a.y) * j) / n,
      }));
    }),
  }));
  return applyArcCurve(dense, curve);
}
