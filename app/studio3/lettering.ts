import { layoutHtvTextLayer } from '../htv/htvTextLayout';
import { findUnsupportedCharacters, loadOutlineFont } from '@/src/lib/rhinestone-engine/textOutline/fontLoader';
import { centered, layerBase, type Layer } from './project';

export async function makeText(
  text: string,
  width = 160,
  font = 'archivo-black',
  curve = 0,
  ss = 'SS6'
): Promise<Layer> {
  if (!text.trim() || text.length > 64) throw Error('Skriv 1–64 tecken.');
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
