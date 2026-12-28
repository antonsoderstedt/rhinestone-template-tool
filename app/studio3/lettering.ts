import { layoutHtvTextLayer } from '../htv/htvTextLayout';
import { parsePath } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { layoutTextToOpenTypePolylines } from '@/src/lib/rhinestone-engine/textOutline/openTypeGeometry';
import { findUnsupportedCharacters, loadOutlineFont } from '@/src/lib/rhinestone-engine/textOutline/fontLoader';
import { arabicFont, bounds, centered, isArabic, layerBase, type Layer, type Point } from './project';
import { bend, fitToStroke, type Guide } from './lettering/path';
import { arabicLayout, normalizeArabic, weldLettering } from './arabic';
import { letterFace } from './lettering/face';
import { localId, scripts, straightFonts } from './lettering/fonts';

// Existing layers without a stored value retain their original contours.
// Tracking is applied in the 48 mm font layout before fitting the word.
export function defaultTextSpacing(font: string) {
  return Object.hasOwn(straightFonts, font) ? 2 : 0;
}

async function latinLayout(text: string, font: string, curve: number, tracking: number) {
  const script = Object.hasOwn(scripts, font) || localId(font);
  if (!script && !Object.hasOwn(straightFonts, font)) throw Error('Okänt typsnitt.');
  const face = script ? await letterFace(font) : (await loadOutlineFont(font).catch(() => {
    throw Error('Typsnittet kunde inte läsas. Försök igen med samma ord eller välj ett annat typsnitt.');
  })).font;
  if (!face) throw Error('Kunde inte läsa det lokala typsnittet. Välj ett annat.');
  const missing = findUnsupportedCharacters(face, text);
  if (missing.length) throw Error('Typsnittet saknar ' + missing.join(' ') + '. Välj ett annat.');
  if (script) {
    // OpenType expects em units, while the fallback takes layout millimetres.
    let paths;
    try {
      paths = parsePath(face.getPath(text, 0, 0, 48, { letterSpacing: tracking / 48 }).toPathData(5), 10, 12);
    } catch {
      // Some script fonts (including Great Vibes) use GSUB lookup 6/2,
      // unsupported in opentype.js. Preserve the base glyphs and kerning.
      paths = layoutTextToOpenTypePolylines({
        text,
        font: face,
        fontSizeMm: 48,
        align: 'center',
        letterSpacingMm: tracking,
      });
    }
    return weldLettering(paths, curve);
  }
  return layoutHtvTextLayer({
    text,
    fontId: font,
    fontSizeMm: 48,
    align: 'center',
    curveAmount: curve,
    letterSpacingMm: tracking,
  });
}

export async function makeText(
  text: string,
  width = 160,
  font = 'archivo-black',
  curve = 0,
  ss = 'SS6',
  guide?: Point[] | Guide,
  tracking?: number
): Promise<Layer> {
  if (!text.trim() || text.length > 64 || /[\p{Cc}]/u.test(text)) throw Error('Skriv 1–64 tecken på en rad.');
  const arabic = isArabic(text);
  if (tracking !== undefined) {
    if (arabic) throw Error('Arabisk text har sammanbundna bokstäver. Behåll det automatiska avståndet.');
    if (!Number.isFinite(tracking) || tracking < -4 || tracking > 30)
      throw Error('Välj ett teckenavstånd mellan −4 och 30.');
  }
  const textPath = Array.isArray(guide) ? guide : guide?.points;
  if (curve && textPath) throw Error('Välj antingen en båge eller en egen textbana.');
  const word = arabic ? normalizeArabic(text) : text;
  const resolved = arabic ? arabicFont : font === arabicFont ? 'archivo-black' : font;
  const paths = arabic
    ? arabicLayout(await letterFace(resolved), word, curve)
    : await latinLayout(word, resolved, curve, tracking ?? defaultTextSpacing(resolved));
  if (!paths?.length) throw Error('Texten saknar konturer. Prova ett annat typsnitt.');
  const raw = paths.map((p) => p.points).filter((r) => r.length >= 3);
  if (arabic && raw.reduce((sum, p) => sum + p.length, 0) > 12000)
    throw Error('Dela det arabiska namnet i kortare ord på egna lager.');
  const outlines = textPath ? bend(raw, textPath) : raw;
  if (!outlines.length || outlines.length > 2048 || outlines.reduce((sum, p) => sum + p.length, 0) > 35000)
    throw Error('För många detaljer. Dela upp texten i kortare ord på egna lager.');
  const placement =
    !Array.isArray(guide) && guide?.anchor ? fitToStroke(guide, bounds(outlines.flat())) : { width };
  const { rings } = centered(outlines, placement.width);
  return layerBase('text', word, {
    text: word,
    rings,
    font: resolved,
    curve,
    tracking,
    ss,
    style: 'hex',
    ...placement,
    ...(textPath ? { textPath } : {}),
  });
}
