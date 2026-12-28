import type { LetterGlyph } from '@/src/lib/rhinestone-engine/studio3/alphabet';
import { originalFaces } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { getDefaultMaterialProfile } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { SVG_ALPHABET_REGISTRY } from '@/src/lib/rhinestone-engine/svgAlphabet/svgAlphabetRegistry';
import { RHINESTONE_FONT_REGISTRY } from '@/src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontRegistry';
import { studioSources } from './studioFonts';
import { fonts } from '../lettering/fonts';

export const sizes: readonly string[] = getDefaultMaterialProfile().supportedStoneSizes;
export const sources: {
  id: string;
  label: string;
  sizes: readonly string[];
  sample: string;
  style: string;
  tags?: string;
}[] = [
  ...originalFaces,
  ...studioSources,
  ...SVG_ALPHABET_REGISTRY.filter((a) => a.category === 'Library').map((a) => ({
    id: 'svg:' + a.alphabetId,
    label: a.displayName,
    sample: a.suggestedText,
    style: a.style,
    sizes: a.supportedTargetStoneSizeIds,
  })),
  ...RHINESTONE_FONT_REGISTRY.filter((a) => a.category !== 'Fixture').map((a) => ({
    id: 'font:' + a.fontId,
    label: a.displayName,
    sample: a.suggestedText,
    style: a.style,
    sizes: a.supportedTargetStoneSizeIds,
  })),
]
  .filter((a) => a.sizes.some((s) => sizes.includes(s)))
  .sort((a, b) => a.label.localeCompare(b.label, 'sv'));

// Millimetres in the original alphabet. A triple can add clearance
// before the last character when a swash reaches past the middle one.
export type LetterKerning = {
  ss: string;
  tracking: number;
  pairs: Record<string, number>;
  triples?: Record<string, number>;
  // Intermediate SS centres in the left letter's original coordinate system.
  joins?: Record<string, { x: number; y: number }[]>;
};
export type LetterDesign = {
  mode: 'warp' | 'registered' | 'own';
  word: string;
  second: string;
  paired: boolean;
  width: number;
  height: number;
  upper: number;
  lower: number;
  opening: number;
  face: string;
  variant: 'stroke' | 'outline';
  ss: string;
  color: string;
  source: string;
  layout: 'word' | 'preview' | 'cards';
  lineSpacing: number;
  factor: number;
  large?: true;
  extraHeight: number;
  radius: number;
  minWidth: number;
  cardGap: number;
  pad: number;
  tracking: number;
  glyphs: LetterGlyph[];
  kerning?: LetterKerning;
  pairs: number[];
  bend: number;
  budget: number;
  widthOverride: number;
  seam?: {
    guide: { x: number; y: number }[];
    offset: number;
    start: number;
    reverse: boolean;
    tilt: number;
    anchor: 'left' | 'middle' | 'right';
  };
};
export const initialDesign: LetterDesign = {
  mode: 'registered',
  word: 'LILLY',
  second: 'LOVE',
  paired: false,
  width: 168,
  height: 52,
  upper: -12,
  lower: 6,
  opening: 10,
  face: 'pacifico',
  variant: 'stroke',
  ss: 'SS6',
  color: '#ecf3ff',
  source: 'font:small-line-font',
  layout: 'word',
  pad: 3,
  tracking: 2,
  lineSpacing: 4,
  factor: 1,
  extraHeight: 0,
  radius: 2,
  minWidth: 12,
  cardGap: 3,
  glyphs: [],
  pairs: [],
  bend: 0,
  budget: 0,
  widthOverride: 0,
};

function onlyKeys(o: object, allowed: string[]) {
  return Object.keys(o).length === allowed.length && Object.keys(o).every((k) => allowed.includes(k));
}
function within(value: number, lo: number, hi: number) {
  return Number.isFinite(value) && value >= lo && value <= hi;
}
function word(value: unknown) {
  return typeof value === 'string' && value.length <= 64 && !/[\p{Cc}]/u.test(value.replaceAll('\n', ''));
}
export function validateGlyphs(value: unknown): asserts value is LetterGlyph[] {
  if (!Array.isArray(value) || !value.length || value.length > 64) throw Error('Välj 1–64 bokstavsmallar.');
  let count = 0;
  const seen = new Set<string>();
  for (const glyph of value) {
    if (
      !glyph ||
      !onlyKeys(glyph, ['character', 'points']) ||
      typeof glyph.character !== 'string' ||
      !/^[\p{L}\p{N}\p{P}\p{S}]$/u.test(glyph.character) ||
      glyph.character.normalize('NFC') !== glyph.character ||
      seen.has(glyph.character) ||
      !Array.isArray(glyph.points) ||
      !glyph.points.length ||
      (count += glyph.points.length) > 12000
    )
      throw Error('Varje tecken ska vara unikt. Välj högst 12 000 stenar per alfabet.');
    seen.add(glyph.character);
    for (const p of glyph.points) {
      if (!p || !within(p.x, 0, 1200) || !within(p.y, -1200, 1200))
        throw Error('Bokstaven har ogiltiga koordinater.');
      const colored = p.channel !== undefined;
      if (!onlyKeys(p, colored ? ['x', 'y', 'channel'] : ['x', 'y']) ||
          (colored && (!Number.isInteger(p.channel) || !within(p.channel, 0, 3))))
        throw Error('Kontrollera stenarnas färgkanaler i bokstavsfilen.');
    }
  }
}
export function validateKerning(value: unknown, glyphs: LetterGlyph[]): asserts value is LetterKerning {
  const k = value as LetterKerning;
  const chars = new Set(glyphs.map((g) => g.character));
  function validTable(table: Record<string, number>, length: number) {
    if (!table || typeof table !== 'object' || Array.isArray(table)) return false;
    const keys = Object.keys(table);
    return keys.length <= 4096 && keys.every((key) => {
      const letters = Array.from(key);
      return letters.length === length && letters.every((c) => chars.has(c)) &&
        within(table[key], length === 2 ? -50 : 0, 50);
    });
  }
  if (
    !k ||
    !onlyKeys(k, [
      'ss', 'tracking', 'pairs',
      ...(k.triples === undefined ? [] : ['triples']),
      ...(k.joins === undefined ? [] : ['joins']),
    ]) ||
    !sizes.includes(k.ss) ||
    !within(k.tracking, 0, 50) ||
    !validTable(k.pairs, 2) ||
    (k.triples !== undefined && !validTable(k.triples, 3))
  )
    throw Error('Kontrollera bokstavsavstånden i alfabetfilen.');
  if (k.joins === undefined) return;
  const invalid = 'Kontrollera stenarna mellan bokstäverna i alfabetfilen.';
  if (!k.joins || typeof k.joins !== 'object' || Array.isArray(k.joins)) throw Error(invalid);
  let total = 0;
  for (const [pair, points] of Object.entries(k.joins)) {
    if (
      !Object.hasOwn(k.pairs, pair) ||
      !Array.isArray(points) ||
      !points.length ||
      points.length > 16 ||
      (total += points.length) > 12000 ||
      points.some((p) =>
        !p || !onlyKeys(p, ['x', 'y']) || !within(p.x, 0, 1200) || !within(p.y, -1200, 1200)
      )
    )
      throw Error(invalid);
  }
}

export function validateLetterDesign(value: unknown): void {
  const v = value as LetterDesign;
  if (
    !v ||
    !onlyKeys(v, [
      ...Object.keys(initialDesign),
      ...(Object.hasOwn(v, 'kerning') ? ['kerning'] : []),
      ...(Object.hasOwn(v, 'large') ? ['large'] : []),
      ...(Object.hasOwn(v, 'seam') ? ['seam'] : []),
    ]) ||
    !within(v.bend, -55, 55) ||
    !within(v.budget, 0, 40000) ||
    !Number.isSafeInteger(v.budget) ||
    !within(v.widthOverride, 0, 5000) ||
    !Array.isArray(v.pairs) ||
    v.pairs.length > 63 ||
    !v.pairs.every((s) => within(s, -50, 50)) ||
    !['warp', 'registered', 'own'].includes(v.mode) ||
    !word(v.word) ||
    !v.word.trim() ||
    !word(v.second) ||
    typeof v.paired !== 'boolean' ||
    (v.mode === 'warp' && v.paired && !v.second.trim()) ||
    !within(v.width, 20, 600) ||
    !within(v.height, 12, 300) ||
    !within(v.upper, -100, 100) ||
    !within(v.lower, -100, 100) ||
    !within(v.opening, 1, 120) ||
    !within(v.pad, 0, 20) ||
    !within(v.tracking, 0, 50) ||
    !within(v.lineSpacing, 0, 100) ||
    (Object.hasOwn(v, 'large') &&
      (v.large !== true ||
        v.mode !== 'registered' ||
        typeof v.source !== 'string' ||
        !v.source.startsWith('original:'))) ||
    !within(v.factor, 1, 3) ||
    !within(v.extraHeight, 0, 60) ||
    !within(v.radius, 0, 15) ||
    !within(v.minWidth, 0, 50) ||
    !within(v.cardGap, 0, 20) ||
    typeof v.face !== 'string' ||
    !Object.hasOwn(fonts, v.face) ||
    !['stroke', 'outline'].includes(v.variant) ||
    !sizes.includes(v.ss) ||
    typeof v.color !== 'string' ||
    !/^#[a-f\d]{6}$/i.test(v.color) ||
    !sources.some((a) => a.id === v.source && (v.mode !== 'registered' || a.sizes.includes(v.ss))) ||
    !['cards', 'word', 'preview'].includes(v.layout) ||
    !Array.isArray(v.glyphs) ||
    (v.mode !== 'own' && (v.glyphs.length !== 0 || v.kerning !== undefined))
  )
    throw Error('Kontrollera alfabetet, texten och dess mått.');
  if (v.seam !== undefined) {
    const s = v.seam;
    if (
      !s ||
      !onlyKeys(s, ['guide', 'offset', 'start', 'reverse', 'tilt', 'anchor']) ||
      v.mode === 'warp' ||
      v.layout !== 'word' ||
      !within(s.offset, -200, 200) ||
      !within(s.start, -1200, 1200) ||
      !within(s.tilt, 0, 100) ||
      typeof s.reverse !== 'boolean' ||
      !['left', 'middle', 'right'].includes(s.anchor) ||
      !Array.isArray(s.guide) ||
      s.guide.length < 2 ||
      s.guide.length > 512 ||
      s.guide.some(
        (p) => !p || !onlyKeys(p, ['x', 'y']) || !within(p.x, -3000, 3000) || !within(p.y, -3000, 3000),
      )
    )
      throw Error('Kontrollera sömmens mått och placering.');
  }
  if (v.mode === 'own') {
    validateGlyphs(v.glyphs);
    if (v.kerning !== undefined) validateKerning(v.kerning, v.glyphs);
    const characters = new Set(v.glyphs.map((g) => g.character));
    const absent = [
      ...new Set([...v.word.normalize('NFC')].filter((c) => c !== ' ' && c !== '\n' && !characters.has(c))),
    ];
    if (absent.length)
      throw Error('Alfabetet saknar ' + absent.join(' ') + '. Lägg till tecknen eller ändra ordet.');
  }
}
