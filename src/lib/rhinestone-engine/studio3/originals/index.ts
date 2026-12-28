import { getDefaultMaterialProfile, getRecommendedHoleDiameter } from '../../profiles/materialProfiles';
import { buildLetterCards, nordicMarks, type LetterGlyph, type LetterPoint } from '../alphabet';
import { collisions, reserve, type Point } from '../spacing';
import { kitCharacters, kitSeries, originalSizes, originalText, type DaggSeries } from './catalog';
import { greek } from './greek';
import { cyrillic } from './cyrillic';
import { line, script } from './lines';
import { sport, bubble } from './sport';
import { double, serif } from './serif';
import { signature } from './signature';
import { blackletter, varsity } from './angular';
import { deco, retro, monogram } from './curves';
import { latinBase, latinMarks } from './latin';
export * from './catalog';

type Drawing = (character: string, pitch: number, ss: string) => Point[];
const drawings = new Map<string, Drawing>([
  ['original:line', line],
  ['original:script', script],
  ['original:sport', sport],
  ['original:bubble', bubble],
  ['original:serif', serif],
  ['original:double', double],
  ['original:signature', signature],
  ['original:blackletter', blackletter],
  ['original:varsity', varsity],
  ['original:deco', deco],
  ['original:retro', retro],
  ['original:monogram', monogram],
]);
const clearance = getDefaultMaterialProfile().minimumEdgeSpacingMm + reserve;
// Edge-to-edge targets, in mm. These are design allowances, not a calibration.
const spacing = { SS6: 0.58, SS8: 0.62, SS10: 0.62, SS12: 0.66 };

function family(id: string, size: string) {
  const draw = drawings.get(id);
  const ss = originalSizes.find((s) => s === size);
  if (!ss || !draw) throw Error('Välj ett av Studio 3-alfabeten och en stenstorlek från SS6 till SS12.');
  const d = getRecommendedHoleDiameter(ss);
  const pitch = d + spacing[ss];
  return { draw, ss, d, pitch };
}

export function originalTracking(id: string, ss: string, factor = 1) {
  const { d, pitch } = family(id, ss);
  // Continuous entries and exits in Svala use the same step as the pen.
  const steps =
    id === 'original:script' || id === 'original:signature'
      ? 1
      : id === 'original:double' || id === 'original:varsity'
        ? 2
        : 1.75;
  return Number((steps * factor * pitch - d).toFixed(3));
}

export function faceMetrics(id: string, size: string) {
  const { draw, ss, d, pitch } = family(id, size);
  const y = draw('H', pitch, ss).map((p) => p.y);
  return { d, pitch, ss, capHeight: Math.max(...y) - Math.min(...y) + d };
}

// Centre positions, in pen steps up from the baseline. Negative heights
// allow a comma to descend. The punctuation follows the selected cap height.
function symbol(c: string, cap: number, pitch: number): Point[] {
  const mid = cap / 2;
  // Recover an integral step count after measuring the cap in mm.
  const steps = Math.floor(cap + 1e-8);
  const locations: Record<string, number[][]> = {
    '.': [[0, 0]],
    ',': [
      [0, 0],
      [-0.6, -1],
    ],
    "'": [
      [0, cap],
      [0.4, cap - 1],
    ],
    ':': [
      [0, 1],
      [0, mid + 1],
    ],
    '-': [
      [0, mid],
      [1, mid],
      [2, mid],
    ],
    '+': [
      [0, mid],
      [1, mid],
      [2, mid],
      [3, mid],
      [4, mid],
      [2, mid - 2],
      [2, mid - 1],
      [2, mid + 1],
      [2, mid + 2],
    ],
    '/': Array.from({ length: steps + 1 }, (_, i) => [i * 0.5, i]),
    '!': [[0, 0], ...Array.from({ length: steps - 1 }, (_, i) => [0, cap - i])],
    '?': [
      [0, 4.8],
      [0.55, 5.75],
      [1.6, 6],
      [2.65, 5.75],
      [3.2, 4.8],
      [2.8, 3.82],
      [1.9, 3.2],
      [1.6, 2.1],
      [1.6, 0],
    ],
    '&': [
      [5.6, 0],
      [4.6, 0.7],
      [3.75, 1.55],
      [2.9, 2.4],
      [2, 3.25],
      [1.25, 4.1],
      [0.9, 5.15],
      [1.55, 6],
      [2.65, 6],
      [3.4, 5.2],
      [3, 4.2],
      [2.05, 1.75],
      [1.05, 2.5],
      [0.2, 1.8],
      [0.1, 0.7],
      [1, 0],
      [2.1, 0],
      [3.15, 0.35],
      [4.65, 2.25],
      [5.45, 3.05],
    ],
  };
  if (c === '♥' || c === '♡') {
    const top = [
      [1, 6],
      [2, 6],
      [4, 6],
      [5, 6],
    ];
    const heart = [
      ...top,
      [0, 5],
      [3, 5],
      [6, 5],
      [0, 4],
      [6, 4],
      [0.6, 3],
      [5.4, 3],
      [1.4, 2],
      [4.6, 2],
      [2.2, 1],
      [3.8, 1],
      [3, 0],
    ];
    if (c === '♥')
      heart.push(
        [1, 5],
        [2, 5],
        [4, 5],
        [5, 5],
        [1, 4],
        [2, 4],
        [3, 4],
        [4, 4],
        [5, 4],
        [2, 3],
        [3, 3],
        [4, 3],
        [3, 2],
      );
    return heart.map(([x, h]) => ({ x: x * pitch, y: -(h + Math.max(0, mid - 3)) * pitch }));
  }
  const step = c === '?' || c === '&' ? Math.max(1, cap / 8) : 1;
  return (locations[c] ?? []).map(([x, h]) => ({ x: x * pitch * step, y: -h * pitch * step }));
}

// The display cut keeps the reference anchors, at double the distance. Split
// short, same-colour strokes at their midpoint, never a diagonal across a
// corner. Existing anchors have priority, then the shortest strokes. The
// ordinary material clearance check still runs on the entire result.
function displayCut(points: LetterPoint[], step: number, minimum: number): LetterPoint[] {
  const result = points.map((p) => ({ ...p, x: p.x * 2, y: p.y * 2 }));
  const gaps: { point: LetterPoint; distance: number }[] = [];
  for (const [i, a] of points.entries())
    for (let j = 0; j < i; j++) {
      const b = points[j];
      if ((a.channel ?? 0) !== (b.channel ?? 0)) continue;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 1.48 * step || distance < minimum) continue;
      const x = a.x + b.x,
        y = a.y + b.y;
      if (points.some((p) => p !== a && p !== b && Math.hypot(2 * p.x - x, 2 * p.y - y) < distance * 1.17))
        continue;
      gaps.push({ point: { ...a, x, y }, distance });
    }
  for (const { point } of gaps.sort((a, b) => a.distance - b.distance)) {
    if (!result.some((p) => Math.hypot(p.x - point.x, p.y - point.y) < minimum)) result.push(point);
  }
  return result;
}

export function originalGlyphs(
  id: string,
  size: string,
  text: string,
  factor = 1,
  large = false,
): LetterGlyph[] {
  if (!Number.isFinite(factor) || factor < 1 || factor > 3)
    throw Error('Välj ett stenavstånd mellan 1 och 3.');
  const { draw, ss, d, pitch } = family(id, size);
  const step = pitch * factor;
  const cap = faceMetrics(id, ss).capHeight;
  const glyphs: LetterGlyph[] = [];
  const absent: string[] = [];
  for (const character of new Set(originalText(text))) {
    if (character === ' ' || character === '\n') continue;
    const base = latinBase(character);
    let raw: Point[];
    if (/^[a-zA-Z0-9]$/.test(base)) raw = draw(base, step, ss);
    else if (id === 'original:line' && /\p{Script=Greek}/u.test(base)) raw = greek(base, step, ss);
    else if (id === 'original:line' && /\p{Script=Cyrillic}/u.test(base)) raw = cyrillic(base, step, ss);
    else raw = symbol(base, (cap - d) / pitch, step);
    if (!raw.length) {
      absent.push(character);
      continue;
    }
    // The capital's apex is to the right of the optical centre in Svala.
    const offset = base === 'A' ? 2.45 : base === 'O' ? 1.1 : 0.45;
    const tilt =
      id === 'original:script'
        ? offset
        : id === 'original:signature'
          ? base === base.toUpperCase()
            ? 0.9
            : 0.5
          : id === 'original:retro'
            ? 1
            : id === 'original:blackletter'
              ? 0.45
              : 0;
    const marked = /[ÅÄÖåäö]/u.test(character)
      ? nordicMarks(raw, character, d, step, tilt * step)
      : latinMarks(raw, character, step, tilt);
    const points = large ? displayCut(marked, step, d + clearance) : marked;
    if (
      collisions(
        points.map((p) => ({ ...p, d, ss })),
        clearance,
      ).length
    )
      throw Error('För täta hål i tecknet ' + character + '. Kontrollera storleken.');
    glyphs.push({ character, points });
  }
  if (absent.length) throw Error('Alfabetet saknar ' + absent.join(' ') + '. Byt alfabet eller ändra ordet.');
  return glyphs;
}

export type FrameSettings = {
  pad: number;
  minWidth: number;
  extraHeight: number;
  radius: number;
  cardGap: number;
};
export const standardFrames: FrameSettings = { pad: 3, minWidth: 12, extraHeight: 0, radius: 2, cardGap: 3 };
export function originalKit(
  id: string,
  ss: string,
  frames: FrameSettings = standardFrames,
  factor = 1,
  series?: DaggSeries,
  large = false,
) {
  const { d } = family(id, ss);
  const { groups } = kitSeries(id, series);
  // Supplementary cards must also align with the original 80-card set.
  const glyphs = originalGlyphs(
    id,
    ss,
    series ? kitCharacters + groups.join('') : kitCharacters,
    factor,
    large,
  );
  return groups.flatMap(
    (word) =>
      buildLetterCards(word, glyphs, {
        ...frames,
        ss,
        d,
        layout: 'cards',
        familyFrames: true,
        tracking: 2,
      }).sheets,
  );
}
