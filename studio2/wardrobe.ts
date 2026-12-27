import { drawFabric } from './wardrobeArt';

import { models } from '../src/lib/rhinestone-engine/garment/wardrobeModels';
export { models, validNewKind } from '../src/lib/rhinestone-engine/garment/wardrobeModels';

export function fits(id: string, filter: string, section: string): boolean {
  const [, , , , , audience, category] = models[id];
  return (
    (!section || section === category) &&
    (!filter || filter === audience || (audience === 'Unisex' && ['Dam', 'Herr'].includes(filter)))
  );
}
const adult: Record<string, number> = { XS: 0.87, S: 0.935, M: 1, L: 1.07, XL: 1.15, XXL: 1.23 };
const child: Record<string, number> = { 98: 0.76, 110: 0.84, 122: 0.92, 134: 1, 146: 1.08, 158: 1.16, 164: 1.2 };
export function sizes(id: string): Record<string, number> {
  const group = models[id]?.[5];
  return group === 'Barn' ? child : group === 'Accessoarer' ? { Standard: 1 } : adult;
}
export function sizeFor(id: string, size?: string): string {
  const options = sizes(id);
  return size && Object.hasOwn(options, size) ? size : Object.keys(options).find((key) => options[key] === 1)!;
}
export function dimensions(id: string, size?: string, side?: string, measurement?: { w: number; h: number }) {
  const [, , width, height, , audience] = models[id],
    scale = sizes(id)[sizeFor(id, size)];
  const w = width * scale,
    h = height * (audience === 'Barn' ? scale : 1 + (scale - 1) * 0.52);
  if (!measured(measurement)) return { w, h };
  const base = baseShape(id, size, side)!;
  return { w: (w * measurement.w) / base.w, h: (h * measurement.h) / base.h };
}
export function photographic(id: string): boolean {
  return ['jeans', 'flare', 'hoodie', 'tee', 'baby'].includes(models[id]?.[7]);
}

type Pt = [number, number];
type Ring = Pt[];
export type Face = { rings: Ring[]; x: number; y: number; w: number; h: number };
const mirror = (half: Ring): Ring => [
  ...half,
  ...half
    .filter(([x]) => x !== 0)
    .reverse()
    .map(([x, y]): Pt => [-x, y]),
];
const rectangle = (x: number, y: number, w: number, h: number): Ring => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

// The seven legacy photo styles retain their exact calibration and pocket anchors.
// Outlines follow flat fabric and exclude openings, hoods and bag handles.
export function outline(style: string, back: boolean): Ring[] {
  switch (style) {
    case 'jeans':
      return [
        mirror([
          [0, 0.035],
          [0.15, 0.03],
          [0.18, 0.18],
          [0.19, 0.33],
          [0.2, 0.95],
          [0.032, 0.95],
          [0.022, 0.5],
          [0.012, 0.31],
          [0, 0.284],
        ]),
      ];
    case 'flare':
      return [
        mirror([
          [0, 0.039],
          [0.14, 0.026],
          [0.157, 0.15],
          [0.13, 0.43],
          [0.21, 0.932],
          [0.014, 0.932],
          [0.047, 0.46],
          [0.018, 0.21],
          [0, 0.16],
        ]),
      ];
    case 'tee':
    case 'baby': {
      const hem = style === 'baby' ? 0.655 : 0.91;
      return [
        mirror([
          [0, back ? 0.076 : 0.128],
          [0.057, back ? 0.069 : 0.113],
          [0.09, 0.075],
          [0.104, 0.043],
          [0.12, 0.043],
          [0.239, 0.1],
          [0.28, 0.15],
          [0.444, 0.43],
          [0.274, 0.515],
          [0.245, 0.499],
          [0.239, hem - 0.006],
          [0.22, hem],
          [0, hem],
        ]),
      ];
    }
    case 'hoodie':
      return [
        mirror([
          [0, back ? 0.34 : 0.215],
          [0.107, back ? 0.31 : 0.2],
          [0.195, 0.18],
          [0.254, 0.215],
          [0.304, 0.32],
          [0.348, 0.47],
          [0.375, 0.64],
          [0.377, 0.78],
          [0.342, 0.881],
          [0.3, 0.873],
          [0.235, 0.67],
          [0.185, 0.845],
          [0.166, 0.884],
          [0, 0.884],
        ]).map(([x, y]): Pt => [x - (back ? 0.027 : 0), y]),
      ];
    case 'wide':
    case 'cargo':
    case 'jogger':
    case 'slim':
    case 'shorts':
    case 'sweat': {
      const narrow = style === 'slim' || style === 'jogger',
        short = style === 'shorts';
      const outside = narrow ? 0.389 : 0.49,
        inside = narrow ? 0.125 : 0.046;
      const waist = short ? 0.412 : narrow ? 0.4 : 0.335;
      const half: Ring = [
        [0, 0.019],
        [waist, 0],
        [waist + 0.007, short ? 0.13 : 0.052],
        [short ? 0.483 : narrow ? 0.485 : 0.435, short ? 0.42 : 0.174],
        [0.488, short ? 0.79 : 0.306],
      ];
      if (style === 'jogger') half.push([0.418, 0.8], [0.401, 0.938], [outside, 0.948]);
      else if (!short) half.push([narrow ? 0.418 : 0.481, 0.607], [outside, 0.947]);
      half.push([outside, 0.996], [inside, 1]);
      if (!short) half.push([inside - 0.008, 0.94], [narrow ? 0.085 : 0.029, 0.595], [0.029, 0.326]);
      half.push([0, short ? 0.612 : 0.264]);
      return [mirror(half)];
    }
    case 'skirt':
      return [
        mirror([
          [0, 0.044],
          [0.358, 0],
          [0.371, 0.107],
          [0.436, 0.354],
          [0.5, 0.97],
          [0.25, 0.993],
          [0, 1],
        ]),
      ];
    case 'strap':
    case 'tank': {
      const thin = style === 'strap';
      return [
        mirror([
          [0, back ? 0.121 : 0.233],
          [0.095, back ? 0.114 : 0.211],
          [0.168, back ? 0.074 : 0.137],
          [0.218, 0.01],
          [thin ? 0.26 : 0.372, 0],
          [thin ? 0.258 : 0.369, 0.117],
          [thin ? 0.295 : 0.393, 0.225],
          [thin ? 0.369 : 0.433, 0.314],
          [0.483, 0.348],
          [0.448, 0.61],
          [0.5, 0.99],
          [0, 1],
        ]),
      ];
    }
    case 'rib':
    case 'crew':
    case 'zip': {
      const zip = style === 'zip',
        slim = style === 'rib';
      const top = zip ? 0.171 : 0.003,
        cut = zip ? (back ? 0.361 : 0.217) : back ? 0.043 : slim ? 0.157 : 0.093;
      const ring = mirror([
        [0, cut],
        [0.062, cut - 0.018],
        [zip ? 0.154 : 0.101, top],
        [0.229, top + 0.051],
        [0.299, top + 0.088],
        [0.344, top + 0.153],
        [0.409, 0.502],
        [0.498, 0.883],
        [0.49, 0.96],
        [0.395, 0.99],
        [0.37, 0.918],
        [0.289, 0.539],
        [slim ? 0.238 : 0.272, 0.925],
        [slim ? 0.251 : 0.267, 0.994],
        [0, 1],
      ]);
      return zip && !back ? [ring, rectangle(-0.014, 0.226, 0.028, 0.768)] : [ring];
    }
    case 'sport':
    case 'polo':
    case 'vneck': {
      const cut = back ? 0.061 : style === 'polo' ? 0.135 : 0.205;
      const neck: Ring = back
        ? [
            [0, cut],
            [0.058, 0.048],
          ]
        : [[0, cut]];
      return [
        mirror([
          ...neck,
          [0.105, 0],
          [0.279, 0.068],
          [0.329, 0.1],
          [0.499, 0.339],
          [0.34, 0.464],
          [0.278, 0.378],
          [0.259, 0.696],
          [0.269, 0.987],
          [0.177, 0.996],
          [0, 1],
        ]),
      ];
    }
    case 'tote':
      return [
        mirror([
          [0, 0.368],
          [0.5, 0.368],
          [0.499, 0.965],
          [0.455, 1],
          [0, 1],
        ]),
      ];
    case 'pouch':
      return [
        mirror([
          [0, 0.066],
          [0.435, 0.066],
          [0.481, 0.101],
          [0.497, 0.159],
          [0.448, 0.966],
          [0.412, 1],
          [0, 1],
        ]),
      ];
    case 'sack':
      return [
        mirror([
          [0, 0.075],
          [0.365, 0.072],
          [0.442, 0.052],
          [0.412, 0.119],
          [0.496, 0.913],
          [0.489, 0.988],
          [0.43, 1],
          [0, 1],
        ]),
      ];
    case 'cap':
      return [
        mirror([
          [0, 0.007],
          [0.165, 0.04],
          [0.296, 0.114],
          [0.387, 0.202],
          [0.456, 0.321],
          [0.5, 0.612],
          [0.404, 0.679],
          [0, 0.707],
        ]),
        ...(back
          ? [
              mirror([
                [0, 0.435],
                [0.094, 0.469],
                [0.151, 0.556],
                [0.16, 0.627],
                [0, 0.652],
              ]),
            ]
          : []),
      ];
    case 'beanie':
      return [
        mirror([
          [0, 0],
          [0.185, 0.028],
          [0.32, 0.104],
          [0.41, 0.2],
          [0.469, 0.339],
          [0.487, 0.614],
          [0.5, 0.656],
          [0.493, 0.987],
          [0, 1],
        ]),
      ];
    default:
      throw new Error('Modellen saknar plaggkontur');
  }
}

// Cached, finite keyspace. Scan only edges that can cross this y ordinate or
// come inside the clearance radius, even with tens of thousands of holes.
const shapeCache = new Map<string, Face>();
type Measure = { w: number; h: number };
const measuredShapes = new WeakMap<Measure, { base: Face; shape: Face }>();
export function measured(value?: Measure): value is Measure {
  return (
    !!value &&
    Number.isFinite(value.w) &&
    Number.isFinite(value.h) &&
    value.w >= 40 &&
    value.w <= 1200 &&
    value.h >= 40 &&
    value.h <= 1200
  );
}
export function silhouette(id: string, size?: string, side?: string, measurement?: Measure): Face | null {
  const shape = baseShape(id, size, side);
  if (!shape || !measured(measurement)) return shape;
  const hit = measuredShapes.get(measurement);
  if (hit && hit.base === shape && hit.shape.w === measurement.w && hit.shape.h === measurement.h) return hit.shape;
  const { w, h } = measurement,
    sx = w / shape.w,
    sy = h / shape.h;
  const rings = shape.rings.map((ring) => ring.map(([x, y]): Pt => [x * sx, y * sy]));
  const calibrated = { x: shape.x * sx, y: shape.y * sy, w, h, rings };
  measuredShapes.set(measurement, { base: shape, shape: calibrated });
  return calibrated;
}
function baseShape(id: string, size?: string, side?: string): Face | null {
  if (!Object.hasOwn(models, id)) return null;
  const back = side === 'back',
    key = [id, sizeFor(id, size), back].join('/');
  const existing = shapeCache.get(key);
  if (existing) return existing;
  const { w, h } = dimensions(id, size);
  const rings = outline(models[id][7], back).map((ring) => ring.map(([x, y]): Pt => [x * w, y * h]));
  const xs = rings.flat().map((p) => p[0]),
    ys = rings.flat().map((p) => p[1]);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys);
  const shape = { rings, x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
  shapeCache.set(key, shape);
  return shape;
}

type Edge = { x: number; y: number; dx: number; dy: number; len2: number; first: number };
const bands = new WeakMap<Face, Edge[][]>();
const ROW = 24;
function indexed(shape: Face): Edge[][] {
  const cached = bands.get(shape);
  if (cached) return cached;
  const bins: Edge[][] = [];
  const top = shape.y - shape.h / 2;
  for (const ring of shape.rings)
    ring.forEach(([x, y], i) => {
      const [ex, ey] = ring[(i + 1) % ring.length],
        dx = ex - x,
        dy = ey - y;
      const first = Math.max(0, Math.floor((Math.min(y, ey) - top) / ROW));
      const last = Math.floor((Math.max(y, ey) - top) / ROW);
      const edge = { x, y, dx, dy, len2: dx * dx + dy * dy, first };
      for (let j = first; j <= last; j++) (bins[j] ??= []).push(edge);
    });
  bands.set(shape, bins);
  return bins;
}
export function contains(shape: Face | null, px: number, py: number, radius = 0): boolean {
  if (
    !shape ||
    !Number.isFinite(px + py + radius) ||
    radius < 0 ||
    Math.abs(px - shape.x) + radius > shape.w / 2 + 1e-8 ||
    Math.abs(py - shape.y) + radius > shape.h / 2 + 1e-8
  )
    return false;
  const bins = indexed(shape),
    rowY = py - shape.y + shape.h / 2;
  const start = Math.max(0, Math.floor((rowY - radius) / ROW));
  const end = Math.min(bins.length - 1, Math.floor((rowY + radius) / ROW));
  let inside = false;
  for (let j = start; j <= end; j++)
    for (const { x, y, dx, dy, len2, first } of bins[j] || []) {
      if (j > start && first !== j) continue;
      const u = px - x,
        v = py - y;
      if (v < 0 !== v < dy && u < (dx * v) / dy) inside = !inside;
      if (radius > 0) {
        const t = len2 ? Math.min(1, Math.max(0, (u * dx + v * dy) / len2)) : 0;
        const ex = u - dx * t,
          ey = v - dy * t;
        if (ex * ex + ey * ey < radius * radius - 1e-8) return false;
      }
    }
  return inside;
}
export function path(shape: Pick<Face, 'rings'>): string {
  return shape.rings.map((ring) => 'M' + ring.map(([x, y]) => x + ',' + y).join('L') + 'Z').join(' ');
}

export function illustration(
  style: string,
  back: boolean,
  w: number,
  h: number,
  tone: string,
  uid: string
): string {
  const rings = outline(style, back).map((r) => r.map(([x, y]): Pt => [x * 1000, y * 1000]));
  const color = /^#[\da-f]{6}$/i.test(tone) ? tone : '#777888';
  return drawFabric(style, back, w, h, color, uid, path({ rings }));
}

export type Zone = [label: string, x: number, y: number, w: number, h: number];
export function placements(id: string, back: boolean, w: number, h: number) {
  const [, kind, , , , , , style] = models[id];
  const zones: Record<string, Zone> = {};
  const zone = (k: string, t: string, x: number, y: number, a: number, b: number) =>
    (zones[k] = [t, x * w, y * h, a * w, b * h]);
  function pair(k: string, t: string, x: number, y: number, a: number, b: number) {
    zone(k + 'L', t + ' · vänster', -x, y, a, b);
    zone(k + 'R', t + ' · höger', x, y, a, b);
  }
  if (kind === 'accessory') {
    if (style === 'cap') {
      if (!back) zone('mid', 'Front', 0, 0.407, 0.636, 0.33);
      else zone('mid', 'Ovanför öppningen', 0, 0.268, 0.474, 0.17);
      pair('panel', 'Panel', 0.277, 0.438, 0.18, 0.251);
    } else if (style === 'beanie') {
      zone('mid', 'Uppvik', 0, 0.818, 0.739, 0.23);
      pair('panel', 'Uppvik', 0.292, 0.819, 0.271, 0.235);
      zone('top', 'Övre del', 0, 0.424, 0.556, 0.321);
    } else {
      const tote = style === 'tote',
        y = tote ? 0.682 : 0.532,
        height = tote ? 0.495 : 0.716;
      zone('mid', 'Mitt på', 0, y, 0.76, height);
      zone('top', tote ? 'Under handtagen' : 'Övre kant', 0, y - height * 0.36, 0.68, height * 0.197);
      zone('hem', 'Nederkant', 0, y + height * 0.36, 0.68, height * 0.215);
      pair('corner', 'Nedre hörn', 0.294, y + height * 0.31, 0.194, height * 0.248);
      pair('edge', 'Längs sidan', 0.324, y, 0.141, height * 0.89);
    }
  } else if (style === 'skirt') {
    zone('mid', back ? 'Bakstycke' : 'Framstycke', 0, 0.559, 0.689, 0.613);
    pair('p', back ? 'Bakficka' : 'Framficka', 0.236, 0.334, 0.199, back ? 0.25 : 0.12);
    zone('hem', 'Nederkant', 0, 0.878, 0.839, 0.158);
    pair('side', 'Längs sidan', 0.305, 0.642, 0.129, 0.527);
  } else if (kind === 'jeans' || kind === 'bottom') {
    const short = style === 'shorts',
      sweats = style === 'jogger' || style === 'sweat',
      narrow = style === 'jogger' || style === 'slim';
    pair(
      short ? 'hem' : 'thigh',
      short ? 'Benslut' : 'Lår',
      0.245,
      short ? 0.85 : 0.347,
      0.323,
      short ? 0.204 : 0.207
    );
    if (!sweats || !back)
      pair(
        'p',
        back ? 'Bakficka' : 'Framficka',
        0.229,
        short ? 0.316 : 0.145,
        0.201,
        short ? (back ? 0.236 : 0.097) : back ? 0.096 : 0.048
      );
    pair('waist', 'Linning', 0.175, short ? 0.077 : 0.032, 0.207, short ? 0.063 : 0.022);
    if (!short) {
      pair('line', 'Längs benet', 0.241, 0.573, narrow ? 0.178 : 0.275, 0.658);
      pair('calf', 'Underben', 0.253, 0.718, narrow ? 0.178 : 0.28, 0.315);
      pair('hem', 'Benslut', 0.251, 0.907, narrow ? 0.208 : 0.32, 0.066);
      pair('side', 'Sidorand', narrow ? 0.349 : 0.42, 0.585, 0.045, 0.58);
      if (style === 'cargo') pair('cargo', 'Benficka', 0.331, 0.405, 0.206, 0.109);
    } else pair('leg', 'Byxben', 0.239, 0.706, 0.316, 0.427);
  } else {
    const sleeveless = style === 'tank' || style === 'strap',
      zip = style === 'zip',
      long = zip || style === 'rib' || style === 'crew';
    if (zip && !back) pair('top', 'Bröst', 0.134, 0.412, 0.153, 0.143);
    if (!zip || back) {
      zone('mid', back ? 'Rygg' : 'Bröst', 0, zip ? 0.592 : 0.459, sleeveless ? 0.647 : 0.417, zip ? 0.37 : 0.308);
      pair(
        'top',
        back ? 'Skuldra' : 'Bröst',
        sleeveless ? 0.188 : 0.137,
        zip ? 0.406 : 0.344,
        sleeveless ? 0.201 : 0.126,
        0.135
      );
    }
    if (!sleeveless)
      pair('arm', 'Ärm', long ? 0.365 : 0.35, long ? 0.598 : 0.284, long ? 0.07 : 0.121, long ? 0.164 : 0.116);
    if (long) pair('cuff', 'Mudd', 0.431, 0.919, 0.077, 0.064);
    if (back) zone('neck', zip ? 'Under huvan' : 'Nacke', 0, zip ? 0.409 : 0.172, 0.173, 0.066);
    if (zip && !back) pair('pouch', 'Magficka', 0.119, 0.747, 0.155, 0.13);
    else zone('hem', 'Nederkant', 0, 0.874, sleeveless ? 0.71 : 0.412, 0.104);
  }
  return zones;
}

// For a newly inserted motif, find an initial patch of fabric. Placement
// remains free afterwards. Test the full rectangle, not just its corners:
// a zipper slit or a triangular gap can be entirely inside those corners.
export function fitSpot(shape: Face, requestedW: number, requestedH: number, zones: Zone[], maximize = false) {
  const w = Math.max(1, requestedW || 1),
    h = Math.max(1, requestedH || 1);
  function encloses(x: number, y: number, scale: number) {
    const halfW = (w * scale) / 2 + 2,
      halfH = (h * scale) / 2 + 2;
    if (Math.abs(x - shape.x) + halfW > shape.w / 2 || Math.abs(y - shape.y) + halfH > shape.h / 2) return false;
    for (const ring of shape.rings) {
      let [ax, ay] = ring[ring.length - 1];
      for (const [bx, by] of ring) {
        const dx = bx - ax,
          dy = by - ay;
        // Intersect the x/y parameter intervals of this segment inside the box.
        const x1 = dx ? (x - halfW - ax) / dx : Math.abs(ax - x) > halfW ? Infinity : -Infinity;
        const x2 = dx ? (x + halfW - ax) / dx : Infinity;
        const y1 = dy ? (y - halfH - ay) / dy : Math.abs(ay - y) > halfH ? Infinity : -Infinity;
        const y2 = dy ? (y + halfH - ay) / dy : Infinity;
        if (Math.max(0, Math.min(x1, x2), Math.min(y1, y2)) <= Math.min(1, Math.max(x1, x2), Math.max(y1, y2)))
          return false;
        ax = bx;
        ay = by;
      }
    }
    return true;
  }
  let x = shape.x,
    y = shape.y,
    best = 0;
  const anchors: Pt[] = [[x, y], ...zones.map(([, u, v]): Pt => [u, v])];
  for (const [u, v] of anchors) {
    if (!contains(shape, u, v, 3)) continue;
    if (!maximize && encloses(u, v, 1)) return { x: u, y: v, w, h };
    let lo = 0,
      hi = Math.min(shape.w / w, shape.h / h);
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (encloses(u, v, mid)) lo = mid;
      else hi = mid;
    }
    if (lo > best) {
      x = u;
      y = v;
      best = lo;
    }
  }
  return { x, y, w: w * best, h: h * best };
}
