import { lockedO } from './bankO';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Row } from './run';
import { lockedM } from './bankM';
import { lockedL } from './bankL';
import { distance, rowShare } from './metrics';
import { kit } from './kit';
import { negative } from './control';
import { designs } from '@/src/lib/rhinestone-engine/artwork/design';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { boundsOfPolylines } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { createZip } from '@/src/lib/rhinestone-engine/export/zipStore';

type Method = 'solid' | 'k' | 'l' | 'm' | 'n' | 'o';
type Result = Pick<Row, 'name' | 'id' | 'group' | 'original' | 'box' | 'width'> & Record<'solid', Row['auto']> & { o?: Row['auto']; n?: Row['auto']; l?: Row['auto']; k?: Row['auto']; m?: Row['auto'] };
const [path, dir, refs] = process.argv.slice(2);
if (!path || !dir) throw Error('Provide input JSON and output directory');
const { digest, output } = JSON.parse(readFileSync(path, 'utf8')) as { digest: string; output: Result[] };
const isO = !!output[0]?.o, isN = !!output[0]?.n, isM = isO || !!output[0]?.m;
const current = isO ? 'o' : isN ? 'n' : isM ? 'm' : 'l', prior = isO ? 'n' : isN ? 'm' : isM ? 'l' : 'k';
const bank = isO ? lockedO() : isM ? lockedM() : lockedL(), { jobs } = bank;
const prefix = isO ? 'Stenmotor-O' : isN ? 'Stenmotor-N' : isM ? 'Stenmotor-M' : 'Stenmotor-L', previousCount = isN ? 46 : isM ? 40 : 34;
if (output.some(r => !r[current] || !r[prior] || !r.solid)) throw Error('Missing method');
const library = refs ? JSON.parse(readFileSync(refs, 'utf8')) as { id: string; centres: number[][] }[] : [];
if (bank.digest !== digest || output.length !== jobs.length + library.length || [...jobs, ...library].some((j, i) => j.id !== output[i]?.id)) throw Error('Unexpected bank');
for (const design of designs) {
  const controls = negative(true, true, true, true, design, true, isM, isN, isO);
  if (controls.length !== 12 || controls.some(r => !r.blocked)) throw Error('Control failed');
}
mkdirSync(dir, { recursive: true });
const write = (suffix: string, content: string | Uint8Array) => writeFileSync(join(dir, prefix + suffix), content);
const csv = [['id', 'grupp', 'motiv', 'bredd_mm', 'motor', 'SS6', 'SS10', 'formprocent', 'utanför_procent', 'jämna_steg_procent', 'avstånd_referens_mm', 'svg', 'fel', 'granska', 'radval', ...(isM ? ['huvudlinje','sekundär_linje','fyllning',isO?'utan_motsvarighet_i_N_0_1_mm':isN?'utan_motsvarighet_i_M_0_1_mm':'ändrade_platser_0_1_mm'] : [])]];
const drafts = [['id','rang','förslag','stenar','utelämnade','obalans',isO?'radprofil_avvikelse':'referensunderskott','rytmfel','formfel','kostnad',...(isO?['långa_rader_andel','stenar_per_ny_rad']:[])]];
const details = [['id', 'detalj', 'test', 'x_mm', 'y_mm', 'motor', 'avstånd_mm', 'export_ok']];
const decimal = (n: number | null) => n?.toFixed(4).replace('.', ',') ?? '';
function paintedBounds(source:string){
  const shapes = importSvgArtwork(source).shapes;
  if (!isO) return boundsOfPolylines(shapes.flatMap(s=>s.polylines));
  // Match buildArtworkLayers, including the margin of each visible stroke.
  const bounds = shapes.filter(s=>s.opacity>0).map(shape=>{
    const b=boundsOfPolylines(shape.polylines),pad=shape.stroke===null?0:shape.strokeWidth/2;
    return {minX:b.minX-pad,minY:b.minY-pad,maxX:b.maxX+pad};
  });
  return {minX:Math.min(...bounds.map(b=>b.minX)),minY:Math.min(...bounds.map(b=>b.minY)),maxX:Math.max(...bounds.map(b=>b.maxX))};
}
const rows = output.map((r, i) => {
  const job = jobs[i], split = job ? (i < previousCount ? (isO ? 'N-serien' : isN ? 'M-serien' : isM ? 'L-serien' : 'K-serien') : 'Nya motiv') : 'Bibliotek';
  const ref = library.find(l => l.id === r.id)?.centres.map(([x, y]) => [x! + 10, y! + 10]);
  const annotations = bank.checks[r.id] ?? [];
  // Use the importer's actual bounds including arc flattening. Test
  // measurements never enter a request to the placement worker.
  const b = job && annotations.length ? paintedBounds(job.source) : undefined;
  const checks = annotations.map(([name, u, v, kind]) => {
    const scale = r.width / (b!.maxX - b!.minX), x = 10 + (u - b!.minX) * scale, y = 10 + (v - b!.minY) * scale;
    const clear = kind === 'clear';
    function measure(key: Method) {
      const m = r[key]!;
      const gap = m.files ? m.pts.reduce((a, [cx, cy, d]) => Math.min(a, Math.max(0, Math.hypot(cx - x, cy - y) - d / 2)), Infinity) : null;
      details.push([r.id, name, clear ? 'fri radie' : 'till stenkant', decimal(x), decimal(y), key, decimal(gap), m.files ? 'ja' : 'nej']);
      return gap;
    }
    return { x, y, name, clear, solid: measure('solid'), [prior]: measure(prior), [current]: measure(current) };
  });
  if (isN) {
    const list=r[current]!.drafts!;
    if(!list?.length||JSON.stringify(list[0]!.pts)!==JSON.stringify(r[current]!.pts)||
       JSON.stringify(list.find(d=>d.key===(isO?'previous':'base'))?.pts)!==JSON.stringify(r[prior]!.pts)) throw Error('Proposal mismatch '+r.id);
    list.forEach((d,k)=>drafts.push([r.id,String(k+1),d.key,String(d.pts.length),String(d.removed),...[d.balance,d.reference,d.beat,d.error,d.cost].map(decimal),...(isO?[decimal(d.run??null),d.lanes?.join(' / ')??'']:[])]));
  }
  const moved = !isM ? undefined : r[current]!.pts.map(([x,y,d,c],index) => r[prior]!.pts.some(([a,b,e,f]) =>
    d === e && c === f && (a-x)**2 + (b-y)**2 < .01) ? -1 : index).filter(n => n >= 0);
  function trim(key: Method) {
    const m = r[key]!, beat = rowShare(m.pts);
    const close = m.pts.filter(([x, y, d], a) => m.pts.some(([u, v, e], b) => a !== b && (u - x) ** 2 + (v - y) ** 2 < ((e + d) / 2 + 1.2 - 1e-8) ** 2)).length;
    const err = ref && m.files ? distance(m.pts.map(([x, y]) => [x, y]), ref) : null;
    csv.push([r.id, r.group, r.name, String(r.width), key, String(m.small), String(m.large), decimal(m.score), decimal(m.spill), decimal(beat), decimal(err), String(m.files), m.error, m.reviews?.join(' / ') ?? '', m.layouts?.join(' ') ?? '', ...(isM ? [
      ...['primary','secondary','fill'].map(role=>m.roles ? String(m.roles.filter(v=>v===role).length) : ''),
      key === current ? String(moved?.length) : ''] : [])]);
    return { ...m, ...(isO&&key===prior?{drafts:undefined}:{}), beat, close, err, project: undefined, landmarks: undefined };
  }
  const landmarks = r[current]!.landmarks?.map(({ x, y, kind, colour }) => ({ x, y, kind, colour })) ?? [];
  return { ...r, split, ref, checks, landmarks, moved, solid: trim('solid'), [prior]: trim(prior), [current]: trim(current) };
});
const format = (rows: string[][]) => '\ufeff' + rows.map(a => a.map(v => '"' + v.replaceAll('"', '""') + '"').join(';')).join('\r\n') + '\r\n';
write('.csv', format(csv));
if(isN)write('-forslag.csv',format(drafts));
write('-detaljer.csv', format(details));
write('-prov.zip', kit(jobs.map((j, i) => ({ ...j, ...output[i]!, auto: output[i]![current]!, winner: 'tie' }))));
write('-original.zip', createZip(jobs.map((j, i) => ({ name: (i < previousCount ? (isO ? 'N-serien/' : isN ? 'M-serien/' : isM ? 'L-serien/' : 'K-serien/') : 'Nya motiv/') + j.id + ' ' + j.name + ' ' + j.width + 'mm.svg', data: new TextEncoder().encode(j.source) }))));
const style = readFileSync('scripts/evaluation/view.html', 'utf8').split('<style>')[1]!.split('</style>')[0]!;
const html = readFileSync('scripts/evaluation/g.html', 'utf8');
write('.html', html.replace('/*CSS*/', () => style).replace('/*ROWS*/', () => JSON.stringify(rows).replaceAll('<', '\\u003c')));
