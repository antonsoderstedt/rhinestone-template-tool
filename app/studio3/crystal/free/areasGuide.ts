import { contains, type Face } from '../../../../studio2/wardrobe';
import { polygonArea } from '@/src/lib/rhinestone-engine/garment/polygon';
import { matrixPoint, type Point } from '../../project';
import type { Context } from '../propose';

// Work on the displayed outline. The bounding rectangle of flared jeans can be
// several centimetres away from the side seam at knee height.
export function sideSeam(face: Face, right: boolean, margin: number, safe: (p: Point) => boolean) {
  const sign = right ? 1 : -1;
  const radius = Math.min(17, Math.max(4, face.w * 0.031));
  const inset = radius + margin + 3;
  const top = face.y - face.h / 2;
  let longest: Point[] = [],
    run: Point[] = [];
  const ring = face.rings[0];
  for (let i = 1; i < 100; i++) {
    const y = top + (face.h * i) / 100;
    let distance = 0;
    for (let j = 0; j < ring.length; j++) {
      const [x1, y1] = ring[j],
        [x2, y2] = ring[(j + 1) % ring.length];
      if (y1 > y === y2 > y) continue;
      const x = x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);
      distance = Math.max(distance, sign * (x - face.x));
    }
    const p = { x: face.x + sign * (distance - inset), y };
    // Start a new run at a sleeve opening, a cutout or a protected pocket.
    if (distance <= inset || !contains(face, p.x, y, margin + 3) || !safe(p)) {
      run = [];
      continue;
    }
    const last = run.at(-1);
    if (last && Math.abs(last.x - p.x) > Math.max(radius, 3 * (y - last.y))) run = [];
    run.push(p);
    if (run.length > longest.length) longest = run;
  }
  if (longest.length < 2)
    throw Error('Ingen sammanhängande sidsöm ryms här. Kontrollera konturen och marginalen.');
  return { guide: longest, w: 2 * radius };
}

// Follow the neck opening from the top down. Checking a whole disk at each
// sample also keeps a steep V-neck clear of the adjacent sloping edges.
export function neckline(face: Face, from: number, to: number, margin: number) {
  const radius = Math.min(16, Math.max(4, face.w * 0.021));
  const guide: Point[] = [];
  const top = face.y - face.h / 2;
  for (let i = 0; i <= 32; i++) {
    const x = from + ((to - from) * i) / 32;
    let y = top;
    while (y < face.y && !contains(face, x, y, radius + margin + 2)) y += 1;
    if (y >= face.y) throw Error('Kontrollera att halsringningen ryms på plagget.');
    guide.push({ x, y });
  }
  return { guide, w: 2 * radius };
}

export function checkedTrace(points: Point[] | undefined, closed: boolean) {
  const error = closed ? 'Ringa in en yta på plagget först.' : 'Rita en linje på plagget först.';
  if (!points || points.length > (closed ? 512 : 4096)) throw Error(error);
  const clean: Point[] = [];
  for (const p of points) {
    if (
      !p ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      Math.max(Math.abs(p.x), Math.abs(p.y)) > 10000
    )
      throw Error(error);
    const last = clean.at(-1);
    if (!last || last.x !== p.x || last.y !== p.y) clean.push({ x: p.x, y: p.y });
  }
  if (clean.length < (closed ? 3 : 2) || (closed && polygonArea(clean) < 1)) throw Error(error);
  return clean;
}

export function strokeGuide(ctx: Context) {
  const entry = ctx.scene.entries.find((e) => e.layer.id === ctx.id);
  const l = entry?.layer;
  if (
    !entry ||
    !l ||
    l.kind !== 'stroke' ||
    l.hidden ||
    l.locked ||
    l.pair ||
    l.side !== ctx.p.garment.side ||
    !entry.rings[0]
  )
    throw Error('Välj ett synligt, olåst penseldrag utan spegelpar på den här sidan.');
  // The scene has already centred and resized the drawing in local millimetres.
  return entry.rings[0].map((p) => matrixPoint(l, p));
}
