import { contains, models } from '../../../studio2/wardrobe';
import { ground, type Garment, type Guard } from './ground';

type Area = { x: number; y: number; w: number; h: number; label: string };

// Model zones describe the useful centres of pockets, not their outer seams.
// Reserve an additional band before applying the operator's requested clearance.
export function protectedAreas(g: Garment, guard: Guard) {
  const { face, zones: visible } = ground(g);
  const shot = g.photos?.[g.side];
  // A contour can exclude a pocket centre while still crossing the seam.
  // The editor hides that anchor, but the remaining fabric still needs clearance.
  const zones = shot && shot.points.length >= 3
    ? ground({ ...g, photos: undefined, measurement: shot }).zones
    : visible;
  const [,kind,,,,,,style] = models[g.model];
  const areas: Area[] = [];
  if (guard.pockets) {
    for (const [key,[label,x,y,w,h]] of Object.entries(zones)) {
      if (!/^(p[LR]|pouch[LR]?|cargo[LR])$/.test(key)) continue;
      areas.push({ label, x, y, w: w * 1.28, h: h * (key.startsWith('pouch') ? 1.45 : 1.58) });
    }
  }
  if (guard.seams) {
    const { x, y, w, h } = face;
    const top = y - h / 2;
    const trousers = kind === 'jeans' || kind === 'bottom';
    if (trousers) {
      const rise = style === 'shorts' ? 0.65 : style === 'skirt' ? 1 : 0.32;
      areas.push({ label:'Mittsöm', x:0, y:top + h * rise/2, w: Math.min(15,w*0.05), h:h*rise });
      const waist = zones.waistL;
      if (waist) areas.push({ label:'Linning', x, y:waist[2]+waist[4]/2, w, h:2 });
    }
    if (style === 'zip' && g.side === 'front')
      areas.push({ label:'Dragkedja', x:0, y, w:Math.min(28,w*0.05), h });
    for (const [key,[label,x,y,w,h]] of Object.entries(zones)) {
      if (key.startsWith('cuff')) areas.push({ label, x, y:y-h/2, w:w*1.4, h:2 });
      if (key.startsWith('arm')) {
        const centre = x - Math.sign(x) * w;
        areas.push({ label:'Ärmsöm', x:centre, y, w:2, h:h*1.25 });
      }
    }
  }
  return { face, areas, edge: guard.seams ? guard.mm : 0, margin: guard.mm };
}

export function protects(mask: ReturnType<typeof protectedAreas>, dot: {x:number;y:number;d:number}) {
  const { x,y,d } = dot;
  if (mask.edge && !contains(mask.face,x,y,mask.edge + d/2)) return true;
  return mask.areas.some(a => {
    const dx = Math.max(0, Math.abs(x-a.x) - a.w/2);
    const dy = Math.max(0, Math.abs(y-a.y) - a.h/2);
    return dx*dx + dy*dy <= (d/2 + mask.margin)**2;
  });
}
