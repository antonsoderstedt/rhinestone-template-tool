import type { Polyline, PolylinePoint as Point } from '../path/polyline';
import { dist, sampler, unit } from './partMap';

const order = (a: Point, b: Point) => a.x - b.x || a.y - b.y;
const key = (p: Point) => p.x.toFixed(8) + ',' + p.y.toFixed(8);

// Work only within one paint/width/opacity group. At a junction or overlap
// there is no unique continuation. Do not invent a link across even a small gap.
export function strokeRuns(lines: Polyline[]) {
  const links = new Map<string, number[]>();
  const ends = lines.map((line, i) => {
    if (line.closed || line.points.length < 2) return;
    const a = line.points[0]!, b = line.points.at(-1)!;
    for (const p of [a,b]) {
      const bucket = links.get(key(p)) ?? [];
      bucket.push(i);
      links.set(key(p),bucket);
    }
    return [a,b] as const;
  });
  const marked = new Set<number>();
  const result: Polyline[] = [];
  function extend(points: Point[]) {
    for (;;) {
      const last = points.at(-1)!;
      const bucket = links.get(key(last))!;
      if (bucket.length !== 2) break;
      const next = bucket.find(i => !marked.has(i));
      if (next === undefined) break;
      const segment = lines[next]!.points;
      const chain = key(ends[next]![0]) === key(last) ? segment : [...segment].reverse();
      const u = unit(points.at(-2)!,last), v = unit(last, chain[1]!);
      if (u.x*v.x + u.y*v.y < 1 - 1e-10) break;
      marked.add(next);
      points.pop();
      for (let j = 1; j < chain.length; j++) points.push(chain[j]!);
    }
  }
  for (const [i,line] of lines.entries()) {
    if (marked.has(i)) continue;
    if (!ends[i]) { result.push(line); continue; }
    marked.add(i);
    const points = [...line.points];
    extend(points);
    extend(points.reverse());
    if (order(points[0]!, points.at(-1)!) > 0) points.reverse();
    result.push({points});
  }
  return result.map(line=>({line, length:sampler(line.points).length}))
    .sort((a,b)=>b.length-a.length || order(a.line.points[0]!,b.line.points[0]!) ||
      order(a.line.points.at(-1)!,b.line.points.at(-1)!))
    .map(({line})=>line);
}

// One shared centre is preferable when both strokes have enough unobstructed
// room on either side. For acute angles and crowded knots keep the through
// line. Bound the intersection search per style before checking collisions.
export function crossRuns(lines: Polyline[], pitch: number) {
  const cuts = lines.map(() => [] as Point[]);
  if (lines.length <= 128) for (const [i,l] of lines.entries()) {
    if (l.closed || l.points.length !== 2) continue;
    const a = l.points[0]!, b = l.points[1]!, u = unit(a,b);
    for (let j=i+1; j<lines.length; j++) {
      const r = lines[j]!;
      if (r.closed || r.points.length !== 2) continue;
      const c = r.points[0]!, d = r.points[1]!, v = unit(c,d);
      const determinant = u.x*v.y - u.y*v.x;
      if (Math.abs(determinant) < .88) continue;
      const x = c.x-a.x, y = c.y-a.y;
      const s = (x*v.y-y*v.x)/determinant, t = (x*u.y-y*u.x)/determinant;
      if (Math.min(s,t,dist(a,b)-s,dist(c,d)-t) < pitch * 2) continue;
      const point = {x:a.x+u.x*s,y:a.y+u.y*s};
      if ([...cuts[i]!,...cuts[j]!].some(p=>dist(p,point)<2*pitch)) continue;
      cuts[i]!.push(point);
      cuts[j]!.push(point);
    }
  }
  return lines.map((line,i)=>{
    const anchors=cuts[i]!;
    if (!anchors.length) return [line];
    const start=line.points[0]!;
    const chain=[start,...anchors.sort((a,b)=>dist(a,start)-dist(b,start)),line.points[1]!];
    return chain.slice(1).map((point,j)=>({points:[chain[j]!,point]}));
  });
}
