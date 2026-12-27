import { paint } from '@/src/lib/rhinestone-engine/studio3/paint';
import type { Paint, Part, Painted, Frame } from '@/src/lib/rhinestone-engine/studio3/composition';
import {
  bounds,
  clamp,
  gap,
  layerBase,
  type Recipe,
  type Layer,
  type Stone,
  type Point,
} from '../../project';
import { dotBounds, vinylClearance } from '../../scene';
import { rasterItem } from '../../ideas/ideas';
import type { ResolvedArea } from './areas';
import type { Plan } from './brief';

export const broad = (p: Part) => ['field', 'scatter', 'flow', 'path'].includes(p.kind);
export function fitPart(original: Part, frame: Frame, asym: boolean, lockWidth: boolean): Part {
  const p = { ...original };
  if (asym) {
    p.tilt = clamp(p.tilt + (broad(p) ? 4 : -17), -180, 180);
    p.x = clamp(100 - p.x + 7, 12, 88);
    if (p.kind === 'flow' || p.kind === 'spiral') p.turns = p.turns === 12 ? 10 : p.turns + 1;
    else p.y = clamp(p.y * 0.79, 12, 88);
  }
  if (frame.guide && p.kind === 'flow' && p.x === 50 && p.y === 50 && p.h === 92 && !p.points)
    Object.assign(p, { x: 50, y: 50, h: 100, tilt: 0 });
  if (!broad(p) && p.kind !== 'loop') {
    const aspect = frame.w / frame.h;
    p.h = Math.min(p.h, Math.max(1, p.w * aspect * 1.2));
    p.w = Math.min(p.w, Math.max(1, (Math.min(p.h, 86 / p.count) / aspect) * 1.5));
  }
  if (lockWidth) p.w = 100;
  p.x = clamp(p.x, p.w / 2, 100 - p.w / 2);
  p.y = clamp(p.y, p.h / 2, 100 - p.h / 2);
  if (p.kind === 'flow' && !frame.guide) {
    // Keep slanted long lines inside a narrow trouser panel.
    const tilt = (Math.atan2(frame.w * 0.25, frame.h) * 180) / Math.PI;
    p.tilt = clamp(p.tilt, -tilt, tilt);
  }
  return p;
}
export function mirrorShape(shape: Painted, x: number): Painted {
  const turn = <T extends Point>(p: T) => ({ ...p, x: x * 2 - p.x });
  return { dots: shape.dots.map(turn), rings: shape.rings.map((r) => r.map(turn)) };
}
type Fit = { part: Part; shape: Painted; adjusted: boolean; skipped: number };
export function placePart(
  input: Paint,
  mirror: boolean,
  valid: (dot: Stone) => boolean,
  lock: boolean,
  pinned = false
): Fit {
  const { frame, part } = input;
  let best: Fit | undefined,
    score = -1;
  const anchored = pinned || !!frame.guide || part.kind === 'field' || part.kind === 'scatter';
  const offsets = anchored
    ? [[0, 0, 1]]
    : [[0, 0, 1], [0, -9, 1], [0, 9, 1], [-9, 0, 1], [9, 0, 1], ...(lock ? [] : [[0, 0, 0.83]])];
  for (const [x, y, k] of offsets) {
    const fitted = {
      ...part,
      x: clamp(part.x + x, 0, 100),
      y: clamp(part.y + y, 0, 100),
      w: part.w * k,
      h: part.h * k,
    };
    const raw = paint({ ...input, part: fitted });
    const shape = mirror ? mirrorShape(raw, frame.x) : raw;
    const dots = shape.dots.filter(valid);
    const missed = shape.dots.length - dots.length;
    const value = dots.length ? dots.length * (1 - missed / shape.dots.length) ** 2 : 0;
    if (value > score) {
      best = {
        part: fitted,
        shape: { dots, rings: shape.rings },
        adjusted: !!x || !!y || k !== 1,
        skipped: missed,
      };
      score = value;
    }
    if (dots.length && missed <= shape.dots.length * 0.095) break;
  }
  return best!;
}
export function stoneLayer(dots: Stone[], side: Layer['side'], name: string) {
  const box = dotBounds(dots);
  return layerBase('dots', name, {
    side,
    x: box.x,
    y: box.y,
    width: box.w,
    ss: dots[0].ss,
    color: dots[0].color,
    limit: dots.length,
    dots: dots.map((d) => ({ ...d, x: d.x - box.x, y: d.y - box.y })),
  });
}
export function picturePart(
  art: NonNullable<Plan['art']>,
  area: Frame,
  ss: string,
  color: string,
  budget: number,
  process: Plan['process'] = 'detail',
  tone: Plan['tone'] = { invert: false, threshold: 165 }
) {
  const width = Math.floor(Math.min(1200, area.w, (area.h * art.widthPx) / art.heightPx));
  if (width < 40) throw Error('Bilden behöver minst 40 mm bredd. Välj en större yta.');
  const dots = rasterItem(
    art,
    'Illustration',
    width,
    ss as Recipe['ss'],
    tone.threshold,
    tone.invert,
    process === 'detail' ? 'detail' : process === 'outline',
    budget
  ).dots!;
  const box = dotBounds(dots);
  return dots.map((d) => ({ ...d, x: area.x + d.x - box.x, y: area.y + d.y - box.y, color }));
}
export function blank(rings: Point[][], distance: number) {
  return vinylClearance({ owner: 'mask', path: '', color: '', rings }, distance);
}
export function makeFoil(
  rings: Point[][],
  area: ResolvedArea,
  side: Layer['side'],
  name: string,
  color: string,
  obstacles: Stone[],
  reject: ((p: Stone) => boolean)[]
) {
  if (!rings.length || rings.some((r) => r.length < 3))
    throw Error('Vinyl kräver en sluten form. Välj exempelvis en stjärna, en blomma eller en fri kontur.');
  const b = bounds(rings.flat());
  if (b.w < 4 || b.h < 4) throw Error('Vinylformen är för liten. Välj en större yta.');
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        end = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.hypot(a.x - end.x, a.y - end.y)));
      for (let j = 0; j < n; j++) {
        const p = { x: a.x + ((end.x - a.x) * j) / n, y: a.y + ((end.y - a.y) * j) / n, d: 1, ss: '', color };
        if (!area.accepts(p) || reject.some((collide) => collide(p)))
          throw Error('Vinylen går utanför den fria ytan. Välj en mindre form eller en större placering.');
      }
    }
  }
  if (obstacles.some(blank(rings, gap)))
    throw Error('Vinylen hamnar på befintliga stenar. Välj en annan yta.');
  return layerBase('shape', name, { side, x: b.x, y: b.y, width: b.w, rings, material: 'vinyl', color });
}
