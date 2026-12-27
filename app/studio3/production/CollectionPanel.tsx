import { ArrowUpRight, Download, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { models, sizeFor, sizes } from '../../../studio2/wardrobe';
import { nice, type Project } from '../project';
import { download, filename } from '../storage';
import { assemble } from '../scene';
import { MapView } from './Placement';
import { batchParts, nameArchive, type Variant } from './nameList';
import { labelFor, makeCollection, type Strategy, type Target } from './collection';
import c from '../Studio.module.css';
import s from './Production.module.css';

type Props = { p:Project; onCopy?:(p:Project)=>void };

function Sample({p}:{p:Project}) {
  const scene=assemble(p);
  return (
    <div className={s.views}>
      <MapView p={p} scene={scene} side="front"/>
      <MapView p={p} scene={scene} side="back"/>
    </div>
  );
}

export function CollectionPanel({p,onCopy}:Props) {
  const [model,choose]=useState('tee'), [size,pick]=useState('M');
  const [targets,setTargets]=useState<Target[]>([]);
  const [mode,strategy]=useState<Strategy>('auto');
  const [rows,setRows]=useState<Variant[]>([]);
  const [error,report]=useState('');
  const [working,busy]=useState(false);
  const [active,show]=useState<number>();
  const job=useRef<AbortController | null>(null);
  useEffect(()=>()=>job.current?.abort(),[p]);
  const groups=batchParts(rows);
  const selected=rows.find(row=>row.index===active)?.project ?? rows.find(row=>row.project)?.project;
  const duplicate=targets.some(t=>t.model===model && t.size===size);

  function reset() {
    job.current?.abort();
    job.current=null;
    setRows([]);
    show(undefined);
    report('');
    busy(false);
  }
  async function check() {
    reset();
    const task=new AbortController();
    job.current=task;
    busy(true);
    try{
      await makeCollection(p,targets,mode,task.signal,row=>setRows(old=>[...old,row]));
    }catch(err) {
      if(!task.signal.aborted) report(err instanceof Error ? err.message : 'Kunde inte skapa kollektionen.');
    }finally{
      if(job.current===task) busy(false);
    }
  }

  return (
    <div className={s.grid}>
      <section className={s.flow}>
        <h3>Samma design på flera plagg</h3>
        <p>Välj upp till 25 kombinationer av modell och storlek. Varje kopia behåller båda sidorna och motivens mått.</p>
        <div className={s.bar}>
          <label className={s.field+' '+s.grow}>Modell
            <select disabled={working} value={model} onChange={e=>{choose(e.target.value);pick(sizeFor(e.target.value,size));}}>
              {Object.entries(models).map(([id,m])=><option key={id} value={id}>{m[0]}</option>)}
            </select>
          </label>
          <label className={s.field}>Storlek
            <select disabled={working} value={size} onChange={e=>pick(e.target.value)}>
              {Object.keys(sizes(model)).map(n=><option key={n}>{n}</option>)}
            </select>
          </label>
          <button className={c.secondary} disabled={working || duplicate || targets.length>=25}
            onClick={()=>{ reset(); setTargets([...targets,{model,size}]); }}>
            <Plus size={15}/>{duplicate?'Tillagd':'Lägg till plagg'}
          </button>
        </div>
        <div className={s.bar}>
          {targets.map((t,i)=><button className={c.link} key={labelFor(t)} disabled={working}
            aria-label={'Ta bort '+labelFor(t)} onClick={()=>{reset();setTargets(targets.filter((_,j)=>i!==j));}}>
              {labelFor(t)} <X size={14}/>
          </button>)}
        </div>
        <label className={s.field}>Placering av motiv
          <select value={mode} disabled={working} onChange={e=>{reset();strategy(e.target.value as Strategy);}}>
            <option value="auto">Följ fickor och motsvarande zoner</option>
            <option value="relative">Samma andel av plaggets bredd och höjd</option>
            <option value="exact">Samma X och Y i mm</option>
          </select>
        </label>
        <p>{mode==='auto' && 'Saknas samma zon används den relativa placeringen. '}
          Låsta motiv behåller sina koordinater. Heltäckande mönster räknas om.
          Egna foton och plaggmått följer bara med originalet.</p>
        {working ? <button className={c.secondary} onClick={reset}>Avbryt kontroll</button> :
          <button className={c.primary} disabled={!targets.length} onClick={check}>Kontrollera kollektion</button>}
        {error && <p role="alert" className={s.danger}>{error}</p>}
      </section>
      <section className={s.flow}>
        <h3>Projektkopior</h3>
        <p role="status">{working?'Kontrollerar '+rows.length+' av '+targets.length+'…':
          rows.length ? rows.filter(row=>row.project).length+' av '+rows.length+' kan hämtas. Felaktiga kopior hoppas över.' :
          'Efter kontrollen kan du granska fram- och baksidan, öppna en kopia eller hämta redigerbara projekt.'}</p>
        {selected && !working && <Sample p={selected}/>}
        {!working && groups.map((part,i)=><button key={i} className={c.primary} onClick={()=>{
          try{
            download(nameArchive(part),'application/zip',filename(p.name)+'-kollektion-'+(i+1)+'.zip');
          }catch { report('Det gick inte att skapa ZIP-filen. Prova färre modeller åt gången.'); }
        }}><Download size={15}/>Hämta {part.length} plagg · ZIP{groups.length>1?' · del '+(i+1):''}</button>)}
        {rows.map(row=><div className={s.line} key={row.index}>
          <button className={s.select} disabled={working || !row.project} aria-pressed={!!selected && row.project===selected}
            onClick={()=>show(row.index)}>
            <strong>{row.name}</strong>
            {row.error?<small className={s.danger}>{row.error}</small>:<span>{nice(row.stones ?? 0)} stenar · {row.sheets} ark</span>}
          </button>
          {onCopy && row.project && !working && <button className={c.link} aria-label={'Öppna '+row.name+' som kopia'}
            onClick={()=>onCopy(row.project!)}>Öppna <ArrowUpRight size={15}/></button>}
        </div>)}
      </section>
    </div>
  );
}
