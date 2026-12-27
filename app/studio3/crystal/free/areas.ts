import type { Frame } from '@/src/lib/rhinestone-engine/studio3/composition';
import { segmentDistance } from '@/src/lib/rhinestone-engine/studio3/quality';
import { contains, models } from '../../../../studio2/wardrobe';
import { bounds, type Point } from '../../project';
import { ground, validProtection, type Guard, type Zone } from '../../preview/ground';
import { protectedAreas, protects } from '../../preview/mask';
import type { Context } from '../propose';
import { checkedTrace, neckline, sideSeam, strokeGuide } from './areasGuide';
import { destinations } from './brief';

export type Target =
  | 'auto'
  | 'zone'
  | 'chest'
  | 'pocket'
  | 'legs'
  | 'sleeves'
  | 'neck'
  | 'hem'
  | 'seam'
  | 'all'
  | 'lasso'
  | 'sketch';
type Hand = 'both' | 'left' | 'right';
type Hole = Point & { d: number };
export type AreaIntent = { target: Target; hand: Hand; guard?: Guard; trace?: Point[] };
export type ResolvedArea = Frame & { key: string; label: string; hand: Hand; accepts: (d: Hole) => boolean };

// Areas use world millimetres throughout. A regular frame is a rectangle centred
// on (x,y). A guide's width is across the path and its height is the arc length.
export function resolveAreas(ctx: Context, intent: AreaIntent): ResolvedArea[] {
  const { target, hand, guard, trace } = intent;
  if (guard && !validProtection(guard)) throw Error('Kontrollera skyddsmarginalen.');
  const { garment } = ctx.p;
  const { face, zones } = ground(garment);
  const [name, kind, , , , , , style] = models[garment.model];
  const bottom = (kind === 'jeans' || kind === 'bottom') && style !== 'skirt';
  const top = kind === 'tee' || kind === 'hoodie';
  const side = garment.side === 'front' ? 'framsidan' : 'baksidan';
  const hint =
    bottom && target !== 'legs' && (zones.lineL || zones.legL)
      ? 'Prova ”på båda byxbenen” eller byt plagg.'
      : top && target !== 'chest' && zones.mid
        ? 'Prova ”' + (garment.side === 'front' ? 'på bröstet' : 'på ryggen') + '” eller byt plagg.'
        : 'Använd Ringa in yta för att välja plats själv.';
  const unavailable =
    (destinations[target] ?? 'Placeringen') +
    ' går inte att använda på ' +
    side +
    ' av ' +
    name +
    '. ' +
    hint;
  if (!['both', 'left', 'right'].includes(hand)) throw Error(unavailable);
  const zip = style === 'zip' && garment.side === 'front';
  const mask = guard && protectedAreas(garment, guard);
  const sides = (['left', 'right'] as const).filter((s) => hand === 'both' || hand === s);
  function safe(p: Hole) {
    return p.d > 0 && contains(face, p.x, p.y, p.d / 2) && (!mask || !protects(mask, p));
  }
  function rect(key: string, z: Zone, panel: Hand = 'both'): ResolvedArea {
    const [label, x, y, w, h] = z;
    return {
      key,
      label,
      x,
      y,
      w,
      h,
      hand: panel,
      accepts: (p) => Math.abs(p.x - x) + p.d / 2 <= w / 2 && Math.abs(p.y - y) + p.d / 2 <= h / 2 && safe(p),
    };
  }
  function zone(key: string) {
    if (!Object.hasOwn(zones, key)) throw Error(unavailable);
    const panel = key.endsWith('L') ? 'left' : key.endsWith('R') ? 'right' : 'both';
    if (panel !== 'both' && hand !== 'both' && hand !== panel) throw Error(unavailable);
    const z = zones[key];
    if (hand === 'both' || panel !== 'both') return rect(key, z, panel);
    const [label, x, y, w, h] = z;
    return rect(key, [label, x + ((hand === 'left' ? -1 : 1) * w) / 4, y, w / 2, h], hand);
  }
  function paired(prefix: string) {
    return sides.map((s) => zone(prefix + (s === 'left' ? 'L' : 'R')));
  }
  function along(key: string, label: string, panel: Hand, guide: Point[], w: number): ResolvedArea {
    const { x, y } = bounds(guide);
    const h = guide.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - guide[i].x, p.y - guide[i].y), 0);
    return {
      key,
      label,
      hand: panel,
      x,
      y,
      w,
      h,
      guide,
      accepts: (p) =>
        safe(p) && guide.some((a, i) => i > 0 && segmentDistance(p, guide[i - 1], a) + p.d / 2 <= w / 2),
    };
  }
  switch (target) {
    case 'all':
      return [zone('free')];
    case 'zone':
      return [zone(ctx.zone ?? '')];
    case 'lasso': {
      const points = checkedTrace(trace ?? ctx.region, true);
      const { x, y, w, h } = bounds(points);
      if (!w || !h) throw Error('Ringa in en större yta.');
      // The same even-odd, full-disk containment as the garment, including
      // concave corners. Selected stone indices play no part in new drawings.
      const polygon = { x, y, w, h, rings: [points.map((p) => [p.x, p.y] as [number, number])] };
      return [
        {
          key: 'lasso',
          label: 'Inringad yta',
          hand,
          x,
          y,
          w,
          h,
          accepts: (p) => safe(p) && contains(polygon, p.x, p.y, p.d / 2),
        },
      ];
    }
    case 'sketch': {
      const line = checkedTrace(trace ?? strokeGuide(ctx), false);
      const { w, h } = bounds(line);
      return [along('sketch', 'Egen linje', hand, line, Math.min(72, Math.max(20, Math.hypot(w, h) * 0.24)))];
    }
    case 'seam':
      return sides.map((s) => {
        const right = s === 'right';
        const { guide, w } = sideSeam(face, right, mask?.edge ?? 0, (p) => safe({ ...p, d: 5 }));
        return along(right ? 'seamR' : 'seamL', right ? 'Sidsöm · höger' : 'Sidsöm · vänster', s, guide, w);
      });
    case 'sleeves':
      return paired('arm').map((arm) => {
        const cuff = zones['cuff' + arm.key.at(-1)];
        if (!cuff) return arm;
        return along(
          arm.key,
          arm.label,
          arm.hand,
          [
            { x: arm.x, y: arm.y },
            { x: cuff[1], y: cuff[2] },
          ],
          arm.w
        );
      });
    case 'pocket':
      if (zones.pouch) return [zone('pouch')];
      if (zones.pouchL || zones.pouchR) return paired('pouch');
      return paired(zones.pL || zones.pR ? 'p' : 'cargo');
    case 'hem':
      if (zip)
        return paired('top').map((a) =>
          rect('hem' + a.key.at(-1), ['Nederkant', a.x, face.y + face.h * 0.4, a.w, face.h * 0.084], a.hand)
        );
      if (zones.hem && zones.pouch && mask && guard?.pockets) {
        const [label, x, y, width, h] = zones.hem;
        const pocket = mask.areas.find((a) => a.label === zones.pouch[0]);
        if (!pocket) throw Error(unavailable);
        const w = (width - pocket.w) / 2 - mask.margin;
        if (w < 3) throw Error('Minska skyddsmarginalen eller välj en annan placering vid magfickan.');
        return sides.map((s) => {
          const right = s === 'right';
          const cx = x + ((right ? 1 : -1) * (width - w)) / 2;
          return rect(right ? 'hemR' : 'hemL', [label, cx, y, w, h], s);
        });
      }
      return zones.hem ? [zone('hem')] : paired('hem');
    case 'neck': {
      if (!top || !zones.topL || !zones.topR) throw Error(unavailable);
      const half = (zones.topR[1] - zones.topL[1]) * 0.41;
      const gap = zip ? 0.015 * face.w + (mask?.edge ?? 0) + Math.min(16, face.w * 0.021) + 4 : 0;
      if (gap >= half) throw Error(unavailable);
      const panels: Hand[] = zip ? sides : [hand];
      return panels.map((s) => {
        const from = face.x + (s === 'right' ? gap : -half);
        const to = face.x + (s === 'left' ? -gap : half);
        const { guide, w } = neckline(face, from, to, mask?.edge ?? 0);
        return along(s === 'both' ? 'neck' : s === 'left' ? 'neckL' : 'neckR', 'Halsringning', s, guide, w);
      });
    }
    case 'legs':
      if (!bottom) throw Error(unavailable);
      return paired(style === 'shorts' ? 'leg' : 'line');
    case 'chest':
      if (!top) throw Error(unavailable);
      return hand === 'both' && zones.mid ? [zone('mid')] : paired('top');
    case 'auto':
      if (bottom && ((zones.lineL && zones.lineR) || (zones.legL && zones.legR)))
        return paired(style === 'shorts' ? 'leg' : 'line');
      if (top && zones.topL && zones.topR && (hand !== 'both' || !zones.mid)) return paired('top');
      return [zone(zones.mid ? 'mid' : 'free')];
    default:
      throw Error(unavailable);
  }
}
