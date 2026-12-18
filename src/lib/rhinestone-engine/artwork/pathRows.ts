import type { PolylinePoint as Point } from '../path/polyline';
import type { PlacedStone } from './rowsLayout';
import { sampleField } from './regionField';
import { crossSections, dist, move, sampler, unit, type Job, type Part } from './partMap';

export const snap = (p: Point) => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 });
export type Lane = { path: Point[]; placed: Point[]; breaks: number[]; rejected: Point[]; closed: boolean };

// Both terminal stones are anchors. Check actual chord lengths rather than
// assuming the same step fits a tight bend as a straight segment.
function space(path: Point[], pitch: number, minimum: number, closed: boolean, phase: number) {
  const { at, length } = sampler(path);
  if (length < minimum) return [snap(at(length / 2))];
  const ideal = length / pitch;
  const counts = [-1, 0, 1].map(i => Math.round(ideal) + i).filter(n => n >= (closed ? 3 : 1))
    .sort((a, b) => Math.abs(length / a - pitch) - Math.abs(length / b - pitch));
  for (const n of counts) {
    const pts = Array.from({ length: closed ? n : n + 1 }, (_, i) => snap(at(length * (i + phase * Math.min(1, i / 6, (n - i) / 6)) / n)));
    if (pts.every((p, i) => !i || dist(p, pts[i - 1]!) >= minimum) && (!closed || dist(pts[0]!, pts.at(-1)!) >= minimum)) return pts;
  }
  return [];
}

export function pathRows(part: Part, job: Job, sideSign = 1, smoothing = 2, rhythm = 1, phase = 0) {
  const { pitch, minimum, hole } = job;
  const stones: PlacedStone[] = [], lanes: Lane[] = [];
  const { field } = part;
  function add(path: Point[], closed = false) {
    const lane: Lane = { path, closed, placed: [], breaks: [], rejected: [] };
    const pts = space(path, pitch * rhythm, minimum, closed, phase);
    for (const [i, p] of pts.entries()) {
      const other = stones.find(s => dist(s, p) < minimum);
      if (other && dist(other, p) < 0.002 && (i === 0 || i === pts.length - 1)) {
        lane.placed.push(p); continue;
      }
      if (other || sampleField(field, p.x, p.y) <= 0) { lane.breaks.push(i); lane.rejected.push(p); continue; }
      lane.placed.push(p);
      stones.push({ ...p, kind: 'edge', row: lanes.length });
    }
    lanes.push(lane);
  }
  if (part.role === 'stroke') {
    const source = part.sources[0]!;
    if (source.strokeWidthMm >= hole + minimum) return { lanes, stones };
    // A shared vertex is a junction. Passing across another segment does
    // not create a junction. Interrupted runs are recorded explicitly.
    const ends = source.polylines.filter(l => !l.closed).flatMap(l => [l.points[0]!, l.points.at(-1)!]);
    for (const line of source.polylines) {
      const ps = line.points;
      const split: number[] = [];
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]!, a = unit(ps[(i + ps.length - 1) % ps.length]!, p), b = unit(p, ps[(i + 1) % ps.length]!);
        if ((!line.closed && (i === 0 || i === ps.length - 1)) || a.x * b.x + a.y * b.y < .83 || ends.some(e => dist(p, e) < .002)) split.push(i);
      }
      if (!split.length) { add([...ps, ps[0]!], true); continue; }
      for (let j = 1; j < split.length; j++)add(ps.slice(split[j - 1], split[j]! + 1));
      if (line.closed) add([...ps.slice(split.at(-1)), ...ps.slice(0, split[0]! + 1)]);
    }
  } else if (part.role === 'band' && part.paths.length === 1) {
    const raw = part.paths[0]!;
    // Smooth the staircase without pulling the tips back into the band.
    const smooth = raw.map((p, i) => {
      const w = Math.min(i, raw.length - i - 1, 3);
      const window = raw.slice(i - w, i + w + 1);
      return window.reduce((v, q) => ({ x: v.x + q.x / window.length, y: v.y + q.y / window.length }), { x: 0, y: 0 });
    });
    const cuts = crossSections(smooth, field, pitch, hole);
    const main = cuts.map((c, i) => {
      const neighbours = cuts.slice(Math.max(0, i - smoothing), i + smoothing + 1);
      const offset = neighbours.reduce((n, q) => n + (q.rows === 2 ? pitch / 2 : 0), 0) / neighbours.length;
      const shift = (c.right - c.left) * .5;
      return move(c, c.normal, sideSign * Math.min(c.width * .235, offset) + Math.max(-.55, Math.min(.55, shift)));
    });
    add(main);
    for (const side of [-1, 1]) {
      let run: Point[] = [];
      for (let i = 0; i <= cuts.length; i++) {
        const c = cuts[i];
        if (c && c.rows >= (side < 0 ? 2 : 3)) {
          const p = move(main[i]!, c.normal, side * sideSign * pitch);
          if (sampleField(field, p.x, p.y) >= hole / 2 - field.cell * 2) { run.push(p); continue; }
        }
        if (run.length > 1 && sampler(run).length >= minimum) {
          // A short neighbour may terminate just before a bend. Fit its
          // ends against the already locked lane, without cutting the main.
          const curve = sampler(run);
          const trim = (end: boolean) => {
            for (let d = 0; d < minimum; d += .15) {
              const q = curve.at(end ? curve.length - d : d);
              if (stones.every(s => dist(s, q) > minimum + .002)) return d;
            }
            return minimum;
          };
          const start = trim(false), stop = curve.length - trim(true);
          if (stop - start >= minimum + .002) {
            const n = Math.ceil((stop - start) / field.cell);
            add(Array.from({ length: n + 1 }, (_, k) => curve.at(start + (stop - start) * k / n)));
          }
        }
        run = [];
      }
    }
  }
  return { lanes, stones };
}
