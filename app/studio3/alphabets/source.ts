import { splitDotAlphabet, type LetterGlyph } from '@/src/lib/rhinestone-engine/studio3/alphabet';
import { portrait } from '@/src/lib/rhinestone-engine/studio3/portrait';
import type { Picture } from '../ideas/pictures';
import { gap, holes, type Point } from '../project';
import { sizes, validateGlyphs, validateKerning } from './data';

export function pictureDots(
  picture: Picture,
  width: number,
  ss: string,
  dotted: boolean,
  threshold: number,
  invert: boolean,
): Point[] {
  if (!Number.isFinite(width) || width < 10 || width > 1200 || !sizes.includes(ss))
    throw Error('Kontrollera bildens bredd och stenstorlek.');
  if (!dotted)
    return portrait(picture.image, { width, ss, d: holes[ss], gap: gap + 0.005, threshold, invert });
  const scan = picture.scan;
  if (!scan?.candidates.length) throw Error('Inga prickar hittades. Prova fyllda bokstäver.');
  if (scan.candidates.length > 12000) throw Error('För många prickar. Dela upp bilden.');
  const scale = width / scan.widthPx;
  return scan.candidates.map((p) => ({ x: p.x * scale, y: p.y * scale }));
}

// Prefer a nearby empty column over bisecting a tight letter. Keep the edge
// editable if no clean division exists in the expected interval.
export function partitions(keys: string, width: number, points: Point[], ss: string) {
  const count = Array.from(keys.normalize('NFC')).length;
  if (!count || count > 64) return [0, width];
  const size = width / count;
  const sorted = points.map((p) => p.x).sort((a, b) => a - b);
  const gaps: { left: number; right: number }[] = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - sorted[i - 1] > holes[ss] + 0.01) gaps.push({ left: sorted[i - 1], right: sorted[i] });
  }
  return Array.from({ length: count + 1 }, (_, i) => {
    if (!i) return 0;
    if (i === count) return width;
    const centre = i * size;
    let x = centre,
      best = Infinity;
    for (const { left, right } of gaps) {
      const middle = (left + right) / 2;
      const score = Math.abs(middle - centre) - Math.min(size * 0.15, (right - left) * 0.3);
      if (Math.abs(middle - centre) < size * 0.44 && score < best) {
        best = score;
        x = middle;
      }
    }
    return x;
  });
}

export function makeGlyphs(
  keys: string,
  points: Point[],
  edges: number[],
  baseline: number,
  ss: string,
  kept: LetterGlyph[],
) {
  const fresh = splitDotAlphabet(keys, points, edges, baseline, { ss, d: holes[ss] });
  const replaced = new Set(fresh.map((g) => g.character));
  const next = [...kept.filter((g) => !replaced.has(g.character)), ...fresh];
  validateGlyphs(next);
  return next;
}

export function loadAlphabet(raw: string) {
  if (raw.length > 1600000) throw Error('Alfabetfilen är för stor.');
  const value = JSON.parse(raw);
  if (
    !value ||
    value.type !== 'studio3-alphabet-1' ||
    !sizes.includes(value.ss) ||
    !Number.isFinite(value.tracking) ||
    value.tracking < 0 ||
    value.tracking > 50
  )
    throw Error('Välj ett alfabet sparat i Studio 3.');
  validateGlyphs(value.glyphs);
  const kerning: unknown = value.kerning;
  if (kerning !== undefined) validateKerning(kerning, value.glyphs);
  return {
    ss: value.ss as string,
    tracking: value.tracking as number,
    glyphs: value.glyphs as LetterGlyph[],
    ...(kerning !== undefined ? { kerning } : {}),
  };
}
