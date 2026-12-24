import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { scatterPoints, seededRandom, type Point } from './allOverShapes';
import { ALL_OVER_MAX_STONES } from './allOverTemplate';

export type Ring = readonly (readonly [number, number])[];
export const treatments = ['hex', 'grid', 'diagonal', 'scatter', 'fadeDown', 'fadeUp'] as const;
type Style = typeof treatments[number];
export type Exclusion = Point & { d: number };
export interface SilhouetteFill {
  rings: readonly Ring[];
  obstacles?: readonly Exclusion[];
  style: Style;
  diameter: number;
  /** Requested distance between hole edges, independent of the fabric margin. */
  gap: number;
  margin: number;
  seed?: number;
  maxCount?: number;
}
const materialGap = getDefaultMaterialProfile().minimumEdgeSpacingMm;
// Leave room for the coordinate rounding in a saved layer and in millimetre SVG.
const reserve = 0.002;
const band = 10;
const bandOf = (y: number) => Math.floor(y / band);
// Keep this pure, self-contained function serializable for Studio's budget worker.
// Use the same even-odd parity and full segment distances for every ring.
export function contourClearance(rings: readonly Ring[], inset: number) {
  if (!Number.isFinite(inset) || inset < 0 || inset > 1600) throw new RangeError('Ogiltig kantmarginal.');
  const bandOf = (y: number) => Math.floor(y / 10);
  type Segment = { x: number; y: number; dx: number; dy: number; length2: number; left: number; right: number };
  function indexBands<T>() {
    const bands = new Map<number, T[]>();
    return {
      add(low: number, high: number, item: T) {
        for (let b = bandOf(low); b <= bandOf(high); b++) {
          const bucket = bands.get(b);
          if (bucket) bucket.push(item);
          else bands.set(b, [item]);
        }
      },
      at(y: number) { return bands.get(bandOf(y)); },
    };
  }
  const edgeBands = indexBands<Segment>();
  for (const ring of rings) {
    if (ring.length < 3 || ring.some(([x,y]) => !(Math.max(Math.abs(x), Math.abs(y)) <= 10000)))
      throw new RangeError('Ogiltig plaggkontur.');
    let a = ring[ring.length - 1]!;
    for (const b of ring) {
      const [x, y] = a, dx = b[0] - x, dy = b[1] - y, length2 = dx * dx + dy * dy;
      if (length2) edgeBands.add(Math.min(y, b[1]) - inset, Math.max(y, b[1]) + inset, {
        x, y, dx, dy, length2, left: Math.min(x, b[0]) - inset, right: Math.max(x, b[0]) + inset,
      });
      a = b;
    }
  }
  return (x: number, y: number) => {
    const edges = edgeBands.at(y);
    if (!edges) return false;
    let inside = false;
    for (const a of edges) {
      if ((a.y > y) !== (a.y + a.dy > y) && x < a.x + (y - a.y) * a.dx / a.dy) inside = !inside;
      if (x < a.left || x > a.right) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * a.dx + (y - a.y) * a.dy) / a.length2));
      if ((x - a.x - t * a.dx) ** 2 + (y - a.y - t * a.dy) ** 2 < inset ** 2) return false;
    }
    return inside;
  };
}

/** All coordinates are absolute garment mm. Half-open crossings preserve the gap
 * between trouser legs and cut-outs without relying on ring orientation. */
export function silhouetteFill(input: SilhouetteFill) {
  const { rings, obstacles = [], diameter, margin, gap, style, maxCount = ALL_OVER_MAX_STONES, seed = 0 } = input;
  if (![diameter, margin, gap, seed].every(Number.isFinite) || diameter < 1.5 || diameter > 30 ||
      gap < materialGap || gap > 100 || margin < 0 || margin > 200 ||
      !Number.isSafeInteger(maxCount) || maxCount < 1 || maxCount > ALL_OVER_MAX_STONES ||
      !treatments.includes(style) || obstacles.length > 150000 ||
      !rings.length || rings.reduce((s, r) => s + r.length, 0) > 12000) {
    throw new RangeError('Ogiltiga inställningar för heltäckande strass.');
  }
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const ring of rings) {
    if (ring.length < 3) throw new RangeError('Plaggdelen saknar en sluten kontur.');
    for (const [x, y] of ring) {
      if (!(Math.max(Math.abs(x), Math.abs(y)) <= 10000)) throw new RangeError('Ogiltig plaggkontur.');
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
  }
  const w = right - left, h = bottom - top;
  if (w <= 0 || h <= 0 || w > 1600 || h > 1600) throw new RangeError('Kontrollera plaggets mått.');
  const inset = diameter / 2 + margin + reserve;
  const contains = contourClearance(rings, inset);
  // Existing work, including locked layers, reserves the actual calibrated hole
  // plus the required bridge. Bucket disks by the rows and columns they touch.
  const occupied = new Map<number, Map<number, Exclusion[]>>();
  for (const {x, y, d} of obstacles) {
    if (!(d > 0 && d <= 30 && Math.max(Math.abs(x), Math.abs(y)) < 1e8)) throw new RangeError('Kontrollera befintliga stenar.');
    const r = (d + diameter) / 2 + materialGap + reserve;
    if (x + r < left || x - r > right || y + r < top || y - r > bottom) continue;
    const disk = { x, y, d: r * r };
    for (let i = bandOf(y - r); i <= bandOf(y + r); i++) {
      const row = occupied.get(i) ?? new Map<number, Exclusion[]>();
      occupied.set(i, row);
      for (let j = bandOf(x - r); j <= bandOf(x + r); j++) {
        const cell = row.get(j);
        if (cell) cell.push(disk);
        else row.set(j, [disk]);
      }
    }
  }
  const accepts = (x: number, y: number) => {
    if (!contains(x, y)) return false;
    const nearby = occupied.get(bandOf(y))?.get(bandOf(x));
    if (nearby) for (const disk of nearby) if ((x - disk.x) ** 2 + (y - disk.y) ** 2 < disk.d) return false;
    return true;
  };
  const minPitch = diameter + gap + reserve;
  const generate = (pitch: number) => {
    const pts: Point[] = [];
    const random = seededRandom(seed);
    const innerW = w - 2 * inset, innerH = h - 2 * inset;
    if (innerW < 0 || innerH < 0) return pts;
    if (style === 'scatter') {
      for (const p of scatterPoints(innerW, innerH, pitch, random)) {
        const x = left + inset + p.x, y = top + inset + p.y;
        if (accepts(x, y)) pts.push({ x, y });
      }
      return pts;
    }
    const stepX = style === 'diagonal' ? pitch * Math.SQRT2 : pitch;
    const stepY = style === 'grid' ? pitch : style === 'diagonal' ? pitch / Math.SQRT2 : pitch * Math.sqrt(3) / 2;
    const n = Math.floor(innerH / stepY);
    const midX = (left + right) / 2, midY = (top + bottom) / 2;
    for (let j = 0; j <= n; j++) {
      const y = midY + (j - n / 2) * stepY;
      const offset = style !== 'grid' && (j % 2) ? 0.5 : 0;
      const k = Math.floor(innerW / (2 * stepX) - offset) + offset;
      for (let i = -k; i <= k; i++) {
        const x = midX + i * stepX;
        if (style === 'fadeUp' || style === 'fadeDown') {
          const weight = (style === 'fadeUp' ? y - top : bottom - y) / h;
          if (random() > 0.055 + 0.945 * weight ** 1.45) continue;
        }
        if (accepts(x, y)) pts.push({x, y});
      }
    }
    return pts;
  };
  // Change the pitch across the entire piece when the budget is exceeded.
  // Never truncate the final rows, which would leave one end of the garment bare.
  let pitch = minPitch;
  if (style === 'scatter') pitch = Math.max(pitch, Math.sqrt(w * h / 90000));
  let pts = generate(pitch);
  const requested = pts.length;
  for (let pass = 0; pts.length > maxCount && pass < 12; pass++) {
    pitch *= Math.max(1.02, Math.sqrt(pts.length / maxCount));
    pts = generate(pitch);
  }
  if (pts.length > maxCount) throw new RangeError('Öka avståndet eller antalet stenar.');
  return { pts, pitch, requested, adjusted: pitch > minPitch, w, h, x: (left + right) / 2, y: (top + bottom) / 2 };
}
