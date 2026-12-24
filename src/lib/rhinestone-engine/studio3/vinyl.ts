import ClipperLib from 'clipper-lib';
import { outlineBounds, type Outline } from '../combine/outlineBoolean';

type Piece = { owner: string; color: string; rings: Outline };
type Edge = { start: number; end: number; owner: string };

// Use the same four decimal places in mm as the Studio 3 cut path.
const units = 10_000;

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

// An area intersection misses a shared cut line between two adjacent pieces.
// Index each line by its primitive direction and offset. Reversing a path or
// splitting a straight edge into smaller segments keeps that key unchanged.
function indexEdges(paths: ClipperLib.Paths, owner: string, lines: Map<string, Edge[]>) {
  for (const path of paths) {
    let a = path[path.length - 1];
    for (const b of path) {
      const dx = b.X - a.X,
        dy = b.Y - a.Y;
      const divisor = gcd(Math.abs(dx), Math.abs(dy));
      if (divisor) {
        const sign = dx < 0 || (!dx && dy < 0) ? -1 : 1;
        const x = (sign * dx) / divisor,
          y = (sign * dy) / divisor;
        const key = x + ',' + y + ',' + (x * a.Y - y * a.X);
        const p = dx ? a.X : a.Y,
          q = dx ? b.X : b.Y;
        const start = Math.min(p, q),
          end = Math.max(p, q);
        const prior = lines.get(key) ?? [];
        prior.push({ start, end, owner });
        lines.set(key, prior);
      }
      a = b;
    }
  }
}

// Every entry is one transformed piece, including the second half of a pair.
// Each colour has its own sheet. A single touching point has zero cut length.
export function vinylConflicts(pieces: readonly Piece[]): Set<string> {
  const conflicts = new Set<string>();
  const sheets = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const key = piece.color.toLowerCase();
    const group = sheets.get(key) ?? [];
    group.push(piece);
    sheets.set(key, group);
  }
  for (const group of sheets.values()) {
    const lines = new Map<string, Edge[]>();
    const previous: {
      owner: string;
      bounds: NonNullable<ReturnType<typeof outlineBounds>>;
      paths: ClipperLib.Paths;
    }[] = [];
    for (const { owner, rings } of group) {
      const bounds = outlineBounds(rings);
      if (!bounds || Object.values(bounds).some((n) => !Number.isFinite(n))) {
        conflicts.add(owner);
        continue;
      }
      const paths = rings
        .filter((r) => r.length >= 3)
        .map((r) => r.map(({ x, y }) => ({ X: Math.round(x * units), Y: Math.round(y * units) })));
      indexEdges(paths, owner, lines);
      for (const prior of previous) {
        if (conflicts.has(prior.owner) && conflicts.has(owner)) continue;
        const b = prior.bounds;
        if (b.maxX <= bounds.minX || b.maxY <= bounds.minY || bounds.maxX <= b.minX || bounds.maxY <= b.minY)
          continue;
        const clipper = new ClipperLib.Clipper();
        const result: ClipperLib.Paths = [];
        const parity = ClipperLib.PolyFillType.pftEvenOdd;
        clipper.AddPaths(prior.paths, ClipperLib.PolyType.ptSubject, true);
        clipper.AddPaths(paths, ClipperLib.PolyType.ptClip, true);
        if (!clipper.Execute(ClipperLib.ClipType.ctIntersection, result, parity, parity) || result.length) {
          conflicts.add(prior.owner);
          conflicts.add(owner);
        }
      }
      previous.push({ owner, bounds, paths });
    }
    for (const edges of lines.values()) {
      if (edges.length < 2) continue;
      edges.sort((a, b) => a.start - b.start);
      let furthest = edges[0];
      for (let i = 1; i < edges.length; i++) {
        const edge = edges[i];
        if (edge.start < furthest.end) {
          conflicts.add(edge.owner);
          conflicts.add(furthest.owner);
        }
        if (edge.end > furthest.end) furthest = edge;
      }
    }
  }
  return conflicts;
}
