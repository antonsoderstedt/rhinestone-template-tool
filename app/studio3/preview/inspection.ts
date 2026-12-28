import { detailBox, wrap } from './fit';
import { focus, type Frame, type Dot } from './framing';
import { ground, type Garment } from './ground';

type Side = Garment['side'];

// The renderer rotates relative to the face from which the viewer opened it.
export const cameraBearing = (start: Side, absolute: number) => wrap(absolute - (start === 'back' ? 180 : 0));

export function targetZones(garment: Garment) {
  return Object.entries(ground(garment).zones)
    .filter(([id]) => id !== 'free')
    .map(([id, [label, x, y, w, h]]) => ({ id, label, region: { x, y, w, h } }));
}

export function inspectArea(
  box: Frame,
  region: Frame,
  garment: Garment,
  aspect: number,
  projected: boolean,
  start: Side
) {
  return {
    ...focus(box, projected ? detailBox(region, garment) : region, aspect),
    yaw: cameraBearing(start, garment.side === 'front' ? 0 : 180),
  };
}

// A ray-cast miss indexes the already filtered stone list. Restore the original
// indices so the camera can locate both classes of misses on either face.
export function lostDots(dots: Dot[], flatMisses: number[], projected: number[], rayMisses: number[]) {
  const indices = [...new Set([...flatMisses, ...rayMisses.map((i) => projected[i])])].sort((a, b) => a - b);
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const i of indices) {
    const { x, y, d } = dots[i];
    left = Math.min(left, x - d / 2);
    right = Math.max(right, x + d / 2);
    top = Math.min(top, y - d / 2);
    bottom = Math.max(bottom, y + d / 2);
  }
  const region = indices.length
    ? { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top }
    : null;
  return { indices, region };
}
