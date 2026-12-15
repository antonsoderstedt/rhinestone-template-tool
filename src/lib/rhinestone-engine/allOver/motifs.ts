/**
 * Motifs (a heart, a star, a butterfly, a flower...) repeated over an area.
 *
 * A motif is a few outlines in unit coordinates, centred on (0, 0) and fitting a circle of radius 0.5 so it can be turned freely. Its stones are
 * found for the size asked for: along every outline, `pitch` apart (and at least that far, whatever the corners do), and, for a filled motif,
 * across its inside as well. The copies are laid out in a grid, in offset rows or scattered, each with a little tilt and size variation if asked.
 *
 * Pure and deterministic: the same seed gives the same copies. Lengths in millimetres; y runs down.
 */

import { generateFillPointsForClosedPolyline } from '../fill/polygonFill';
import { enforceMinDistance, enforceMinDistanceIndexed, scatterPoints, seededRandom, type Point } from './allOverShapes';

export type MotifId = 'heart' | 'star' | 'sparkle' | 'butterfly' | 'flower' | 'moon' | 'bow' | 'bolt' | 'gem' | 'circle' | 'rosette' | 'blob' | 'scale' | 'clover' | 'crown' | 'cross' | 'drop'
  | 'paisley' | 'paisleyrich' | 'ringdot' | 'sunburst' | 'leopard'
  | 'aries' | 'taurus' | 'gemini' | 'cancer' | 'leo' | 'virgo' | 'libra' | 'scorpio' | 'sagittarius' | 'capricorn' | 'aquarius' | 'pisces';
export type MotifLayout = 'grid' | 'offset' | 'scatter' | 'bandana' | 'paisleyfield' | 'paisleywhole' | 'paisleyseamless';
export type MotifFill = 'outline' | 'filled';

interface Part {
  points: Point[];
  closed: boolean;
  /** Corners that must keep a stone (a star's tips): the outline is walked edge by edge instead of by arc length. */
  sharp: boolean;
  /** Only used to fill the inside of a `filled` motif; its edge gets no stones of its own. */
  fillOnly?: boolean;
  /** A stroke drawn with one row of stones, or with two side by side when the motif is `filled` (the star signs). */
  stroke?: boolean;
  /** A closed outline that is always one row of stones and never filled inside, even when the motif is `filled`. */
  single?: boolean;
}

const TAU = Math.PI * 2;

function ellipse(cx: number, cy: number, rx: number, ry: number, rotationDeg = 0, steps = 96): Point[] {
  const rot = (rotationDeg * Math.PI) / 180;
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * TAU;
    const x = rx * Math.cos(t);
    const y = ry * Math.sin(t);
    return { x: cx + x * Math.cos(rot) - y * Math.sin(rot), y: cy + x * Math.sin(rot) + y * Math.cos(rot) };
  });
}

function starPolygon(spikes: number, outer: number, inner: number): Point[] {
  return Array.from({ length: spikes * 2 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / spikes;
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  });
}

/** A crescent: the outer circle without the part inside a smaller, shifted circle, as one closed outline. */
function crescent(): Point[] {
  const R = 1;
  const r = 0.82;
  const shift = { x: 0.36, y: -0.23 };
  const steps = 240;
  const onOuter = (i: number): Point => ({ x: R * Math.cos((i / steps) * TAU), y: R * Math.sin((i / steps) * TAU) });
  const onInner = (i: number): Point => ({ x: shift.x + r * Math.cos((i / steps) * TAU), y: shift.y + r * Math.sin((i / steps) * TAU) });
  const keepOuter = (p: Point) => Math.hypot(p.x - shift.x, p.y - shift.y) >= r;
  const keepInner = (p: Point) => Math.hypot(p.x, p.y) <= R;
  // The part of a circle that is kept is one arc; walk it from where it starts (the point before it is not kept) until it ends.
  const arc = (at: (i: number) => Point, keep: (p: Point) => boolean): Point[] => {
    let start = 0;
    for (let i = 0; i < steps; i++) {
      if (keep(at(i)) && !keep(at((i + steps - 1) % steps))) {
        start = i;
        break;
      }
    }
    const out: Point[] = [];
    for (let k = 0; k < steps; k++) {
      const p = at((start + k) % steps);
      if (!keep(p)) break;
      out.push(p);
    }
    return out;
  };
  const outer = arc(onOuter, keepOuter);
  const inner = arc(onInner, keepInner);
  // The inner arc is walked from the end nearest where the outer one stopped, so the outline closes without crossing itself.
  const last = outer[outer.length - 1]!;
  const gap = (p: Point) => Math.hypot(p.x - last.x, p.y - last.y);
  return [...outer, ...(gap(inner[0]!) <= gap(inner[inner.length - 1]!) ? inner : [...inner].reverse())];
}


/** A smooth curve through the points (Catmull-Rom), `steps` points per segment; closed or open. */
function spline(through: Array<[number, number]>, closed: boolean, steps = 12): Point[] {
  const pts = through.map(([x, y]) => ({ x, y }));
  const n = pts.length;
  const at = (i: number) => (closed ? pts[((i % n) + n) % n]! : pts[Math.min(n - 1, Math.max(0, i))]!);
  const out: Point[] = [];
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  if (!closed) out.push(pts[n - 1]!);
  return out;
}

/** An arc of a circle (degrees, y down so 270 is the top), open. */
function arc(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): Point[] {
  const steps = Math.max(8, Math.ceil(Math.abs(toDeg - fromDeg) / 4));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI) / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

/** How much of the size each motif gets (default 1): a ring with a dot is smaller than a paisley beside it. */
export const MOTIF_SIZE_SCALE: Partial<Record<MotifId, number>> = { ringdot: 0.4, sunburst: 0.6 };

/** The paisley of a printed bandana: a thin outer line, the body drawn two rows thick, and a thick teardrop inside it. */
function paisleyRichParts(): Part[] {
  const body = spline([[0.42, -0.48], [0.1, -0.42], [-0.15, -0.25], [-0.32, 0.05], [-0.34, 0.3], [-0.2, 0.46], [0.02, 0.5], [0.22, 0.4], [0.3, 0.2], [0.24, -0.02], [0.14, -0.15], [0.18, -0.3], [0.3, -0.42]], true);
  const inner = spline([[-0.05, -0.12], [-0.17, 0.08], [-0.18, 0.28], [-0.06, 0.38], [0.07, 0.31], [0.1, 0.14], [0.03, -0.02]], true);
  // Which way is out depends on the way round the outline runs.
  const area = body.reduce((sum, p, i) => sum + p.x * body[(i + 1) % body.length]!.y - body[(i + 1) % body.length]!.x * p.y, 0);
  const outer = offsetPolyline(body, true, area > 0 ? -0.13 : 0.13);
  return [
    { ...smooth(outer), single: true },
    { ...smooth(body), stroke: true },
    { ...smooth(inner), stroke: true },
  ];
}

function zodiacParts(): Partial<Record<MotifId, Part[]>> {
  const L = (...pts: Array<[number, number]>) => line(pts.map(([x, y]) => ({ x, y })));
  const O = (pts: Point[]) => open(pts);
  const mirrorX = (pts: Point[]) => pts.map((p) => ({ x: -p.x, y: p.y }));
  const strokes = (table: Partial<Record<MotifId, Part[]>>): Partial<Record<MotifId, Part[]>> =>
    Object.fromEntries(Object.entries(table).map(([id, parts]) => [id, parts!.map((part) => ({ ...part, stroke: true }))]));
  return strokes({
    aries: [O(arc(-0.27, -0.15, 0.27, 0, -230)), O(mirrorX(arc(-0.27, -0.15, 0.27, 0, -230))), L([0, -0.15], [0, 0.5])],
    taurus: [O(arc(0, -0.46, 0.42, 25, 155)), smooth(arc(0, 0.22, 0.28, 0, 360).slice(0, -1))],
    gemini: [L([-0.36, -0.38], [0.36, -0.38]), L([-0.36, 0.38], [0.36, 0.38]), L([-0.14, -0.38], [-0.14, 0.38]), L([0.14, -0.38], [0.14, 0.38])],
    cancer: [O(arc(0, 0, 0.44, 190, 345)), smooth(arc(-0.27, -0.05, 0.15, 0, 360).slice(0, -1)), O(arc(0, 0, 0.44, 10, 165)), smooth(arc(0.27, 0.05, 0.15, 0, 360).slice(0, -1))],
    leo: [smooth(arc(-0.28, 0.2, 0.13, 0, 360).slice(0, -1)), O(spline([[-0.2, 0.1], [-0.1, -0.2], [0.02, -0.4], [0.2, -0.46], [0.34, -0.32], [0.36, -0.1], [0.27, 0.15], [0.2, 0.34], [0.26, 0.48], [0.4, 0.5]], false))],
    virgo: [
      O(spline([[-0.48, -0.3], [-0.4, -0.4], [-0.3, -0.3], [-0.3, 0.38]], false)),
      O(spline([[-0.3, -0.3], [-0.2, -0.4], [-0.1, -0.3], [-0.1, 0.38]], false)),
      O(spline([[-0.1, -0.3], [0, -0.4], [0.1, -0.3], [0.1, 0.1], [0.18, 0.3], [0.32, 0.3], [0.42, 0.14], [0.34, -0.02], [0.2, 0.06], [0.14, 0.22]], false)),
    ],
    libra: [L([-0.5, 0.38], [0.5, 0.38]), L([-0.5, 0.26], [-0.2, 0.26]), L([0.2, 0.26], [0.5, 0.26]), O([{ x: -0.2, y: 0.26 }, ...arc(0, 0.04, 0.3, 140, 400), { x: 0.2, y: 0.26 }])],
    scorpio: [
      O(spline([[-0.48, -0.3], [-0.4, -0.4], [-0.3, -0.3], [-0.3, 0.38]], false)),
      O(spline([[-0.3, -0.3], [-0.2, -0.4], [-0.1, -0.3], [-0.1, 0.38]], false)),
      O(spline([[-0.1, -0.3], [0, -0.4], [0.1, -0.3], [0.1, 0.3], [0.2, 0.42], [0.36, 0.34]], false)),
      L([0.36, 0.34], [0.26, 0.22]), L([0.36, 0.34], [0.24, 0.44]), L([0.1, 0.3], [0.1, 0.3]),
    ],
    sagittarius: [L([-0.45, 0.45], [0.45, -0.45]), L([0.45, -0.45], [0.45, -0.1]), L([0.45, -0.45], [0.1, -0.45]), L([-0.35, -0.15], [0.15, 0.35])],
    capricorn: [
      O(spline([[-0.48, -0.4], [-0.38, -0.47], [-0.28, -0.37], [-0.27, 0.1], [-0.27, 0.4]], false)),
      O(spline([[-0.27, -0.18], [-0.2, -0.4], [0, -0.45], [0.1, -0.3], [0.12, 0.05], [0.12, 0.2]], false)),
      O(arc(0.32, 0.2, 0.2, 180, 540)),
      O(spline([[0.2, 0.37], [0.12, 0.47], [0.02, 0.44]], false)),
    ],
    aquarius: [
      O(spline([[-0.5, -0.1], [-0.25, -0.32], [0, -0.1], [0.25, -0.32], [0.5, -0.1]], false)),
      O(spline([[-0.5, 0.3], [-0.25, 0.08], [0, 0.3], [0.25, 0.08], [0.5, 0.3]], false)),
    ],
    pisces: [O(arc(-0.8, 0, 0.7, -35, 35)), O(mirrorX(arc(-0.8, 0, 0.7, -35, 35))), L([-0.4, 0], [0.4, 0])],
  });
}

/** A polyline moved `d` to its left (right when negative): corners are mitred (a limited amount), the ends keep the normal of their one edge. */
function offsetPolyline(pts: Point[], closed: boolean, d: number): Point[] {
  const n = pts.length;
  const unit = (a: Point, b: Point) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    return len < 1e-9 ? null : { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  };
  return pts.map((p, i) => {
    const prev = closed || i > 0 ? unit(pts[(i + n - 1) % n]!, p) : null;
    const next = closed || i < n - 1 ? unit(p, pts[(i + 1) % n]!) : null;
    const a = prev ?? next;
    const b = next ?? prev;
    if (!a || !b) return p;
    const mx = a.x + b.x;
    const my = a.y + b.y;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-9) return { x: p.x + a.x * d, y: p.y + a.y * d };
    const m = { x: mx / ml, y: my / ml };
    const k = 1 / Math.max(0.5, m.x * a.x + m.y * a.y);
    return { x: p.x + m.x * d * k, y: p.y + m.y * d * k };
  });
}

/** Half of the classic heart curve, from the cleft at the top down to the point; y runs down. */
function heartHalf(): Point[] {
  return Array.from({ length: 121 }, (_, i) => {
    const t = (i / 120) * Math.PI;
    return { x: 16 * Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) };
  });
}

/** A raindrop: a point at the top, a round bottom, the two sides running straight from the point to the circle. */
function dropParts(): Part[] {
  const r = 0.4;
  const centreY = 0.1;
  const apex = { x: 0, y: -0.5 };
  const beta = Math.acos(r / (centreY - apex.y)); // angle from the top at which the sides touch the circle
  const arc = Array.from({ length: 101 }, (_, i) => {
    const phi = beta + (i / 100) * (TAU - 2 * beta);
    return { x: r * Math.sin(phi), y: centreY - r * Math.cos(phi) };
  });
  return [
    line([apex, arc[0]!]),
    open(arc),
    line([arc[arc.length - 1]!, apex]),
    { points: [apex, ...arc], closed: true, sharp: false, fillOnly: true },
  ];
}

const smooth = (points: Point[]): Part => ({ points, closed: true, sharp: false });
const corners = (points: Point[]): Part => ({ points, closed: true, sharp: true });
const open = (points: Point[]): Part => ({ points, closed: false, sharp: false });
const line = (points: Point[]): Part => ({ points, closed: false, sharp: true });

function rawMotifs(): Record<MotifId, Part[]> {
  const mirror = (p: Point): Point => ({ x: -p.x, y: p.y });
  return {
    // Two halves, each from the cleft to the point with a stone at both ends, so the heart is even on both sides.
    heart: [
      open(heartHalf()),
      open(heartHalf().map((p) => ({ x: -p.x, y: p.y }))),
      { points: [...heartHalf(), ...heartHalf().reverse().slice(1, -1).map((p) => ({ x: -p.x, y: p.y }))], closed: true, sharp: false, fillOnly: true },
    ],
    star: [corners(starPolygon(5, 1, 0.45))],
    sparkle: [corners(starPolygon(4, 1, 0.2))],
    butterfly: [
      // Wings well away from the body and from each other, so no stones bunch up where they would meet.
      smooth(ellipse(0.5, -0.2, 0.3, 0.19, -32)),
      smooth(ellipse(0.36, 0.24, 0.19, 0.13, 28)),
      smooth(ellipse(0.5, -0.2, 0.3, 0.19, -32).map(mirror)),
      smooth(ellipse(0.36, 0.24, 0.19, 0.13, 28).map(mirror)),
      line([{ x: 0, y: -0.22 }, { x: 0, y: 0.36 }]),
    ],
    flower: [
      ...Array.from({ length: 5 }, (_, i) => {
        const a = -Math.PI / 2 + (i * TAU) / 5;
        return smooth(ellipse(0.46 * Math.cos(a), 0.46 * Math.sin(a), 0.22, 0.15, (a * 180) / Math.PI));
      }),
      line([{ x: 0, y: 0 }, { x: 0, y: 0 }]),
    ],
    moon: [smooth(crescent())],
    bow: [
      corners([{ x: -0.07, y: 0 }, { x: -0.5, y: -0.3 }, { x: -0.5, y: 0.3 }]),
      corners([{ x: 0.07, y: 0 }, { x: 0.5, y: -0.3 }, { x: 0.5, y: 0.3 }]),
      smooth(ellipse(0, 0, 0.1, 0.1, 0, 36)),
    ],
    bolt: [corners([{ x: 0.12, y: -0.5 }, { x: -0.3, y: 0.08 }, { x: -0.03, y: 0.08 }, { x: -0.14, y: 0.5 }, { x: 0.3, y: -0.12 }, { x: 0.04, y: -0.12 }])],
    gem: [corners([{ x: -0.3, y: -0.35 }, { x: 0.3, y: -0.35 }, { x: 0.5, y: -0.08 }, { x: 0, y: 0.5 }, { x: -0.5, y: -0.08 }])],
    circle: [smooth(ellipse(0, 0, 1, 1, 0, 120))],
    // Animal print: a leopard rosette (a broken ring round a dot), an uneven spot, a snake or giraffe scale.
    rosette: [
      open(Array.from({ length: 61 }, (_, i) => {
        const a = ((40 + (i / 60) * 280) * Math.PI) / 180;
        return { x: Math.cos(a) * (1 + 0.1 * Math.sin(3 * a)), y: Math.sin(a) * (1 + 0.1 * Math.sin(3 * a)) };
      })),
      line([{ x: 0.12, y: 0.05 }, { x: 0.12, y: 0.05 }]),
    ],
    blob: [smooth(Array.from({ length: 120 }, (_, i) => {
      const a = (i / 120) * TAU;
      const r = 1 + 0.16 * Math.cos(2 * a + 0.6) + 0.1 * Math.sin(3 * a);
      return { x: r * Math.cos(a), y: 0.8 * r * Math.sin(a) };
    }))],
    clover: [
      ...[[0.41, 0], [-0.41, 0], [0, 0.41], [0, -0.41]].map(([x, y]) => smooth(ellipse(x!, y!, 0.19, 0.19, 0, 64))),
      line([{ x: 0.06, y: 0.6 }, { x: 0.2, y: 0.9 }]),
    ],
    crown: [corners([{ x: -0.5, y: 0.35 }, { x: -0.5, y: -0.3 }, { x: -0.25, y: 0.02 }, { x: 0, y: -0.45 }, { x: 0.25, y: 0.02 }, { x: 0.5, y: -0.3 }, { x: 0.5, y: 0.35 }])],
    cross: [corners([{ x: -0.12, y: -0.5 }, { x: 0.12, y: -0.5 }, { x: 0.12, y: -0.12 }, { x: 0.5, y: -0.12 }, { x: 0.5, y: 0.12 }, { x: 0.12, y: 0.12 }, { x: 0.12, y: 0.5 }, { x: -0.12, y: 0.5 }, { x: -0.12, y: 0.12 }, { x: -0.5, y: 0.12 }, { x: -0.5, y: -0.12 }, { x: -0.12, y: -0.12 }])],
    drop: dropParts(),
    paisley: [
      // The classic teardrop with its tail curling up to the right, with a second outline inside it and a dot in the bulb.
      smooth(spline([[0.42, -0.48], [0.1, -0.42], [-0.15, -0.25], [-0.32, 0.05], [-0.34, 0.3], [-0.2, 0.46], [0.02, 0.5], [0.22, 0.4], [0.3, 0.2], [0.24, -0.02], [0.14, -0.15], [0.18, -0.3], [0.3, -0.42]], true)),
      smooth(spline([[-0.05, -0.12], [-0.17, 0.08], [-0.18, 0.28], [-0.06, 0.38], [0.07, 0.31], [0.1, 0.14], [0.03, -0.02]], true)),
    ],
    paisleyrich: paisleyRichParts(),
    ringdot: [{ ...smooth(ellipse(0, 0, 1, 1, 0, 120)), single: true }, line([{ x: 0, y: 0 }, { x: 0, y: 0 }])],
    sunburst: [
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i * TAU) / 8;
        return line([{ x: 0.14 * Math.cos(a), y: 0.14 * Math.sin(a) }, { x: 0.5 * Math.cos(a), y: 0.5 * Math.sin(a) }]);
      }),
      line([{ x: 0, y: 0 }, { x: 0, y: 0 }]),
    ],
    // A leopard spot: an uneven outline with a second one inside it, so it reads as a ring of two rows.
    leopard: [
      smooth(Array.from({ length: 160 }, (_, i) => {
        const a = (i / 160) * TAU;
        const r = 1 + 0.18 * Math.cos(2 * a + 0.7) + 0.1 * Math.sin(3 * a + 0.3);
        return { x: r * Math.cos(a), y: 0.72 * r * Math.sin(a) };
      })),
      smooth(Array.from({ length: 120 }, (_, i) => {
        const a = (i / 120) * TAU;
        const r = 0.5 + 0.1 * Math.cos(2 * a + 0.7) + 0.06 * Math.sin(3 * a + 0.3);
        return { x: r * Math.cos(a), y: 0.7 * r * Math.sin(a) };
      })),
    ],
    ...(zodiacParts() as Record<'aries' | 'taurus' | 'gemini' | 'cancer' | 'leo' | 'virgo' | 'libra' | 'scorpio' | 'sagittarius' | 'capricorn' | 'aquarius' | 'pisces', Part[]>),
    scale: [corners([{ x: 0, y: -0.5 }, { x: 0.36, y: -0.06 }, { x: 0, y: 0.5 }, { x: -0.36, y: -0.06 }])],
  };
}

/** Centres the motif on (0, 0) and scales it so its farthest point is 0.5 away: it fits a circle of radius 0.5 whatever way it is turned. */
function normalise(parts: Part[]): Part[] {
  const all = parts.flatMap((p) => p.points);
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const far = Math.max(...all.map((p) => Math.hypot(p.x - cx, p.y - cy)));
  const k = far > 0 ? 0.5 / far : 1;
  return parts.map((part) => ({ ...part, points: part.points.map((p) => ({ x: (p.x - cx) * k, y: (p.y - cy) * k })) }));
}

export const MOTIFS: ReadonlyArray<{ id: MotifId; label: string; parts: Part[] }> = (() => {
  const raw = rawMotifs();
  const labels: Record<MotifId, string> = {
    heart: 'Heart', star: 'Star', sparkle: 'Sparkle', butterfly: 'Butterfly', flower: 'Flower', moon: 'Moon', bow: 'Bow', bolt: 'Lightning', gem: 'Gem', circle: 'Circle', rosette: 'Leopard spot', paisley: 'Paisley', paisleyrich: 'Bandana paisley', ringdot: 'Ring', sunburst: 'Sunburst', leopard: 'Leopard ring', aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer', leo: 'Leo', virgo: 'Virgo', libra: 'Libra', scorpio: 'Scorpio', sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces', clover: 'Clover', crown: 'Crown', cross: 'Cross', drop: 'Drop', blob: 'Spot', scale: 'Scale',
  };
  return (Object.keys(raw) as MotifId[]).map((id) => ({ id, label: labels[id], parts: normalise(raw[id]) }));
})();

export const MOTIF_IDS: readonly MotifId[] = MOTIFS.map((m) => m.id);

/** Points `pitch` or more apart along an outline: at each corner of a sharp one, at equal steps of arc length along a smooth one. */
function sampleOutline(part: Part, scale: number, pitch: number): Point[] {
  const pts = part.points.map((p) => ({ x: p.x * scale, y: p.y * scale }));
  const n = pts.length;
  const edges = part.closed ? n : n - 1;
  const out: Point[] = [];
  if (part.sharp) {
    for (let i = 0; i < edges; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % n]!;
      const steps = Math.max(1, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / pitch));
      for (let s = 0; s < steps; s++) out.push({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps });
    }
    if (!part.closed) out.push(pts[n - 1]!);
    return out;
  }
  const cumulative = [0];
  for (let i = 0; i < edges; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    cumulative.push(cumulative[i]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cumulative[cumulative.length - 1]!;
  const count = part.closed ? Math.max(1, Math.floor(length / pitch)) : Math.floor(length / pitch) + 1;
  const step = part.closed ? length / count : count > 1 ? length / (count - 1) : 0;
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = k * step;
    while (seg < edges - 1 && cumulative[seg + 1]! < target) seg++;
    const a = pts[seg]!;
    const b = pts[(seg + 1) % n]!;
    const span = cumulative[seg + 1]! - cumulative[seg]!;
    const t = span === 0 ? 0 : (target - cumulative[seg]!) / span;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

/** The stones of one motif, `size` mm across (its circle), centred on (0, 0): the outlines, and for `filled` the inside as well. */
export function motifStones(id: MotifId, size: number, pitch: number, minCentre: number, fill: MotifFill): Point[] {
  const motif = MOTIFS.find((m) => m.id === id);
  if (!motif) throw new Error(`motifStones: unknown motif "${String(id)}".`);
  const points: Point[] = [];
  for (const part of motif.parts) {
    if (part.stroke && fill === 'filled') {
      // A thick stroke: two rows of stones, half a spacing to each side of the line.
      const scaled = part.points.map((p) => ({ x: p.x * size, y: p.y * size }));
      const degenerate = scaled.every((p) => Math.hypot(p.x - scaled[0]!.x, p.y - scaled[0]!.y) < 1e-9);
      if (degenerate) {
        points.push(scaled[0]!);
        continue;
      }
      for (const d of [pitch / 2, -pitch / 2]) points.push(...sampleOutline({ ...part, points: offsetPolyline(scaled, part.closed, d) }, 1, pitch));
      continue;
    }
    if (!part.fillOnly) points.push(...sampleOutline(part, size, pitch));
    if (fill === 'filled' && part.closed && !part.stroke && !part.single) {
      const scaled = part.points.map((p) => ({ x: p.x * size, y: p.y * size }));
      points.push(...generateFillPointsForClosedPolyline({ points: scaled, closed: true }, { spacingMm: pitch, pattern: 'offset-grid', insetMm: pitch * 0.8 }));
    }
  }
  return enforceMinDistance(points, minCentre);
}

export interface MotifPointsOptions {
  width: number;
  height: number;
  /** The distance between stones along a motif. */
  pitch: number;
  /** The least two stones can be apart. */
  minCentre: number;
  motifs: readonly MotifId[];
  layout: MotifLayout;
  /** How big a motif is: the width of the circle it fits (mm). */
  sizeMm: number;
  /** The space between two motifs (mm). */
  gapMm: number;
  fill: MotifFill;
  /** Each motif is turned by a random angle up to this far either way (degrees). */
  tiltDeg: number;
  /** Each motif is this much bigger or smaller at most (0 to 0.5 of its size). */
  sizeJitter: number;
  seed: number;
  /** More motifs than this would be refused before any are made. */
  maxMotifs: number;
}

/** A square of stones `pitch` apart, one row per entry of `insets` (mm from the edge of the square). */
function squareRows(x0: number, y0: number, side: number, pitch: number, insets: number[]): Point[] {
  const out: Point[] = [];
  for (const inset of insets) {
    const a = x0 + inset;
    const b = x0 + side - inset;
    const c = y0 + inset;
    const d = y0 + side - inset;
    const corners4: Point[] = [{ x: a, y: c }, { x: b, y: c }, { x: b, y: d }, { x: a, y: d }];
    for (let i = 0; i < 4; i++) {
      const p = corners4[i]!;
      const q = corners4[(i + 1) % 4]!;
      const steps = Math.max(1, Math.floor(Math.hypot(q.x - p.x, q.y - p.y) / pitch));
      for (let k = 0; k < steps; k++) out.push({ x: p.x + ((q.x - p.x) * k) / steps, y: p.y + ((q.y - p.y) * k) / steps });
    }
  }
  return out;
}

/**
 * A square of stones with a step in each corner: at inset `inset` the line stops `step` short of the corner, goes in one step and turns
 * back to the edge, so the corner cell is bigger than the band and the frame looks stair-stepped as on the printed bandanas.
 */
function steppedSquareRows(x0: number, y0: number, side: number, pitch: number, insets: number[], step: number): Point[] {
  const out: Point[] = [];
  const cx = x0 + side / 2;
  const cy = y0 + side / 2;
  for (const i of insets) {
    const corner = [{ x: x0 + i, y: y0 + i + step }, { x: x0 + i + step, y: y0 + i + step }, { x: x0 + i + step, y: y0 + i }];
    const poly: Point[] = [];
    for (let k = 0; k < 4; k++) {
      for (const p of corner) {
        let dx = p.x - cx;
        let dy = p.y - cy;
        for (let r = 0; r < k; r++) [dx, dy] = [-dy, dx];
        poly.push({ x: cx + dx, y: cy + dy });
      }
    }
    for (let a = 0; a < poly.length; a++) {
      const p = poly[a]!;
      const q = poly[(a + 1) % poly.length]!;
      const steps = Math.max(1, Math.floor(Math.hypot(q.x - p.x, q.y - p.y) / pitch));
      for (let t = 0; t < steps; t++) out.push({ x: p.x + ((q.x - p.x) * t) / steps, y: p.y + ((q.y - p.y) * t) / steps });
    }
  }
  return out;
}

/**
 * A whole bandana in the biggest square that fits the area: a frame of dotted rows, a band of paisleys turning round the edge with a flower in
 * each corner, and in the field a medallion with four big paisleys turning round it and small rings between them.
 */
function bandanaPoints(options: MotifPointsOptions): { points: Point[]; groups: number[] } {
  const { width, height, pitch, minCentre, fill } = options;
  const u = Math.min(width, height);
  const row = Math.max(pitch, minCentre);
  const x0 = (width - u) / 2;
  const y0 = (height - u) / 2;
  const cx = width / 2;
  const cy = height / 2;
  const band = Math.max(0.19 * u, row * 6);
  const points: Point[] = [];
  const groups: number[] = [];
  let group = 0;
  const add = (pts: Point[]) => {
    for (const p of pts) {
      points.push(p);
      groups.push(group);
    }
    group++;
  };
  add(squareRows(x0, y0, u, pitch, [0, row, 2 * row]));
  const step = Math.max(2 * row, 0.3 * band);
  add(steppedSquareRows(x0, y0, u, pitch, [band - row, band], step));
  const put = (id: MotifId, x: number, y: number, sizeMm: number, deg: number) => {
    const local = motifStones(id, sizeMm * (MOTIF_SIZE_SCALE[id] ?? 1), pitch, minCentre, fill);
    const a = (deg * Math.PI) / 180;
    add(local.map((p) => ({ x: x + p.x * Math.cos(a) - p.y * Math.sin(a), y: y + p.x * Math.sin(a) + p.y * Math.cos(a) })));
  };
  // The band: paisleys and small rings in turn along each side, every side turned a quarter further so they follow the edge round.
  const mid = (3 * row + band - row) / 2;
  const lead = band + step;
  const span = u - 2 * lead;
  const paisley = Math.min(band - 4 * row, span / 3.9);
  const count = Math.max(1, Math.floor(span / (paisley * 1.25)));
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < count; i++) {
      const t = lead + ((i + 0.5) * span) / count;
      const along = [{ x: x0 + t, y: y0 + mid }, { x: x0 + u - mid, y: y0 + t }, { x: x0 + u - t, y: y0 + u - mid }, { x: x0 + mid, y: y0 + u - t }][side]!;
      put('paisley', along.x, along.y, paisley, 90 * side - 20);
      if (i < count - 1) {
        const tn = lead + ((i + 1) * span) / count;
        const between = [{ x: x0 + tn, y: y0 + mid }, { x: x0 + u - mid, y: y0 + tn }, { x: x0 + u - tn, y: y0 + u - mid }, { x: x0 + mid, y: y0 + u - tn }][side]!;
        // Small shapes between the paisleys, in turn: a flower, a ring with a dot, a drop turned along the band.
        const kind = (i + side) % 3;
        if (kind === 0) put('flower', between.x, between.y, paisley * 0.42, 0);
        else if (kind === 1) put('ringdot', between.x, between.y, paisley * 0.55, 0);
        else put('drop', between.x, between.y, paisley * 0.4, 90 * side + 180);
      }
    }
  }
  for (const [kx, ky] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) put('sunburst', x0 + kx * (u - lead) + lead / 2, y0 + ky * (u - lead) + lead / 2, band * 1.1, 0);
  // The field: a medallion in the middle, four big paisleys turning round it, a ring between each pair.
  const field = u - 2 * band;
  put('sunburst', cx, cy, field * 0.27, 0);
  put('ringdot', cx, cy, field * 0.6, 0);
  const big = field * 0.46;
  [[1, -1], [1, 1], [-1, 1], [-1, -1]].forEach(([sx, sy], k) => put('paisley', cx + sx! * field * 0.255, cy + sy! * field * 0.255, big, 90 * k - 20));
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) put('ringdot', cx + dx * field * 0.4, cy + dy * field * 0.4, field * 0.2, 0);
  // Small flowers on the four lines between the paisleys, nearer the middle than the rings, as on the printed ones.
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) put('flower', cx + dx * field * 0.26, cy + dy * field * 0.26, field * 0.09, 0);
  const kept = enforceMinDistanceIndexed(points, minCentre);
  return { points: kept.map((i) => points[i]!), groups: kept.map((i) => groups[i]!) };
}

/**
 * The all-over paisley of a printed bandana: one tile of paisleys turned every way and rings of three sizes between them, repeated over the area
 * (the tile is `sizeMm` wide, positions measured off the printed one). Shapes at the edge are cut by it, as on the print.
 */
export const PAISLEY_TILE: ReadonlyArray<{ id: MotifId; x: number; y: number; size: number; deg: number }> = [
  { id: 'paisleyrich', x: 190, y: 230, size: 421, deg: -10 },
  { id: 'paisleyrich', x: 470, y: 170, size: 296, deg: 190 },
  { id: 'paisleyrich', x: 300, y: 650, size: 421, deg: -75 },
  { id: 'paisleyrich', x: 746, y: 702, size: 376, deg: 170 },
  { id: 'paisleyrich', x: 604, y: 418, size: 296, deg: 95 },
  ...([[330, 165, 64], [600, 247, 72], [740, 300, 80], [365, 410, 104], [45, 490, 45], [122, 453, 64], [570, 600, 76], [540, 735, 64], [155, 795, 60]] as const)
    .map(([x, y, size]) => ({ id: 'ringdot' as MotifId, x, y, size, deg: 0 })),
];
export const PAISLEY_TILE_SIZE = 794;

function paisleyFieldPoints(options: MotifPointsOptions, mode: 'cut' | 'whole' | 'seamless'): { points: Point[]; groups: number[] } {
  const { width, height, pitch, minCentre, fill } = options;
  // Whole shapes only: the tile is never bigger than the area, so there is always room for some shapes.
  const wholeOnly = mode === 'whole';
  const wantedTile = wholeOnly ? Math.min(options.sizeMm, width, height) : options.sizeMm;
  const tile = Math.max(wantedTile, pitch * 12);
  // Seamless: a whole number of tiles fits the area in each direction (the tile is stretched a little to make it
  // so), so what leaves the right edge comes in at the left one and the sheet can be repeated without a seam.
  const tilesX = mode === 'seamless' ? Math.max(1, Math.round(width / tile)) : 0;
  const tilesY = mode === 'seamless' ? Math.max(1, Math.round(height / tile)) : 0;
  const tileX = mode === 'seamless' ? width / tilesX : tile;
  const tileY = mode === 'seamless' ? height / tilesY : tile;
  const k = tile / PAISLEY_TILE_SIZE;
  const kx = tileX / PAISLEY_TILE_SIZE;
  const ky = tileY / PAISLEY_TILE_SIZE;
  const cols = Math.ceil(width / tileX) + 1;
  const rows = Math.ceil(height / tileY) + 1;
  if (cols * rows * PAISLEY_TILE.length > options.maxMotifs * 4) {
    throw new Error(`This area would need about ${cols * rows * PAISLEY_TILE.length} motifs. Make the area smaller or the pattern bigger.`);
  }
  const points: Point[] = [];
  const groups: number[] = [];
  let group = 0;
  const cache = new Map<string, Point[]>();
  for (let r = -1; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      for (const m of PAISLEY_TILE) {
        // The shapes keep their proportions (the mean of the two stretches); only the places move with the tile.
        const kShape = mode === 'seamless' ? Math.sqrt(kx * ky) : k;
        const size = m.size * kShape;
        const key = `${m.id}:${size.toFixed(4)}`;
        let local = cache.get(key);
        if (!local) {
          local = motifStones(m.id, size, pitch, minCentre, fill);
          cache.set(key, local);
        }
        const a = (m.deg * Math.PI) / 180;
        const ox = (c * PAISLEY_TILE_SIZE + m.x) * kx;
        const oy = (r * PAISLEY_TILE_SIZE + m.y) * ky;
        let any = false;
        const placed: Point[] = [];
        let cut = false;
        for (const p of local) {
          const x = ox + p.x * Math.cos(a) - p.y * Math.sin(a);
          const y = oy + p.x * Math.sin(a) + p.y * Math.cos(a);
          if (x < 0 || x > width || y < 0 || y > height) { cut = true; continue; }
          placed.push({ x, y });
          any = true;
        }
        // "Whole shapes only": a shape the edge would cut is left out altogether.
        if (wholeOnly && cut) continue;
        for (const q of placed) { points.push(q); groups.push(group); }
        if (any) group++;
      }
    }
  }
  const kept = enforceMinDistanceIndexed(points, minCentre);
  return { points: kept.map((i) => points[i]!), groups: kept.map((i) => groups[i]!) };
}

/** Copies of the chosen motifs over the area. Returns the stones and, for each, which copy it belongs to. */
export function motifPoints(options: MotifPointsOptions): { points: Point[]; groups: number[] } {
  const { width, height, pitch, minCentre, layout, fill } = options;
  if (layout === 'bandana') return bandanaPoints(options);
  if (layout === 'paisleyfield') return paisleyFieldPoints(options, 'cut');
  if (layout === 'paisleywhole') return paisleyFieldPoints(options, 'whole');
  if (layout === 'paisleyseamless') return paisleyFieldPoints(options, 'seamless');
  const motifs = options.motifs.length > 0 ? options.motifs : (['heart'] as MotifId[]);
  const jitter = Math.min(0.5, Math.max(0, options.sizeJitter));
  const tilt = Math.min(180, Math.max(0, options.tiltDeg));
  // Small enough to cut: a motif needs room for a few stones along its outline.
  const size = Math.max(options.sizeMm, pitch * 3.5);
  const radius = (size * (1 + jitter)) / 2;
  const cell = 2 * radius + Math.max(0, options.gapMm);
  const spanX = width - 2 * radius;
  const spanY = height - 2 * radius;
  if (spanX < 0 || spanY < 0) return { points: [], groups: [] };

  const random = seededRandom(options.seed);
  const centres: Point[] = [];
  if (layout === 'scatter') {
    for (const p of scatterPoints(spanX, spanY, cell, random)) centres.push({ x: radius + p.x, y: radius + p.y });
  } else {
    const cols = Math.floor(spanX / cell) + 1;
    const shifted = layout === 'offset';
    const fitsShifted = shifted && (cols - 1) * cell + cell / 2 <= spanX + 1e-9;
    const rowStep = shifted ? cell * 0.866 : cell;
    const rows = Math.floor(spanY / rowStep) + 1;
    const used = (cols - 1) * cell + (fitsShifted ? cell / 2 : 0);
    const x0 = radius + (spanX - used) / 2;
    const y0 = radius + (spanY - (rows - 1) * rowStep) / 2;
    for (let r = 0; r < rows; r++) {
      const odd = shifted && r % 2 === 1;
      const count = odd && !fitsShifted ? cols - 1 : cols;
      for (let c = 0; c < count; c++) centres.push({ x: x0 + c * cell + (odd ? cell / 2 : 0), y: y0 + r * rowStep });
    }
  }
  if (centres.length > options.maxMotifs) {
    throw new Error(`This area would need about ${centres.length} motifs. Make the area smaller or the motifs bigger.`);
  }

  const cache = new Map<string, Point[]>();
  const points: Point[] = [];
  const groups: number[] = [];
  centres.forEach((centre, index) => {
    const id = motifs[Math.floor(random() * motifs.length)]!;
    // The size is rounded to a twentieth, so the stones of one size are found once and used for every copy of it.
    const scale = Math.round((1 + (random() * 2 - 1) * jitter) * 20) / 20;
    const angle = ((random() * 2 - 1) * tilt * Math.PI) / 180;
    const key = `${id}:${scale}`;
    let local = cache.get(key);
    if (!local) {
      local = motifStones(id, size * scale * (MOTIF_SIZE_SCALE[id] ?? 1), pitch, minCentre, fill);
      cache.set(key, local);
    }
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const p of local) {
      points.push({ x: centre.x + p.x * cos - p.y * sin, y: centre.y + p.x * sin + p.y * cos });
      groups.push(index);
    }
  });
  // Two copies never touch (the cell is wider than a motif), but a turn or a corner can still bring two stones of one closer than a cut allows.
  const kept = enforceMinDistanceIndexed(points, minCentre);
  return { points: kept.map((i) => points[i]!), groups: kept.map((i) => groups[i]!) };
}
