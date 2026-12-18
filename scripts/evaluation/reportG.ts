import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Row } from './run';
import { lockedJ } from './bankJ';
import { lockedI } from './bankI';
import { locked } from './protocol';
import { kit } from './kit';
import { negative } from './control';

type Method = Row['auto'];
type XY = number[];
type Result = Pick<Row, 'name' | 'id' | 'group' | 'original' | 'box' | 'width'> & { solid: Method; f?: Method; g?: Method; h?: Method; i?: Method; j?: Method };
function distance(a: XY[], b: XY[]) {
  if (!a.length || !b.length) return null;
  const oneWay = (src: XY[], dst: XY[]) => src.reduce((sum, p) => {
    let min = Infinity;
    for (const q of dst) min = Math.min(min, (q[0]! - p[0]!) ** 2 + (q[1]! - p[1]!) ** 2);
    return sum + Math.sqrt(min);
  }, 0) / src.length;
  return (oneWay(a, b) + oneWay(b, a)) / 2;
}
async function main() {
  const [path, dir, refs] = process.argv.slice(2);
  if (!path || !dir) throw Error('Provide input JSON and output directory');
  const { digest: source, output } = JSON.parse(readFileSync(path, 'utf8')) as { digest: string; output: Result[] };
  const isJ = Boolean(output[0]?.j);
  const isI = Boolean(output[0]?.i);
  const { jobs, digest } = isJ ? lockedJ() : isI ? lockedI() : await locked();
  if (source !== digest || jobs.some((j, i) => j.id !== output[i]?.id)) throw Error('Wrong bank');
  const isH = Boolean(output[0]?.h);
  if (output.some(r => !(isJ ? r.j && r.i : isI ? r.h && r.i : r.g && (isH ? r.h : r.f)))) throw Error('Incomplete comparison');
  const library = refs ? JSON.parse(readFileSync(refs, 'utf8')) as { id: string; centres: XY[] }[] : [];
  mkdirSync(dir, { recursive: true });
  const write = (suffix: string, content: string | Uint8Array) => writeFileSync(join(dir, (isJ ? 'Stenmotor-J' : isI ? 'Stenmotor-I' : isH ? 'Stenmotor-H' : 'Stenmotor-G') + suffix), content);
  const controls = negative(true, isH || isJ, isI, isJ);
  if (controls.length !== 12 || controls.some(r => !r.blocked)) throw Error('Control failed');
  write('-prov.zip', kit(jobs.map((j, i) => ({ ...j, ...output[i]!, auto: output[i]!.j ?? output[i]!.i ?? output[i]!.h ?? output[i]!.g!, winner: 'tie' }))));
  const csv = [['id', 'grupp', 'motiv', 'mm', 'version', 'SS6', 'SS10', 'formprocent', 'utanför_procent', 'svg', 'avstånd_referens_mm', 'fel', ...(isH || isJ ? ['nära_granne_under_1_2_mm', 'radval'] : []), ...(isI ? ['prov'] : []), ...(isJ ? ['granska'] : [])]];
  const rows = output.map((r, index) => {
    const split = index >= jobs.length ? 'Bibliotek' : isJ ? (index < 20 ? 'I-serien' : 'Nytt prov') : index % 4 < 2 ? 'Utveckling' : 'Slutprov';
    const ref = library.find(l => l.id === r.id)?.centres.map(([x, y]) => [x! + 10, y! + 10]);
    function trim(k: 'solid' | 'f' | 'g' | 'h' | 'i' | 'j') {
      const v = r[k]!, err = ref ? distance(v.pts.map(([x, y]) => [x, y]), ref) : null;
      const decimal = (n: number | null) => n?.toFixed(3).replace('.', ',') ?? '';
      // Cosmetic distance between visible disks, independent of the cut gap.
      const close = isH || isJ ? v.pts.filter(([x, y, d], i) => v.pts.some(([a, b, e], j) =>
        i !== j && (a - x) ** 2 + (b - y) ** 2 < ((e + d) / 2 + 1.2 - 1e-8) ** 2)).length : undefined;
      csv.push([r.id, r.group, r.name, String(r.width), k, String(v.small), String(v.large), decimal(v.score), decimal(v.spill), String(v.files), decimal(err), v.error, ...(isH || isJ ? [String(close), v.layouts?.join(' ') ?? ''] : []), ...(isI ? [split] : []), ...(isJ ? [v.reviews?.join(' / ') ?? ''] : [])]);
      return { ...v, project: undefined, err, close, pts: v.pts.map(([x, y, d, c]) => [+x.toFixed(4), +y.toFixed(4), d, c]) };
    }
    const { id, group, name, width, original, box } = r;
    return { id, group, name, width, original, box, ...(isI ? { split } : {}), solid: trim('solid'),
      ...(isJ ? { i: trim('i'), j: trim('j') } : isI ? { h: trim('h'), i: trim('i') } : isH ? { g: trim('g'), h: trim('h') } : { f: trim('f'), g: trim('g') }), ref };
  });
  write('.csv', '\ufeff' + csv.map(r => r.map(s => '"' + s.replaceAll('"', '""') + '"').join(';')).join('\r\n') + '\r\n');
  const base = readFileSync('scripts/evaluation/view.html', 'utf8');
  const style = base.split('<style>')[1]!.split('</style>')[0]!;
  const html = readFileSync('scripts/evaluation/g.html', 'utf8');
  write('.html', html.replace('/*CSS*/', () => style).replace('/*ROWS*/', () => JSON.stringify(rows).replaceAll('<', '\\u003c')));
}
void main();
