import { validateGlyphs, validateKerning, type LetterDesign } from './data';
import localFaces from './localFaces';

const sport = 'Simple Sport Narrow';
const editions = [
  { id: 'queen', family: 'Queen', variant: 'Skrivstil', sample: 'Queen' },
  { id: 'sport-filled', family: sport, variant: 'Fylld', sample: 'LOVE' },
  { id: 'sport-duo', family: sport, variant: 'Tvåfärgad', sample: 'LOVE' },
  { id: 'sport-outline', family: sport, variant: 'Kontur', sample: 'LOVE' },
  { id: 'sport-line', family: sport, variant: 'Enkelrad', sample: 'LOVE' },
] as const;
export type FamilyId = (typeof editions)[number]['id'];

type Alphabet = Pick<LetterDesign, 'glyphs' | 'ss' | 'tracking'> & {
  kerning: NonNullable<LetterDesign['kerning']>;
};
const capitals = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function readFace(value: unknown, chars: string, tracking: number, twoColours = false) {
  const data = value as Alphabet & { type: string };
  validateGlyphs(data.glyphs);
  validateKerning(data.kerning, data.glyphs);
  if (
    data.type !== 'studio3-alphabet-1' ||
    data.ss !== 'SS10' ||
    data.kerning.ss !== data.ss ||
    data.tracking !== tracking ||
    data.kerning.tracking !== tracking ||
    data.glyphs.map((g) => g.character).join('') !== chars ||
    data.glyphs.some(({ points }) => {
      const channels = new Set(points.map((p) => p.channel ?? 0));
      return !channels.has(0) || (twoColours ? channels.size !== 2 || !channels.has(2) : channels.size !== 1);
    })
  )
    throw Error('Kontrollera det lokala SS10-alfabetet.');
  return data;
}

function readFaces(): Record<FamilyId, Alphabet> | undefined {
  if (!localFaces) return;
  try {
    const queen = readFace(localFaces.queen, capitals + capitals.toLowerCase(), 1.3);
    const duo = readFace(localFaces.duo, capitals, 6.6, true);
    const line = readFace(localFaces.line, capitals, 8);
    if (!queen.kerning.joins) return;
    // The filled variant combines both channels. The outline uses just
    // the outer channel. Neither needs another copy of the source file.
    const monochrome = (outline: boolean) =>
      duo.glyphs.map(({ character, points }) => ({
        character,
        points: points.filter((p) => !outline || p.channel === 2).map(({ x, y }) => ({ x, y })),
      }));
    return {
      queen,
      'sport-filled': { ...duo, glyphs: monochrome(false) },
      'sport-duo': duo,
      'sport-outline': { ...duo, glyphs: monochrome(true) },
      'sport-line': line,
    };
  } catch {
    // An incomplete local installation must not break the other fonts.
    return;
  }
}
const alphabets = readFaces();
export const hasFamilyPack = !!alphabets;
export const familyFaces: readonly (typeof editions)[number][] = alphabets ? editions : [];

// Keep existing .studio3.json projects portable. Recognise an alphabet even
// after a JSON round trip, without trusting a filename or just a glyph count.
function matches(glyphs: LetterDesign['glyphs'], original: LetterDesign['glyphs']) {
  return (
    glyphs === original ||
    (glyphs.length === original.length &&
      glyphs.every((g, i) => {
        const other = original[i];
        return (
          g.character === other.character &&
          g.points.length === other.points.length &&
          g.points.every(({ x, y, channel }, j) => {
            const p = other.points[j];
            return x === p.x && y === p.y && channel === p.channel;
          })
        );
      }))
  );
}
function sameSpacing(a: Alphabet['kerning'], b: Alphabet['kerning'], id: FamilyId) {
  if (a === b) return true;
  if (a.ss !== b.ss) return false;
  if (a.tracking !== b.tracking) {
    // Offline Sport files store the chosen gap in both tracking fields.
    // Preserve that original reference when the user later moves the slider.
    const extra = +(a.tracking - baseTracking(id)).toFixed(4);
    if (id === 'queen' || extra < 0 || extra > 15 || !Number.isInteger(extra * 2)) return false;
  }
  for (const key of ['pairs', 'triples', 'joins'] as const) {
    const left = a[key],
      right = b[key];
    if (left === right) continue;
    if (!left || !right || Object.keys(left).length !== Object.keys(right).length) return false;
    for (const [k, value] of Object.entries(left)) {
      if (!Object.hasOwn(right, k)) return false;
      const other = right[k];
      if (typeof value === 'number') {
        if (value !== other) return false;
      } else if (
        !Array.isArray(other) ||
        value.length !== other.length ||
        value.some((p: { x: number; y: number }, i: number) => p.x !== other[i].x || p.y !== other[i].y)
      )
        return false;
    }
  }
  return true;
}
export function familyId(d: LetterDesign): FamilyId | undefined {
  const k = d.kerning;
  if (!alphabets || d.mode !== 'own' || !k) return;
  return familyFaces.find(
    ({ id }) => matches(d.glyphs, alphabets[id].glyphs) && sameSpacing(k, alphabets[id].kerning, id)
  )?.id;
}

export function sameFamilyGeometry(a: FamilyId | undefined, b: FamilyId) {
  const solid = (id?: FamilyId) => id === 'sport-filled' || id === 'sport-duo';
  return a === b || (solid(a) && solid(b));
}

const baseTracking = (id: FamilyId) => (id === 'sport-line' ? 3 : 1.6);
export function sportExtra(d: LetterDesign): number | undefined {
  const id = familyId(d);
  if (id && id !== 'queen') return +(d.tracking - baseTracking(id)).toFixed(4);
}

export function withSportExtra(d: LetterDesign, extra: number): LetterDesign {
  const id = familyId(d);
  if (!id || id === 'queen') throw Error('Välj Simple Sport Narrow för att ändra det extra avståndet.');
  if (extra < 0 || extra > 15 || !Number.isInteger(2 * extra)) throw Error('Välj 0–15 mm i steg om 0,5 mm.');
  return { ...d, tracking: +(baseTracking(id) + extra).toFixed(4), widthOverride: 0 };
}

// Unsupported characters must remain visible so the editor can explain
// them. For example, do not expand ß to SS or strip accents from a name.
export const sportWord = (word: string) => word.replace(/[a-z]/g, (c) => c.toUpperCase());

export function familyDesign(d: LetterDesign, id: FamilyId): LetterDesign {
  if (!alphabets) throw Error('Öppna Studio 3 på datorn med de lokala SS10-alfabeten.');
  const { ss, glyphs, kerning, tracking } = alphabets[id];
  const extra = sportExtra(d);
  if (sameFamilyGeometry(familyId(d), id)) return { ...d, glyphs, ss };
  const next: LetterDesign = {
    ...d,
    mode: 'own',
    ss,
    glyphs,
    kerning,
    tracking,
    word: id === 'queen' ? d.word : sportWord(d.word),
    factor: 1,
    widthOverride: 0,
    pairs: [],
  };
  delete next.large;
  if (d.mode === 'warp') next.layout = 'word';
  if (id !== 'queen' && extra !== undefined && extra >= 0 && extra <= 15 && Number.isInteger(2 * extra))
    return withSportExtra(next, extra);
  return next;
}
export { familyDesign as useFamilyDesign };
