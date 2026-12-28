import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Download, Upload } from 'lucide-react';
import { listReferences, type Reference } from '../ideas/board';
import { readStyleProfile } from '../ideas/styleProfile';
import { useJob } from '../jobs';
import { fills, shapes, type Project } from '../project';
import { download, listDrafts, readableDraft, type Draft } from '../storage';
import { checkSize, parseProfile, type Portable } from './file';
import { createBackup, favoriteIds, restore, snapshot, type Sections } from './transfer';
import { savedBoards, savedTechniques } from './collections';
import { loadSources, portableSources, type SourceNote } from '../sources/data';
import { garmentName } from '../preview/ground';
import { listOwnGarments, type OwnGarment } from './garments';
import c from '../Studio.module.css';
import s from './Profile.module.css';

const labels = {
  sources:'Teknikbibliotek',
  workshop:'Lager, priser och provmått', style:'Personlig stil', favorites:'Biblioteksfavoriter',
  projects:'Projekt', garments:'Mina plagg', references:'Inspirationsbilder', boards:'Pinterest-tavlor', techniques:'Teknikfavoriter',
};
const keys=Object.keys(labels) as (keyof Sections)[];
const empty:Sections={workshop:false,style:false,favorites:false,projects:false,garments:false,references:false,boards:false,techniques:false,sources:false};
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

type Props={p:Project; refresh:(d:Draft[])=>void; onWriting:(active:boolean)=>void;initialRead?:boolean};
function revisions(rows: Draft[]) {
  return JSON.stringify(rows.map(({key,revision,changed})=>[key,revision,changed]).sort(([a],[b])=>String(a).localeCompare(String(b))));
}
type Source={revisions?:string; projects:Project[];garments:OwnGarment[];references:Reference[];favorites:number;style:boolean;boards:number;techniques:number;sources:number;shown:SourceNote[]};
type Import={data:Portable;local:ReturnType<typeof snapshot>};

const subscribe=()=>()=>{};
const localOrigin=()=>location.protocol==='http:' && ['localhost','127.0.0.1'].includes(location.hostname) &&
  ['3031','3033'].includes(location.port) ? location.host : '';
const sourceUrl='http://localhost:3033/studio3?tool=profile-export';
const dockUrl='http://localhost:3031/studio3?tool=profile-import';

function MoveGuide({reading,openRead,busy}:{reading:boolean;openRead:()=>void;busy:boolean}) {
  const host=useSyncExternalStore(subscribe,localOrigin,()=>'');
  if(!host) return null;
  const source=host.endsWith(':3033');
  return <section className={s.guide} aria-label="Flytta till Dock">
    <strong>Från gamla studion till Dock</strong>
    <small>Du är på {host}. Adresserna har separat lagring. Använd samma Chrome-profil som tidigare.</small>
    <ol>
      <li>
        {source ? <strong>Spara här</strong> : <a href={sourceUrl} target="_blank" rel="noopener noreferrer">Öppna Spara profil på 3033 ↗</a>}
        <div>Markera Projekt och de andra delar du vill ta med. Välj Hämta profilfil.</div>
      </li>
      <li>
        {host!=='localhost:3031' ? <a href={dockUrl} target="_blank" rel="noopener noreferrer">Öppna Läs profil i Dock på 3031 ↗</a> :
          reading ? <strong>Läs här i Dock</strong> : <button className={c.link} disabled={busy} type="button" onClick={openRead}>Läs profil här i Dock</button>}
        <div>Välj filen, markera önskade delar och klicka på Importera valda delar.</div>
      </li>
    </ol>
    <small>Projekt och bilder blir egna kopior. Originalen finns kvar. Ingen synkronisering sker.</small>
  </section>;
}

export default function PortableProfile({p,refresh,onWriting,initialRead=false}:Props) {
  const [reload,readAgain]=useState(0);
  const [source,setSource]=useState<Source>();
  const [warning,warn]=useState('');
  const [reading,setReading]=useState(initialRead);
  const [incoming,setIncoming]=useState<Import>();
  const [selected,pick]=useState<Sections>({...empty,workshop:!initialRead});
  const [projects,chooseProjects]=useState<number[]>([]);
  const [garments,chooseGarments]=useState<number[]>([]);
  const [cards,chooseCards]=useState<number[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [status,report]=useState('');
  const [completed,finish]=useState<(keyof Sections)[]>([]);
  const file=useRef<HTMLInputElement>(null);
  const job=useJob(p);

  useEffect(()=>{
    // Re-read every database on return to Save, including after a
    // partial import. Discard late results from a previous visit to this tab.
    if(reading) return;
    let stop=false;
    Promise.allSettled([listDrafts(),listReferences(),listOwnGarments()]).then(([drafts,board,wardrobe])=>{
      if(stop) return;
      const unavailable:string[]=[];
      const projects=[p];
      if(drafts.status==='fulfilled') {
        const current=JSON.stringify(p);
        let found=false;
        for(const row of drafts.value) {
          if(!readableDraft(row)){if(!unavailable.includes('oläsbara utkast')) unavailable.push('oläsbara utkast');continue;}
          if(!found && current===JSON.stringify(row.project)) found=true;
          else projects.push(row.project);
        }
      } else unavailable.push('sparade projekt');
      if(board.status==='rejected') unavailable.push('inspirationsbilder');
      if(wardrobe.status==='rejected') unavailable.push('Mina plagg');
      let favorites=0,boards=0,techniques=0;
      let shown:SourceNote[]=[];
      try { shown=portableSources(loadSources()); } catch { unavailable.push('teknikbiblioteket'); }
      try { favorites=favoriteIds().length; } catch { unavailable.push('biblioteksfavoriter'); }
      try { boards=savedBoards().length; } catch { unavailable.push('Pinterest-tavlor'); }
      try { techniques=savedTechniques().length; } catch { unavailable.push('teknikfavoriter'); }
      const references=board.status==='fulfilled' ? board.value : [];
      const garments=wardrobe.status==='fulfilled' ? wardrobe.value.items.map(row=>row.garment) : [];
      chooseProjects(projects.map((_,i)=>i));
      chooseGarments(garments.map((_,i)=>i));
      chooseCards(references.map((_,i)=>i));
      setSource({revisions:drafts.status==='fulfilled'?revisions(drafts.value):undefined,projects,garments,references,favorites,style:!!readStyleProfile(),boards,techniques,sources:shown.length,shown});
      warn([unavailable.length ? 'Kunde inte läsa '+unavailable.join(' och ')+'.' : '',
        wardrobe.status==='fulfilled' ? wardrobe.value.warning : ''].filter(Boolean).join(' '));
    });
    return ()=>{stop=true;};
  },[p,reading,reload]);

  const enabled=keys.filter(key=>selected[key]);
  const sections=keys.filter(key=>reading? incoming?.data[key]!==undefined :
    key==='workshop' || (key==='projects' || key==='references' || key==='garments' ? source?.[key].length : source?.[key]));
  const hasEmpty=!reading && ((selected.projects && !projects.length) || (selected.references && !cards.length) || (selected.garments && !garments.length));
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
        const data=await createBackup(selected,projects.map(i=>source.projects[i]),cards.map(i=>source.references[i]),current,
          garments.map(i=>source.garments[i]),source.shown);
        if (selected.projects && source.revisions !== undefined && data && current()) {
          const latest = await listDrafts();
          if (!current()) return;
          if (source.revisions !== revisions(latest)) {
            // The selection uses indexes. Never apply the old indexes to a different list.
            setSource(undefined);
            pick({...empty, projects: true});
            readAgain(n=>n+1);
            throw Error('Sparade projekt ändrades i en annan flik. Kontrollera de nya versionerna och välj på nytt vad som ska följa med.');
          }
        }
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
    garments:(incoming?.data.garments?.length ?? 0)+' nya plaggkopior. Befintliga plagg och projekt bevaras.',
    references:(incoming?.data.references?.length ?? 0)+' nya kopior med samlingar, källänkar och kopplade tekniker.',
    boards:(incoming?.data.boards?.length ?? 0)+' länkar. Befintliga namn på samma tavla behålls.',
    sources:(incoming?.data.sources?.length ?? 0)+' källor. Dina befintliga anteckningar på samma tavla behålls.',
    techniques:(incoming?.data.techniques?.length ?? 0)+' tekniker. Dubbletter hoppas över.',
  }:{
    workshop:'Alla färger, storlekar, materialpriser och sparade kalibreringar.',
    style:'Färgpalett och egenskaper från dina valda bilder.',
    favorites:(source?.favorites ?? 0)+' markerade motiv.',
    projects:'Inkluderar det öppna projektet och egna plaggfoton i valda projekt.',
    garments:'Tar med valda plagg, mått, etiketter och privata plaggfoton.',
    references:'Inkluderar privata originalbilder, bildtexter, taggar, samlingar, källänkar och kopplade tekniker.',
    boards:(source?.boards ?? 0)+' sparade tavellänkar med namn. Inga bilder hämtas.',
    sources:(source?.sources ?? 0)+' källor med privata länkar, tavlor, texter, bildnamn, tidsangivelser och inställningar. Bildfiler och lokala bildkopplingar ingår inte.',
    techniques:(source?.techniques ?? 0)+' egna tekniker med form, fyllning, storlek och färg.',
  };

  return <div className={s.panel}>
    <MoveGuide reading={reading} openRead={()=>switchTab(true)} busy={busy}/>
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
      {!reading && source && selected[key] && key==='garments' &&
        <Selection items={source.garments.map(garmentName)} chosen={garments} toggle={chooseGarments} busy={busy}/>}
      {reading && key==='garments' && <details className={s.list}>
        <summary>Granska innehåll</summary>
        {incoming?.data.garments?.map((item,i)=><p key={i}>{garmentName(item)}</p>)}
      </details>}
      {!reading && source && selected[key] && key==='references' &&
        <Selection items={source.references.map(r=>r.name)} chosen={cards} toggle={chooseCards} busy={busy}/>}
      {reading && (key==='projects' || key==='references') && <details className={s.list}>
        <summary>Granska innehåll</summary>
        {incoming?.data[key]?.map((item,i)=><p key={i}>{item.name}</p>)}
      </details>}
      {key==='sources' && <details className={s.list}>
        <summary>Granska källor</summary>
        {(reading?incoming?.data.sources:source?.shown)?.map((note,i)=><p key={i}>{note.board} · {note.url} · {note.title} · {note.format} · {note.tags} · {note.notes}
          {note.frames.map((f,j)=><span key={j}> · {f.index} · {f.seconds} s · {f.title}</span>)}
          {note.technique&&<span> · {shapes[note.technique.shape]} · {fills[note.technique.style]} · {note.technique.ss} · {note.technique.width} mm · {note.technique.extra} mm · {note.technique.color} · {note.technique.accent}</span>}</p>)}
      </details>}
      {reading && (key==='boards' || key==='techniques') && <details className={s.list}>
        <summary>Granska innehåll</summary>
        {key==='boards' ? incoming?.data.boards?.map(board=><p key={board.url}>{board.name} · {board.url}</p>) :
          incoming?.data.techniques?.map((t,i)=><p key={i}>{shapes[t.shape]} · {fills[t.style]} · {t.width} mm · {t.ss}</p>)}
      </details>}
    </div>)}
    {!!completed.length && <p>Inläst · {names(completed)}</p>}
    {error && <p className={c.warn} role="alert">{error}</p>}
    <div role="status">{busy?'Arbetar lokalt…':status}</div>
    {(reading?!!incoming:!!source) && <button className={c.primary} disabled={busy || !enabled.length || hasEmpty}
        onClick={run}>{reading ? <><Upload size={16}/> Importera valda delar</> : <><Download size={16}/> Hämta profilfil</>}</button>}
    <small>AI-modeller och egna typsnitt installeras separat på varje dator. Sparade textkonturer följer med projektet.</small>
    <small>För förinstallerade tavlor kan du även välja Bibliotek → Inspiration → Pinterest → Spara länkar som fil och sedan Läs in tavlor på den nya adressen.</small>
  </div>;
}
