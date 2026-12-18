import type { PolylinePoint as Point } from '../path/polyline';
import type { PlacedShape } from './layers';
import { buildRegionField, sampleField, type RegionField } from './regionField';

export type Job = { field: RegionField; shapes: readonly PlacedShape[]; pitch: number; minimum: number; hole: number };
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const unit = (a: Point, b: Point) => { const n = dist(a, b) || 1; return { x: (b.x - a.x) / n, y: (b.y - a.y) / n }; };
export const move = (p: Point, d: Point, s: number) => ({ x: p.x + d.x * s, y: p.y + d.y * s });
export function sampler(ps: readonly Point[]) {
  const acc = [0];
  for (let i = 1; i < ps.length; i++)acc.push(acc[i - 1]! + dist(ps[i - 1]!, ps[i]!));
  const length = acc.at(-1)!;
  return {
    length, at: (s: number) => {
      if (s <= 0) return ps[0]!;
      if (s >= length) return ps.at(-1)!;
      let a = 0, b = ps.length - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (acc[m]! < s) a = m; else b = m; }
      return move(ps[a]!, unit(ps[a]!, ps[b]!), s - acc[a]!);
    }
  };
}

// Capacity is a hard limit. Avoid short-lived secondary rows.
export function chooseRows(capacity: number[]) {
  const paths: number[][] = [];
  let cost = [0, 0, 0];
  capacity.forEach((limit, i) => {
    const parent: number[] = [];
    const next = [1, 2, 3].map(n => {
      const choices = cost.map((c, p) => c + (i ? Math.abs(n - 1 - p) * 2.1 : 0));
      const value = Math.min(...choices);
      parent.push(1 + choices.indexOf(value));
      return n <= limit ? value + limit - n : Infinity;
    });
    paths.push(parent); cost = next;
  });
  let n = cost.indexOf(Math.min(...cost)) + 1;
  const counts: number[] = [];
  for (let i = paths.length - 1; i >= 0; i--) { counts[i] = n; n = paths[i]![n - 1]!; }
  return counts;
}

function components(mask: Uint8Array, cols: number, inside: boolean) {
  const seen = new Uint8Array(mask.length), groups: number[][] = [];
  const offsets = inside ? [-1, 1, -cols, cols, -cols - 1, -cols + 1, cols - 1, cols + 1] : [-1, 1, -cols, cols];
  for (let i = 0; i < mask.length; i++) {
    if (seen[i] || Boolean(mask[i]) !== inside) continue;
    const queue = [i]; seen[i] = 1;
    for (const k of queue) for (const d of offsets) {
      const j = k + d;
      if (j < 0 || j >= mask.length || seen[j] || Boolean(mask[j]) !== inside || Math.abs(j % cols - k % cols) > 1) continue;
      queue.push(j); seen[j] = 1;
    }
    groups.push(queue);
  }
  return groups;
}
const xy = (f: RegionField, k: number) => ({ x: f.originX + (k % f.cols + .5) * f.cell, y: f.originY + (Math.floor(k / f.cols) + .5) * f.cell });

// Two-pass parallel thinning. Do not silently prune terminal branches.
function skeleton(f: RegionField) {
  const a = f.mask.slice(), w = f.cols;
  const dirs = [-w, 1 - w, 1, w + 1, w, w - 1, -1, -w - 1];
  const rim = new Set<number>();
  for (let i = 0; i < a.length; i++)if (a[i] && (!a[i - w] || !a[i + w] || !a[i - 1] || !a[i + 1])) rim.add(i);
  for (let pass = 0; pass < Math.min(w, f.rows); pass++) {
    let removed = 0;
    for (let phase = 0; phase < 2; phase++) {
      const cut: number[] = [];
      for (const i of rim) {
        let sum = 0, runs = 0, prev = a[i - w - 1]!;
        for (const d of dirs) { const v = a[i + d]!; sum += v; if (!prev && v) runs++; prev = v; }
        if (sum < 2 || sum > 6 || runs !== 1) continue;
        const n = a[i - w], s = a[i + w], e = a[i + 1], l = a[i - 1];
        if (phase ? (n && l && (e || s)) : (e && s && (n || l))) continue;
        cut.push(i);
      }
      removed += cut.length;
      for (const i of cut) { a[i] = 0; rim.delete(i); for (const d of dirs) if (a[i + d]) rim.add(i + d); }
    }
    if (!removed) break;
  }
  const graph = new Map<number, number[]>();
  for (let i = 0; i < a.length; i++)if (a[i]) {
    const links = dirs.filter((d, j) => a[i + d] && (!(j % 2) || (!a[i + dirs[j - 1]!] && !a[i + dirs[(j + 1) % 8]!]))).map(d => i + d);
    graph.set(i, links);
  }
  const ends: Point[] = [], junctions: Point[] = [], lines: Point[][] = [];
  const visited = new Set<number>();
  const code = (i: number, j: number) => Math.min(i, j) * a.length + Math.max(i, j);
  function trace(i: number, links: number[]) {
    for (const j of links) {
      if (visited.has(code(i, j))) continue;
      const path = [xy(f, i)];
      let last = i, k = j;
      do {
        visited.add(code(last, k)); path.push(xy(f, k));
        const l = graph.get(k)!;
        if (l.length !== 2) break;
        const next = l[0] === last ? l[1]! : l[0]!;
        last = k; k = next;
      } while (!visited.has(code(last, k)));
      lines.push(path);
    }
  }
  for (const [i, l] of graph) {
    if (l.length === 1) ends.push(xy(f, i));
    if (l.length > 2) junctions.push(xy(f, i));
    if (l.length !== 2) trace(i, l);
  }
  for (const [i, l] of graph) trace(i, l);
  return { ends, junctions, lines };
}

export function crossSections(points: Point[], field: RegionField, pitch: number, hole: number) {
  const { length, at } = sampler(points);
  const n = Math.max(1, Math.ceil(length / (pitch * .45)));
  const cuts = Array.from({ length: n + 1 }, (_, i) => {
    const s = i * length / n, p = at(s), a = at(s - pitch), b = at(s + pitch);
    const dir = unit(a, b), normal = { x: -dir.y, y: dir.x }, u = unit(a, p), v = unit(p, b);
    function reach(sign: number) {
      let t = field.cell / 2;
      while (t < 5 * pitch) {
        const q = move(p, normal, t * sign);
        if (sampleField(field, q.x, q.y) < 0) break;
        t += field.cell;
      }
      return t - field.cell / 2;
    }
    const left = reach(-1), right = reach(1);
    return { x: p.x, y: p.y, s, normal, left, right, turn: Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y), width: left + right };
  });
  const counts = chooseRows(cuts.map(c => Math.min(3, 1 + Math.floor(Math.max(0, c.width - hole) / pitch))));
  return cuts.map((c, i) => ({ ...c, rows: counts[i]!, neck: i > 0 && i < n && c.width < cuts[i - 1]!.width && c.width <= cuts[i + 1]!.width }));
}

export function analyseParts({ field: f, shapes, pitch, hole }: Job) {
  const { cell } = f;
  let budget = 0;
  const groups = components(f.mask, f.cols, true);
  if (groups.length > 128) return [];
  return groups.map((group, index) => {
    let x0 = f.cols, y0 = f.rows, x1 = 0, y1 = 0;
    for (const k of group) {
      const x = k % f.cols, y = Math.floor(k / f.cols);
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    x0 -= 3; y0 -= 3;
    const cols = x1 - x0 + 4, rows = y1 - y0 + 4;
    budget += cols * rows;
    if (budget > 6000000) throw new RangeError('Component analysis budget exceeded');
    const data = new Uint8Array(cols * rows);
    const pixels = group.map(k => (Math.floor(k / f.cols) - y0) * cols + k % f.cols - x0);
    for (const k of pixels) data[k] = 1;
    const field = buildRegionField({ cols, rows, originX: f.originX + x0 * cell, originY: f.originY + y0 * cell, cell, data });
    const core = (list: number[], sign: number) => {
      let k = list[0]!;
      for (const j of list) if (field.sdf[j]! * sign > field.sdf[k]! * sign) k = j;
      return { ...xy(field, k), radius: Math.max(0, field.sdf[k]! * sign - cell), area: list.length * cell * cell };
    };
    const holes = components(data, cols, false).filter(v => v[0] !== 0).map(v => core(v, -1));
    const peak = core(pixels, 1);
    const sources = shapes.filter(sh => sh.polylines.some(line => line.points.some(p => sampleField(field, p.x, p.y) >= -cell * 2)));
    const graph = skeleton(field);
    const paths = graph.lines.map(line => crossSections(line, field, pitch, hole));
    const role = peak.area < 1.6 * pitch * pitch ? 'accent' : sources.length === 1 && sources[0]!.stroke && !sources[0]!.fill ? 'stroke' :
      !holes.length && graph.ends.length === 2 && peak.radius < 1.8 * pitch ? 'band' : 'fill';
    const reason = role === 'stroke' ? 'source path' : role === 'accent' ? 'isolated small area' : role === 'band' ? 'two ends and limited width' : 'visible mask';
    return {
      id: 'part-' + index, field, holes, peak, sources, role, reason, confidence: role === 'fill' ? 'general' : 'measured',
      ends: graph.ends, junctions: graph.junctions, paths
    };
  });
}
export type Part = ReturnType<typeof analyseParts>[number];
