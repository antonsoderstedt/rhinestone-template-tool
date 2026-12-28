import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Download, FileUp, Users } from 'lucide-react';
import { faceLabel } from '../export';
import { fontName } from '../lettering/fonts';
import { sources } from '../alphabets/data';
import { familyFaces, familyId } from '../alphabets/families';
import { bounds, nice, parseProject, type Project } from '../project';
import { path } from '../scene';
import { download, filename } from '../storage';
import { batchParts, listLimit, nameArchive, prepareNames, readNames, usable, type Variant } from './nameList';
import c from '../Studio.module.css';
import s from './Production.module.css';

type Props = { p: Project; onCopy?: (variant: Project) => void };
const message = (error: unknown) => error instanceof Error ? error.message : 'Kunde inte läsa namnlistan.';

function Outline({ row, id }: { row: Variant; id: string }) {
  const layer = row.project?.layers.find(l=>l.id===id);
  if (layer?.letterDesign && layer.dots?.length) {
    const box = bounds(layer.dots);
    const margin = Math.max(...layer.dots.map(d=>d.d));
    return <svg role="img" className={s.outline} aria-label={'Strassord för '+row.name}
      viewBox={[box.x-box.w/2-margin,box.y-box.h/2-margin,box.w+2*margin,box.h+2*margin].join(' ')}>
      {layer.dots.map((pt,i)=><circle key={i} cx={pt.x} cy={pt.y} r={pt.d/2} fill="currentColor" />)}
    </svg>;
  }
  const rings = layer?.rings;
  if (!rings?.length) return null;
  const box = bounds(rings.flat());
  return (
    <svg aria-label={'Textkontur för ' + row.name} role="img" className={s.outline}
      viewBox={[box.x - box.w / 2, box.y - box.h / 2, box.w, box.h].join(' ')}>
      <path d={path(rings)} fillRule="evenodd" fill="currentColor" />
    </svg>
  );
}

export function Names({ p, onCopy }: Props) {
  const layers = p.layers.filter(usable);
  const [id, select] = useState(layers[0]?.id ?? '');
  const [input, setInput] = useState('');
  const [rows, setRows] = useState<Variant[]>([]);
  const [pending, busy] = useState(0);
  const [error, report] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), [p]);

  const layer = layers.find(l => l.id === id);
  const faceId = layer?.letterDesign && familyId(layer.letterDesign);
  const face = faceId && familyFaces.find(f => f.id === faceId);
  const parts = pending ? [] : batchParts(rows);
  const valid = rows.filter(row => row.project).length;

  function clear() {
    job.current?.abort();
    job.current = null;
    setRows([]);
    busy(0);
    report('');
  }

  async function load(source: File) {
    clear();
    const task = new AbortController();
    job.current = task;
    try {
      if (source.size > listLimit) throw Error('Välj en CSV- eller textfil på högst 64 kB.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await source.arrayBuffer());
      if (!task.signal.aborted) setInput(text);
    } catch (error) {
      if (!task.signal.aborted) report(error instanceof TypeError ? 'Spara filen som UTF-8 och försök igen.' : message(error));
    }
  }

  async function run() {
    clear();
    const task = new AbortController();
    job.current = task;
    try {
      const values = readNames(input);
      busy(values.length);
      await prepareNames(p, id, values, task.signal, row => setRows(prev => [...prev, row]));
    } catch (error) {
      if (!task.signal.aborted) report(message(error));
    } finally {
      if (!task.signal.aborted) busy(0);
    }
  }

  if (!layer) return <p>Visa och lås upp ett textlager för att använda en namnlista.</p>;
  return (
    <div className={s.grid}>
      <div className={s.flow}>
        <h3>En projektkopia per namn</h3>
        <label className={s.field}>Textlager
          <select value={id} disabled={!!pending} onChange={e => { clear(); select(e.target.value); }}>
            {layers.map(l => <option key={l.id} value={l.id}>{faceLabel(l.side)} · {l.name}</option>)}
          </select>
        </label>
        <p>{face ? face.family + ' · ' + face.variant : layer.letterDesign
          ? layer.letterDesign.mode === 'own' ? 'Eget alfabet' : layer.letterDesign.mode === 'warp'
            ? fontName(layer.letterDesign.face) : sources.find(f => f.id === layer.letterDesign?.source)?.label
          : fontName(layer.font)} · {nice(layer.width)} mm · {
          layer.material === 'stone' ? 'Strass ' + layer.ss : 'Vinyl'}. {layer.letterDesign?.seam
            ? 'Namnen följer den sparade sömmen. Bredden beror på namnet.'
            : 'Placering och bredd följer textlagret.'}</p>
        <label className={s.field}>Namn eller CSV
          <textarea value={input} rows={5} placeholder={'Anna\nLouise\nKim'} disabled={!!pending}
            onChange={e => { clear(); setInput(e.target.value); }} />
        </label>
        <p>Klistra in högst 25 namn, ett per rad. För CSV med flera kolumner ska namnrubriken vara Namn eller Name.</p>
        <input ref={file} type="file" accept=".csv,.txt,text/plain,text/csv" hidden onChange={e => {
          const source = e.target.files?.[0];
          e.target.value = '';
          if (source) void load(source);
        }} />
        <div className={s.bar}>
          <button className={c.secondary} disabled={!!pending} onClick={() => file.current?.click()}>
            <FileUp size={15} />Läs fil
          </button>
          {pending ? <button className={c.secondary} onClick={clear}>Avbryt</button> :
            <button className={c.primary} disabled={!input.trim()} onClick={run}>Kontrollera namn</button>}
        </div>
        {error && <p className={s.danger} role="alert">{error}</p>}
      </div>
      <div className={s.flow}>
        <h3><Users size={17} />Projekt</h3>
        <p role="status">{pending ? 'Kontrollerar ' + rows.length + ' av ' + pending + '…' : rows.length ?
          valid + ' av ' + rows.length + ' kan hämtas. Endast kontrollerade projekt ingår.' :
          'Varje namn får egna textkonturer. Båda sidorna kontrolleras innan du kan hämta kopiorna.'}</p>
        <p>Varje projektfil innehåller hela plagget, även dolda lager och ett eventuellt eget foto.
          Öppna kopian i Studio 3 för att granska den före provskärning.</p>
        {parts.map((part, i) => (
          <button key={i} className={c.primary} onClick={() => {
            try {
              download(nameArchive(part), 'application/zip', filename(p.name) + '-namn-' + (i + 1) + '.zip');
            } catch { report('ZIP-filen kunde inte skapas. Hämta ett projekt i taget.'); }
          }}>
            <Download size={15} /> Hämta {part.length} projekt · ZIP{parts.length > 1 && ' · del ' + (i + 1) + '/' + parts.length}
          </button>
        ))}
        {rows.map(row => <div key={row.index} className={s.line}>
          <Outline row={row} id={id} />
          <div className={s.grow}>
            <strong>{row.index + 1}. {row.name}</strong>
            {row.error ? <p className={s.danger}>{row.error}</p> :
              <p>{nice(row.stones ?? 0)} stenar · {row.sheets} ark</p>}
          </div>
          {row.project && !pending && <>
            <button className={c.icon} aria-label={'Hämta projekt för ' + row.name} title="Hämta projektfil" onClick={() =>
              download(JSON.stringify(row.project), 'application/json', row.filename)}><Download /></button>
            {onCopy && <button className={c.secondary} aria-label={'Öppna ' + row.name + ' som kopia'} onClick={() =>
              onCopy(parseProject(JSON.stringify(row.project)))}><ArrowUpRight size={14} />Öppna</button>}
          </>}
        </div>)}
      </div>
    </div>
  );
}
