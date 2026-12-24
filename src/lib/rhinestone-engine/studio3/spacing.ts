import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { ALL_OVER_MAX_STONES } from '../allOver/allOverTemplate';
import type { Point } from '../allOver/allOverShapes';

export type { Point };
export type Size = { ss: string; d: number };
/** Local coordinates in millimetres, +y down. d is the full cut diameter. */
export type Dot = Point & Size;
export type BrushOptions = Size & {
  gap: number;
  style: string;
  seed?: number;
  margin?: number;
  maxCount?: number;
  obstacles?: readonly Dot[];
  secondary?: Size;
  closed?: boolean;
};
const profile = getDefaultMaterialProfile();
const epsilon = 1e-9;
export const reserve = 0.002;

function valid(p: Dot) {
  return (
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    Math.max(Math.abs(p.x), Math.abs(p.y)) <= 1e8 &&
    Number.isFinite(p.d) &&
    p.d > 0 &&
    p.d <= 30
  );
}

/** A cell spans the largest possible contact distance including the edge gap.
 * An index is distinct even for several references to the same input object. */
function makeIndex(maxDiameter: number, gap: number) {
  const side = Math.max(1, maxDiameter + gap);
  const rows = new Map<number, Map<number, { point: Dot; index: number }[]>>();
  function add(point: Dot, index: number) {
    const x = Math.floor(point.x / side),
      y = Math.floor(point.y / side);
    let row = rows.get(y);
    if (!row) rows.set(y, (row = new Map()));
    const cell = row.get(x);
    if (cell) cell.push({ point, index });
    else row.set(x, [{ point, index }]);
  }
  function overlaps(p: Dot, skip?: number) {
    const x = Math.floor(p.x / side),
      y = Math.floor(p.y / side);
    for (let j = y - 1; j <= y + 1; j++) {
      const row = rows.get(j);
      if (!row) continue;
      for (let i = x - 1; i <= x + 1; i++) {
        const cell = row.get(i);
        if (!cell) continue;
        for (const { point: q, index } of cell) {
          if (index !== skip && (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < ((p.d + q.d) / 2 + gap - epsilon) ** 2)
            return true;
        }
      }
    }
    return false;
  }
  return { add, overlaps };
}

/** Report every offending input index once, in input order, including invalid holes. */
export function collisions(points: readonly Dot[], gap: number): number[] {
  if (!Number.isFinite(gap) || gap < 0) throw new RangeError('Ogiltigt hålavstånd.');
  const max = points.reduce((m, p) => (valid(p) ? Math.max(m, p.d) : m), 0);
  const index = makeIndex(max, gap);
  points.forEach((p, i) => {
    if (valid(p)) index.add(p, i);
  });
  const bad: number[] = [];
  points.forEach((p, i) => {
    if (!valid(p) || index.overlaps(p, i)) bad.push(i);
  });
  return bad;
}

function checkSize(size: Size) {
  if (!size.ss || !Number.isFinite(size.d) || size.d < 1.5 || size.d > 30)
    throw new RangeError('Ogiltig stenstorlek eller håldiameter.');
}

export function placements(options: BrushOptions) {
  checkSize(options);
  const { d, ss, seed = 0, maxCount = ALL_OVER_MAX_STONES, obstacles = [], margin = 0 } = options;
  if (
    !Number.isFinite(options.gap) ||
    options.gap < 0 ||
    options.gap > 100 ||
    !Number.isFinite(margin) ||
    margin < 0 ||
    margin > 200 ||
    !Number.isFinite(seed) ||
    !Number.isSafeInteger(maxCount) ||
    maxCount < 1 ||
    maxCount > ALL_OVER_MAX_STONES ||
    obstacles.length > 150000 ||
    obstacles.some((p) => !valid(p))
  ) {
    throw new RangeError('Kontrollera mellanrum, marginal, antal och befintliga stenar.');
  }
  const primary = { ss, d };
  const presets = profile.holePresets ?? [];
  const smaller = presets.filter((p) => p.holeDiameterMm < d && p.stoneSize !== ss).at(-1);
  // Keep legacy brush and pavé pairings. Interstitial fill uses a standard
  // preset from the three sizes offered by Studio 3, including for SS6.
  const alternate =
    options.style === 'infill'
      ? presets.find((p) => p.stoneSize === (ss === 'SS6' ? 'SS10' : 'SS6'))
      : (smaller ?? presets.find((p) => p.stoneSize !== ss));
  const secondary =
    options.secondary ?? (alternate ? { ss: alternate.stoneSize, d: alternate.holeDiameterMm } : primary);
  checkSize(secondary);
  const gap = Math.max(profile.minimumEdgeSpacingMm, options.gap);
  const max = obstacles.reduce((m, p) => Math.max(m, p.d), Math.max(d, secondary.d));
  const index = makeIndex(max, gap + reserve);
  obstacles.forEach(index.add);
  const dots: Dot[] = [];
  function place({ x, y }: Point, size: Size = primary) {
    const p = { x, y, ss: size.ss, d: size.d };
    if (dots.length < maxCount && valid(p) && !index.overlaps(p)) {
      index.add(p, dots.length);
      dots.push(p);
    }
  }
  const available = (p: Dot) => valid(p) && !index.overlaps(p);
  return { dots, place, available, primary, secondary, margin, gap, seed, maxCount };
}
