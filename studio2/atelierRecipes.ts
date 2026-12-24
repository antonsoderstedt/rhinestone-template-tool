import { imageLimits } from './atelierDimensions.mjs';
import { requestedInstructions } from './atelierInstructions.mjs';
export { imageLimits, dimensionChanges } from './atelierDimensions.mjs';
export { typeRequest, ideaMode } from './atelierInstructions.mjs';
export { atelierFaces } from './atelierAlphabet';
// Stored JSON, model output and loaded project metadata are all untrusted.
// These values describe artwork. Material, measured diameter and actual
// clearance always come from the open Studio project.
export const kinds = {
  butterfly: 'Fjäril',
  heart: 'Hjärta',
  bow: 'Rosett',
  flame: 'Flammor',
  star: 'Stjärna',
  flower: 'Blomma',
  orbit: 'Planet',
  skull: 'Dödskalle',
  pocket: 'Fickkant',
  dragon: 'Drake',
  grid: 'Rutnät',
  zodiac: 'Stjärntecken',
};
export const signs = {
  aries: 'Väduren',
  taurus: 'Oxen',
  gemini: 'Tvillingarna',
  cancer: 'Kräftan',
  leo: 'Lejonet',
  virgo: 'Jungfrun',
  libra: 'Vågen',
  scorpio: 'Skorpionen',
  sagittarius: 'Skytten',
  capricorn: 'Stenbocken',
  aquarius: 'Vattumannen',
  pisces: 'Fiskarna',
};
export const styles = {
  none: 'Ingen',
  y2k: 'Y2K',
  tribal: 'Tribal',
  coquette: 'Coquette',
  gothic: 'Gotisk',
  minimal: 'Minimalistisk',
};
export const wings = {
  auto: 'Efter stil',
  round: 'Runda',
  sharp: 'Spetsiga',
  fire: 'Flammande',
  asymmetric: 'Asymmetriska',
};
export const decor = { none: 'Ingen', stars: 'Stjärnor', hearts: 'Hjärtan', sparkles: 'Glitter' };
export const fills = { outline: 'Kontur', solid: 'Fylld', fade: 'Toning' };
export const hues = {
  pink: ['Rosa', '#F08BBF'],
  red: ['Rubin', '#E2415C'],
  blue: ['Safir', '#6197FC'],
  silver: ['Kristall', '#E2E9F2'],
  gold: ['Guld', '#F1BC5D'],
  black: ['Jet', '#46435A'],
};
export const sizes = { SS6: 'SS6', SS10: 'SS10', SS16: 'SS16' };
function pick<T extends object>(table: T, value: unknown, fallback: keyof T): keyof T {
  return typeof value === 'string' && Object.hasOwn(table, value) ? (value as keyof T) : fallback;
}
function bounded(x: unknown, min: number, max: number, fallback: number) {
  return typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, Math.round(x))) : fallback;
}
export function cleanRecipe(input: unknown, imageOnly = false) {
  const r = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const pair = !imageOnly && r.pair === true;
  return {
    kind: pick(kinds, r.kind, 'butterfly'),
    style: pick(styles, r.style, 'y2k'),
    sign: pick(signs, r.sign, 'aries'),
    wing: pick(wings, r.wing, 'auto'),
    decoration: pick(decor, r.decoration, 'stars'),
    fill: pick(fills, r.fill, 'outline'),
    hue: pick(hues, r.hue, 'pink'),
    ss: pick(sizes, r.ss, 'SS10'),
    detail: bounded(r.detail, 1, 3, 2),
    repeat: bounded(r.repeat, 2, 5, 3),
    width: bounded(r.width, pair ? 86 : 40, imageOnly ? imageLimits.width : 220, 110),
    budget: bounded(r.budget, 40, imageOnly ? imageLimits.budget : 1500, 300),
    seed: bounded(r.seed, 1, 999999, 7),
    pair,
  };
}
type Recipe = ReturnType<typeof cleanRecipe>;

// Use the same padded mat as the production planner. The final mask and
// pane cuts are calculated on import and in Production respectively.
export function imageSheet(
  ratio: number,
  sheet: { pad: number; height: number },
  pitch: number,
  requestedWidth?: number,
) {
  if (![ratio, pitch].every(n => Number.isFinite(n) && n > 0) ||
      ![290, 590].includes(sheet.height) || ![3, 5, 8, 10].includes(sheet.pad)) {
    throw Error('Kontrollera bildens proportioner, stenar och skärark.');
  }
  const usableWidth = 290 - 2 * sheet.pad;
  const usableHeight = sheet.height - 2 * sheet.pad;
  const fit = Math.floor(Math.min(usableWidth, usableHeight / ratio));
  const detail = Math.floor(Math.min(fit * 1.5, imageLimits.width / ratio, imageLimits.width));
  const width = requestedWidth ?? Math.max(40, fit);
  const height = width * ratio;
  const columns = Math.ceil(width / usableWidth);
  const rows = Math.ceil(height / usableHeight);
  // Leave room for a solid hexagonal field. The actual mask usually uses
  // fewer stones. A user-specified limit remains binding independently.
  const capacity = Math.ceil(width / pitch) * Math.ceil(height / (pitch * Math.sqrt(3) / 2));
  const budget = Math.min(imageLimits.budget, Math.max(100, 100 * Math.ceil(capacity / 100)));
  return { width, height, fit, detail, budget, sheets: columns * rows };
}

export function variations(r: Recipe) {
  return Array.from({ length: 10 }, (_, i) => ({ ...r, seed: 1 + ((r.seed - 1 + i) % 999999) }));
}
export function makeSeries(r: Recipe) {
  const group: Recipe['kind'][] =
    r.style === 'gothic' || r.style === 'tribal'
      ? ['flame', 'skull', 'dragon', 'heart', 'pocket', 'star']
      : ['butterfly', 'bow', 'heart', 'flower', 'pocket', 'star'];
  const list = variations(r);
  return [r.kind, ...group.filter((k) => k !== r.kind)].slice(0, 6).map((kind, i) => ({ ...list[i], kind }));
}
// Preserve the original seed and copy count unless the user requests a new count.
export function applyIdea(current: Recipe, reply: Partial<Recipe>, description: string, imageOnly = false) {
  const fixed = requestedInstructions(description, current, imageOnly);
  return cleanRecipe({
    ...current,
    ...reply,
    seed: current.seed,
    pair: current.pair,
    ...fixed,
    ...(imageOnly ? { pair: false } : {}),
  }, imageOnly);
}
export function descriptionFor(r: Recipe) {
  const subject = {
    heart: 'a decorative heart',
    pocket: 'a curved embroidered jeans pocket trim',
    butterfly: 'a butterfly with ' + (r.wing === 'auto' ? 'elegant' : r.wing) + ' wings',
    grid: 'a repeating diamond pattern',
    flower: 'a daisy',
    star: 'a five-point star',
    dragon: 'a curled dragon',
    orbit: 'a ringed planet',
    bow: 'a ribbon bow',
    flame: 'stylized flames',
    zodiac: 'the zodiac symbol for ' + r.sign,
    skull: 'a stylized skull',
  }[r.kind];
  return [
    r.pair ? 'a mirrored pair of designs featuring' : '',
    subject,
    r.style === 'none' ? '' : r.style + ' fashion graphic',
    r.decoration === 'none' ? '' : 'small ' + r.decoration,
    'bold black lines on white, no text',
  ]
    .filter(Boolean)
    .join(', ');
}
export function validImage(url: unknown): url is string {
  return (
    typeof url === 'string' && url.length < 6000000 && /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(url)
  );
}
