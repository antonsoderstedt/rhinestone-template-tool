import { useMemo, useState } from 'react';
import {assignSize} from '@/src/lib/rhinestone-engine/studio3/fontMatching';
import {commonBaseline,letterCuts} from '@/src/lib/rhinestone-engine/studio3/fontAnalysis';
import { rowCuts, sheetRows } from '@/src/lib/rhinestone-engine/studio3/fontSheet';
import type { Picture } from '../ideas/pictures';
import { NumberBox } from '../Inspector';
import { holes } from '../project';
import type { LetterDesign } from './data';
import { makeGlyphs, partitions, pictureDots } from './source';
import { mm } from './Preview';
import c from '../Studio.module.css';
import m from './Letters.module.css';

type Props = {
  picture: Picture; suggestion:string; initialWidth:number; done:()=>void;
  design: LetterDesign;
  patch: (edit: Partial<LetterDesign>) => void;
  close: () => void;
};
type Guides = Record<number, { baseline?: number; edges?: number[] }>;
const message = (error: unknown) => error instanceof Error ? error.message : 'Kontrollera bilden.';

export default function FontSheet({ suggestion,initialWidth,done,picture, design, patch, close }: Props) {
  const { ss, glyphs } = design;
  const [text, setText] = useState(suggestion);
  const [width, setWidth] = useState(initialWidth);
  const [manual, setManual] = useState<number[] | null>(null);
  const [guides, setGuides] = useState<Guides>({});
  const [zoom, setZoom] = useState(1);
  const [original, setOriginal] = useState(false);
  const [removed,setRemoved]=useState<number[]>([]);
  const [extra,setExtra]=useState<{x:number;y:number}[]>([]);
  const [edit,setEdit]=useState(false);
  const scan = picture.scan;
  const d = holes[ss];
  const [mixed,setMixed]=useState(false);
  const [allowed,setAllowed]=useState<string[]>([ss,ss==='SS6'?'SS10':'SS6']);
  const [brush,setBrush]=useState(ss);
  const [fixed,setFixed]=useState<Record<number,string>>({});
  const [paint,setPaint]=useState(false);
  const height = scan ? width * scan.heightPx / scan.widthPx : 0;
  const count = text.split('\n').length;
  const source = useMemo(() => {
    try {
      const excluded=new Set(removed);
      const points = pictureDots(picture, width, ss, true, 0, false)
        .map((p,index)=>{
          const raw=scan!.candidates[index];
          const best=assignSize(raw.diameter*width/scan!.widthPx,holes,allowed);
          const id=mixed?(fixed[index]??best.ss??ss):ss;
          return {...p,index,...(mixed?{ss:id}:{}),uncertain:!(mixed&&fixed[index])&&(mixed?best.uncertain:raw.uncertain)};
        }).filter(p=>!excluded.has(p.index));
      points.push(...extra.map((p,i)=>({x:p.x*width,y:p.y*width,index:-i-1,uncertain:false,...(mixed?{ss:fixed[-i-1]??allowed[0]}:{})})));
      if(points.length>12000)throw Error('För många stenar.');
      return { points, cuts: rowCuts(points, height, count), issue: '' };
    } catch (e) {
      return { points: [], cuts: [], issue: message(e) };
    }
  }, [picture, width, height, count, removed, extra,scan,mixed,allowed,ss,fixed]);
  const cuts = manual ?? source.cuts;
  const review = useMemo(() => {
    try {
      const rows = sheetRows(text, source.points, cuts, d,p=>holes[p.ss??ss]).map((row, i) => {
        const edges=guides[i]?.edges ?? letterCuts(row.points,Array.from(row.keys).length,width,d) ?? partitions(row.keys,width,row.points,ss);
        return {...row,edges,baseline:guides[i]?.baseline ?? Math.min(row.bottom,commonBaseline(row.points,edges,d))};
      });
      let next = glyphs;
      for (const [i, r] of rows.entries()) {
        try {
          next = makeGlyphs(r.keys, r.points, r.edges, r.baseline, ss, next);
        } catch (e) {
          return { rows, next: null, issue: 'Rad ' + (i + 1) + ' · ' + message(e) };
        }
      }
      return { rows, next, issue: '' };
    } catch (e) {
      return { rows: [], next: null, issue: message(e) };
    }
  }, [cuts, d, glyphs, guides, source.points, ss, text, width]);
  const replaced = glyphs.filter(g => text.normalize('NFC').includes(g.character));
  const uncertain = source.points.filter(p=>p.uncertain).length;
  const issue = source.issue || (text && review.issue);
  function reset() {
    setManual(null);
    setGuides({});
  }
  return (
    <div className={c.stackSm}>
      <strong>Font Studio · Prickat alfabet</strong>
      <label className={c.input}>
        Skriv tecknen i bildens ordning. Byt rad på samma ställen som i bilden.
        <textarea rows={3} maxLength={192} placeholder={'ABCDEF\nabcdef'} value={text}
          spellCheck={false} onChange={e => { setText(e.target.value); reset(); }} />
      </label>
      <NumberBox label="Hela bildens bredd inklusive marginaler (mm)" min={10} max={1200}
        value={width} onChange={n => { setWidth(n); reset(); }} />
      <span className={m.info}>Kontrollera bredden före import. Bredden uppskattas från prickarnas mediandiameter och vald hålstorlek. Grundstorlek {ss}.</span>
      <label><input type="checkbox" checked={mixed} onChange={e=>{setMixed(e.target.checked);setPaint(false);}}/> Blandade storlekar</label>
      {mixed&&<>
        <span>Ange bildens verkliga bredd. Välj vilka hålprofiler som finns i förlagan. Orange markeringar behöver granskas.</span>
        {Object.keys(holes).map(id=><label key={id}><input type="checkbox" checked={allowed.includes(id)}
          disabled={allowed.length===1&&allowed.includes(id)}
          onChange={e=>{const next=e.target.checked?[...allowed,id]:allowed.filter(k=>k!==id);setAllowed(next);setFixed({});setBrush(next[0]);}}/>
          {id} · {holes[id]} mm · {source.points.filter(p=>p.ss===id).length} st</label>)}
        <label><input type="checkbox" checked={paint} onChange={e=>{setPaint(e.target.checked);setEdit(false);setOriginal(false);}}/> Klicka på en sten för att ändra storlek</label>
        <select aria-label="Storlek på markerad sten" value={brush} onChange={e=>setBrush(e.target.value)}>
          {allowed.map(id=><option key={id}>{id}</option>)}
        </select>
        <button className={c.secondary} onClick={()=>setFixed({})}>Återgå till automatisk storlek</button>
      </>}
      {height > 0 && <>
        <div className={c.cols}>
          <button className={c.secondary} onClick={() => setOriginal(!original)}>
            {original ? 'Visa markeringar' : 'Visa original'}
          </button>
          <button className={c.secondary} onClick={() => setZoom(zoom === 4 ? 1 : zoom * 2)}>
            Zoom {zoom}× → {zoom === 4 ? 1 : zoom * 2}×
          </button>
        </div>
        <div style={{ maxHeight: 390, overflow: 'auto' }}>
          <svg onClick={e=>{
              const matrix=e.currentTarget.getScreenCTM();
              if(!matrix||(!edit&&!paint)||original)return;
              const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
              const hit=source.points.find(p=>Math.hypot(p.x-q.x,p.y-q.y)<=holes[p.ss??ss]/2);
              if(paint){if(hit)setFixed({...fixed,[hit.index]:brush});return;}
              if(!hit)setExtra([...extra,{x:q.x/width,y:q.y/width}]);
              else if(hit.index<0){
                const updated:Record<number,string>={};
                for(const [key,value] of Object.entries(fixed)){
                  const id=Number(key);
                  if(id!==hit.index)updated[id<hit.index?id+1:id]=value;
                }
                setFixed(updated);setExtra(extra.filter((_,i)=>i!==-hit.index-1));
              }
              else setRemoved([...removed,hit.index]);
            }} role="img"  aria-label="Original med stenlägen, radgränser och baslinjer"
            viewBox={`0 0 ${width} ${height}`} style={{ display: 'block', width: zoom * 100 + '%' }}>
            <image href={picture.preview} width={width} height={height} preserveAspectRatio="none" />
            {!original && <g fill="none" strokeWidth={width / 420}>
              {source.points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={holes[p.ss??ss] / 2}
                stroke={p.index<0 ? "#00c294" : p.uncertain ? '#ff9700' : '#8456ff'} />)}
              {cuts.slice(1, -1).map((y, i) =>
                <path key={i} d={`M0 ${y}H${width}`} stroke="#0698ef" />)}
              {review.rows.map((r, i) => <g key={i}>
                <path d={`M0 ${r.baseline}H${width}`} stroke="#ed165e" />
                {r.edges.slice(1, -1).map((x, j) =>
                  <path key={j} d={`M${x} ${r.top}V${r.bottom}`} stroke="#09aa78" />)}
              </g>)}
            </g>}
          </svg>
        </div>
      </>}
      <span className={m.info}>{source.points.length} hittade stenar · {uncertain} osäkra i orange.
        Blå linjer delar rader, gröna delar tecken och rosa visar baslinjer.</span>
      {scan?.reason && <div className={c.warn}>Osäker bildtolkning. Kontrollera alla rader mot originalet.</div>}
      <label><input type="checkbox" checked={edit} onChange={e=>{setEdit(e.target.checked);setPaint(false);setOriginal(false);}}/> Klicka för att lägga till eller ta bort stenar</label>
      <button className={c.secondary} onClick={()=>{setExtra([]);setRemoved([]);setFixed({});}}>Återställ stenar · +{extra.length} / −{removed.length}</button>
      {cuts.slice(1, -1).map((y, i) => (
        <label className={c.input} key={i}>Efter rad {i + 1} · {mm(y)} mm
          <input type="range" min={cuts[i] + 0.01} max={cuts[i + 2] - 0.01} step={0.01} value={y}
            onChange={e => {
              const next = cuts.slice();
              next[i + 1] = +e.target.value;
              setManual(next);
              setGuides({});
            }} />
        </label>
      ))}
      {cuts.length > 2 && <span className={m.info}>När du flyttar en radgräns räknas alla baslinjer och teckengränser om.</span>}
      {review.rows.map((r, i) => (
        <details key={i}>
          <summary>Rad {i + 1} · {r.keys} · {r.points.length} stenar</summary>
          <label className={c.input}>Baslinje från bildens överkant · {mm(r.baseline)} mm
            <input type="range" min={r.top} max={r.bottom} step={0.01} value={r.baseline}
              onChange={e => setGuides({ ...guides, [i]: { ...guides[i], baseline: +e.target.value } })} />
          </label>
          {r.edges.slice(1, -1).map((x, j) => (
            <label className={c.input} key={j}>Mellan {Array.from(r.keys)[j]} och {Array.from(r.keys)[j + 1]}
              <input type="range" min={r.edges[j] + 0.01} max={r.edges[j + 2] - 0.01} step={0.01}
                value={x} onChange={e => {
                  const edges = r.edges.slice();
                  edges[j + 1] = +e.target.value;
                  setGuides({ ...guides, [i]: { ...guides[i], edges } });
                }} />
            </label>
          ))}
        </details>
      ))}
      <button className={c.secondary} onClick={reset}>Återställ stödlinjer</button>
      {issue && <div className={c.warn} role="status">{issue}</div>}
      {replaced.length > 0 && <div className={c.warn}>Ersätter {replaced.map(g => g.character).join(', ')} när du godkänner.</div>}
      <div className={c.cols}>
        <button className={c.secondary} onClick={close}>Till analys</button>
        <button className={c.primary} disabled={!review.next || !!issue} onClick={() => {
          if (!review.next || issue) return;
          patch({ glyphs: review.next, ...(!glyphs.length ? { word: review.rows[0].keys } : {}) });
          done();
        }}>Godkänn {count} {count === 1 ? 'rad' : 'rader'}</button>
      </div>
    </div>
  );
}
