import type { LetterDot } from '@/src/lib/rhinestone-engine/studio3/alphabet';
import { collisions } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { archive } from '../export';
import { bounds, gap, holes, type Point } from '../project';
import { planLetters } from './build';
import type { LetterDesign } from './data';
import { familyFaces, familyId, sportExtra } from './families';
import { printGuide } from './stencilGuide';

const diameter = holes.SS10;
const mm = (value: number) => Number(value.toFixed(4));
const code = (text: string) =>
  [...text].map((c) => (c === c.toUpperCase() ? 'Stor-' : 'Liten-') + c).join('_');
const point = (x: number, y: number) => ({ x: mm(x), y: mm(y) });
const move = (p: Point, x: number, y: number) => point(p.x + x, p.y + y);

export function stencilIssue(d: LetterDesign): string | undefined {
  const id = familyId(d);
  if (!id) return 'Välj Queen eller Simple Sport Narrow för återanvändbara kort.';
  if (d.ss !== 'SS10') return 'Välj SS10 för att använda de här schablonerna.';
  if (d.layout !== 'word') return 'Välj Helt ord för att hämta schabloner med passningsguide.';
  if (d.seam || d.bend) return 'Räta ut texten först. Korten följer en rak baslinje.';
  if (d.widthOverride || d.factor !== 1)
    return 'Välj originalbredd och stenavstånd 1× för att hålen ska passa korten.';
  if (!d.word.trim()) return 'Skriv ett ord för att hämta schabloner.';
  if (d.word.includes('\n')) return 'Hämta en rad i taget för att få rätt passning.';
  if (!(id === 'queen' ? /^[a-zA-Z ]+$/ : /^[A-Z ]+$/).test(d.word))
    return id === 'queen' ? 'Queen har A–Z och a–z.' : 'Simple Sport Narrow har A–Z.';
}

// The same baseline and side notches as on the original SS10 reusable
// cards. Include both colour channels when deciding where to cut the frame.
function frame(dots: Point[]) {
  const { x, y, w, h } = bounds(dots);
  const left = mm(x - Math.max(w / 2 + 6, 13)),
    right = mm(x + Math.max(w / 2 + 6, 13));
  const top = mm(Math.min(y - h / 2 - 6, -14.5)),
    bottom = mm(Math.max(y + h / 2 + 6, 5.5));
  const trim = (u: number, v: number) =>
    mm(
      Math.min(
        (right - left) / 2 - 2,
        Math.abs(v) - 3.6,
        Math.min(...dots.map((p) => Math.abs(u - p.x) + Math.abs(v - p.y))) - 8.45
      )
    );
  const a = trim(left, top),
    b = trim(right, top),
    c = trim(right, bottom),
    e = trim(left, bottom);
  const outline = [
    point(left + a, top),
    point(right - b, top),
    point(right, top + b),
    point(right, -1.6),
    point(right - 1.7, 0),
    point(right, 1.6),
    point(right, bottom - c),
    point(right - c, bottom),
    point(left + e, bottom),
    point(left, bottom - e),
    point(left, 1.6),
    point(left + 1.7, 0),
    point(left, -1.6),
    point(left, top + a),
  ];
  return { left, top, right, width: mm(right - left), height: mm(bottom - top), outline };
}

type Card = {
  label: string;
  key: string;
  frame: ReturnType<typeof frame>;
  dots: LetterDot[];
  kind: 'letter' | 'join' | 'rim' | 'centre';
};

function verify(dots: LetterDot[]) {
  if (!dots.length || dots.some((p) => p.ss !== 'SS10' || p.d !== diameter) || collisions(dots, gap).length)
    throw Error('Hålen ligger för tätt eller har fel storlek. Kontrollera avstånden i texten.');
}

function sheetSvg(cards: { card: Card; x: number; y: number }[]) {
  const dots: LetterDot[] = [];
  const polygons: string[] = [];
  let width = 0,
    height = 0;
  for (const { card, x, y } of cards) {
    const f = card.frame;
    const dx = x - f.left,
      dy = y - f.top;
    width = Math.max(width, x + f.width);
    height = Math.max(height, y + f.height);
    for (const p of card.dots) dots.push({ ...p, ...move(p, dx, dy) });
    const outline = f.outline
      .map((p) => move(p, dx, dy))
      .map((p) => p.x + ',' + p.y)
      .join(' ');
    polygons.push('<polygon fill="none" stroke="#000" stroke-width="0.08" points="' + outline + '"/>');
  }
  verify(dots);
  const w = mm(width),
    h = mm(height);
  const circles = dots.map((p) => '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + diameter / 2 + '"/>');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    'mm" height="' +
    h +
    'mm" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '">' +
    circles.join('') +
    polygons.join('') +
    '</svg>'
  );
}

function pack(cards: Card[]) {
  let x = 0,
    y = 0,
    rowHeight = 0;
  const pages: { card: Card; x: number; y: number }[][] = [[]];
  for (const card of cards) {
    const { width, height } = card.frame;
    if (width > 189 || height > 266) throw Error('Ett kort är större än skärytan. Kontrollera avståndet.');
    if (x + width > 189) {
      x = 0;
      y += rowHeight + 3;
      rowHeight = 0;
    }
    if (y + height > 266) {
      x = y = rowHeight = 0;
      pages.push([]);
    }
    pages[pages.length - 1].push({ card, x, y });
    x += width + 3;
    rowHeight = Math.max(rowHeight, height);
  }
  return pages;
}

function letterCards(ch: string, dots: LetterDot[], duo: boolean): Card[] {
  const f = frame(dots);
  if (!duo) return [{ label: ch, key: code(ch), frame: f, dots, kind: 'letter' }];
  return [
    {
      label: ch + ' · Kant',
      key: code(ch) + '-Kant',
      frame: f,
      dots: dots.filter((p) => p.channel === 2),
      kind: 'rim',
    },
    {
      label: ch + ' · Mitt',
      key: code(ch) + '-Mitt',
      frame: f,
      dots: dots.filter((p) => !p.channel),
      kind: 'centre',
    },
  ];
}

// Use the placed word itself. Splitting its parts after layout retains
// manual pair adjustments, spaces and the actual stretch of each join.
export async function stencilPlan(d: LetterDesign) {
  const issue = stencilIssue(d);
  if (issue) throw Error(issue);
  const plan = await planLetters(d);
  if (plan.kind !== 'cards' || plan.placementIssue) throw Error('Kontrollera ordets placering.');
  if (d.budget && plan.dots.length > d.budget) throw Error('Texten går över stenbudgeten.');
  const id = familyId(d);
  const face = familyFaces.find((f) => f.id === id)!;
  const dots = plan.dots.map((p) => ({ ...p, ...point(p.x, p.y) }));
  verify(dots);
  const letters: Card[] = [],
    centres: Card[] = [],
    joins: Card[] = [];
  const sizes = new Map(d.glyphs.map((g) => [g.character, g.points.length]));
  let cursor = 0;
  for (const [i, part] of plan.parts.entries()) {
    const ch = part.character,
      end = cursor + sizes.get(ch)!;
    const glyph = dots.slice(cursor, end);
    const [letter, centre] = letterCards(ch, glyph, face.id === 'sport-duo');
    letters.push(letter);
    if (centre) centres.push(centre);
    cursor += part.count;
    if (cursor > end) {
      const right = plan.parts[i + 1].character;
      const connector = dots.slice(end, cursor);
      joins.push({
        label: ch + '–' + right,
        key: 'Skarv-' + code(ch + right),
        frame: frame(connector),
        dots: connector,
        kind: 'join',
      });
    }
  }
  const steps = [...letters, ...centres, ...joins];
  // A repeated pair may have been nudged by hand. Reuse its card only
  // when the actual cut geometry (including the baseline) still matches.
  const unique = new Map<string, string>();
  const originals = new Map(
    d.glyphs.flatMap((g) =>
      letterCards(
        g.character,
        g.points.map((p) => ({ ...p, ss: 'SS10', d: diameter })),
        id === 'sport-duo'
      ).map((card) => [card.key, card] as const)
    )
  );
  for (const card of steps) {
    // Translating an already rounded word back to local coordinates can
    // differ by 0.0001 mm. Always cut the original, unshifted glyph.
    const svg = sheetSvg([{ card: originals.get(card.key) ?? card, x: 0, y: 0 }]);
    const base = card.key;
    let n = 1;
    while (unique.has(card.key) && unique.get(card.key) !== svg) card.key = base + '-' + ++n;
    unique.set(card.key, svg);
  }
  const box = bounds(dots);
  const left = Math.min(...steps.map((s) => s.frame.left));
  const right = Math.max(...steps.map((s) => s.frame.right));
  return {
    word: d.word,
    face,
    extra: sportExtra(d),
    steps,
    unique,
    originals,
    dots,
    left,
    right,
    width: mm(box.w + diameter),
    height: mm(box.h + diameter),
  };
}
export type StencilPlan = Awaited<ReturnType<typeof stencilPlan>>;

// Keep both complete colour files in the same coordinate system. Beyond
// one cutting mat, the independent cards and tiled guide remain available.
function wholeWord(plan: StencilPlan) {
  const f = frame(plan.dots);
  if (f.width > 287 || f.height > 287) return [];
  const layers = plan.face.id === 'sport-duo' ? ['Kant', 'Mitt'] : ['Ord'];
  return layers.map((part) => {
    const dots = plan.dots.filter((p) => part === 'Ord' || (part === 'Kant' ? p.channel === 2 : !p.channel));
    const card: Card = { label: part, key: part, frame: f, dots, kind: 'letter' };
    return { name: 'Helt-ord/' + part + '.svg', data: sheetSvg([{ card, x: 0, y: 0 }]) };
  });
}

function sheets(pages: ReturnType<typeof pack>) {
  return pages.map((page, i) => ({ name: 'Ark/Ark-' + (i + 1) + '.svg', data: sheetSvg(page) }));
}

function sheetIndex(pages: ReturnType<typeof pack>) {
  return pages.map((page, i) => 'Ark ' + (i + 1) + ' · ' + page.map((p) => p.card.key).join(', '));
}

// This reusable kit is independent of the word, tracking, bend and garment.
// Connectors belong to a specific pair at a specific separation.
export function alphabetStencilZip(d: LetterDesign): Uint8Array {
  const id = familyId(d);
  const face = familyFaces.find((f) => f.id === id);
  if (!face) throw Error('Välj Queen eller Simple Sport Narrow.');
  const cards = d.glyphs.flatMap((glyph) => {
    const dots = glyph.points.map((p) => ({ ...p, ss: 'SS10', d: diameter }));
    verify(dots);
    return letterCards(glyph.character, dots, id === 'sport-duo');
  });
  const pages = pack(cards);
  const instructions = [
    face.family + ' · ' + face.variant + ' · SS10 · ' + cards.length + ' återanvändbara kort',
    'Skär SVG-filerna i Ark eller välj enstaka kort i Kort. Behåll originalmåtten och fäst hålen i ramen.',
    'Kontrollera håldiametern ' + diameter.toLocaleString('sv-SE') + ' mm. Provskär på ditt material.',
    'Skriv ditt ord i Studio 3 och välj Hämta schabloner och passningsguide för placeringen.',
    ...(id === 'queen' ? ['Skarvarna hör till ordet och finns i ordets ZIP.'] : []),
    ...(id === 'sport-duo' ? ['Kant och Mitt har samma ram. Fyll dem var för sig.'] : []),
    'Märk korten i läsordning från arkets övre vänstra hörn.',
    ...sheetIndex(pages),
  ];
  return archive([
    { name: 'LAS-MIG.txt', data: instructions.join('\n') + '\n' },
    ...sheets(pages),
    ...cards.map((card) => ({ name: 'Kort/' + card.key + '.svg', data: sheetSvg([{ card, x: 0, y: 0 }]) })),
  ]);
}

export async function stencilZip(d: LetterDesign): Promise<Uint8Array> {
  const plan = await stencilPlan(d);
  const pages = pack(
    plan.steps
      .filter((s, i, all) => all.findIndex((v) => v.key === s.key) === i)
      .map((card) => plan.originals.get(card.key) ?? card)
  );
  const word = wholeWord(plan);
  const instructions = [
    plan.face.family + ' · ' + plan.face.variant + ' · SS10 · ' + plan.word,
    plan.unique.size + ' kort · ' + plan.steps.length + ' steg · ' + plan.dots.length + ' stenar',
    'Öppna Passningsguide.html i webbläsaren. Skriv ut på liggande A4 i 100 %. Kontrollera 50 mm.',
    'Skär SVG-filerna i Ark eller välj enstaka kort i Kort. Behåll originalmåtten och fäst hålen i ramen.',
    'Varje hål är ' + diameter.toLocaleString('sv-SE') + ' mm. Provskär först med ditt material.',
    word.length
      ? 'För en engångsmall finns hela ordet i Helt-ord. Behåll ytterramen vid varje färgbyte.'
      : 'Hela ordet med ram är större än 287 mm. Använd lösa kort och passningsguiden.',
    'Fyll varje kort separat. Passa in stenarna på genomskinlig transferfilm mot prickarna i guiden.',
    'Märk korten i läsordning från arkets övre vänstra hörn.',
    ...sheetIndex(pages),
  ];
  return archive([
    { name: 'LAS-MIG.txt', data: instructions.join('\n') + '\n' },
    { name: 'Passningsguide.html', data: printGuide(plan) },
    ...word,
    ...sheets(pages),
    ...[...plan.unique].map(([key, data]) => ({ name: 'Kort/' + key + '.svg', data })),
  ]);
}
