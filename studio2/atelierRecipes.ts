import { dimensions } from './atelierDimensions.mjs';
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
export function cleanRecipe(input: unknown) {
  const r = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const pair = r.pair === true;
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
    width: bounded(r.width, pair ? 86 : 40, 220, 110),
    budget: bounded(r.budget, 40, 1500, 300),
    seed: bounded(r.seed, 1, 999999, 7),
    pair,
  };
}
type Recipe = ReturnType<typeof cleanRecipe>;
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
// Keep explicit physical limits even if a small language model misreads a number.
export function applyIdea(current: Recipe, reply: Partial<Recipe>, description: string) {
  const text = description.toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const next = { ...current, ...reply, ...dimensions(text, current), seed: current.seed, pair: current.pair };
  if (
    /\b(?:två|2|ett par)\s+(?:spegelvända |matchande )?(?:fjäril|hjärt|dödskall|rosett|motiv|drak|blomm|fick|planeter)/.test(
      text
    )
  )
    next.pair = true;
  if (
    /\b(?:en|ett|1)\s+(?:fjäril|hjärta|dödskalle|rosett|motiv|drake|blomma|ficka|planet)\b/.test(text) &&
    !/\b(?:två|2|ett par)\s/.test(text)
  )
    next.pair = false;
  if (next.budget < 40 || next.budget > 1500) throw Error('Välj en stenbudget mellan 40 och 1 500.');
  if (next.width < (next.pair ? 86 : 40) || next.width > 220)
    throw Error('Välj en bredd mellan ' + (next.pair ? 86 : 40) + ' och 220 mm.');
  return cleanRecipe(next);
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
    r.style + ' fashion graphic',
    r.decoration === 'none' ? '' : 'small ' + r.decoration,
    'bold black lines on white, no text',
  ]
    .filter(Boolean)
    .join(', ');
}
export function validImage(url: unknown): url is string {
  return typeof url === 'string' && url.length < 6000000 && /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(url);
}
