import { dimensions, models, photographic, placements, silhouette, type Face, type Zone } from '../../../studio2/wardrobe';

export type { Face, Zone };
export type Garment = {
  model: string;
  size: string;
  side: 'front' | 'back';
  tone: string;
  measurement?: { w: number; h: number };
  photo?: string;
};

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

export function ground({ model, size, side, measurement }: Garment) {
  const face = silhouette(model, size, side, measurement);
  if (!face) throw new Error('Välj en modell ur garderoben.');
  const { w, h } = dimensions(model, size, side, measurement);
  const zones = photographic(model)
    ? photoZones(models[model][7], side === 'back', w, h)
    : placements(model, side === 'back', w, h);
  zones.free = ['Hela ytan', face.x, face.y, face.w, face.h];
  return { w, h, face, zones };
}
