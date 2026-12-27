import { seededRandom } from '../allOver/allOverShapes';
import { contourClearance } from '../allOver/silhouetteFill';
import { segmentDistance } from './quality';
import { reserve, type Dot, type placements, type Point, type Size } from './spacing';

type Frame = { left: number; top: number; w: number; h: number };
const tau = 2 * Math.PI;

/** Samples at equal angular intervals with a minimum chord on each circle.
 * For a spiral each following point instead advances by one chord along
 * a single Archimedean curve. The radius always increases between turns. */
function radial(
  w: number,
  h: number,
  pitch: number,
  fit: number,
  spiral: boolean,
  seed: number,
  offer: (x: number, y: number) => void,
) {
  const radius = Math.hypot(w, h) / 2;
  const offset = tau * seededRandom(seed)();
  offer(0, 0);
  if (spiral) {
    const growth = (1.45 * pitch) / tau;
    for (let t = pitch / growth; t * growth <= radius; t += 2 * Math.asin(pitch / (2 * growth * t))) {
      const r = t * growth;
      offer(r * Math.cos(offset + t), r * Math.sin(offset + t));
    }
    return;
  }
  // Spread fractional space over complete rings so the last one meets
  // the inset contour. Continue beyond it for non-circular artwork.
  const rows = Math.floor(fit / pitch);
  const radialStep = rows > 0 ? fit / rows : pitch;
  for (let k = 1; k * radialStep <= radius; k++) {
    const r = k * radialStep;
    const n = Math.floor(Math.PI / Math.asin(pitch / (2 * r)) + 1e-12);
    for (let j = 0; j < n; j++) {
      const angle = offset + (tau * (j + 0.5 * (k % 2))) / n;
      offer(r * Math.cos(angle), r * Math.sin(angle));
    }
  }
}

/** A centre-aligned field leaves an equal amount of fabric at opposite ends.
 * Use signed indices so translating a motif does not change the pattern. */
function lattice(
  w: number,
  h: number,
  dx: number,
  dy: number,
  offset: number,
  stagger: boolean,
  offer: (x: number, y: number) => void,
) {
  const rows = Math.floor(h / (2 * dy) - offset) + offset;
  for (let row = -rows; row <= rows; row++) {
    const shift = stagger && row % 2 !== 0 ? 0.5 : offset;
    const cols = Math.floor(w / (2 * dx) - shift) + shift;
    for (let col = -cols; col <= cols; col++) offer(col * dx, row * dy);
  }
}

export function crystalFill(
  input: readonly (readonly Point[])[],
  frame: Frame,
  style: string,
  settings: ReturnType<typeof placements>,
): Dot[] {
  const { primary, secondary, margin, gap, seed, maxCount, dots, available, place } = settings;
  const { w, h } = frame;
  const cx = frame.left + w / 2,
    cy = frame.top + h / 2;
  const rings = input.map((r) => r.map((p) => [p.x, p.y] as const));
  const mixed = style === 'infill';
  const [large, small] = mixed && secondary.d > primary.d ? [secondary, primary] : [primary, secondary];
  const inside = (size: Size) => contourClearance(rings, margin + size.d / 2 + reserve);
  const main = inside(large),
    accent = mixed ? inside(small) : main;
  const smallest = mixed ? small : large;
  if (Math.min(w, h) < smallest.d + 2 * (margin + reserve)) return dots;

  // A small stone must fit a square void between FOUR large stones. Its
  // nearest centre is pitch/sqrt(2). The full bridge is reserved on each side.
  const bridge = gap + reserve;
  const contact = (large.d + small.d) / 2 + bridge;
  const physical = mixed ? Math.max(large.d + bridge, Math.SQRT2 * contact) : large.d + bridge;
  let fit = 0;
  if (style === 'rings' && main(cx, cy)) {
    const centre = { x: cx, y: cy };
    let nearest = Infinity;
    for (const ring of input) {
      for (let i = 0; i < ring.length; i++)
        nearest = Math.min(nearest, segmentDistance(centre, ring[i], ring[(i + 1) % ring.length]));
    }
    fit = nearest - margin - large.d / 2 - reserve - 1e-8;
  }
  function generate(pitch: number) {
    const base: Dot[] = [],
      supplement: Dot[] = [];
    const emit = (x: number, y: number, size: Size, accept: typeof main, bucket: Dot[]) => {
      if (Math.abs(x) > w / 2 || Math.abs(y) > h / 2 || !accept(cx + x, cy + y)) return false;
      const p = { x: cx + x, y: cy + y, ss: size.ss, d: size.d };
      if (!available(p)) return false;
      bucket.push(p);
      return true;
    };
    const primaryPoint = (x: number, y: number) => emit(x, y, large, main, base);
    const secondaryPoint = (x: number, y: number) => emit(x, y, small, accent, supplement);
    if (mixed) {
      lattice(w, h, pitch, pitch, 0, false, (x, y) => {
        // An obstacle or seam may leave space only for the smaller hole.
        if (!primaryPoint(x, y)) secondaryPoint(x, y);
      });
      lattice(w, h, pitch, pitch, 0.5, false, secondaryPoint);
    } else if (style === 'fadeRadial') {
      const random = seededRandom(seed);
      lattice(w, h, pitch, (pitch * Math.sqrt(3)) / 2, 0, true, (x, y) => {
        const radius = Math.min(1, Math.hypot((2 * x) / w, (2 * y) / h));
        if (random() <= 0.035 + 0.965 * (1 - radius) ** 1.6) primaryPoint(x, y);
      });
    } else radial(w, h, pitch, fit, style === 'spiral', seed, primaryPoint);
    return base.concat(supplement);
  }

  // Fit pitch across the complete field first. Re-estimate from the observed
  // usable area of letters or cut-out garments. Keep the work per pass bounded.
  const density = mixed ? 2 : style === 'fadeRadial' ? 0.23 : style === 'rings' ? 1 : 1 / 1.45;
  const area = w * h * density;
  const minimum = Math.max(physical, Math.sqrt((w * h * (mixed ? 2 : 1.16)) / 140000));
  let pitch = Math.max(minimum, Math.sqrt(area / maxCount));
  let candidates = generate(pitch);
  for (let pass = 0; pass < 2 && pitch > minimum && candidates.length < maxCount * 0.85; pass++) {
    pitch = Math.max(minimum, pitch * Math.sqrt(candidates.length / maxCount));
    const attempt = generate(pitch);
    if (attempt.length > candidates.length) candidates = attempt;
  }
  // If a boundary row pushes the count over budget, sample the entire list
  // rather than dropping the bottom rows or all of the supplementary size.
  const count = Math.min(maxCount, candidates.length);
  for (let i = 0; i < count; i++) {
    const p = candidates[Math.floor(((i + 0.5) * candidates.length) / count)];
    place(p, p);
  }
  return dots;
}
