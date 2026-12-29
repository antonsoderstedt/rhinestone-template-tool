import { useState } from 'react';
import { correctedPicture,type Picture } from '../ideas/pictures';
import type {Corner} from '../ideas/rectify';
import { rawSheet,recognize,scanSheet } from './fontScan';
import { holes } from '../project';
import type {LetterDesign} from './data';
import FontSheet from './FontSheet';
import c from '../Studio.module.css';

type Props={picture:Picture;design:LetterDesign;patch:(edit:Partial<LetterDesign>)=>void;close:()=>void};
export default function SheetImport(props:Props){
  const [picture,setPicture]=useState(props.picture);
  const [corners,setCorners]=useState<Corner[]>([]);
  const [threshold,setThreshold]=useState(128);
  const [polarity,setPolarity]=useState('auto');
  const [enhance,setEnhance]=useState(false);
  const [filter,setFilter]=useState(false);
  const [analysis,setAnalysis]=useState<ReturnType<typeof scanSheet>>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [guess,setGuess]=useState('');
  const [review,setReview]=useState(false);
  async function run(){
    setBusy(true);setError('');setGuess('');setAnalysis(undefined);
    try{
      const src=corners.length===4?await correctedPicture(props.picture,corners):picture;
      const raw=await rawSheet(src);
      const next=scanSheet(src,raw,threshold,polarity,enhance,filter);
      setPicture(next.result);setCorners([]);setAnalysis(next);
      if(next.rows.flat().length<=128)setGuess(recognize(next.rows,next.diameter));
    }catch(e){setError(String(e));}finally{setBusy(false);}
  }
  if(review&&analysis)return <FontSheet {...props} picture={analysis.result} suggestion={guess}
    initialWidth={Math.min(1200,Math.max(10,Math.round(analysis.result.scan!.widthPx*holes[props.design.ss]/analysis.diameter*10)/10))}
    close={()=>setReview(false)} done={props.close}/>;
  const count=analysis?.rows.flat().length;
  return <div className={c.stackSm}>
    <strong>Font Studio · Bildanalys</strong>
    <span>Vid snett foto, markera fyra hörn medurs från övre vänster på originalbilden.</span>
    <div style={{position:'relative'}}>
      <img alt="Alfabet för analys" src={picture.preview} style={{width:'100%',display:'block',cursor:'crosshair'}}
        onClick={e=>{
          if(busy||picture.correction||corners.length===4)return;
          const rect=e.currentTarget.getBoundingClientRect();
          setCorners([...corners,{x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height}]);setAnalysis(undefined);
        }}/>
      {corners.map((p,i)=><span key={i} style={{position:'absolute',left:p.x*100+'%',top:p.y*100+'%',background:'#6030ac',color:'white',padding:3,pointerEvents:'none'}}>{i+1}</span>)}
    </div>
    <button className={c.secondary} disabled={busy} onClick={()=>{setPicture(props.picture);setAnalysis(undefined);setCorners([]);}}>Återställ bild</button>
    <label className={c.input}>Tröskel · {threshold}
      <input type="range" disabled={busy} min={25} max={230} value={threshold} onChange={e=>{setThreshold(+e.target.value);setAnalysis(undefined);}}/>
    </label>
    <label><input type="checkbox" disabled={busy} checked={enhance} onChange={e=>{setEnhance(e.target.checked);setFilter(e.target.checked);setAnalysis(undefined);}}/> Ojämnt ljus eller låg kontrast</label>
    <label><input type="checkbox" disabled={busy} checked={filter} onChange={e=>{setFilter(e.target.checked);setAnalysis(undefined);}}/> Filtrera avvikande prickstorlekar</label>
    <select aria-label="Prickarnas färg" disabled={busy} value={polarity} onChange={e=>{setPolarity(e.target.value);setAnalysis(undefined);}}>
      <option value="auto">Automatisk kontrast</option><option value="light">Ljusa prickar</option><option value="dark">Mörka prickar</option>
    </select>
    <button className={c.primary} disabled={busy||(corners.length>0&&corners.length<4)} onClick={run}>{busy?'Analyserar…':'Analysera bild'}</button>
    {error&&<div className={c.warn}>{error}</div>}
    {analysis&&<>
      <span>{analysis.result.scan!.candidates.length} prickar · {analysis.rows.length} rader · {count} grupper</span>
      {analysis.filtered>0&&<span>{analysis.filtered} markeringar bortfiltrerade. Avmarkera filtret för att behålla dem.</span>}
      <span>Kontrollera teckenförslaget. Du kan skriva för hand i nästa steg.</span>
      <textarea aria-label="Teckenförslag" value={guess} onChange={e=>setGuess(e.target.value)}/>
      {['ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz','0123456789'].filter(s=>s.length===count).map(s=>
        <button className={c.secondary} key={s} onClick={()=>{
          let start=0;
          setGuess(analysis.rows.map(row=>{const part=s.slice(start,start+row.length);start+=row.length;return part;}).join('\n'));
        }}>Använd ordning {s[0]}–{s.at(-1)}</button>)}
      <button className={c.primary} onClick={()=>setReview(true)}>Granska och justera</button>
    </>}
    <button className={c.secondary} onClick={props.close}>Avbryt</button>
  </div>;
}
