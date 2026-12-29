import {styleDistance} from '@/src/lib/rhinestone-engine/studio3/fontMatching';
import {opticalPairs} from '@/src/lib/rhinestone-engine/studio3/fontProof';
import {useState} from 'react';
import {nordicMarks,type LetterGlyph} from '@/src/lib/rhinestone-engine/studio3/alphabet';
import {originalFaces,originalGlyphs} from '@/src/lib/rhinestone-engine/studio3/originals';
import {holes,gap} from '../project';
import {download} from '../storage';
import {loadAlphabet} from './source';
import type {LetterDesign} from './data';
import {inspectGlyphs} from './fontPackage';
import c from '../Studio.module.css';

type Props={design:LetterDesign;patch:(d:Partial<LetterDesign>)=>void};
const prefix='studio3.font.v1.';
function names(){
  try{return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)).sort();}
  catch{return [];}
}
function normalize(g:LetterGlyph){
  const left=Math.min(...g.points.map(p=>p.x));
  return {character:g.character,points:g.points.map(p=>({...p,x:p.x-left,y:p.y}))};
}
function height(g:LetterGlyph){
  const ys=g.points.map(p=>p.y);
  return Math.max(...ys)-Math.min(...ys);
}
function propose(design:LetterDesign,keys:string,face:string){
  const {ss,glyphs}=design;
  const d=holes[ss];
  const requested=[...new Set(keys.normalize('NFC'))].filter(k=>!glyphs.some(g=>g.character===k));
  if(!requested.length||glyphs.length+requested.length>128)throw Error('Välj saknade tecken. Högst 128 per alfabet.');
  const samples=glyphs.filter(g=>/^[a-zA-Z0-9]$/.test(g.character)&&height(g)>0).slice(0,24);
  let chosen=face;
  let match='';
  if(face==='auto'&&samples.length){
    const matches=originalFaces.map(f=>{
      try{
        const refs=originalGlyphs(f.id,ss,samples.map(g=>g.character).join(''));
        const scores=samples.map(g=>{
          const other=refs.find(r=>r.character===g.character);
          return other?styleDistance(g.points,other.points,d):Infinity;
        });
        return {id:f.id,label:f.label,score:scores.reduce((a,b)=>a+b,0)/scores.length};
      }catch{return {id:f.id,label:f.label,score:Infinity};}
    }).sort((a,b)=>a.score-b.score);
    if(Number.isFinite(matches[0].score)){
      chosen=matches[0].id;
      match=matches[0].label+' · '+samples.length+' jämförda tecken'+
        (matches[1].score-matches[0].score<.08||matches[0].score>.8||samples.length<3?' · osäker matchning':'');
    }
  }
  function factorFor(character:string){
    const category=(k:string)=>/[a-z]/.test(k)?1:/[A-Z]/.test(k)?2:3;
    const relevant=samples.filter(g=>category(g.character)===category(character));
    const ratios=(relevant.length?relevant:samples).map(g=>{
      const ref=originalGlyphs(chosen,ss,g.character)[0];
      return height(g)/Math.max(d,height(ref));
    }).sort((a,b)=>a-b);
    return Math.max(1,Math.min(3,ratios[Math.floor(ratios.length/2)]??1));
  }
  const result:LetterGlyph[]=[];
  for(const character of requested){
    const base=[...glyphs,...result].find(g=>g.character===character.normalize('NFD')[0]);
    if(base&&/[ÅÄÖåäö]/.test(character)){
      result.push(normalize({character,points:nordicMarks(base.points,character,Math.max(d,...base.points.map(p=>holes[p.ss??ss])))}));
    }else{
      if(chosen==='auto')throw Error('Välj en grundform. Det saknas jämförbara tecken för den här storleken.');
      const ref=originalGlyphs(chosen,ss,character)[0];
      if(!ref||ref.character!==character)throw Error('Saknar grundform för '+character);
      const factor=factorFor(character);
      result.push(normalize(originalGlyphs(chosen,ss,character,factor)[0]));
    }
  }
  return {result,match};
}

function Editor({design,patch,close}:{close:()=>void}&Props){
  const [history,setHistory]=useState([design.glyphs]);
  const [index,setIndex]=useState(0);
  const [letter,setLetter]=useState(0);
  const [mode,setMode]=useState('move');
  const [selected,select]=useState(-1);
  const [all,setAll]=useState(false);
  const [keys,setKeys]=useState('');
  const [match,setMatch]=useState('');
  const [brush,setBrush]=useState(design.ss);
  const [face,setFace]=useState('auto');
  const [error,setError]=useState('');
  const draft=history[index],g=draft[letter]??draft[0],d=Math.max(holes[design.ss],...g.points.map(p=>holes[p.ss??design.ss]));
  const added=draft.slice(design.glyphs.length);
  const xs=g.points.map(p=>p.x),ys=g.points.map(p=>p.y);
  const x=Math.min(0,...xs)-2*d,y=Math.min(0,...ys)-2*d;
  const width=Math.max(...xs)-x+2*d,h=Math.max(0,...ys)-y+2*d;
  function edit(next:LetterGlyph[]){
    const stack=[...history.slice(0,index+1),next].slice(-40);
    setHistory(stack);setIndex(stack.length-1);select(-1);setError('');
  }
  function replace(points:LetterGlyph['points']){
    if(points.length)edit(draft.map(a=>a===g?{...g,points}:a));
  }
  function shift(dx:number,dy:number){
    edit(draft.map(a=>a===g||all?{...a,points:a.points.map(p=>({...p,x:p.x+dx,y:p.y+dy}))}:a));
  }
  const normalized=draft.map(normalize);
  let issue='';
  try{
    const bad=inspectGlyphs(normalized,design.ss);
    if(bad.length)issue='För tätt i '+bad.join(' ');
  }catch(e){issue=String(e);}
  return <div className={c.stackSm}>
    <strong>Redigera · {g.character} · {g.points.length} stenar</strong>
    <select aria-label="Redigera tecken" value={draft.indexOf(g)} onChange={e=>{setLetter(+e.target.value);select(-1);}}>
      {draft.map((a,i)=><option key={a.character} value={i}>{a.character} {i>=design.glyphs.length?'· genererad':''}</option>)}
    </select>
    <label className={c.input}>Storlek för nya eller valda stenar
      <select value={brush} onChange={e=>setBrush(e.target.value)}>
        {Object.keys(holes).map(id=><option key={id} value={id}>{id} · {holes[id]} mm · {g.points.filter(p=>(p.ss??design.ss)===id).length} st</option>)}
      </select>
    </label>
    <div className={c.cols}>{['move','add','delete','resize'].map((v,i)=>
      <button key={v} className={mode===v?c.primary:c.secondary} onClick={()=>{setMode(v);select(-1);}}>{['Flytta','Lägg till','Ta bort','Byt storlek'][i]}</button>)}</div>
    {mode==='resize'&&<span>Klicka på stenar för att ge dem storleken {brush}.</span>}
    {mode==='move'&&<span>{selected<0?'Välj en sten.':'Klicka på den nya platsen.'}</span>}
    <svg style={{width:'100%',height:260,background:'#191928',cursor:'crosshair'}} viewBox={[x,y,width,h].join(' ')}
      onClick={e=>{
        const matrix=e.currentTarget.getScreenCTM();
        if(!matrix)return;
        const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        const hit=g.points.findIndex(p=>Math.hypot(p.x-q.x,p.y-q.y)<=holes[p.ss??design.ss]/2);
        const point={x:q.x,y:q.y};
        if(mode==='add')replace([...g.points,{...point,ss:brush}]);
        else if(mode==='resize'&&hit>=0)replace(g.points.map((p,i)=>i===hit?{...p,ss:brush}:p));
        else if(mode==='delete'&&hit>=0)replace(g.points.filter((_,i)=>i!==hit));
        else if(mode==='move'){
          if(selected<0)select(hit);
          else replace(g.points.map((p,i)=>i===selected?{...p,...point}:p));
        }
      }}>
      <path d={`M${x} 0h${width}`} stroke="#fd427b" strokeWidth={d/10}/>
      {g.points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={holes[p.ss??design.ss]/2} fill={i===selected?'#ffaf43':p.ss&&p.ss!==design.ss?'#75e4ee':'white'}/>)}
    </svg>
    <label><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Justera alla tecken mot baslinjen</label>
    <div className={c.cols}>
      <button className={c.secondary} onClick={()=>shift(0,-.2)}>Upp 0,2 mm</button>
      <button className={c.secondary} onClick={()=>shift(0,.2)}>Ned 0,2 mm</button>
    </div>
    <div className={c.cols}>
      <button aria-label="Ångra teckenändring" className={c.secondary} disabled={!index} onClick={()=>{setIndex(index-1);select(-1);}}>Ångra</button>
      <button aria-label="Gör om teckenändring" className={c.secondary} disabled={index===history.length-1} onClick={()=>{setIndex(index+1);select(-1);}}>Gör om</button>
    </div>
    <details><summary>Komplettera alfabetet</summary>
      <p>Saknas · {Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZÅÄÖabcdefghijklmnopqrstuvwxyzåäö0123456789').filter(k=>!draft.some(a=>a.character===k)).join(' ')||'Inga'}</p>
      <label className={c.input}>Skapa förslag<input maxLength={128} value={keys} onChange={e=>setKeys(e.target.value)} placeholder="ÅÄÖ"/></label>
      <select aria-label="Grundform" value={face} onChange={e=>setFace(e.target.value)}>
        <option value="auto">Matcha form, proportioner och täthet</option>
        {originalFaces.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}
      </select>
      <button className={c.secondary} onClick={()=>{
        try{
          const {result:next,match:info}=propose({...design,glyphs:draft},keys,face);
          setMatch(info);setLetter(draft.length);edit([...draft,...next]);
        }catch(e){setError(String(e));}
      }}>Visa förslag</button>
    </details>
    {match&&added.length>0&&<span>Föreslagen stil · {match}</span>}
    {added.length>0&&<span>Genererade förslag · {added.map(a=>a.character).join(' ')}</span>}
    {(issue||error)&&<div className={c.warn}>{issue||error}</div>}
    <button className={c.primary} disabled={!!issue} onClick={()=>{patch({glyphs:normalized});close();}}>Godkänn ändringar {added.length?'och förslag':''}</button>
    <button className={c.secondary} onClick={close}>Avbryt</button>
  </div>;
}

export default function FontWorkshop({design,patch}:Props){
  const [name,setName]=useState('Studio '+design.ss);
  const [saved,setSaved]=useState<string[]>([]);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [editing,setEditing]=useState(false);
  const {ss,tracking,glyphs}=design;
  if(editing&&glyphs.length)return <Editor design={design} patch={patch} close={()=>setEditing(false)}/>;
  return <div className={c.stackSm}>
    <details onToggle={e=>{if(e.currentTarget.open)setSaved(names());}}>
      <summary>Mina alfabet · i den här webbläsaren</summary>
      {!saved.length&&<p>Inga sparade alfabet.</p>}
      {saved.map(key=><button key={key} className={c.secondary} onClick={()=>{
        try{
          if(glyphs.length&&!window.confirm('Ersätta alfabetet i arbetsytan?'))return;
          const data=loadAlphabet(localStorage.getItem(prefix+key)??'');
          patch({...data,word:data.glyphs.slice(0,6).map(g=>g.character).join('')});setName(key);setStatus('');
        }catch(e){setStatus(String(e));}
      }}>{key}</button>)}
    </details>
    {glyphs.length>0&&<>
      <button className={c.secondary} onClick={()=>setEditing(true)}>Redigera och komplettera alfabet</button>
      {design.layout==='word'&&<button className={c.secondary} onClick={()=>{
        try{
          const pairs=opticalPairs(design.word,glyphs,design.factor,Math.max(holes[ss],...glyphs.flatMap(g=>g.points.map(p=>holes[p.ss??ss]))),tracking,gap);
          patch({pairs});setStatus('Teckenavstånden gäller ordet i Studio 3. Kontrollera förhandsvisningen.');
        }catch(e){setStatus(String(e));}
      }}>Anpassa bokstavspar i ordet</button>}
      <label className={c.input}>Typsnittsnamn<input value={name} maxLength={40} onChange={e=>setName(e.target.value)}/></label>
      <button className={c.secondary} disabled={!name.trim()} onClick={()=>{
        try{
          const key=prefix+name.trim();
          if(localStorage.getItem(key)&&!window.confirm('Skriv över '+name+'?'))return;
          const data=JSON.stringify({type:'studio3-alphabet-1',ss,tracking,glyphs});
          loadAlphabet(data);localStorage.setItem(key,data);setSaved(names());setStatus('Sparat lokalt.');
        }catch(e){setStatus(String(e));}
      }}>Spara i Mina alfabet</button>
      <button className={c.primary} disabled={busy} onClick={async()=>{
        setBusy(true);setStatus('');
        try{
          const {fontPackage}=await import('./fontPackage');
          const out=await fontPackage(design,name.trim());
          download(out.bytes,'application/zip',name.trim()+'.zip');
          setStatus(out.warnings.join(' · ')||'ZIP skapad med båda fonterna. Provskär före produktion.');
        }catch(e){setStatus(String(e));}finally{setBusy(false);}
      }}>{busy?'Kontrollerar…':'Exportera alfabet · ZIP'}</button>
    </>}
    {status&&<div role="status">{status}</div>}
  </div>;
}
