import { readFileSync } from 'node:fs';
import type { SizeSource } from '@/app/editor/sizeComparison';
import type { StoneSizeId } from '@/src/lib/rhinestone-engine/types/index';

// Synthetic alpha artwork with one opening, a decorative island and fixed
// sparse noise. Dimensions on the page remain constant at all three scales.
export function rasterJob(n: number): SizeSource {
  const rgba = new Uint8Array(4 * n * n);
  for (let y = 0; y < n; y++)for (let x = 0; x < n; x++) {
    const u = (x + .5) / n, v = (y + .5) / n;
    const disk = Math.hypot(u - .5, v - .54) < .38;
    const hole = Math.hypot(u - .59, v - .46) < .175;
    const accent = Math.hypot(u - .15, v - .12) < .032;
    const noise = (x * 109 + y * 673) % 65521 === 73;
    if (((disk && !hole) || accent) !== noise) rgba[4 * (y * n + x) + 3] = 255;
  }
  return { type: 'raster', widthMm: 92, image: { widthPx: n, heightPx: n, rgba } };
}
const inputs: [string, string, string, number][] = [
  ['T07', 'Smooch', 'artwork/smooch-wordmark', 350],
  ['T08', 'Läppmotiv', 'artwork/smooch-lips', 90.8],
  ['T11', 'Droppar', 'placement/T11', 102],
  ['T09', 'Vingar', 'placement/T09', 150],
  ['T14', 'Två färger', 'placement/T14', 160],
  ['T05', 'Böjt band', 'placement/T05', 120],
  ['T01', 'Ringar', 'placement/T01', 107.6],
  ['T13', 'Fyra A', 'placement/T13', 185],
  ['T12', 'Slingor', 'placement/T12', 106],
  ['T10', 'Ansikte', 'placement/T10', 112],
];
type Case = { id: string; name: string; source: () => SizeSource };
export const jobs: Case[] = inputs.map(([id, name, file, widthMm]) => ({ id, name, source: () => ({ type: 'svg', widthMm, svg: readFileSync('tests/fixtures/' + file + '.svg', 'utf8') }) }));
jobs.push({ id: 'T13-font', name: 'ÅÄÖ', source: () => ({ type: 'text', fontId: 'archivo-black', text: 'ÅÄÖ', widthMm: 155 }) });
jobs.push(...[1200, 1201, 2400].map(n => ({ id: 'T17-' + n, name: 'Raster ' + n, source: () => rasterJob(n) })));
export const pairs: [StoneSizeId, StoneSizeId][] = [['SS6', 'SS10'], ['SS6', 'SS16'], ['SS10', 'SS16']];
