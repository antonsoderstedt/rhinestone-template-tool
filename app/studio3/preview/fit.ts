import type { Frame } from './framing';
import { models, photographic } from '../../../studio2/wardrobe';
import { sleeveOffset } from '../../../studio2/fabricZones';
import { ground, photoFor, type Garment } from './ground';

export const wrap = (degrees: number) => (((degrees % 360) + 540) % 360) - 180;
export const viewSide = (start: Garment['side'], yaw: number) =>
  Math.abs(wrap(yaw)) <= 90 ? start : start === 'front' ? 'back' : 'front';

export function textile(g: Garment) {
  const [, kind, , , , , , style] = models[g.model];
  if (kind === 'jeans' || style === 'skirt') return 'denim';
  if (['tank', 'strap', 'rib', 'beanie'].includes(style)) return 'rib';
  if (kind === 'accessory' || style === 'cargo') return 'canvas';
  if (kind === 'hoodie' || ['jogger', 'sweat', 'crew'].includes(style)) return 'fleece';
  return 'jersey';
}

export function studioModel(g: Garment) {
  const kind = models[g.model][1];
  if (!photoFor(g) && photographic(g.model) && (kind === 'tee' || kind === 'hoodie')) return kind;
}

export function fitFor(g: Garment) {
  const { w, h, face } = ground(g);
  const side: 1 | -1 = g.side === 'front' ? 1 : -1;
  const real = studioModel(g);
  const crop = models[g.model][7] === 'baby';
  return { w, h, side, real, crop, origin: real ? face.x : 0, height: crop && real ? 0.74 * h : h };
}
type Fit = ReturnType<typeof fitFor>;

// A studio T-shirt hangs with the sleeves lowered. Rigid sleeve transforms
// preserve local distances. Back artwork is mirrored in world X exactly once.
export function mapPrint(p: { x: number; y: number }, fit: Fit) {
  const { w, h, height, side, real, origin, crop } = fit;
  const x = p.x - origin,
    y = p.y;
  const sleeve =
    !!real &&
    (real === 'hoodie'
      ? Math.abs(x) > w * (0.238 + (0.048 * y) / h)
      : Math.abs(x) > w * 0.248 && y < 0.54 * h);
  const delta =
    real && sleeve ? sleeveOffset(real, x < 0 ? 'armL' : 'armR', w, height, crop, { x, y }) : { x: 0, y: 0 };
  return { x: (x + delta.x) * side, y: -(y + delta.y), sleeve };
}

export function fromModel(p: { x: number; y: number; sleeve: boolean }, fit: Fit) {
  const x = p.x * fit.side,
    y = -p.y;
  if (!p.sleeve || !fit.real) return { x: x + fit.origin, y };
  const sign = x < 0 ? -1 : 1;
  const delta = sleeveOffset(fit.real, sign < 0 ? 'armL' : 'armR', fit.w, fit.height, fit.crop);
  const angle = fit.crop ? -sign * 0.32 : 0;
  const cx = sign * fit.w * 0.347,
    cy = 0.374 * fit.h;
  const dx = x - delta.x - cx,
    dy = y - delta.y - cy;
  return {
    x: fit.origin + cx + Math.cos(angle) * dx - Math.sin(angle) * dy,
    y: cy + Math.sin(angle) * dx + Math.cos(angle) * dy,
  };
}

// Measure the rotated sleeve in camera space. The selected side faces the
// camera after zooming, so reflect back-panel coordinates exactly once here.
export function detailBox(box: Frame, garment: Garment): Frame {
  const fit = fitFor(garment);
  if (!fit.real) return box;
  const points = [-0.5, 0, 0.5].flatMap((i) =>
    [-0.5, 0, 0.5].map((j) => mapPrint({ x: box.x + i * box.w, y: box.y + j * box.h }, fit))
  );
  const xs = points.map((p) => p.x * fit.side + fit.origin),
    ys = points.map((p) => -p.y);
  const left = Math.min(...xs),
    top = Math.min(...ys),
    right = Math.max(...xs),
    bottom = Math.max(...ys);
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
}
