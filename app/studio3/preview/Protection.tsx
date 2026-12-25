import { useId } from 'react';
import { path } from '../../../studio2/wardrobe';
import { protectedAreas } from './mask';
import type { Garment, Guard } from './ground';
import GroundArt from './GroundArt';
import c from '../Studio.module.css';

type Props = { garment: Garment; value?: Guard; set: (guard?: Guard) => void };
const initial: Guard = { seams: false, pockets: false, mm: 8 };

export default function Protection({ garment, value, set }: Props) {
  const guard = value ?? initial;
  const { face, areas, edge, margin } = protectedAreas(garment, guard);
  const id = 'mask' + useId().replace(/\W/g,'');
  function change(patch: Partial<Guard>) {
    const next = { ...guard, ...patch };
    set(next.seams || next.pockets ? next : undefined);
  }
  return (
    <div className={c.stackSm}>
      <label className={c.check}>
        <input type="checkbox" checked={guard.seams} onChange={e=>change({seams:e.target.checked})} />
        Skydda sömmar och ytterkant
      </label>
      {protectedAreas(garment,{ ...guard, pockets:true, seams:false }).areas.length > 0 &&
        <label className={c.check}>
          <input type="checkbox" checked={guard.pockets} onChange={e=>change({pockets:e.target.checked})} />
          Håll fickorna fria
        </label>}
      {(guard.pockets || guard.seams) && (
        <>
          <label className={c.input}>Skyddsmarginal · {guard.mm} mm
            <input type="range" min={0} max={50} step={1} value={guard.mm} aria-label="Skyddsmarginal i mm"
              onChange={e=>change({mm:Number(e.target.value)})}/>
          </label>
          <svg role="img" aria-label="Skyddade ytor på plagget" width="100%" height="150"
            style={{background:'var(--paper)',borderRadius:10}}
            viewBox={[face.x-face.w*.54,face.y-face.h*.54,face.w*1.08,face.h*1.08].join(' ')}>
            <GroundArt garment={garment}/>
            <defs><clipPath id={id}><path d={path(face)} clipRule="evenodd" /></clipPath></defs>
            <g clipPath={'url(#'+id+')'} fill="#fa6957" opacity=".86">
              {edge>0 && <path d={path(face)} fill="none" stroke="#fa6957" strokeWidth={2*edge}/>}
              {areas.map((a,i)=><rect key={i} x={a.x-a.w/2-margin} y={a.y-a.h/2-margin}
                width={a.w+2*margin} height={a.h+2*margin} rx={margin}><title>{a.label}</title></rect>)}
            </g>
          </svg>
          <small>Rött hålls fritt. Sömmar och fickor är uppskattade från modellen. Kontrollera mot ditt plagg.</small>
        </>
      )}
    </div>
  );
}
