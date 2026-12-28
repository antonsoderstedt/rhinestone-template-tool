import { contains, measured, dimensions, models, photographic, placements, silhouette, type Face, type Zone } from '../../../studio2/wardrobe';

export type { Face, Zone };
export type GarmentLabel = { brand: string; name: string; size: string };
export type Garment = {
  model: string;
  size: string;
  side: 'front' | 'back';
  tone: string;
  // Uploaded fabric stays in its original colours until an explicit dye choice.
  tintPhotos?: boolean;
  // The actual label can be e.g. W28/L32. Geometry still uses the base model's size.
  label?: GarmentLabel;
  measurement?: { w: number; h: number };
  photo?: string;
  photos?: Partial<Record<'front' | 'back', GarmentPhoto>>;
};
export function garmentName(g: Garment) {
  const label = g.label;
  return label ? [label.brand, label.name, label.size].filter(Boolean).join(' · ') : models[g.model][0] + ' · ' + g.size;
}
export type Vertex = [number, number];
export type GarmentPhoto = {
  src: string;
  aspect: number;
  w: number;
  h: number;
  // Coordinates relative to the complete source image. A pair defines a crop,
  // three or more vertices define the outer fabric boundary as well.
  points: Vertex[];
};
export type Guard = { seams: boolean; pockets: boolean; mm: number };
export function validProtection(v: Guard) {
  return !!v && typeof v.seams === 'boolean' && typeof v.pockets === 'boolean' &&
    Number.isFinite(v.mm) && v.mm >= 0 && v.mm <= 50;
}

export function cropOf(points: Vertex[]) {
  if (!points.length) return { x: 0, y: 0, w: 1, h: 1 };
  const x = points.map(p => p[0]), y = points.map(p => p[1]);
  const left = Math.min(...x), top = Math.min(...y);
  return { x: left, y: top, w: Math.max(...x) - left, h: Math.max(...y) - top };
}
function cross([x,y]: Vertex, [a,b]: Vertex, [c,d]: Vertex) {
  return (a - x) * (d - y) - (b - y) * (c - x);
}
export function validBoundary(points: Vertex[]) {
  if (!Array.isArray(points) || points.length > 96 || points.length === 1 ||
      !points.every(p => Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && v >= 0 && v <= 1)))
    return false;
  const { w, h } = cropOf(points);
  if (w < 0.025 || h < 0.025) return false;
  if (points.length < 3) return true;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.0005) return false;
    area += a[0] * b[1] - b[0] * a[1];
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      const c = points[j], d = points[(j + 1) % points.length];
      if ([0,1].some(k => Math.min(a[k],b[k]) > Math.max(c[k],d[k]) || Math.min(c[k],d[k]) > Math.max(a[k],b[k]))) continue;
      if (cross(a,b,c)*cross(a,b,d) <= 0 && cross(c,d,a)*cross(c,d,b) <= 0) return false;
    }
  }
  return Math.abs(area) >= w * h * 0.07;
}
export function validGarmentExtras(g: Garment) {
  if (g.tintPhotos !== undefined && typeof g.tintPhotos !== 'boolean') return false;
  if (g.label !== undefined) {
    const text = (s: string, max: number) => typeof s === 'string' && s.trim() === s && s.length <= max &&
      !/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(s);
    const label = g.label;
    if (!label || typeof label !== 'object' || Array.isArray(label) || !measured(g.measurement) ||
        !text(label.brand, 50) || !text(label.name, 70) || !label.name ||
        !text(label.size, 24) || !label.size || Object.keys(label).length !== 3) return false;
  }
  const shots = g.photos;
  if (shots === undefined) return true;
  return !!shots && typeof shots === 'object' && !Array.isArray(shots) &&
    Object.entries(shots).every(([side, p]) =>
      (side === 'front' || side === 'back') && !!p && measured(p) && Number.isFinite(p.aspect) &&
      p.aspect > 0.04 && p.aspect < 25 && typeof p.src === 'string' && p.src.length <= 9_000_000 &&
      /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(p.src) && validBoundary(p.points));
}

export function photoFor(g: Garment) {
  return g.photos?.[g.side]?.src ?? g.photo;
}

// The studio2 photo sources are contact sheets, not tightly cropped silhouettes.
// Keep their pocket anchors and bound other suggested areas in the same coordinate system as wear.js.
function photoZones(style: string, back: boolean, w: number, h: number) {
  const result: Record<string, Zone> = {};
  function zone(key: string, label: string, x: number, y: number, width: number, height: number) {
    result[key] = [label, (x - (style === 'hoodie' && back ? 0.027 : 0)) * w, y * h, width * w, height * h];
  }
  function pair(key: string, label: string, x: number, y: number, width: number, height: number) {
    zone(key + 'L', label + ' · vänster', -x, y, width, height);
    zone(key + 'R', label + ' · höger', x, y, width, height);
  }
  const flare = style === 'flare', hood = style === 'hoodie', scale = style === 'baby' ? 0.74 : 1;
  if (style === 'jeans' || flare) {
    if (back) pair('p', 'Bakficka', flare ? 0.09 : 0.095, flare ? 0.133 : 0.174, flare ? 0.073 : 0.092, flare ? 0.066 : 0.079);
    else pair('p', 'Framficka', 0.105, flare ? 0.107 : 0.135, 0.075, 0.028);
    pair('thigh', 'Lår', flare ? 0.089 : 0.106, 0.355, flare ? 0.072 : 0.125, 0.2);
    pair('calf', 'Underben', flare ? 0.1 : 0.11, 0.69, flare ? 0.081 : 0.125, 0.33);
    pair('hem', 'Benslut', 0.115, flare ? 0.88 : 0.9, 0.145, 0.089);
    pair('line', 'Längs benet', flare ? 0.092 : 0.11, 0.6, flare ? 0.069 : 0.11, 0.645);
    pair('waist', 'Linning', 0.074, 0.05, 0.061, 0.016);
    pair('knee', 'Knä', flare ? 0.094 : 0.102, 0.502, flare ? 0.062 : 0.115, 0.095);
    pair('full', 'Midja till benslut', flare ? 0.09 : 0.107, flare ? 0.484 : 0.495, flare ? 0.065 : 0.079, flare ? 0.88 : 0.897);
  } else {
    zone('mid', back ? 'Rygg' : 'Bröst', 0, hood ? (back ? 0.575 : 0.406) : 0.397 * scale,
      hood ? 0.3 : 0.35, (hood ? (back ? 0.41 : 0.205) : 0.39) * scale);
    pair('top', back ? 'Skuldra' : 'Bröst', 0.134, (hood ? (back ? 0.385 : 0.36) : 0.295) * scale, 0.106, 0.114 * scale);
    if (back) zone('neck', hood ? 'Under huvan' : 'Nacke', 0, hood ? 0.378 : 0.16, 0.165, 0.058);
    if (!back && hood) zone('pouch', 'Magficka', 0, 0.774, 0.2, 0.112);
    pair('arm', 'Ärm', hood ? 0.296 : 0.331, hood ? 0.508 : 0.387, hood ? 0.064 : 0.095, hood ? 0.172 : 0.104);
    if (!hood) pair('edge', 'Längs sidan', 0.196, 0.594 * scale, 0.055, 0.502 * scale);
    else pair('cuff', 'Mudd', 0.321, 0.822, 0.043, 0.051);
    zone('hem', 'Nederkant', 0, (hood ? 0.797 : 0.829) * scale, 0.334, 0.07);
  }
  return result;
}

// Working coordinates include the source photo's margins. Physical references use the visible side.
export function garmentOrigin(face: Face) {
  return { x: face.x, y: face.y - face.h / 2 };
}

export function ground(g: Garment) {
  const { model, size, side } = g;
  const shot = g.photos?.[side];
  const measurement = shot ?? g.measurement;
  let face = silhouette(model, size, side, measurement);
  if (!face) throw new Error('Välj en modell ur garderoben.');
  const { w, h } = dimensions(model, size, side, measurement);
  const zones = photographic(model)
    ? photoZones(models[model][7], side === 'back', w, h)
    : placements(model, side === 'back', w, h);
  if (shot && shot.points.length >= 3) {
    const crop = cropOf(shot.points);
    const left = face.x - face.w / 2, top = face.y - face.h / 2;
    const ring = shot.points.map(([x,y]): Vertex =>
      [left + shot.w * (x - crop.x) / crop.w, top + shot.h * (y - crop.y) / crop.h]);
    face = { ...face, rings: [ring] };
    for (const [key, [,x,y]] of Object.entries(zones))
      if (!contains(face,x,y,1.8)) delete zones[key];
  }
  zones.free = ['Hela ytan', face.x, face.y, face.w, face.h];
  return { w, h, face, zones };
}
