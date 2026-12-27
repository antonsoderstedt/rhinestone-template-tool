import type { RasterArtworkImageData } from '../../../src/lib/rhinestone-engine/image/rasterArtworkTemplate';
export type Corner = { x: number; y: number };
export type Measurement = { width: number; height: number };
export const rectangle: Corner[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
export function measureInput(width: string, height: string): Measurement | undefined {
  if (!width.trim() && !height.trim()) return;
  const w = Number(width.trim().replace(',', '.')),
    h = Number(height.trim().replace(',', '.'));
  if (!Number.isFinite(w) || w < 40 || w > 1200 || !Number.isFinite(h) || h < 10 || h > 1200)
    throw Error('Fyll i båda måtten eller lämna båda tomma. Bredd 40–1 200 mm och höjd 10–1 200 mm.');
  return { width: w, height: h };
}
export function checkCorners(corners: Corner[]) {
  if (corners.length !== 4 || corners.some((p) => !(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)))
    throw Error('Alla fyra hörnen måste ligga i bilden.');
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = corners[i],
      b = corners[(i + 1) % 4],
      c = corners[(i + 2) % 4];
    const turn = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (turn < 0.0005 || Math.hypot(b.x - a.x, b.y - a.y) < 0.02)
      throw Error('Dra isär hörnen. Håll dem medurs och undvik korsande kanter.');
    area += a.x * b.y - b.x * a.y;
  }
  if (area < 0.01) throw Error('Markera en större yta.');
}

// Each resampling pass rounds to whole samples. Do not let the rounded short
// edge make the requested width exceed the 1,200 mm height limit.
export function fitRasterHeight(widthPx: number, heightPx: number, measure?: Measurement) {
  return Math.min(heightPx, Math.floor((widthPx * 1200) / (measure?.width ?? 40)));
}

// Inverse-map each pixel centre from the new rectangle into the source.
// The four control points use fractions of image width and height.
export function projection(w: number, h: number, corners: Corner[], measure?: Measurement) {
  checkCorners(corners);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w > 4096 || h > 4096 || w < 1 || h < 1)
    throw Error('Bilden har ogiltiga mått.');
  const [a, b, c, d] = corners;
  const length = (p: Corner, q: Corner) => Math.hypot(w * (p.x - q.x), h * (p.y - q.y));
  const horizontal = [length(a, b), length(c, d)],
    vertical = [length(b, c), length(d, a)];
  if (Math.min(...horizontal, ...vertical) < 4) throw Error('Markera en större del av bilden.');
  const ratio = measure
    ? measure.width / measure.height
    : (horizontal[0] + horizontal[1]) / (vertical[0] + vertical[1]);
  if (!(ratio >= 1 / 30 && ratio <= 30)) throw Error('Välj en mindre långsmal yta.');
  const longest = Math.min(4096, Math.round(Math.max(...horizontal, ...vertical)));
  const widthPx = Math.round(longest * Math.min(1, ratio));
  const heightPx = fitRasterHeight(widthPx, Math.round(longest * Math.min(1, 1 / ratio)), measure);
  if (Math.min(widthPx, heightPx) < 4) throw Error('Markera en större del av bilden.');
  const dx1 = b.x - c.x,
    dx2 = d.x - c.x,
    dy1 = b.y - c.y,
    dy2 = d.y - c.y;
  const sx = a.x - b.x + c.x - d.x,
    sy = a.y - b.y + c.y - d.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - sy * dx2) / det,
    k = (dx1 * sy - dy1 * sx) / det;
  if (Math.min(1 + g, 1 + k, 1 + g + k) < 1e-5) throw Error('Räta ut hörnen för att minska perspektivet.');
  const ax = b.x - a.x + g * b.x,
    bx = d.x - a.x + k * d.x;
  const ay = b.y - a.y + g * b.y,
    by = d.y - a.y + k * d.y;
  function project(u: number, v: number) {
    const divisor = 1 + g * u + k * v;
    return { x: (a.x + ax * u + bx * v) / divisor, y: (a.y + ay * u + by * v) / divisor };
  }
  return { widthPx, heightPx, project };
}

export type Bow = { axis: 'x' | 'y'; offset: number };
// Inverse warp for a bowed seam/print. The four edges stay fixed. The maximum
// derivative along the displaced axis is 4 * .18, so the mesh cannot turn over.
export function unbow(u: number, v: number, bow?: Bow) {
  if (!bow || !bow.offset) return { x: u, y: v };
  const delta = 16 * u * (1 - u) * v * (1 - v) * bow.offset;
  return { x: bow.axis === 'x' ? u + delta : u, y: bow.axis === 'y' ? v + delta : v };
}

export function rectifiedImage(
  image: RasterArtworkImageData,
  corners: Corner[],
  measure?: Measurement,
  bow?: Bow
) {
  if (bow && (!Number.isFinite(bow.offset) || Math.abs(bow.offset) > 0.18 || !['x', 'y'].includes(bow.axis)))
    throw Error('Kontrollera veckets riktning och böjning.');
  const { widthPx: w, heightPx: h, rgba: p } = image;
  if (p.length !== w * h * 4) throw Error('Bildens pixlar kunde inte läsas.');
  const { widthPx, heightPx, project } = projection(w, h, corners, measure);
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  // Bilinear interpolation with premultiplied alpha avoids dark outlines on clear PNGs.
  for (let y = 0; y < heightPx; y++) {
    for (let x = 0; x < widthPx; x++) {
      const u = (x + 0.5) / widthPx,
        v = (y + 0.5) / heightPx;
      const mapped = bow?.offset ? unbow(u, v, bow) : undefined;
      const point = mapped ? project(mapped.x, mapped.y) : project(u, v);
      const cx = Math.min(w - 1, Math.max(0, point.x * w - 0.5)),
        cy = Math.min(h - 1, Math.max(0, point.y * h - 0.5));
      const l = Math.floor(cx),
        t = Math.floor(cy),
        fx = cx - l,
        fy = cy - t;
      const tl = (t * w + l) * 4,
        tr = tl + (l < w - 1 ? 4 : 0),
        bl = tl + (t < h - 1 ? 4 * w : 0),
        br = bl + tr - tl;
      const a = p[tl + 3] * (1 - fx) * (1 - fy),
        b = p[tr + 3] * fx * (1 - fy),
        c = p[bl + 3] * (1 - fx) * fy,
        d = p[br + 3] * fx * fy;
      const sum = a + b + c + d,
        i = (x + widthPx * y) * 4;
      if (sum < 0.5) continue;
      rgba[i + 3] = sum;
      for (let j = 0; j < 3; j++)
        rgba[i + j] = (p[tl + j] * a + p[tr + j] * b + p[bl + j] * c + p[br + j] * d) / sum;
    }
  }
  return { widthPx, heightPx, rgba };
}
