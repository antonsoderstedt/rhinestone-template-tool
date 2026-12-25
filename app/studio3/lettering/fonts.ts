import {
  getOutlineFontDefinition,
  listOutlineFonts,
  type OutlineFontDefinition,
} from '@/src/lib/rhinestone-engine/textOutline/fontRegistry';

export const arabicFont = 'tajawal-bold';
export const scripts = {
  pacifico: { name: 'Pacifico', file: 'pacifico.woff' },
  lobster: { name: 'Lobster', file: 'Lobster-Regular.ttf' },
  greatvibes: { name: 'Great Vibes', file: 'GreatVibes-Regular.ttf' },
  allura: { name: 'Allura', file: 'Allura-Regular.ttf' },
  caveat: { name: 'Caveat Bold', file: 'caveat.woff' },
};
export const straightFonts = {
  'archivo-black': 'Archivo Black',
  'black-ops-varsity': 'Black Ops',
  'lilita-bubble': 'Lilita One',
  'bitter-slab': 'Bitter',
  'bebas-neue': 'Bebas Neue',
  'anton-condensed': 'Anton',
  'righteous-varsity': 'Righteous',
  'fredoka-one': 'Fredoka',
  'oswald-condensed': 'Oswald',
};
export const scriptFonts: Record<string, string> = Object.fromEntries(
  Object.entries(scripts).map(([id, face]) => [id, face.name])
);
export const fonts: Record<string, string> = { ...straightFonts, ...scriptFonts };
export const localId = (id: string) => /^local:[\w-][\w.-]{0,159}$/u.test(id) && !id.includes('..');

function safe(def: OutlineFontDefinition) {
  if (!def.sourceKind || def.sourceKind === 'bundled' || !def.assetUrl) return false;
  return (
    /^\/(?!\/)[^\\\s]+$/u.test(def.assetUrl) ||
    /^data:(?:font\/[\w.+-]+|application\/[\w.+-]+)?;base64,/u.test(def.assetUrl)
  );
}
export function visibleLibrary(): Record<string, string> {
  const entries = listOutlineFonts().filter((d) => localId('local:' + d.fontId) && safe(d));
  return Object.fromEntries(entries.map((d) => ['local:' + d.fontId, d.displayName]));
}
export function localDefinition(id: string) {
  const def = getOutlineFontDefinition(localId(id) ? id.slice(6) : undefined);
  if (!safe(def))
    throw Error(
      'Typsnittet saknas i det lokala biblioteket. Originalets konturer är kvar. Välj en annan stil för att redigera texten.'
    );
  return def;
}
export function fontName(id?: string) {
  if (id === arabicFont) return 'Tajawal Bold';
  if (id && Object.hasOwn(fonts, id)) return fonts[id];
  if (id && localId(id)) {
    try {
      return localDefinition(id).displayName;
    } catch {
      return 'Saknas i biblioteket';
    }
  }
  return 'Okänt typsnitt';
}
