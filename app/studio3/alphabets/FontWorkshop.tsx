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
  return {character:g.character,points:g.points.map(p=>({x:p.x-left,y:p.y}))};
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
  const samples=glyphs.filter(g=>/^[A-Z]$/.test(g.character)).slice(0,6);
  const target=samples.map(height).sort((a,b)=>a-b)[Math.floor(samples.length/2)]||0;
  let chosen=face;
  if(face==='auto'){
    const matches=originalFaces.map(f=>{
      try{
        const refs=originalGlyphs(f.id,ss,samples.map(g=>g.character).join(''));
        const score=refs.reduce((sum,g,i)=>sum+Math.abs(Math.log(g.points.length/samples[i].points.length))+
          Math.abs(Math.log((height(g)+d)/(height(samples[i])+d))),0);
        return {id:f.id,score};
      }catch{return {id:f.id,score:Infinity};}
    });
    chosen=matches.sort((a,b)=>a.score-b.score)[0].id;
  }
  const result:LetterGlyph[]=[];
  for(const character of requested){
    const base=[...glyphs,...result].find(g=>g.character===character.normalize('NFD')[0]);
    if(base&&/[ÅÄÖåäö]/.test(character)){
      result.push(normalize({character,points:nordicMarks(base.points,character,d)}));
    }else{
      const ref=originalGlyphs(chosen,ss,character)[0];
      if(!ref||ref.character!==character)throw Error('Saknar grundform för '+character);
      const cap=height(originalGlyphs(chosen,ss,'H')[0]);
      const factor=Math.min(3,Math.max(1,target/Math.max(cap,d)));
      result.push(normalize(originalGlyphs(chosen,ss,character,factor)[0]));
    }
  }
  return result;
}

function Editor({design,patch,close}:{close:()=>void}&Props){
  const [history,setHistory]=useState([design.glyphs]);
  const [index,setIndex]=useState(0);
  const [letter,setLetter]=useState(0);
  const [mode,setMode]=useState('move');
  const [selected,select]=useState(-1);
  const [all,setAll]=useState(false);
  const [keys,setKeys]=useState('');
  const [face,setFace]=useState('auto');
  const [error,setError]=useState('');
  const draft=history[index],g=draft[letter]??draft[0],d=holes[design.ss];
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
    edit(draft.map(a=>a===g||all?{...a,points:a.points.map(p=>({x:p.x+dx,y:p.y+dy}))}:a));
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
    <div className={c.cols}>{['move','add','delete'].map((v,i)=>
      <button key={v} className={mode===v?c.primary:c.secondary} onClick={()=>{setMode(v);select(-1);}}>{['Flytta','Lägg till','Ta bort'][i]}</button>)}</div>
    {mode==='move'&&<span>{selected<0?'Välj en sten.':'Klicka på den nya platsen.'}</span>}
    <svg style={{width:'100%',height:260,background:'#191928',cursor:'crosshair'}} viewBox={[x,y,width,h].join(' ')}
      onClick={e=>{
        const matrix=e.currentTarget.getScreenCTM();
        if(!matrix)return;
        const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        const hit=g.points.findIndex(p=>Math.hypot(p.x-q.x,p.y-q.y)<=d/2);
        const point={x:q.x,y:q.y};
        if(mode==='add')replace([...g.points,point]);
        else if(mode==='delete'&&hit>=0)replace(g.points.filter((_,i)=>i!==hit));
        else if(mode==='move'){
          if(selected<0)select(hit);
          else replace(g.points.map((p,i)=>i===selected?point:p));
        }
      }}>
      <path d={`M${x} 0h${width}`} stroke="#fd427b" strokeWidth={d/10}/>
      {g.points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={d/2} fill={i===selected?'#ffaf43':'white'}/>)}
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
        <option value="auto">Matcha höjd och antal stenar</option>
        {originalFaces.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}
      </select>
      <button className={c.secondary} onClick={()=>{
        try{
          const next=propose({...design,glyphs:draft},keys,face);
          setLetter(draft.length);edit([...draft,...next]);
        }catch(e){setError(String(e));}
      }}>Visa förslag</button>
    </details>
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
          const pairs=opticalPairs(design.word,glyphs,design.factor,holes[ss],tracking,gap);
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
