import { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { listReferences, type Reference } from '../ideas/board';
import { readStyleProfile } from '../ideas/styleProfile';
import { useJob } from '../jobs';
import type { Project } from '../project';
import { download, listDrafts, type Draft } from '../storage';
import { checkSize, parseProfile, type Portable } from './file';
import { createBackup, favoriteIds, restore, snapshot, type Sections } from './transfer';
import c from '../Studio.module.css';
import s from './Profile.module.css';

const labels = {
  workshop:'Lager, priser och provmått', style:'Personlig stil', favorites:'Biblioteksfavoriter',
  projects:'Projekt', references:'Inspirationsbilder',
};
const keys=Object.keys(labels) as (keyof Sections)[];
const empty:Sections={workshop:false,style:false,favorites:false,projects:false,references:false};
const names=(a:(keyof Sections)[])=>a.map(key=>labels[key].toLowerCase()).join(', ');
const failure=(e:unknown)=>e instanceof Error && !(e instanceof DOMException) ? e.message :
  'Kontrollera filen, ledigt utrymme och webbläsarens behörighet för lokal lagring.';

function Selection({items,chosen,toggle,busy}:{items:string[];chosen:number[];toggle:(a:number[])=>void;busy:boolean}) {
  const all=items.length===chosen.length;
  return (
    <details className={s.list}>
      <summary>Välj enskilda · {chosen.length} av {items.length}</summary>
      <button className={c.link} disabled={busy} onClick={()=>toggle(all?[]:items.map((_,i)=>i))}>
        {all?'Avmarkera alla':'Markera alla'}
      </button>
      {items.map((name,i)=><label key={i}>
        <input type="checkbox" checked={chosen.includes(i)} disabled={busy}
          onChange={e=>toggle(!e.target.checked?chosen.filter(j=>j!==i):[...chosen,i])}/>
        {name}
      </label>)}
    </details>
  );
}

type Props={p:Project; refresh:(d:Draft[])=>void; onWriting:(active:boolean)=>void};
type Source={projects:Project[];references:Reference[];favorites:number;style:boolean};
type Import={data:Portable;local:ReturnType<typeof snapshot>};

export default function PortableProfile({p,refresh,onWriting}:Props) {
  const [source,setSource]=useState<Source>();
  const [warning,warn]=useState('');
  const [reading,setReading]=useState(false);
  const [incoming,setIncoming]=useState<Import>();
  const [selected,pick]=useState<Sections>({...empty,workshop:true});
  const [projects,chooseProjects]=useState<number[]>([]);
  const [cards,chooseCards]=useState<number[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [status,report]=useState('');
  const [completed,finish]=useState<(keyof Sections)[]>([]);
  const file=useRef<HTMLInputElement>(null);
  const job=useJob(p);

  useEffect(()=>{
    // Re-read both databases on every return to Save, including after a
    // partial import. Discard late results from a previous visit to this tab.
    if(reading) return;
    let stop=false;
    Promise.allSettled([listDrafts(),listReferences()]).then(([drafts,board])=>{
      if(stop) return;
      const unavailable:string[]=[];
      const projects=[p];
      if(drafts.status==='fulfilled') {
        const current=JSON.stringify(p);
        let found=false;
        for(const row of drafts.value) {
          if(!found && current===JSON.stringify(row.project)) found=true;
          else projects.push(row.project);
        }
      } else unavailable.push('sparade projekt');
      if(board.status==='rejected') unavailable.push('inspirationsbilder');
      let favorites=0;
      try { favorites=favoriteIds().length; } catch { unavailable.push('biblioteksfavoriter'); }
      const references=board.status==='fulfilled' ? board.value : [];
      chooseProjects(projects.map((_,i)=>i));
      chooseCards(references.map((_,i)=>i));
      setSource({projects,references,favorites,style:!!readStyleProfile()});
      warn(unavailable.length ? 'Kunde inte läsa '+unavailable.join(' och ')+'.' : '');
    });
    return ()=>{stop=true;};
  },[p,reading]);

  const enabled=keys.filter(key=>selected[key]);
  const sections=keys.filter(key=>reading? incoming?.data[key]!==undefined :
    key==='workshop' || (key==='style' ? source?.style : key==='favorites'?source?.favorites:source?.[key].length));
  const hasEmpty=!reading && ((selected.projects && !projects.length) || (selected.references && !cards.length));
  function reset() { setError(''); report(''); finish([]); setIncoming(undefined); pick(empty); }
  function switchTab(nextReading:boolean) {
    if(nextReading===reading || busy) return;
    reset();
    setSource(undefined);
    warn('');
    setReading(nextReading);
    if(!nextReading) pick({...empty,workshop:true});
  }
  async function read(f:File){
    const current=job();
    setBusy(true); reset();
    try {
      checkSize(f.size);
      const data=parseProfile(await f.text());
      if(!current()) return;
      setIncoming({data,local:snapshot()});
    } catch(e) { if(current()) setError(failure(e)); }
    finally{ if(current()) setBusy(false); }
  }
  async function run(){
    const current=job();
    setBusy(true); setError(''); report('');
    const written:(keyof Sections)[]=[];
    let writing=false;
    try {
      if(reading && incoming) {
        await restore({...incoming,selected},current,key=>written.push(key),()=>{
          writing=true;
          onWriting(true);
        });
        if(current()) report('Importen är klar. Ditt öppna projekt är kvar.');
      } else if(!reading && source) {
        const data=await createBackup(selected,projects.map(i=>source.projects[i]),cards.map(i=>source.references[i]),current);
        if(data && current()){
          download(data,'application/json','Studio 3.studio3-profile.json');
          report('Profilfilen är hämtad. På nästa enhet väljer du Projekt → Flytta profil → Läs profil.');
        }
      }
    } catch(e) { if(current()) setError(failure(e)); }
    finally {
      if(written.includes('projects')) {
        try { refresh(await listDrafts()); }
        catch { if(current()) setError(previous=>[previous,'Öppna Projekt på nytt för att visa dina kopior.'].filter(Boolean).join(' ')); }
      }
      if(writing) onWriting(false);
      if(current()) {
        finish([...completed,...written]);
        if(reading) pick(empty);
        setBusy(false);
      }
    }
  }
  const detail:Record<keyof Sections,string>=reading?{
    workshop:'Ersätter uppgifterna i den här webbläsaren. Kontrollera provmåtten med din maskin.',
    style:'Ersätter din sparade stil för AI-förslag.',
    favorites:(incoming?.data.favorites?.length ?? 0)+' favoriter slås ihop med dina befintliga.',
    projects:(incoming?.data.projects?.length ?? 0)+' nya projektkopior. Befintliga projekt bevaras.',
    references:(incoming?.data.references?.length ?? 0)+' nya kopior med etiketter och bildtexter.',
  }:{
    workshop:'Alla färger, storlekar, materialpriser och sparade kalibreringar.',
    style:'Färgpalett och egenskaper från dina valda bilder.',
    favorites:(source?.favorites ?? 0)+' markerade motiv.',
    projects:'Inkluderar det öppna projektet och egna plaggfoton i valda projekt.',
    references:'Inkluderar privata originalbilder, bildtexter, taggar och samlingar.',
  };

  return <div className={s.panel}>
    <div className={c.segments}>
      {['Spara profil','Läs profil'].map((label,i)=>
        <button key={label} aria-pressed={reading===!!i} disabled={busy}
          onClick={()=>switchTab(!!i)}>{label}</button>)}
    </div>
    <p>{reading ? 'Välj en lokal profilfil och granska innehållet före import.' :
      'Flytta dina val mellan enheter i en lokal fil på upp till 64 MB. Förvara filen privat. Den är okrypterad.'}</p>
    {!reading && warning && <p className={c.warn}>{warning}</p>}
    {reading && <>
      <input hidden type="file" accept=".json" aria-label="Läs Studio 3-profil" ref={file} disabled={busy}
        onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f) read(f);}}/>
      <button className={c.secondary} disabled={busy} onClick={()=>file.current?.click()}>
        <Upload size={16}/> Välj profilfil
      </button>
    </>}
    {sections.map(key=><div key={key} className={s.group}>
      <label className={s.choice}>
        <input type="checkbox" checked={selected[key]} disabled={busy||completed.includes(key)}
          onChange={e=>{pick({...selected,[key]:e.target.checked});setError(''); report('');}}/>
        <span><strong>{labels[key]}</strong><small>{detail[key]}</small></span>
      </label>
      {!reading && source && selected[key] && key==='projects' &&
        <Selection items={source.projects.map((p,i)=>p.name+(i?'':' · öppet'))} chosen={projects} toggle={chooseProjects} busy={busy}/>}
      {!reading && source && selected[key] && key==='references' &&
        <Selection items={source.references.map(r=>r.name)} chosen={cards} toggle={chooseCards} busy={busy}/>}
      {reading && (key==='projects' || key==='references') && <details className={s.list}>
        <summary>Granska innehåll</summary>
        {incoming?.data[key]?.map((item,i)=><p key={i}>{item.name}</p>)}
      </details>}
    </div>)}
    {!!completed.length && <p>Inläst · {names(completed)}</p>}
    {error && <p className={c.warn} role="alert">{error}</p>}
    <div role="status">{busy?'Arbetar lokalt…':status}</div>
    {(reading?!!incoming:!!source) && <button className={c.primary} disabled={busy || !enabled.length || hasEmpty}
        onClick={run}>{reading ? <><Upload size={16}/> Importera valda delar</> : <><Download size={16}/> Hämta profilfil</>}</button>}
    <small>AI-modeller och egna typsnitt installeras separat på varje dator. Sparade textkonturer följer med projektet.</small>
  </div>;
}
