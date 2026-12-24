import { layoutHtvTextLayer } from '../htv/htvTextLayout';
import * as opentype from 'opentype.js';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { findUnsupportedCharacters, loadOutlineFont } from '@/src/lib/rhinestone-engine/textOutline/fontLoader';
import { arabicFont, centered, isArabic, layerBase, type Layer } from './project';
import { arabicLayout, normalizeArabic } from './arabic';

const asset = '/studio3-fonts/Tajawal-Bold.ttf';
let face: Promise<opentype.Font> | undefined;
async function loadArabic() {
  if (typeof window === 'undefined') {
    const { readFile } = await import('node:fs/promises');
    return opentype.parse(Uint8Array.from(await readFile('public' + asset)).buffer);
  }
  const response = await fetch(withBasePath(asset), { mode: 'same-origin', redirect: 'error' });
  if (!response.ok) throw Error('Typsnittet saknas.');
  return opentype.parse(await response.arrayBuffer());
}
async function arabicFace() {
  try {
    face ??= loadArabic();
    return await face;
  } catch {
    face = undefined;
    throw Error('Kunde inte läsa Tajawal Bold lokalt. Prova igen eller använd Egen bild.');
  }
}

export async function makeText(
  text: string,
  width = 160,
  font = 'archivo-black',
  curve = 0,
  ss = 'SS6'
): Promise<Layer> {
  if (!text.trim() || text.length > 64) throw Error('Skriv 1–64 tecken.');
  if (isArabic(text)) {
    const word = normalizeArabic(text);
    const paths = arabicLayout(await arabicFace(), word, curve);
    if (paths.reduce((sum, p) => sum + p.points.length, 0) > 12000)
      throw Error('Dela det arabiska namnet i kortare ord på egna lager.');
    const { rings } = centered(
      paths.map((p) => p.points),
      width
    );
    return layerBase('text', word, { text: word, rings, font: arabicFont, curve, ss, style: 'hex', width });
  }
  if (font === arabicFont) font = 'archivo-black';
  const loaded = await loadOutlineFont(font);
  if (!loaded.font) throw Error('Kunde inte läsa det lokala typsnittet. Välj ett annat.');
  const missing = findUnsupportedCharacters(loaded.font, text);
  if (missing.length) throw Error('Typsnittet saknar ' + missing.join(' ') + '. Välj ett annat.');
  const paths = await layoutHtvTextLayer({
    text,
    fontId: font,
    fontSizeMm: 48,
    align: 'center',
    curveAmount: curve,
    letterSpacingMm: 2,
  });
  if (!paths?.length) throw Error('Texten saknar konturer. Prova ett annat typsnitt.');
  const { rings } = centered(
    paths.map((p) => p.points).filter((r) => r.length >= 3),
    width
  );
  return layerBase('text', text, { text, rings, font, curve, ss, style: 'hex', width });
}
