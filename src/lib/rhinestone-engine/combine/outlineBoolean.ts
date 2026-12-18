/**
 * Combining outlines (Cricut's Combine: Unite/Weld, Subtract, Intersect, Exclude) before they are filled with stones.
 *
 * An outline is a list of closed rings in millimetres. A ring inside another is a hole (even-odd rule), so a ring with a
 * ring inside it is a donut. All functions are pure and deterministic: the same rings in give the same rings out, rounded
 * to 0.001 mm and put in a fixed order (see ADR 0089).
 */

import ClipperLib from 'clipper-lib';

export interface OutlinePoint {
  x: number;
  y: number;
}
/** A closed ring; the last point is not repeated. */
export type OutlineRing = OutlinePoint[];
export type Outline = OutlineRing[];

export type CombineOperation = 'weld' | 'unite' | 'subtract' | 'intersect' | 'exclude';
export const COMBINE_OPERATIONS: readonly CombineOperation[] = ['weld', 'unite', 'subtract', 'intersect', 'exclude'];

const SCALE = 1000;
const round3 = (value: number) => Math.round(value * SCALE) / SCALE + 0;

type CPath = { X: number; Y: number }[];
const toClipper = (outline: Outline): CPath[] => outline.filter((ring) => ring.length >= 3).map((ring) => ring.map((p) => ({ X: Math.round(p.x * SCALE), Y: Math.round(p.y * SCALE) })));

function area(ring: OutlineRing): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/** The same rings in a fixed order: biggest first, then by position, each starting at its lowest-left point. */
function canonical(rings: Outline): Outline {
  const cleaned = rings
    .map((ring) => {
      let start = 0;
      ring.forEach((p, i) => {
        const best = ring[start]!;
        if (p.y < best.y || (p.y === best.y && p.x < best.x)) start = i;
      });
      return [...ring.slice(start), ...ring.slice(0, start)];
    })
    .filter((ring) => ring.length >= 3 && Math.abs(area(ring)) > 1e-6);
  return cleaned.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)) || a[0]!.y - b[0]!.y || a[0]!.x - b[0]!.x);
}

function execute(clipType: number, subject: Outline, clip: Outline): Outline {
  const clipper = new ClipperLib.Clipper();
  clipper.AddPaths(toClipper(subject), ClipperLib.PolyType.ptSubject, true);
  clipper.AddPaths(toClipper(clip), ClipperLib.PolyType.ptClip, true);
  const solution: CPath[] = [];
  clipper.Execute(clipType, solution, ClipperLib.PolyFillType.pftEvenOdd, ClipperLib.PolyFillType.pftEvenOdd);
  return canonical(solution.map((path) => path.map((p) => ({ x: round3(p.X / SCALE), y: round3(p.Y / SCALE) }))));
}

/**
 * Combines outlines. `shapes` are in layer order, bottom first; Subtract cuts every later shape out of the first.
 * - weld, unite: the outline of everything together (overlaps and touching shapes become one).
 * - subtract: the first shape minus all the others.
 * - intersect: only where all the shapes overlap.
 * - exclude: where an odd number of shapes cover (the overlaps are cut out and the rest kept).
 * Weld and Unite give the same outline; they differ only in what the editor does with the stones (see ADR 0089).
 */
export function combineOutlines(operation: CombineOperation, shapes: readonly Outline[]): Outline {
  if (shapes.length === 0) return [];
  if (shapes.length === 1) return canonical(shapes[0]!.map((ring) => ring.map((p) => ({ x: round3(p.x), y: round3(p.y) }))));
  const type = ClipperLib.ClipType;
  let result = shapes[0]!;
  for (const next of shapes.slice(1)) {
    const clipType = operation === 'subtract' ? type.ctDifference : operation === 'intersect' ? type.ctIntersection : operation === 'exclude' ? type.ctXor : type.ctUnion;
    result = execute(clipType, result, next);
  }
  return result;
}

export function outlineBounds(outline: Outline): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of outline) {
    for (const p of ring) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}

/** The area covered by the outline in mm² (holes subtracted). */
export function outlineArea(outline: Outline): number {
  return outline.reduce((sum, ring) => sum + Math.abs(area(ring)), 0) - 2 * holeArea(outline);
}

function holeArea(outline: Outline): number {
  // With the even-odd rule a ring is a hole when an odd number of the other rings contain it.
  let holes = 0;
  outline.forEach((ring, index) => {
    const probe = ring[0]!;
    const inside = outline.filter((other, i) => i !== index && contains(other, probe)).length;
    if (inside % 2 === 1) holes += Math.abs(area(ring));
  });
  return holes;
}

function contains(ring: OutlineRing, point: OutlinePoint): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function translateOutline(outline: Outline, dx: number, dy: number): Outline {
  return outline.map((ring) => ring.map((p) => ({ x: round3(p.x + dx), y: round3(p.y + dy) })));
}

/** Scaled and turned (degrees, clockwise on screen) about `centre`. */
export function transformOutline(outline: Outline, centre: OutlinePoint, change: { scale?: number; scaleX?: number; scaleY?: number; degrees?: number; flip?: 'horizontal' | 'vertical' }): Outline {
  const scaleX = (change.scale ?? 1) * (change.scaleX ?? 1);
  const scaleY = (change.scale ?? 1) * (change.scaleY ?? 1);
  const angle = ((change.degrees ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return outline.map((ring) =>
    ring.map((p) => {
      let dx = (p.x - centre.x) * scaleX;
      let dy = (p.y - centre.y) * scaleY;
      if (change.flip === 'horizontal') dx = -dx;
      if (change.flip === 'vertical') dy = -dy;
      return { x: round3(centre.x + dx * cos - dy * sin), y: round3(centre.y + dx * sin + dy * cos) };
    }),
  );
}

export type BasicShape = 'rectangle' | 'circle' | 'triangle' | 'hexagon' | 'star' | 'heart';
export const BASIC_SHAPES: readonly BasicShape[] = ['rectangle', 'circle', 'triangle', 'hexagon', 'star', 'heart'];

/** A basic shape that fits a box of `widthMm` × `heightMm` with its top-left corner at (x, y). One ring, deterministic. */
export function basicShapeOutline(shape: BasicShape, widthMm: number, heightMm: number, x = 0, y = 0): Outline {
  const unit: OutlinePoint[] = [];
  const fromAngles = (count: number, radiusAt: (i: number) => number, offset: number) => {
    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * 2 * Math.PI;
      const r = radiusAt(i);
      unit.push({ x: 0.5 + 0.5 * r * Math.cos(a), y: 0.5 + 0.5 * r * Math.sin(a) });
    }
  };
  switch (shape) {
    case 'rectangle': unit.push({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }); break;
    case 'circle': fromAngles(72, () => 1, 0); break;
    case 'triangle': unit.push({ x: 0.5, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }); break;
    case 'hexagon': fromAngles(6, () => 1, 0); break;
    case 'star': fromAngles(10, (i) => (i % 2 === 0 ? 1 : 0.42), -Math.PI / 2); break;
    case 'heart': {
      // The classic heart curve, sampled and then stretched to fill the unit box exactly.
      const raw: OutlinePoint[] = [];
      for (let i = 0; i < 72; i++) {
        const t = (i / 72) * 2 * Math.PI;
        raw.push({ x: 16 * Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) });
      }
      const b = outlineBounds([raw])!;
      for (const p of raw) unit.push({ x: (p.x - b.minX) / (b.maxX - b.minX), y: (p.y - b.minY) / (b.maxY - b.minY) });
      break;
    }
  }
  return canonical([unit.map((p) => ({ x: round3(x + p.x * widthMm), y: round3(y + p.y * heightMm) }))]);
}

/** The outline of imported artwork: each shape's closed polylines (holes by even-odd), all shapes united. Open lines are left out. */
export function outlineOfShapes(shapes: readonly { polylines: readonly { points: readonly OutlinePoint[]; closed?: boolean }[] }[]): Outline {
  const outlines = shapes
    .map((shape) => shape.polylines.filter((polyline) => polyline.closed !== false && polyline.points.length >= 3).map((polyline) => polyline.points.map((p) => ({ x: p.x, y: p.y }))))
    .filter((rings) => rings.length > 0);
  return combineOutlines('unite', outlines);
}

/**
 * A shape that covers a piece made of stones (an imported template, a grid, text in dots): a disc round every stone, reaching
 * halfway to its neighbours and a little over, all united. Neighbours are as far apart as the stones normally sit (the median
 * distance to the nearest other stone), so a block of stones becomes one block and a row one band. Stones with no neighbour
 * get a disc of their own size. Pure and deterministic.
 */
export function outlineOfStones(stones: readonly { center: OutlinePoint; holeDiameterMm: number }[]): Outline {
  if (stones.length === 0) return [];
  const sorted = [...stones].sort((a, b) => a.center.x - b.center.x || a.center.y - b.center.y);
  const nearest = sorted.map((stone, i) => {
    let best = Infinity;
    for (let j = i - 1; j >= 0; j--) {
      const dx = stone.center.x - sorted[j]!.center.x;
      if (dx >= best) break;
      best = Math.min(best, Math.hypot(dx, stone.center.y - sorted[j]!.center.y));
    }
    for (let j = i + 1; j < sorted.length; j++) {
      const dx = sorted[j]!.center.x - stone.center.x;
      if (dx >= best) break;
      best = Math.min(best, Math.hypot(dx, stone.center.y - sorted[j]!.center.y));
    }
    return best;
  });
  const finite = nearest.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  const pitch = finite.length > 0 ? finite[Math.floor(finite.length / 2)]! : Math.max(...stones.map((stone) => stone.holeDiameterMm));
  const radius = pitch * 0.55;
  const SIDES = 12;
  const discs: Outline[] = sorted.map((stone) => [
    Array.from({ length: SIDES }, (_, k) => {
      const angle = (k / SIDES) * 2 * Math.PI;
      return { x: round3(stone.center.x + radius * Math.cos(angle)), y: round3(stone.center.y + radius * Math.sin(angle)) };
    }),
  ]);
  const united = combineOutlines('unite', discs);
  // Gaps between four discs are not holes in the piece: small enclosed gaps (a few stone spaces) are closed.
  const small = 3 * pitch * pitch;
  const inside = (point: OutlinePoint, ring: OutlineRing) => {
    let result = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i]!;
      const b = ring[j]!;
      if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) result = !result;
    }
    return result;
  };
  return united.filter((ring, index) => {
    const depth = united.reduce((count, other, otherIndex) => (otherIndex !== index && Math.abs(area(other)) > Math.abs(area(ring)) && inside(ring[0]!, other) ? count + 1 : count), 0);
    return !(depth % 2 === 1 && Math.abs(area(ring)) < small);
  });
}

/** The outline moved so that its top-left corner is at (0, 0). */
export function outlineAtOrigin(outline: Outline): Outline {
  const box = outlineBounds(outline);
  return box ? translateOutline(outline, -box.minX, -box.minY) : outline;
}
