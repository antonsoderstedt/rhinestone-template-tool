import { seededRandom } from '../allOver/allOverShapes';
import { contourClearance, silhouetteFill, treatments } from '../allOver/silhouetteFill';
import { normalizeClosedPolylines, offsetClosedLoops } from '../fill/compositeShape';
import { samples } from './brush';
import { placements, reserve, type BrushOptions, type Dot, type Point } from './spacing';

type Rings = readonly (readonly Point[])[];

function bounds(rings: Rings) {
  if (rings.reduce((a, b) => a + b.length, 0) > 12000) throw new RangeError('Förenkla konturen.');
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const ring of rings) {
    if (ring.length < 3) throw new RangeError('Konturen behöver minst tre punkter.');
    for (const { x, y } of ring) {
      if (!(Math.max(Math.abs(x), Math.abs(y)) <= 10000)) throw new RangeError('Ogiltig kontur.');
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  const w = right - left,
    h = bottom - top;
  if (Math.max(w, h) > 1600) throw new RangeError('Kontrollera motivets mått.');
  return { w, h };
}

/** Offset the original on every pass so rounding cannot accumulate. Recheck
 * curved joins against the unmodified fabric boundary and every internal hole. */
function contours(input: Rings, style: string, settings: ReturnType<typeof placements>) {
  const { margin, primary, gap, maxCount, place } = settings;
  const { w, h } = bounds(input);
  const inset = margin + primary.d / 2 + reserve;
  if (Math.min(w, h) < 2 * inset) return;
  const loops = normalizeClosedPolylines(input.map((ring) => ({ points: [...ring], closed: true })));
  const contains = contourClearance(
    input.map((r) => r.map((p) => [p.x, p.y] as const)),
    inset,
  );
  const pitch = primary.d + gap + reserve;
  const rows = style === 'flow' ? Infinity : style === 'double' ? 2 : 1;
  const step = rows === Infinity ? Math.max(pitch, Math.sqrt((w * h) / maxCount)) : pitch;
  const candidates: Point[] = [];
  for (let i = 0; i < rows; i++) {
    const depth = inset + 0.005 + i * step;
    if (depth > Math.min(w, h) / 2) break;
    const paths = offsetClosedLoops(loops, -depth);
    if (!paths.length) break;
    for (const path of paths) {
      for (const p of samples(path.points, true, step, maxCount)) {
        if (contains(p.x, p.y)) candidates.push(p);
      }
      if (candidates.length > 150000) throw new RangeError('Förenkla konturen eller öka mellanrummet.');
    }
  }
  // If several loops share a small budget, distribute it over all the loops.
  const count = Math.min(candidates.length, maxCount);
  for (let i = 0; i < count; i++) place(candidates[Math.floor((i * candidates.length) / count)]);
}

export function fill(input: Rings, options: BrushOptions): Dot[] {
  const settings = placements(options);
  const { primary, secondary, dots, place, margin, gap, seed, maxCount } = settings;
  if (!input.length) return [];
  if (['contour', 'outline', 'double', 'flow'].includes(options.style)) {
    contours(input, options.style, settings);
    return dots;
  }
  const pave = options.style === 'pave' || options.style === 'pavé';
  const name = pave ? 'hex' : options.style === 'fade' ? 'fadeDown' : options.style;
  const style = treatments.find((s) => s === name);
  if (!style) throw new RangeError('Okänd fyllning.');
  const rings = input.map((ring) => ring.map((p) => [p.x, p.y] as const));
  // The larger diameter determines the safe lattice and edge margin. A seeded
  // secondary accent can only shrink a hole, preserving the fitted spacing.
  const diameter = pave ? Math.max(primary.d, secondary.d) : primary.d;
  const { pts } = silhouetteFill({
    rings,
    style,
    diameter,
    gap,
    seed,
    margin,
    maxCount,
    obstacles: options.obstacles,
  });
  const random = seededRandom(seed);
  for (const p of pts) place(p, pave && random() < 0.34 ? secondary : primary);
  return dots;
}
