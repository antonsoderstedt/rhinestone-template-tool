import { analyseParts } from '../artwork/partMap';
import {
  boundsOfPolylines,
  buildRegionField,
  createGrid,
  emptyMask,
  fillLoops,
} from '../artwork/regionField';
import { getDefaultMaterialProfile, getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import { samples } from './brush';
import { collisions, placements, reserve, type Point, type Dot, type Size } from './spacing';

const profile = getDefaultMaterialProfile();
const gap = profile.minimumEdgeSpacingMm + reserve;
const valid = (n: number, low: number, high: number) => Number.isFinite(n) && n >= low && n <= high;
function checkSize({ ss, d }: Size) {
  const id = profile.supportedStoneSizes.find((s) => ss === s);
  if (!id || getRecommendedHoleDiameter(id) !== d) throw Error('Kontrollera stenstorleken.');
}
function verify(dots: Dot[]) {
  if (!dots.length || dots.length > 40000) throw Error('Välj ett motiv med 1–40 000 stenar.');
  if (collisions(dots, gap).length)
    throw Error('Hålen ligger för tätt. Öka måttet eller välj mindre stenar.');
}

export type Envelope = Size & {
  width: number;
  height: number;
  upper: number;
  lower: number;
  opening: number;
};
export function rail(t: number, bend: number) {
  return 4 * t * (1 - t) * bend;
}

// Resolve the envelope before sampling stone positions. The separation refers to
// the edges of the drilled holes, even when the two words have different shapes.
function warp(rings: Point[][], lane: 'top' | 'bottom' | 'both', options: Envelope) {
  const { width, height, upper, lower, opening, d } = options;
  const { minX, maxX, minY, maxY } = boundsOfPolylines(rings.map((points) => ({ points, closed: true })));
  if (!(maxX - minX > 0 && maxY - minY > 0)) throw Error('Texten saknar användbara konturer.');
  let budget = 0;
  return rings.map((points) => {
    const result: Point[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length];
      // Subdivide long straight spans to follow both rails through their peaks.
      const n = Math.max(1, Math.ceil((Math.abs(b.x - a.x) / (maxX - minX)) * 80));
      if (!Number.isSafeInteger(n) || (budget += n) > 90000) throw Error('Dela upp texten i kortare ord.');
      for (let j = 0; j < n; j++) {
        const t = (a.x + ((b.x - a.x) * j) / n - minX) / (maxX - minX);
        const s = (a.y + ((b.y - a.y) * j) / n - minY) / (maxY - minY);
        const top = lane === 'bottom' ? (height + opening) / 2 : rail(t, upper);
        const bottom = lane === 'top' ? (height - opening) / 2 : height + rail(t, lower);
        result.push({ x: d / 2 + t * (width - d), y: top + d / 2 + s * (bottom - top - d) });
      }
    }
    return { points: result, closed: true };
  });
}

export function bendLetters(top: Point[][], bottom: Point[][], options: Envelope) {
  const { width, height, upper, lower, opening, d, ss } = options;
  checkSize(options);
  if (
    !valid(width, 20, 600) ||
    !valid(height, 12, 300) ||
    !valid(upper, -100, 100) ||
    !valid(lower, -100, 100) ||
    !valid(opening, 1, 120)
  )
    throw Error('Kontrollera textens mått och kurvor.');
  const pair = bottom.length > 0;
  const clearance = pair
    ? (height - opening) / 2 - Math.max(0, upper, -lower)
    : height + Math.min(0, lower - upper);
  if (clearance < d * 2) throw Error('Kurvorna kommer för nära. Öka höjden eller minska böjningen.');
  if ([...top, ...bottom].reduce((n, a) => n + a.length, 0) > 70000)
    throw Error('Dela upp texten i kortare ord.');
  const pitch = d + gap + 0.012;
  const edge = placements({ ss, d, style: 'line', gap }),
    centre = placements({ ss, d, style: 'line', gap });
  let junctions = 0,
    requested = 0,
    probes = 0;
  const bounds = (p: Point, second: boolean) => {
    const x = Math.max(d / 2, Math.min(p.x, width - d / 2));
    const t = (x - d / 2) / (width - d);
    const lo = (second ? (height + opening) / 2 : rail(t, upper)) + d / 2;
    const hi = (pair && !second ? (height - opening) / 2 : height + rail(t, lower)) - d / 2;
    return { x, y: Math.max(lo, Math.min(p.y, hi)) };
  };
  for (const second of pair ? [false, true] : [false]) {
    const loops = warp(second ? bottom : top, second ? 'bottom' : pair ? 'top' : 'both', options);
    const start = centre.dots.length;
    const initial = edge.dots.length;
    const grid = createGrid(boundsOfPolylines(loops), {
      cellMm: Math.max(
        0.17,
        Math.min(0.42, pitch / 15),
        Math.max(width, height + Math.abs(upper) + Math.abs(lower)) / 1150,
      ),
    });
    const mask = emptyMask(grid);
    fillLoops(mask, loops, 'evenodd', true);
    const parts = analyseParts({
      field: buildRegionField(mask),
      shapes: [],
      pitch,
      minimum: d + gap,
      hole: d,
    });
    if (!parts.length) throw Error('För tunna eller många textdelar. Prova ett kortare ord och större mått.');
    const place = (p: Point) => {
      probes++;
      centre.place(bounds(p, second));
    };
    for (const part of parts) {
      for (const p of part.junctions) {
        junctions++;
        place(p);
      }
      if (!part.paths.length) place(part.peak);
    }
    for (const part of parts)
      for (const line of part.paths) {
        const a = line[0],
          b = line.at(-1)!;
        const closed = line.length > 2 && a.x === b.x && a.y === b.y;
        for (const p of samples(closed ? line.slice(0, -1) : line, closed, pitch, 40000)) place(p);
      }
    for (const loop of loops) {
      for (const p of samples(loop.points, true, pitch, 40000)) {
        requested++;
        edge.place(bounds(p, second));
      }
      if (requested > 100000) throw Error('För många konturpunkter. Dela upp ordet.');
    }
    if (centre.dots.length === start || edge.dots.length === initial)
      throw Error('Texten ryms inte. Öka måttet.');
  }
  if (Math.max(edge.dots.length, centre.dots.length) >= 40000)
    throw Error('Dela upp stora ord i flera lager.');
  verify(edge.dots);
  verify(centre.dots);
  return {
    stroke: { dots: centre.dots, junctions, blocked: probes - centre.dots.length },
    outline: { dots: edge.dots, junctions: 0, blocked: requested - edge.dots.length },
  };
}

// Baseline-relative source points in mm. Upper marks can extend above cap height,
// while descenders stay below the same baseline on every card.
export type LetterPoint = Point & { channel?: number; ss?:string };
export type LetterDot = Dot & { channel?: number };
export type LetterGlyph = { character: string; points: LetterPoint[]; advance?: number };
type Card = {
  radius: number;
  index: number;
  character: string;
  baseline: number;
  points: LetterDot[];
  width: number;
  height: number;
  x: number;
  y: number;
};
type Sheet = { cards: Card[]; width: number; height: number; preview?: boolean };
function letterSize(p:LetterPoint,base:Size):Size {
  if(!p.ss)return base;
  const ss=profile.supportedStoneSizes.find(id=>id===p.ss);
  if(!ss)throw Error('Okänd stenstorlek.');
  return {ss,d:getRecommendedHoleDiameter(ss)};
}
export function splitDotAlphabet(
  keys: string,
  points: LetterPoint[],
  edges: number[],
  baseline: number,
  size: Size,
): LetterGlyph[] {
  checkSize(size);
  const chars = Array.from(keys.normalize('NFC'));
  if (
    !chars.length ||
    chars.length > 64 ||
    new Set(chars).size !== chars.length ||
    !chars.every((c) => /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(c))
  )
    throw Error('Skriv ett unikt tecken per fält utan mellanslag.');
  if (
    !points.length ||
    points.length > 12000 ||
    !valid(baseline, 0, 1200) ||
    edges.length !== chars.length + 1 ||
    edges[0] !== 0 ||
    edges.some((x, i) => !valid(x, 0, 1200) || (i > 0 && x <= edges[i - 1]))
  )
    throw Error('Kontrollera bildmått, baslinje och delning.');
  const glyphs: LetterGlyph[] = chars.map((character) => ({ character, points: [] }));
  for (const p of points) {
    const hole=letterSize(p,size).d;
    const i = edges.findIndex((x) => x > p.x) - 1;
    if (
      i < 0 ||
      !valid(p.y, 0, 1200) ||
      p.x - hole / 2 < edges[i] - 1e-8 ||
      p.x + hole / 2 > edges[i + 1] + 1e-8
    )
      throw Error('Ett hål går över fältkanten. Justera delningen, öka bredden eller välj mindre stenar.');
    glyphs[i].points.push({ ...(p.ss?{ss:p.ss}:{}), x: p.x - edges[i], y: p.y - baseline });
  }
  for (const g of glyphs) {
    if (!g.points.length) throw Error('Inga stenar i fältet för ' + g.character + '. Justera delningen.');
    const left = Math.min(...g.points.map((p) => p.x));
    for (const p of g.points) p.x -= left;
    verify(g.points.map(p => ({ ...p,...letterSize(p,size) })));
  }
  return glyphs;
}

export const cardMm = (n: number) => Number(n.toFixed(3));
// SVG stores origin and extent separately. Fit both the exact rectangle and
// its encoded edges on the sheet, including half-thousandth rounding ties.
function frameEnd(start: number, length: number) {
  return Math.max(start + length, cardMm(cardMm(start) + cardMm(length)));
}

export function buildLetterCards(
  word: string,
  glyphs: LetterGlyph[],
  settings: Size & {
    pad: number;
    tracking: number;
    lineSpacing?: number;
    extraHeight?: number;
    radius?: number;
    minWidth?: number;
    cardGap?: number;
    /** Give separate runs of the same family a shared stencil baseline. */
    familyFrames?: boolean;
    layout?: 'word' | 'preview' | 'cards';
  },
) {
  const {
    ss,
    d,
    pad,
    tracking,
    lineSpacing = 3,
    extraHeight = 0,
    radius = 2,
    minWidth = 12,
    cardGap = 3,
    layout = 'cards',
  } = settings;
  checkSize(settings);
  const text = word.normalize('NFC');
  if (
    !text.trim() ||
    text.length > 64 ||
    !valid(pad, 0, 20) ||
    !valid(tracking, 0, 50) ||
    !valid(lineSpacing, 0, 100) ||
    !valid(extraHeight, 0, 60) ||
    !valid(radius, 0, 15) ||
    !valid(minWidth, 0, 50) ||
    !valid(cardGap, 0, 20)
  )
    throw Error('Skriv 1–64 tecken och kontrollera kortmåtten.');
  const map = new Map(glyphs.map((g) => [g.character, g.points]));
  const advances = new Map(glyphs.map((g) => [g.character, g.advance]));
  const absent = [...new Set([...text].filter((c) => c !== ' ' && c !== '\n' && !map.get(c)?.length))];
  if (absent.length)
    throw Error('Alfabetet saknar ' + absent.join(' ') + '. Lägg till tecknen eller ändra ordet.');
  const letters = [...text].filter((c) => c !== ' ' && c !== '\n').map((c) => map.get(c)!);
  if (letters.reduce((n, list) => n + list.length, 0) > 40000)
    throw Error('Högst 40 000 stenar. Dela upp ordet.');
  let top = 0,
    bottom = 0;
  for (const letter of letters)
    for (const p of letter) {
      if (!valid(p.x, -1200, 1200) || !valid(p.y, -1200, 1200)) throw Error('Kontrollera alfabetets mått.');
      top = Math.min(top, p.y - letterSize(p,settings).d / 2);
      bottom = Math.max(bottom, p.y + letterSize(p,settings).d / 2);
    }
  const cards: Card[] = [],
    dots: LetterDot[] = [];
  // The word's leading still follows its actual letters, even on a project
  // saved from the cards tab. Only reusable frames need the full envelope.
  let frameTop = top,
    frameBottom = bottom;
  if (settings.familyFrames)
    for (const g of glyphs)
      for (const p of g.points) {
        if (!valid(p.y, -1200, 1200)) throw Error('Kontrollera alfabetets höjd.');
        frameTop = Math.min(frameTop, p.y - letterSize(p,settings).d / 2);
        frameBottom = Math.max(frameBottom, p.y + letterSize(p,settings).d / 2);
      }
  const baseline = pad - frameTop + extraHeight / 2,
    height = frameBottom - frameTop + 2 * pad + extraHeight;
  let cursor = 0,
    lineY = 0;
  const preview: Sheet = { cards: [], width: 0, height: 0, preview: true };
  let readX = 0,
    readY = 0;
  const wordTracking = layout === 'word' ? tracking : 2;
  const wordLeading = layout === 'word' ? lineSpacing : 4;
  for (const character of text) {
    if (character === '\n') {
      cursor = 0;
      lineY += bottom - top + wordLeading;
      readX = 0;
      readY += height;
      continue;
    }
    if (character === ' ') {
      cursor += wordTracking + 3 * d;
      readX += 3 * d;
      continue;
    }
    const letter = map.get(character)!;
    const min = Math.min(...letter.map((p) => p.x+(d-letterSize(p,settings).d)/2)),
      max = Math.max(...letter.map((p) => p.x+(letterSize(p,settings).d-d)/2));
    const advance = advances.get(character);
    const useAdvance = advance !== undefined && min >= d / 2 - 1e-6 && max + d / 2 <= advance + 1e-6;
    const width = Math.max(minWidth, (useAdvance ? advance : max - min + d) + 2 * pad);
    const points = letter.map((p) => ({
      ...p,
      x: p.x - (useAdvance ? advance : min + max) / 2 + width / 2,
      y: p.y + baseline,
      ...letterSize(p,{ss,d}),
    }));
    const card = {
      index: cards.length,
      character,
      points,
      width,
      height,
      baseline,
      radius: Math.min(radius, width / 2, height / 2),
      x: 0,
      y: 0,
    };
    cards.push(card);
    preview.cards.push({ ...card, x: readX, y: readY });
    readX += width;
    preview.width = Math.max(preview.width, readX);
    preview.height = readY + height;
    for (const p of points)
      dots.push({
        ...p,
        x: p.x - width / 2 + (useAdvance ? advance : max - min + d) / 2 + cursor,
        y: p.y - baseline + lineY,
      });
    cursor += (useAdvance ? advance : max - min + d) + wordTracking;
  }
  verify(dots);
  const sheets: Sheet[] = [];
  if (layout === 'preview') return { cards, dots, sheets: [preview] };
  if (layout === 'word') return { cards, dots, sheets };
  let x = 0,
    y = 0;
  let letterIndex = 0;
  for (const ch of text) {
    if (ch === '\n') {
      x = 0;
      y += height + cardGap;
      continue;
    }
    if (ch === ' ') {
      x += 3 * d;
      continue;
    }
    const card = cards[letterIndex++];
    if (card.width > 287 || height > 287)
      throw Error('Ett kort är större än 287 × 287 mm. Minska måttet eller välj ett annat alfabet.');
    if (frameEnd(x, card.width) > 287) {
      x = 0;
      y += height + cardGap;
    }
    if (frameEnd(y, height) > 287) {
      sheets.push({ cards: [], width: 0, height: 0 });
      x = 0;
      y = 0;
    }
    if (!sheets.length) sheets.push({ cards: [], width: 0, height: 0 });
    const sheet = sheets.at(-1)!;
    card.x = x;
    card.y = y;
    sheet.width = Math.max(sheet.width, frameEnd(x, card.width));
    sheet.height = frameEnd(y, height);
    sheet.cards.push(card);
    x += card.width + cardGap;
  }
  return { cards, dots, sheets };
}

export function cardSvg(sheet: Sheet) {
  if (sheet.preview) throw Error('Välj Klippark för att skära lösa kort.');
  const fixed = cardMm;
  const w = fixed(sheet.width),
    h = fixed(sheet.height);
  if (!valid(w, 1, 287) || !valid(h, 1, 287)) throw Error('Kontrollera kortarkets mått.');
  const frames: string[] = [],
    circles: string[] = [],
    seen: Dot[] = [];
  for (const [index, card] of sheet.cards.entries()) {
    const { x, y, width, height, radius } = card;
    if (!valid(radius, 0, Math.min(width, height) / 2) || !card.points.length)
      throw Error('Granska kortets form och bokstav.');
    for (let i = 0; i < index; i++) {
      const other = sheet.cards[i];
      if (
        Math.max(
          other.x - x - width,
          x - other.x - other.width,
          other.y - y - height,
          y - other.y - other.height,
        ) < gap
      )
        throw Error('Öka avståndet mellan korten till minst 0,6 mm.');
    }
    if (
      ![x, y, width, height].every(Number.isFinite) ||
      x < 0 ||
      y < 0 ||
      frameEnd(x, width) > sheet.width + 0.0001 ||
      frameEnd(y, height) > sheet.height + 0.0001
    )
      throw Error('Kortet går utanför arket.');
    frames.push(
      '<rect x="' +
        fixed(x) +
        '" y="' +
        fixed(y) +
        '" width="' +
        fixed(width) +
        '" height="' +
        fixed(height) +
        '" rx="' +
        fixed(radius) +
        '" fill="none" stroke="#000" stroke-width="0.1"/>',
    );
    for (const p of card.points) {
      const cx = fixed(p.x + x),
        cy = fixed(p.y + y),
        r = fixed(p.d / 2);
      checkSize(p);
      const dx = Math.abs(cx - x - width / 2) - width / 2 + radius,
        dy = Math.abs(cy - y - height / 2) - height / 2 + radius;
      const toFrame = radius - Math.min(0, Math.max(dx, dy)) - Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
      if (!Number.isFinite(toFrame) || toFrame < r + gap)
        throw Error('Ett hål ligger för nära ramen. Öka marginalen eller minska hörnradien.');
      seen.push({ x: cx, y: cy, d: 2 * r, ss: p.ss });
      circles.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>');
    }
  }
  if (collisions(seen, profile.minimumEdgeSpacingMm).length || !seen.length)
    throw Error('Kontrollera hålens avstånd.');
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
    frames.join('') +
    '</svg>'
  );
}

// Construct marks only when the source lacks the composed glyph. Never draw
// over a native accent or alter the base letter's baseline.
export function nordicMarks(
  points: Point[],
  character: string,
  d: number,
  pitch = d + gap + 0.012,
  shift = 0,
) {
  if (!points.length || !/[ÅÄÖåäö]/u.test(character)) return points;
  if (!Number.isFinite(pitch) || pitch < d + gap || !Number.isFinite(shift))
    throw Error('Kontrollera måtten för ringar och prickar.');
  let left = Infinity,
    right = -Infinity,
    top = Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
  }
  const x = (left + right) / 2 + shift,
    y = top - pitch * 1.35;
  const offset = Math.max(0.65 * pitch, Math.min(1.45 * pitch, (right - left) * 0.31));
  const radius = 1.08 * pitch;
  const marks = /[Åå]/u.test(character)
    ? Array.from({ length: 6 }, (_, i) => ({
        x: x + radius * Math.sin((i * Math.PI) / 3),
        y: y - radius + radius * Math.cos((i * Math.PI) / 3),
      }))
    : [
        { x: x - offset, y },
        { x: x + offset, y },
      ];
  return [...points, ...marks];
}

export type WordPart = { character: string; count: number };
export function adjustWord(
  text: string,
  parts: WordPart[],
  dots: LetterDot[],
  pairs: number[],
  bend: number,
) {
  const result: LetterDot[] = [];
  let index = 0,
    part = 0;
  for (const line of text.normalize('NFC').split('\n')) {
    let shift = 0,
      left = Infinity,
      right = -Infinity;
    const start = result.length;
    for (const c of line) {
      if (c === ' ') continue;
      if (parts[part]?.character !== c) throw Error('Teckenordningen stämmer inte med ordet.');
      for (let k = 0; k < parts[part].count; k++) {
        const p = dots[index++];
        const x = p.x + shift;
        left = Math.min(left, x);
        right = Math.max(right, x);
        result.push({ ...p, x });
      }
      shift += pairs[part++] ?? 0;
    }
    if (bend && right > left)
      for (let i = start; i < result.length; i++) {
        const p = result[i];
        p.y += (((bend * Math.PI) / 180) * (p.x - (right + left) / 2) ** 2) / (right - left);
      }
  }
  if (index !== dots.length || part !== parts.length)
    throw Error('Teckenindelningen stämmer inte med stenarna.');
  verify(result);
  return result;
}

export function fitLetterWidth(points: LetterDot[], width: number) {
  if (!width) return points;
  const d = points[0].d;
  let left = Infinity,
    right = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
  }
  if (!valid(width, d, 5000) || right - left < 1e-8) {
    if (Math.abs(width - d) < 1e-6 && right - left < 1e-8) return points;
    throw Error('Bredden fungerar inte med bokstaven. Välj originalbredd.');
  }
  let factor = (width - d) / (right - left);
  if(points.some(p=>p.d!==d)){
    const extent=(k:number)=>Math.max(...points.map(p=>p.x*k+p.d/2))-Math.min(...points.map(p=>p.x*k-p.d/2));
    if(width<extent(0))throw Error('Bredden är mindre än största hålet.');
    let lo=0,hi=width/(right-left);
    for(let i=0;i<48;i++){
      const mid=(lo+hi)/2;
      if(extent(mid)<width)lo=mid;else hi=mid;
    }
    factor=hi;
  }
  const result = points.map((p) => ({ ...p, x: p.x * factor, y: p.y * factor }));
  if (collisions(result, gap).length)
    throw Error('Bokstäverna blir för täta vid den valda bredden. Välj originalbredd eller öka måttet.');
  return result;
}
