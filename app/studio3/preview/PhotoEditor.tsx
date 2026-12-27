import { useState } from 'react';
import { Check, Undo2 } from 'lucide-react';
import { cropOf, validBoundary, type GarmentPhoto, type Vertex } from './ground';
import c from '../Studio.module.css';
import s from './Photo.module.css';

export async function readPhoto(file: File, w: number, h: number): Promise<GarmentPhoto> {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 12*1024**2)
    throw Error('Välj ett plaggfoto i PNG, JPG eller WebP upp till 12 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: x, naturalHeight: y } = image;
    const aspect = x/y;
    if (!x || !y || Math.max(x,y)>16000 || x*y>50_000_000 || aspect<=.04 || aspect>=25)
      throw Error('Välj ett mindre foto av plagget taget rakt uppifrån.');
    const scale = Math.min(1, 1600/Math.max(x,y));
    const preview = document.createElement('canvas');
    preview.width = Math.max(1,Math.round(x*scale));
    preview.height = Math.max(1,Math.round(y*scale));
    const ctx = preview.getContext('2d');
    if (!ctx) throw Error('Kunde inte läsa plaggfotot.');
    // Preserve the original colour. The artwork conversion pipeline thresholds the fabric.
    ctx.drawImage(image,0,0,preview.width,preview.height);
    const src = preview.toDataURL('image/webp',.94);
    if (src.length > 9_000_000) throw Error('Välj ett mindre foto.');
    return { src, aspect, w:Math.min(1200,+w.toFixed(1)), h:Math.min(1200,+h.toFixed(1)), points:[] };
  } finally { URL.revokeObjectURL(url); }
}

type Props = { initial: GarmentPhoto; save: (shot: GarmentPhoto) => void; close: () => void };
export default function PhotoEditor({ initial, save, close }: Props) {
  const [trace, mode] = useState(initial.points.length >= 3);
  const [points, update] = useState(initial.points);
  const [width, setWidth] = useState(String(initial.w)), [height,setHeight] = useState(String(initial.h));
  const [error, report] = useState('');
  const [cursor, move] = useState<Vertex>([.5,.5]);
  const [keyboard, focus] = useState(false);
  const crop = cropOf(points);
  const w = Number(width.replace(',','.')), h = Number(height.replace(',','.'));
  const suggested = Math.round(w*crop.h/(initial.aspect*crop.w)*10)/10;
  const valid = validBoundary(points) && (!trace || points.length >= 3);
  const measurable = w>=40 && w<=1200 && h>=40 && h<=1200;
  function place(point: Vertex) {
    if (trace && points.length>=96) return;
    update(!trace && points.length===2 ? [point] : [...points,point]);
  }
  return (
    <div className={s.editor}>
      <div className={s.image}>
        <svg role="application" aria-label="Markera plaggets ytterkant med klick eller piltangenter och Retur"
          tabIndex={0} onFocus={()=>focus(true)} onBlur={()=>focus(false)}
          viewBox="0 0 1 1" preserveAspectRatio="none" style={{aspectRatio:initial.aspect,width:'min(100%, '+initial.aspect*61+'dvh)'}}
          onPointerDown={e=>{
            if(e.button !== 0) return;
            const b = e.currentTarget.getBoundingClientRect();
            const point: Vertex = [(e.clientX-b.x)/b.width,(e.clientY-b.y)/b.height];
            move(point); focus(false); place(point);
          }}
          onKeyDown={e=>{
            const axes: Record<string,Vertex> = { ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1] };
            if(e.key==='Enter' || e.key===' ') { e.preventDefault(); place(cursor); return; }
            if(!Object.hasOwn(axes,e.key)) return;
            e.preventDefault(); focus(true);
            move(cursor.map((v,i)=>Math.min(1,Math.max(0,v+axes[e.key][i]*(e.shiftKey ? .05 : .005)))) as Vertex);
          }}>
          <image href={initial.src} width="1" height="1" preserveAspectRatio="none"/>
          {points.length>=2 && (trace ?
            <polygon points={points.map(p=>p.join(',')).join(' ')} fill="#765eff30"
              stroke={valid?'#957cff':'#e1294e'} strokeWidth="3" vectorEffect="non-scaling-stroke"/> :
            <rect x={crop.x} y={crop.y} width={crop.w} height={crop.h} fill="#765eff19"
              stroke="#765eff" strokeWidth="3" vectorEffect="non-scaling-stroke"/>)}
          {points.map(([x,y],i)=><ellipse key={i} cx={x} cy={y} rx={.009} ry={.009*initial.aspect}
            fill="#6652da" stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke"/>)}
          {keyboard && <path d={'M0 '+cursor[1]+'H1 M'+cursor[0]+' 0V1'} fill="none" stroke="#48e7c0" strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
        </svg>
      </div>
      <div className={c.stack}>
        <div className={c.segments}>
          <button aria-pressed={!trace} onClick={()=>{if(trace){mode(false);update([]);}}}>Beskär foto</button>
          <button aria-pressed={trace} onClick={()=>{if(!trace){mode(true);update([]);}}}>Egen kontur</button>
        </div>
        <p>{trace ?
          'Klicka längs ytterkanten, även mellan byxbenen. Konturen sluts automatiskt. Ta med minst tre punkter.' :
          'Markera två motsatta hörn runt plagget. Utan markering används hela fotot. Den valda modellens kontur styr var stenar får plats.'}</p>
        <div className={c.between}>
          <button className={c.link} disabled={!points.length} onClick={()=>update(points.slice(0,-1))}>
            <Undo2 size={14}/> Ångra punkt
          </button>
          <button className={c.link} disabled={!points.length} onClick={()=>update([])}>Rensa markering</button>
        </div>
        {!valid && <small role="status">{points.length<3 ? 'Fortsätt markera på bilden.' :
          'Konturen behöver mer yta och kan inte korsa sig själv.'}</small>}
        <h3>Plaggets verkliga yttermått</h3>
        <div className={c.cols}>
          <label className={c.input}>Plaggbredd (mm)<input inputMode="decimal" value={width} onChange={e=>setWidth(e.target.value)}/></label>
          <label className={c.input}>Plagghöjd (mm)<input inputMode="decimal" value={height} onChange={e=>setHeight(e.target.value)}/></label>
        </div>
        <p>Mät plagget plant från kant till kant i markeringen. Kontrollera båda måtten före placering.</p>
        {!measurable && <small>Välj bredd och höjd inom 40–1 200 mm.</small>}
        {valid && suggested>=40 && suggested<=1200 &&
          <button className={c.link} onClick={()=>setHeight(String(suggested))}>
            Följ bildens proportioner · höjd {suggested.toLocaleString('sv-SE')} mm
          </button>}
        {measurable && valid && Math.abs(h-suggested)>.1*h &&
          <small className={c.warn}>Måtten ändrar bildens proportioner tydligt. Kontrollera beskärningen.</small>}
        {error && <small role="alert">{error}</small>}
        <div className={c.between}>
          <button className={c.secondary} onClick={close}>Avbryt</button>
          <button className={c.primary} disabled={!valid || !measurable} onClick={()=>{
            try { save({...initial,w,h,points}); } catch { report('Fotot eller projektet är för stort. Prova en mindre bild.'); }
          }}><Check size={15}/> Använd mått och foto</button>
        </div>
      </div>
    </div>
  );
}
