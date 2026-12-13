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
  | 'paisley' | 'ringdot' | 'sunburst' | 'leopard'
  | 'aries' | 'taurus' | 'gemini' | 'cancer' | 'leo' | 'virgo' | 'libra' | 'scorpio' | 'sagittarius' | 'capricorn' | 'aquarius' | 'pisces';
export type MotifLayout = 'grid' | 'offset' | 'scatter';
export type MotifFill = 'outline' | 'filled';

interface Part {
  points: Point[];
  closed: boolean;
  /** Corners that must keep a stone (a star's tips): the outline is walked edge by edge instead of by arc length. */
  sharp: boolean;
  /** Only used to fill the inside of a `filled` motif; its edge gets no stones of its own. */
  fillOnly?: boolean;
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

function zodiacParts(): Partial<Record<MotifId, Part[]>> {
  const L = (...pts: Array<[number, number]>) => line(pts.map(([x, y]) => ({ x, y })));
  const O = (pts: Point[]) => open(pts);
  const mirrorX = (pts: Point[]) => pts.map((p) => ({ x: -p.x, y: p.y }));
  return {
    aries: [O(arc(-0.27, -0.15, 0.27, 0, -230)), O(mirrorX(arc(-0.27, -0.15, 0.27, 0, -230))), L([0, -0.15], [0, 0.5])],
    taurus: [O(arc(0, -0.2, 0.4, 180, 360)), smooth(arc(0, 0.2, 0.3, 0, 360).slice(0, -1))],
    gemini: [L([-0.36, -0.38], [0.36, -0.38]), L([-0.36, 0.38], [0.36, 0.38]), L([-0.14, -0.38], [-0.14, 0.38]), L([0.14, -0.38], [0.14, 0.38])],
    cancer: [O(arc(0, 0, 0.44, 200, 345)), smooth(arc(-0.27, -0.12, 0.11, 0, 360).slice(0, -1)), O(arc(0, 0, 0.44, 20, 165)), smooth(arc(0.27, 0.12, 0.11, 0, 360).slice(0, -1))],
    leo: [smooth(arc(-0.28, 0.2, 0.13, 0, 360).slice(0, -1)), O(spline([[-0.2, 0.1], [-0.1, -0.2], [0.02, -0.4], [0.2, -0.46], [0.34, -0.32], [0.36, -0.1], [0.27, 0.15], [0.2, 0.34], [0.26, 0.48], [0.4, 0.5]], false))],
    virgo: [
      O(spline([[-0.48, -0.3], [-0.4, -0.4], [-0.3, -0.3], [-0.3, 0.38]], false)),
      O(spline([[-0.3, -0.3], [-0.2, -0.4], [-0.1, -0.3], [-0.1, 0.38]], false)),
      O(spline([[-0.1, -0.3], [0, -0.4], [0.1, -0.3], [0.1, 0.1], [0.18, 0.3], [0.32, 0.3], [0.42, 0.14], [0.34, -0.02], [0.2, 0.06], [0.14, 0.22]], false)),
    ],
    libra: [L([-0.5, 0.38], [0.5, 0.38]), O([{ x: -0.5, y: 0.17 }, ...arc(0, 0.08, 0.26, 150, 390), { x: 0.5, y: 0.17 }])],
    scorpio: [
      O(spline([[-0.48, -0.3], [-0.4, -0.4], [-0.3, -0.3], [-0.3, 0.38]], false)),
      O(spline([[-0.3, -0.3], [-0.2, -0.4], [-0.1, -0.3], [-0.1, 0.38]], false)),
      O(spline([[-0.1, -0.3], [0, -0.4], [0.1, -0.3], [0.1, 0.3], [0.2, 0.42], [0.36, 0.34]], false)),
      L([0.36, 0.34], [0.26, 0.22]), L([0.36, 0.34], [0.24, 0.44]), L([0.1, 0.3], [0.1, 0.3]),
    ],
    sagittarius: [L([-0.45, 0.45], [0.45, -0.45]), L([0.45, -0.45], [0.45, -0.1]), L([0.45, -0.45], [0.1, -0.45]), L([-0.35, -0.15], [0.15, 0.35])],
    capricorn: [
      O(spline([[-0.48, -0.3], [-0.4, -0.42], [-0.3, -0.32], [-0.28, 0.05], [-0.2, 0.3], [-0.1, 0.1], [-0.02, -0.25], [0.04, -0.05], [0.05, 0.2]], false)),
      O(arc(0.27, 0.2, 0.22, 180, 540)),
    ],
    aquarius: [
      L([-0.5, -0.12], [-0.25, -0.34], [0, -0.12], [0.25, -0.34], [0.5, -0.12]),
      L([-0.5, 0.34], [-0.25, 0.12], [0, 0.34], [0.25, 0.12], [0.5, 0.34]),
    ],
    pisces: [O(arc(0.3, 0, 0.55, 145, 215)), O(mirrorX(arc(0.3, 0, 0.55, 145, 215))), L([-0.36, 0], [0.36, 0])],
  };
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
    ringdot: [smooth(ellipse(0, 0, 1, 1, 0, 120)), line([{ x: 0, y: 0 }, { x: 0, y: 0 }])],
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
    heart: 'Heart', star: 'Star', sparkle: 'Sparkle', butterfly: 'Butterfly', flower: 'Flower', moon: 'Moon', bow: 'Bow', bolt: 'Lightning', gem: 'Gem', circle: 'Circle', rosette: 'Leopard spot', paisley: 'Paisley', ringdot: 'Ring', sunburst: 'Sunburst', leopard: 'Leopard ring', aries: 'Aries', taurus: 'Taurus', gemini: 'Gemini', cancer: 'Cancer', leo: 'Leo', virgo: 'Virgo', libra: 'Libra', scorpio: 'Scorpio', sagittarius: 'Sagittarius', capricorn: 'Capricorn', aquarius: 'Aquarius', pisces: 'Pisces', clover: 'Clover', crown: 'Crown', cross: 'Cross', drop: 'Drop', blob: 'Spot', scale: 'Scale',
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
    if (!part.fillOnly) points.push(...sampleOutline(part, size, pitch));
    if (fill === 'filled' && part.closed) {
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

/** Copies of the chosen motifs over the area. Returns the stones and, for each, which copy it belongs to. */
export function motifPoints(options: MotifPointsOptions): { points: Point[]; groups: number[] } {
  const { width, height, pitch, minCentre, layout, fill } = options;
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
