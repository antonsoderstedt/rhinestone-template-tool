import type { Fabric, Lighting } from './finishes';
import { models, photographic } from '../../../studio2/wardrobe';
import { ground, photoFor, type Garment } from './ground';

export type Dot = { x: number; y: number; d: number; color: string };
export type Vinyl = { path: string; color: string };
export type Print = { garment: Garment; dots: Dot[]; vinyl: Vinyl[] };
export type Frame = { x: number; y: number; w: number; h: number };
export type View = {
  drape?: number;
  fabric?: Fabric; lighting?: Lighting;
  zoom: number; panX: number; panY: number;
  yaw: number; pitch: number; angle: number; power: number;
};

export const initialView: View = { zoom: 1, panX: 0, panY: 0, yaw: -18, pitch: 4, angle: -124, power: 0.86 };
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

// The photographic contact sheets carry transparent borders and two adjacent
// denim views. Keep the mm origin when framing just the selected side.
export function frame(garment: Garment): Frame {
  const { w, h, face } = ground(garment);
  if (photoFor(garment)) return { x: face.x, y: face.y, w: face.w * 1.1, h: face.h * 1.1 };
  if (!photographic(garment.model)) return { x: 0, y: h / 2, w: w * 1.14, h: h * 1.11 };
  const [, kind, , , , , , style] = models[garment.model];
  if (kind === 'jeans') return { x: 0, y: 0.48 * h, w: 0.51 * w, h: h * 1.08 };
  const height = style === 'baby' ? h * 0.74 : h;
  return { x: face.x, y: 0.465 * height, w: 1.06 * w, h: 1.09 * height };
}

export function dimensions(aspect: number, longEdge: number) {
  const a = clamp(aspect, 0.1, 10);
  return { width: Math.round(longEdge * Math.min(1, a)), height: Math.round(longEdge / Math.max(1, a)) };
}

export function focus(box: Frame, region: Frame, aspect: number) {
  const span = Math.max(box.h, box.w / aspect);
  const zoom = clamp(span / (1.32 * Math.max(region.h, region.w / aspect)), 1, 12);
  return {
    zoom,
    panX: ((box.x - region.x) * zoom) / (span * aspect),
    panY: ((box.y - region.y) * zoom) / span,
    yaw: 0, pitch: 0,
  };
}

// Upper-left origin is used only inside the optical renderer.
export function onImage(box: Frame, xy: { x: number; y: number }) {
  return { x: xy.x - box.x + box.w / 2, y: xy.y - box.y + box.h / 2 };
}
