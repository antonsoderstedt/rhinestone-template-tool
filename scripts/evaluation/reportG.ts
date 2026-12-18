import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Row } from './run';
import { lockedK } from './bankK';
import { designs, type Design } from '@/src/lib/rhinestone-engine/artwork/design';
import { createZip } from '@/src/lib/rhinestone-engine/export/zipStore';
import { lockedJ } from './bankJ';
import { lockedI } from './bankI';
import { locked } from './protocol';
import { kit } from './kit';
import { negative } from './control';

type Method = Row['auto'];
type XY = number[];
type Result = Pick<Row, 'name' | 'id' | 'group' | 'original' | 'box' | 'width'> & Partial<Record<Design, Method>> & { solid: Method; f?: Method; g?: Method; h?: Method; i?: Method; j?: Method };
function distance(a: XY[], b: XY[]) {
  if (!a.length || !b.length) return null;
  const oneWay = (src: XY[], dst: XY[]) => src.reduce((sum, p) => {
    let min = Infinity;
    for (const q of dst) min = Math.min(min, (q[0]! - p[0]!) ** 2 + (q[1]! - p[1]!) ** 2);
    return sum + Math.sqrt(min);
  }, 0) / src.length;
  return (oneWay(a, b) + oneWay(b, a)) / 2;
}
// Independent local test, equally weighted by stone. A regular lattice
// also passes, so this alone cannot establish continuity along a curve.
function rowShare(pts: Method['pts']) {
  if (!pts.length) return 0;
  let found = 0;
  for (const [x, y, d, colour] of pts) {
    const near: number[][] = [], limit = (1.4 * (d < 2.5 ? 3.298 : 4.188)) ** 2;
    for (const [a, b, e, c] of pts) {
      if (c !== colour || d !== e) continue;
      const dx = a - x, dy = b - y, dd = dx * dx + dy * dy;
      if (!dd || dd > limit) continue;
      const t = Math.sqrt(dd);
      if (near.some(([u, v, r]) => Math.max(t, r!) <= 1.08 * Math.min(t, r!) &&
        dx * u! + dy * v! <= Math.cos(160 * Math.PI / 180) * r! * t)) {
        found++;
        break;
      }
      near.push([dx, dy, t]);
    }
  }
  return 100 * found / pts.length;
}
async function main() {
  const [path, dir, refs] = process.argv.slice(2);
  if (!path || !dir) throw Error('Provide input JSON and output directory');
  const { digest: source, output } = JSON.parse(readFileSync(path, 'utf8')) as { digest: string; output: Result[] };
  const isK = Boolean(output[0]?.balanced);
  const isJ = Boolean(output[0]?.j);
  const isI = isK || Boolean(output[0]?.i);
  const { jobs, digest } = isK ? lockedK() : isJ ? lockedJ() : isI ? lockedI() : await locked();
  if (source !== digest || jobs.some((j, i) => j.id !== output[i]?.id)) throw Error('Wrong bank');
  const isH = Boolean(output[0]?.h);
  if (output.some(r => !(isK ? r.j && designs.every(d => r[d]) : isJ ? r.j && r.i : isI ? r.h && r.i : r.g && (isH ? r.h : r.f)))) throw Error('Incomplete comparison');
  const library = refs ? JSON.parse(readFileSync(refs, 'utf8')) as { id: string; centres: XY[] }[] : [];
  mkdirSync(dir, { recursive: true });
  const write = (suffix: string, content: string | Uint8Array) => writeFileSync(join(dir, (isK ? 'Stenmotor-K' : isJ ? 'Stenmotor-J' : isI ? 'Stenmotor-I' : isH ? 'Stenmotor-H' : 'Stenmotor-G') + suffix), content);
  const controls = isK ? designs.flatMap(d => negative(true, true, true, true, d)) : negative(true, isH || isJ, isI, isJ);
  if (controls.length !== (isK ? 36 : 12) || controls.some(r => !r.blocked)) throw Error('Control failed');
  if (isK) {
    const names = { elegant: 'Elegant', balanced: 'Balanserad', coverage: 'Maximal-tackning' };
    write('-prov.zip', createZip(designs.map(d => ({
      name: 'K-' + names[d] + '.zip',
      data: kit(jobs.map((j, i) => ({ ...j, ...output[i]!, auto: output[i]![d]!, winner: 'tie' })))
    }))));
    write('-original.zip', createZip(jobs.map((j, i) => ({
      name: (i < 28 ? 'J-serien/' : 'Nya motiv/') + j.id + ' ' + j.name + ' ' + j.width + 'mm.svg',
      data: new TextEncoder().encode(j.source)
    }))));
  } else write('-prov.zip', kit(jobs.map((j, i) => ({ ...j, ...output[i]!, auto: output[i]!.j ?? output[i]!.i ?? output[i]!.h ?? output[i]!.g!, winner: 'tie' }))));
  const csv = [['id', 'grupp', 'motiv', 'mm', 'version', 'SS6', 'SS10', 'formprocent', 'utanför_procent', 'svg', 'avstånd_referens_mm', 'fel', ...(isH || isJ ? ['nära_granne_under_1_2_mm', 'radval'] : []), ...(isI ? ['prov'] : []), ...(isJ ? ['granska'] : []), ...(isK ? ['stenyta_mm2', 'jamna_steg_procent'] : [])]];
  const rows = output.map((r, index) => {
    const split = index >= jobs.length ? 'Bibliotek' : isK ? (index < 28 ? 'J-serien' : 'K-serien') : isJ ? (index < 20 ? 'I-serien' : 'Nytt prov') : index % 4 < 2 ? 'Utveckling' : 'Slutprov';
    const ref = library.find(l => l.id === r.id)?.centres.map(([x, y]) => [x! + 10, y! + 10]);
    function trim(k: 'solid' | 'f' | 'g' | 'h' | 'i' | 'j' | Design) {
      const v = r[k]!, err = ref ? distance(v.pts.map(([x, y]) => [x, y]), ref) : null;
      const decimal = (n: number | null) => n?.toFixed(3).replace('.', ',') ?? '';
      // Cosmetic distance between visible disks, independent of the cut gap.
      const close = isH || isJ ? v.pts.filter(([x, y, d], i) => v.pts.some(([a, b, e], j) =>
        i !== j && (a - x) ** 2 + (b - y) ** 2 < ((e + d) / 2 + 1.2 - 1e-8) ** 2)).length : undefined;
      const area = isK ? v.pts.reduce((s, p) => s + Math.PI * p[2] ** 2 / 4, 0) : null;
      const beat = isK ? rowShare(v.pts) : null;
      csv.push([r.id, r.group, r.name, String(r.width), k, String(v.small), String(v.large), decimal(v.score), decimal(v.spill), String(v.files), decimal(err), v.error, ...(isH || isJ ? [String(close), v.layouts?.join(' ') ?? ''] : []), ...(isI ? [split] : []), ...(isJ ? [v.reviews?.join(' / ') ?? ''] : []), ...(isK ? [decimal(area), decimal(beat)] : [])]);
      return { ...v, ...(isK ? { area, beat } : {}), project: undefined, err, close, pts: v.pts.map(([x, y, d, c]) => [+x.toFixed(4), +y.toFixed(4), d, c]) };
    }
    const { id, group, name, width, original, box } = r;
    return { id, group, name, width, original, box, ...(isI ? { split } : {}), solid: trim('solid'),
      ...(isK ? { j: trim('j'), elegant: trim('elegant'), balanced: trim('balanced'), coverage: trim('coverage') } : isJ ? { i: trim('i'), j: trim('j') } : isI ? { h: trim('h'), i: trim('i') } : isH ? { g: trim('g'), h: trim('h') } : { f: trim('f'), g: trim('g') }), ref };
  });
  write('.csv', '\ufeff' + csv.map(r => r.map(s => '"' + s.replaceAll('"', '""') + '"').join(';')).join('\r\n') + '\r\n');
  const base = readFileSync('scripts/evaluation/view.html', 'utf8');
  const style = base.split('<style>')[1]!.split('</style>')[0]!;
  const html = readFileSync('scripts/evaluation/g.html', 'utf8');
  write('.html', html.replace('/*CSS*/', () => style).replace('/*ROWS*/', () => JSON.stringify(rows).replaceAll('<', '\\u003c')));
}
void main();
