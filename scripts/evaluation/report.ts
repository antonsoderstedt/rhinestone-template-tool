import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { measure, decode, type Row } from './run';
import { sizeLayers } from '../../app/editor/sizeComparison';
import { negative } from './control';
import { kit } from './kit';
import { locked, rules } from './protocol';

async function main() {
  const [input, dir, file6, file10] = process.argv.slice(2);
  if (!input || !dir || !file6 || !file10) throw Error('Provide input JSON, output directory and two single-size runs');
  const { digest, jobs } = await locked();
  const data = JSON.parse(readFileSync(input, 'utf8')) as { digest: string; rows: Row[]; diagnostic: Row[] };
  if (data.digest !== digest || data.rows.length !== jobs.length || jobs.some((j, i) => j.id !== data.rows[i]?.id || j.source !== data.rows[i]?.source)) throw Error('Wrong bank');
  function supplement(file: string, mode: string) {
    const run = JSON.parse(readFileSync(file, 'utf8')) as { digest: string; mode: string; rows: Row[] };
    if (run.mode !== mode || run.digest !== digest || run.rows.length !== jobs.length || jobs.some((j, i) => j.source !== run.rows[i]?.source || j.id !== run.rows[i]?.id)) throw Error('Wrong single-size run');
    return run.rows;
  }
  const small = supplement(file6, 'small'), large = supplement(file10, 'large');
  mkdirSync(dir, { recursive: true });
  const write = (name: string, text: string | Uint8Array) => writeFileSync(join(dir, 'Stenmotor-F' + name), text);
  const controls = negative();
  write('-prov.zip', kit(data.rows));
  const cols = ['prov', 'id', 'grupp', 'motiv', 'mm', 'förvald', 'motor', 'metod', 'SS6', 'SS10', 'formprocent', 'utanför_procent', 'svg_filer', 'beräkning_ms', 'fel'];
  const lines = [cols];
  for (const [label, rows] of [['fryst', data.rows], ['diagnos', data.diagnostic], ['SS6', small], ['SS10', large]] as const) for (const r of rows) for (const key of ['solid', 'auto'] as const) {
    const x = r[key];
    lines.push([label, r.id, r.group, r.name, String(r.width), r.physical ? 'ja' : 'nej', key, x.method ?? '', String(x.small), String(x.large), x.score.toFixed(3).replace('.', ','), x.spill?.toFixed(3).replace('.', ',') ?? '', String(x.files), String(x.ms), x.error]);
  }
  write('.csv', '\ufeff' + lines.map(row => row.map(c => '"' + c.replaceAll('"', '""') + '"').join(';')).join('\r\n') + '\r\n');
  function compact(r: Row) {
    const trim = (v: Row['auto']) => ({ ...v, project: undefined, pts: v.pts.map(([x, y, d, c]) => [+x.toFixed(4), +y.toFixed(4), d, c]) });
    return { ...r, solid: trim(r.solid), auto: trim(r.auto) };
  }
  // Exploratory only. Hold visible diameter constant to isolate the contribution of placement density.
  const sensitivity = [];
  for (const r of data.rows) {
    if (!r.auto.files || !r.solid.files) continue;
    const art = await sizeLayers(await decode(r));
    const points = [r.solid.pts, r.auto.pts];
    const equal = points.map(pts => measure(art, pts.map(([x, y, , c]) => [x, y, 2.5, c])).score);
    const nominal = points.map(pts => measure(art, pts, 0).score);
    sensitivity.push({ id: r.id, equal, nominal });
  }
  write('-kontroll.json', JSON.stringify({ digest, rules, controls, sensitivity }, null, 2));
  const variants = (rs: Row[]) => rs.map(r => ({ ...compact(r), source: undefined, original: undefined }));
  const info = { digest, sensitivity, small: variants(small), large: variants(large), rules, controls, rows: data.rows.map(compact), diagnostic: data.diagnostic.map(compact) };
  const lib = buildSync({ entryPoints: ['scripts/evaluation/scoring.ts'], write: false, bundle: true, format: 'iife', globalName: 'scores' }).outputFiles[0]!.text;
  const template = readFileSync('scripts/evaluation/view.html', 'utf8');
  write('.html', template.replace('/*LIB*/', () => lib).replace('/*DATA*/', () => JSON.stringify(info).replaceAll('<', '\\u003c')));
}
void main();
