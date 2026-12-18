import { readFileSync } from 'node:fs';

// Private local bundle analysis. Never emit paths, points or individual records.
type Row = [string, string, string[], number, number, number, number, number, number, number];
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
for (const [lo, hi] of [[0, .25], [.25, .65], [.65, 1.01]] as const) {
  const bin = data.filter(r => r[9] >= lo && r[9] < hi);
  console.log({ n: bin.length, svg: bin.filter(r => r[1] === 'SVG').length, close: median(bin.map(r => r[7])), chain: median(bin.map(r => r[8])) });
}
