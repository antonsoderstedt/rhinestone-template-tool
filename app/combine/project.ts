import { hasVisibleArtwork } from '../htv/htvGeometry';
import type { HtvLayer } from '../htv/HtvState';
import { createHtvSvgExport, createHtvColourFiles } from '../htv/htvExport';
import { getHtvColor } from '../htv/htvMaterialCatalog';
import type { Layout } from './layoutStorage';
export { readLayout, emptyLayout } from './layoutStorage';
export type Size = { w: number; h: number };
export type Box = Size & { x: number; y: number };
export type Hole = { x: number; y: number; d: number };

export function stoneBox(points: readonly Hole[]): Box {
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const point of points) {
    const r = point.d / 2;
    x = Math.min(x, point.x - r);
    y = Math.min(y, point.y - r);
    right = Math.max(right, point.x + r);
    bottom = Math.max(bottom, point.y + r);
  }
  return points.length ? { x, y, w: right - x, h: bottom - y } : { x: 0, y: 0, w: 0, h: 0 };
}

/** Both materials share one physical origin and are viewed as worn. Never mirror the layout. */
export function combinedLayout(p: Layout, a: Size, b: Size) {
  const horizontal = (a.w + b.w) / 2 + p.gap,
    vertical = (a.h + b.h) / 2 + p.gap;
  const [rx, ry] =
    a.w && b.w
      ? {
          right: [horizontal, 0],
          left: [-horizontal, 0],
          below: [0, vertical],
          above: [0, -vertical],
          free: [p.rx, p.ry],
        }[p.direction]
      : [0, 0];
  const left = Math.min(-a.w / 2, rx - b.w / 2),
    top = Math.min(-a.h / 2, ry - b.h / 2);
  const w = Math.max(a.w / 2, rx + b.w / 2) - left,
    h = Math.max(a.h / 2, ry + b.h / 2) - top;
  const ox = p.x - left - w / 2,
    oy = p.y - top - h / 2;
  const gapX = Math.abs(rx) - (a.w + b.w) / 2,
    gapY = Math.abs(ry) - (a.h + b.h) / 2;
  return {
    vinyl: { x: ox - a.w / 2, y: oy - a.h / 2, w: a.w, h: a.h },
    crystal: { x: ox + rx - b.w / 2, y: oy + ry - b.h / 2, w: b.w, h: b.h },
    bounds: { x: p.x - w / 2, y: p.y - h / 2, w, h },
    overlap: !!(a.w && b.w && gapX < -1e-6 && gapY < -1e-6),
    distance: Math.hypot(Math.max(0, gapX), Math.max(0, gapY)),
    rx,
    ry,
  };
}

export function fitsRect(box: Box, width: number, height: number) {
  return (
    Math.abs(box.x + box.w / 2) + box.w / 2 <= width / 2 + 1e-6 &&
    Math.abs(box.y + box.h / 2) + box.h / 2 <= height / 2 + 1e-6
  );
}

export async function cutVinyl(layers: HtvLayer[], width: number) {
  const active = layers.filter(hasVisibleArtwork);
  const measure = await createHtvSvgExport(active, 'HTV', { marginMm: 0 });
  if (measure.layerCount !== active.length || !(measure.widthMm > 0 && measure.heightMm > 0))
    throw Error('Layer missing');
  const k = width ? width / measure.widthMm : 1;
  if (!Number.isFinite(k) || k <= 0) throw Error('Invalid size');
  const scaled = active.map((l) => ({ ...l, x: l.x * k, y: l.y * k, scale: l.scale * k }));
  const preview = width ? await createHtvSvgExport(scaled, 'HTV', { marginMm: 0 }) : measure;
  const options = { mirror: true, marginMm: 6 };
  const multi = await createHtvColourFiles(scaled, 'HTV', options);
  const files = multi.length
    ? multi
    : [
        {
          colourName: getHtvColor(active[0].colorId).name,
          svg: (await createHtvSvgExport(scaled, 'HTV', options)).svg,
        },
      ];
  return { w: preview.widthMm, h: preview.heightMm, preview: preview.svg, original: measure.svg, files };
}
