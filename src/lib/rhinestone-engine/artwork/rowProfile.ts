import type { Point } from '../types/index';

// Unit-free comparison of entire layouts. Pitch must be in the same
// units as the points. Shells are removed simultaneously around all voids.
export function profileOf(points: readonly Point[], pitch: number) {
  const cells = new Map<string, number[]>(), reach = pitch * 1.32;
  const key = (a: number, b: number) => a + ',' + b;
  for (const [i, p] of points.entries()) {
    const k = key(Math.floor(p.x / reach), Math.floor(p.y / reach));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(i);
  }
  const graph = points.map((p, i) => {
    const x = Math.floor(p.x / reach), y = Math.floor(p.y / reach);
    const links: { j: number; angle: number; length: number }[] = [];
    for (let a = x - 1; a <= x + 1; a++)for (let b = y - 1; b <= y + 1; b++)for (const j of cells.get(key(a, b)) ?? []) {
      if (j === i) continue;
      const q = points[j]!, d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= reach && d > 0) links.push({ j, angle: Math.atan2(q.y - p.y, q.x - p.x), length: d / pitch });
    }
    return links.sort((a, b) => a.angle - b.angle);
  });
  const inner = (omit?: boolean[]) => graph.map((list, i) => {
    if (omit?.[i]) return false;
    const local = omit ? list.filter(l => !omit[l.j]) : list;
    return local.length >= 3 && local.every((l, j) => (local[j + 1]?.angle ?? local[0]!.angle + 2 * Math.PI) - l.angle < Math.PI * .86);
  });
  const middle = inner(), core = inner(middle.map(v => !v));
  // Follow the same direction for five links. Turning gradually is fine.
  // Measure the transverse spacing of the next row along supported runs.
  const supported = new Set<number>(), steps: number[] = [];
  for (const [i, list] of graph.entries()) {
    for (const first of list) {
      let link = first;
      const run = [i, first.j];
      while (run.length < 6) {
        let best = .93, next: typeof first | undefined;
        for (const l of graph[link.j]!) {
          const score = Math.cos(l.angle - link.angle);
          if (score > best && !run.includes(l.j) && Math.abs(l.length - link.length) < .19) { best = score; next = l }
        }
        if (!next) break;
        run.push(next.j); link = next;
      }
      if (run.length < 6) continue;
      run.forEach(j => supported.add(j));
      let width = Infinity;
      for (const l of list) {
        const sine = Math.abs(Math.sin(first.angle - l.angle));
        if (sine > .82) width = Math.min(width, l.length * sine);
      }
      if (Number.isFinite(width)) steps.push(width);
    }
  }
  steps.sort((a, b) => a - b);
  const n = Math.max(1, points.length);
  return {
    rim: 1 - middle.filter(Boolean).length / n, core: core.filter(Boolean).length / n, run: supported.size / n,
    sparse: graph.filter(l => l.length <= 2).length / n, spacing: steps[steps.length >> 1] ?? 1
  };
}
