import { profileOf } from '@/src/lib/rhinestone-engine/artwork/rowProfile';
import { readFileSync } from 'node:fs';

// Private local bundle analysis. Never emit paths, points or individual records.
type Row = [string, string, string[], number, number, number, number, number, number, number, unknown, unknown, string];
const [rows]: [Row[]] = JSON.parse(readFileSync(process.argv[2]!, 'utf8'));
const heldOut = new Set([690, 718, 1559, 1277, 1649, 1081, 1337, 680]);
const unique = new Map<string, Row>();
for (const row of rows) {
  const [, format, , n, , pitch, , close, chain, thin] = row;
  if (!['SVG', 'OTF', 'TTF'].includes(format) || n < 40 || !(pitch > 0) || heldOut.has(n)) continue;
  unique.set([n, close, chain, thin].join('/'), row);
}
const data = [...unique.values()];
const median = (values: number[]) => {
  values.sort((a, b) => a - b);
  return (values[(values.length - 1) >> 1]! + values[values.length >> 1]!) / 2;
};
// Bundle coordinates were uniformly normalized during local import.
// Recover the median nearest-neighbour step from the packed centres.
const shapes = data.map(row => {
  const buf = Buffer.from(row[12], 'base64');
  const points = Array.from({ length: row[3] }, (_, i) => ({ x: buf.readUInt16LE(i * 8), y: buf.readUInt16LE(i * 8 + 2) })).sort((a, b) => a.x - b.x);
  const step = median(points.map((p, i) => {
    let min = Infinity;
    for (const sign of [-1, 1]) for (let j = i + sign; j >= 0 && j < points.length; j += sign) {
      const q = points[j]!;
      if (Math.abs(p.x - q.x) >= min) break;
      min = Math.min(min, Math.hypot(p.x - q.x, p.y - q.y));
    }
    return min;
  }));
  return profileOf(points, step);
});
for (const [lo, hi] of [[0, .25], [.25, .65], [.65, 1.01]] as const) {
  const bin = shapes.filter(p => p.sparse >= lo && p.sparse < hi);
  console.log(bin.length, ...(['spacing', 'rim', 'core', 'run'] as const).map(k => median(bin.map(p => p[k])).toFixed(5)));
}
