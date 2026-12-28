import {
  createLetterStencilTemplate,
  type LetterStencilSource,
} from '@/src/lib/rhinestone-engine/letterStencil/letterStencilTemplate';
import {
  loadRhinestoneFont,
  type LoadedRhinestoneFont,
} from '@/src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontLoader';
import { extractStonesFromGlyph } from '@/src/lib/rhinestone-engine/rhinestoneFont/glyphExtraction';
import { latinBase } from '@/src/lib/rhinestone-engine/studio3/originals/latin';
import {
  bendLetters,
  buildLetterCards,
  adjustWord,
  nordicMarks,
  fitLetterWidth,
  type LetterGlyph,
  type LetterDot,
  type WordPart,
} from '@/src/lib/rhinestone-engine/studio3/alphabet';
import { closest } from '@/src/lib/rhinestone-engine/studio3/dotPattern';
import {
  originalGlyphs,
  originalText,
  originalTracking,
  kitCharacters,
} from '@/src/lib/rhinestone-engine/studio3/originals';
import { defaultSvgAlphabetGlyphLoader } from '@/src/lib/rhinestone-engine/svgAlphabet/svgAlphabetLoader';
import type { SvgAlphabetGlyphLoader } from '@/src/lib/rhinestone-engine/svgAlphabet/svgAlphabetTemplate';
import type { StoneSizeId } from '@/src/lib/rhinestone-engine/types/index';
import { checkLetterSource } from '../../lib/letterAvailability';
import { applyIdeas } from '../apply';
import { checkedPlacement } from '../changeGuard';
import { makeText } from '../lettering';
import { gap, holes, type Project } from '../project';
import { assemble } from '../scene';
import { type LetterDesign, validateLetterDesign } from './data';

import { studioColor, studioGlyphs } from './studioFonts';
import { sportExtra, sportWord, familyId, sameFamilyGeometry } from './families';

export function defaultTracking(d: LetterDesign) {
  if (d.mode === 'own' && d.kerning) return d.kerning.tracking;
  return d.mode === 'registered' && d.source.startsWith('original:')
    ? originalTracking(d.source, d.ss, d.factor)
    : 2;
}

// Use identical spacing for the size comparison and the selected result.
export function editLetters(prev: LetterDesign, edit: Partial<LetterDesign>): LetterDesign {
  const next = { ...prev, ...edit };
  if (next.mode !== 'own' || (edit.glyphs && !edit.kerning)) delete next.kerning;
  if (!next.large || next.mode !== 'registered' || !next.source.startsWith('original:')) delete next.large;
  if (next.large !== prev.large) next.widthOverride = 0;
  if (
    edit.tracking === undefined &&
    (next.source !== prev.source ||
      next.ss !== prev.ss ||
      next.mode !== prev.mode ||
      next.factor !== prev.factor) &&
    prev.tracking === defaultTracking(prev)
  )
    next.tracking = defaultTracking(next);
  if (edit.word !== undefined && sportExtra(next) !== undefined) next.word = sportWord(next.word);
  if(next.word!==prev.word||next.mode!==prev.mode)next.pairs=[];
  else if(next.glyphs!==prev.glyphs){
    const id=familyId(next);
    if(!id||!sameFamilyGeometry(familyId(prev),id))next.pairs=[];
  }
  if (next.mode === 'warp' || next.layout !== 'word') delete next.seam;
  if (next.width !== prev.width) next.widthOverride = 0;
  return next;
}

const withoutSpaces = (s: string) => Array.from(s.normalize('NFC')).filter((c) => c !== ' ' && c !== '\n');
function requireLetters(missing: string[]) {
  if (missing.length)
    throw Error(
      'Alfabetet saknar ' +
        [...new Set(missing)].join(' ') +
        '. Prova versaler, byt alfabet eller ändra ordet.',
    );
}

// Some OpenType sources duplicate the same stone drawing under different
// glyph IDs. Compare the actual centres, including their baseline position.
function glyphMatcher(font: LoadedRhinestoneFont['font']) {
  const drawings = new Map<string, string>();
  function drawing(c: string) {
    let key = drawings.get(c);
    if (key === undefined) {
      key = extractStonesFromGlyph(font, c)
        .stones.map(({ localX, localY }) => localX + ',' + localY)
        .sort()
        .join('|');
      drawings.set(c, key);
    }
    return key;
  }
  return (a: string, b: string) => {
    // Uppercasing ß, for example, produces two letters, not an alias for S.
    if (a === b || Array.from(b).length !== 1) return false;
    const left = font.charToGlyphIndex(a);
    const right = font.charToGlyphIndex(b);
    if (!left || !right) return false;
    if (left === right) return true;
    const shape = drawing(a);
    return !!shape && shape === drawing(b);
  };
}

async function verifiedText(design: LetterDesign, loader: SvgAlphabetGlyphLoader) {
  const [kind, id] = design.source.split(':');
  const original = design.word.normalize('NFC');
  const check = (s: string) =>
    checkLetterSource(
      kind === 'svg' ? 'svg-alphabet' : 'rhinestone-font',
      id,
      design.ss as StoneSizeId,
      s,
      loader,
    );
  const availability = await check(original);
  const nordic = /[åäöÅÄÖ]/u;
  const missing = [...availability.missing];
  const aliases = new Set<string>();
  if (kind === 'font' && (availability.stones || missing.length)) {
    const { font } = await loadRhinestoneFont(id, design.ss as StoneSizeId);
    const same = glyphMatcher(font);
    for (const c of new Set(original)) {
      const base = latinBase(c);
      // Only Swedish marks are composed here. Reject other aliases that
      // silently drop a required mark instead of cutting a different name.
      if (!missing.includes(c) && base !== c && (same(c, base) || same(c, base.toUpperCase())))
        missing.push(c);
      const key = missing.includes(c) ? base : c;
      if (same(key, key.toUpperCase())) aliases.add(c);
    }
  }
  requireLetters(missing.filter((c) => !nordic.test(c)));
  const sourceCharacter = (c: string) => (missing.includes(c) ? latinBase(c) : c);
  const text = Array.from(original, sourceCharacter).join('');
  const base = text === original ? availability : await check(text);
  if (base.missing.length) {
    const unsupported = Array.from(original).filter((c) => base.missing.includes(sourceCharacter(c)));
    requireLetters(unsupported.length ? unsupported : base.missing);
  }
  if (!base.stones)
    throw Error('Kunde inte läsa alfabetet här. Prova ett annat alfabet eller en annan stenstorlek.');
  return { text, missing, aliases };
}

// Share the exact same writing baseline and native advances across both
// layouts. Expand each letter before applying tracking and leading in mm.
async function registeredGlyphs(design: LetterDesign, loader: SvgAlphabetGlyphLoader) {
  const [kind, id] = design.source.split(':');
  const source: LetterStencilSource =
    kind === 'svg'
      ? { type: 'svg-alphabet', alphabetId: id, glyphLoader: loader }
      : { type: 'rhinestone-font', rhinestoneFontId: id };
  const targetStoneSizeId = design.ss as StoneSizeId;
  const d = holes[design.ss];
  const { text, missing, aliases } = await verifiedText(design, loader);
  const { template, cards, unsupportedCharacters } = await createLetterStencilTemplate({
    text,
    source,
    targetStoneSizeId,
    targetStoneSizeMm: d,
    cardPaddingMm: 0,
    minCardWidthMm: 0,
    layoutMode: 'cut-sheet',
  });
  requireLetters(unsupportedCharacters);
  // Retain each source's true baseline and advance before packing the cards.
  const glyphs = new Map<string, LetterGlyph>();
  const letters = withoutSpaces(design.word);
  let factor = design.factor;
  for (const [i, card] of cards.entries()) {
    const character = letters[i];
    if (glyphs.has(character)) continue;
    const frame = template.cutShapes?.find((a) => a.id === card.cardId);
    if (!frame) throw Error('Kortet saknar ram.');
    const raw = template.stones
      .filter((s) => s.metadata?.cardId === card.cardId)
      .map((s) => ({ x: s.center.x - frame.x, y: s.center.y - frame.y - card.baselineMm }));
    if (!raw.length) throw Error('Ett kort saknar hål.');
    const points = missing.includes(character) ? nordicMarks(raw, character, d) : raw;
    if (points.length > 1) factor = Math.max(factor, (d + gap + 0.008) / closest(points));
    glyphs.set(character, { character, points, advance: card.widthMm });
  }
  if (!Number.isFinite(factor) || factor > 3)
    throw Error('Stenarna ligger för tätt i alfabetet. Välj ett annat alfabet.');
  for (const glyph of glyphs.values()) {
    if (glyph.advance) glyph.advance = (glyph.advance - d) * factor + d;
    for (const p of glyph.points) {
      p.x = (p.x - d / 2) * factor + d / 2;
      p.y *= factor;
    }
  }
  return {
    glyphs: [...glyphs.values()].map((g) =>
      aliases.has(g.character) ? { ...g, shownAs: g.character.toUpperCase() } : g,
    ),
    factor,
    missing,
  };
}

// Extend the outgoing stroke only in words. The alphabet's standalone
// letters and stencil cards are never modified. Spaces break the connection.
function prepareWord(d: LetterDesign, parts: WordPart[], points: LetterDot[]) {
  const k = d.kerning;
  if (d.mode !== 'own' || !k) return { parts, points, offsets: d.pairs };
  const chars = Array.from(d.word.normalize('NFC'));
  const starts = new Map(d.glyphs.map((g) => [g.character, g.points[0]]));
  const offsets: number[] = [];
  const expanded: LetterDot[] = [];
  const groups: WordPart[] = [];
  let cursor = 0;
  for (const [i, left] of chars.entries()) {
    if (left === ' ' || left === '\n') continue;
    const right = chars[i + 1];
    const pair = right ? left + right : '';
    const correction = k.pairs[pair];
    // buildLetterCards scales the centres but leaves the hole and tracking
    // in mm. Scale the authored advance and keep manual changes in mm.
    const base = correction === undefined
      ? 0
      : (correction + holes[k.ss] + k.tracking) * d.factor - holes[d.ss] - k.tracking;
    const extra = i > 0 && right ? k.triples?.[chars[i - 1] + pair] ?? 0 : 0;
    const part = parts[offsets.length];
    const fine = extra * d.factor + (d.pairs[offsets.length] ?? 0);
    offsets.push(base + fine);
    if (!k.joins) continue;
    const first = points[cursor];
    for (let t = 0; t < part.count; t++) expanded.push(points[cursor++]);
    const join = k.joins[pair] ?? [];
    if (join.length) {
      const origin = starts.get(left)!;
      // Spread any manual spacing correction across the stroke, retaining
      // each physical diameter. adjustWord checks the complete result.
      const delta = d.tracking - k.tracking + fine;
      for (const [index, pt] of join.entries()) {
        expanded.push({
          ...first,
          x: first.x + (pt.x - origin.x) * d.factor + delta * (index + 1) / (join.length + 1),
          y: first.y + (pt.y - origin.y) * d.factor,
        });
      }
    }
    groups.push({ ...part, count: part.count + join.length });
  }
  if (expanded.length > 40000) throw Error('Högst 40 000 stenar. Dela upp ordet.');
  return k.joins ? { parts: groups, points: expanded, offsets } : { parts, points, offsets };
}

export async function planLetters(
  d: LetterDesign,
  loader: SvgAlphabetGlyphLoader = defaultSvgAlphabetGlyphLoader,
) {
  if (!d.word.trim() || (d.mode === 'warp' && d.paired && !d.second.trim()))
    throw Error('Skriv ett ord på varje rad.');
  if (d.mode === 'own' && !d.glyphs.length)
    throw Error('Börja med en rad bokstäver från en bild eller öppna ett sparat alfabet.');
  validateLetterDesign(d);
  const size = { ss: d.ss, d: holes[d.ss] };
  if (d.mode === 'warp') {
    const outline = async (word: string) =>
      (await makeText(word.normalize('NFC'), d.width, d.face, 0, d.ss)).rings!;
    const top = await outline(d.word),
      bottom = d.paired ? await outline(d.second) : [];
    const preview = bendLetters(top, bottom, {
      ...size,
      width: d.width,
      height: d.height,
      upper: d.upper,
      lower: d.lower,
      opening: d.opening,
    });
    if (d.widthOverride)
      for (const variant of [preview.stroke, preview.outline])
        variant.dots = fitLetterWidth(variant.dots, d.widthOverride);
    return { kind: 'warp' as const, preview };
  }
  const studio = d.mode === 'registered' && d.source.startsWith('studio:');
  const original = d.mode === 'registered' && d.source.startsWith('original:');
  const text = original ? originalText(d.word) : d.word;
  const familyFrames = original && d.layout !== 'word';
  const { glyphs, factor, missing } = original
    ? {
        glyphs: originalGlyphs(d.source, d.ss, familyFrames ? text + kitCharacters : text, d.factor, d.large),
        factor: d.factor,
        missing: [],
      }
    : studio
      ? { glyphs: await studioGlyphs(d), factor: d.factor, missing: [] }
      : d.mode === 'own'
        ? {
            glyphs: d.glyphs.map((g) => ({
              ...g,
              points: g.points.map((p) => ({ ...p, x: p.x * d.factor, y: p.y * d.factor })),
            })),
            factor: d.factor,
            missing: [],
          }
        : await registeredGlyphs(d, loader);
  const settings = {
    ...size,
    familyFrames,
    pad: d.pad,
    tracking: d.tracking,
    lineSpacing: d.lineSpacing,
    extraHeight: d.extraHeight,
    radius: d.radius,
    minWidth: d.minWidth,
    cardGap: d.cardGap,
    layout: d.layout,
  };
  const uppercase = glyphs
    .filter((g) => 'shownAs' in g && g.shownAs === g.character.toUpperCase() && g.shownAs !== g.character)
    .map((g) => g.character);
  const cards = buildLetterCards(text, glyphs, settings);
  let parts = cards.cards.map((c) => ({ character: c.character, count: c.points.length }));
  // Hidden word settings must not invalidate safe, independent card frames.
  // Garment geometry uses the true word settings from every tab.
  let placementIssue: string | undefined;
  try {
    const word =
      d.layout === 'word'
        ? cards
        : buildLetterCards(text, glyphs, { ...settings, layout: 'word', familyFrames: false });
    const prepared = prepareWord({ ...d, word: text }, parts, word.dots);
    const adjusted = adjustWord(text, prepared.parts, prepared.points, prepared.offsets, d.bend);
    cards.dots = fitLetterWidth(adjusted, d.widthOverride);
    parts = prepared.parts;
  } catch (e) {
    if (d.layout === 'word') throw e;
    placementIssue = e instanceof Error ? e.message : 'Kontrollera ordets mått.';
  }
  return { kind: 'cards' as const, factor, parts, missing, uppercase, placementIssue, ...cards };
}
export type LetterPlan = Awaited<ReturnType<typeof planLetters>>;

export function wordDots(plan: LetterPlan, design: LetterDesign): LetterDot[] {
  return plan.kind === 'warp' ? plan.preview[design.variant].dots : plan.dots;
}

// Width through the outermost hole edges. Every centre, including those
// on a descender or a composed mark, moves by one uniform scale.
export function minimumWordWidth(points: LetterDot[]) {
  const d = points[0].d;
  let left = Infinity,
    right = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
  }
  if (right - left < 1e-8) return d;
  const ratio = (d + gap + 0.005) / closest(points);
  return Math.ceil((d + (right - left) * ratio) * 10) / 10;
}

export async function placeLetters(
  p: Project,
  targetId: string | undefined,
  design: LetterDesign,
  plan: LetterPlan,
  zone?: string,
) {
  validateLetterDesign(design);
  if (plan.kind === 'cards' && plan.placementIssue) throw Error(plan.placementIssue);
  const target = targetId ? p.layers.find((l) => l.id === targetId) : undefined;
  if (targetId && (!target?.letterDesign || target.hidden || target.side !== p.garment.side))
    throw Error('Markera ett synligt bokstavslager på den här sidan.');
  if (design.budget && wordDots(plan, design).length * (target?.pair ? 2 : 1) > design.budget)
    throw Error('Texten går över stenbudgeten. Ändra budget eller text.');
  const dots = wordDots(plan, design).map((dot) => ({
    x: dot.x,
    y: dot.y,
    d: dot.d,
    ss: dot.ss,
    color: studioColor(dot, design.color),
    ...(dot.channel ? {fixedColor: true as const} : {}),
  }));
  const name =
    design.mode === 'warp' && design.paired
      ? design.word + ' / ' + design.second
      : design.word.replaceAll('\n', ' / ');
  const next = await applyIdeas(p, [{ name, dots, showColors: true }], target, target ? undefined : zone);
  const id = target?.id ?? next.layers.at(-1)!.id;
  const stored = { ...design };
  delete stored.seam;
  const project = {
    ...next,
    layers: next.layers.map((l) =>
      l.id === id
        ? {
            ...l,
            letterDesign: stored,
            color: design.color,
            neckLabel: target?.neckLabel,
            punch: target?.punch,
          }
        : l,
    ),
  };
  const scene = assemble(project);
  if (scene.errors.length) throw Error(scene.errors[0] + ' Ändra mått eller frigör plats på plagget.');
  return { id, project: checkedPlacement(p, project, scene) };
}
