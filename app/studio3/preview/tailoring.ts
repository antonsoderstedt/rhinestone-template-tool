// Read-only drape in millimetres. The flat silhouette and the printed XY
// coordinates are shared with Studio 2. Only Z changes in this preview.
import { patternSurface } from '../../../studio2/patternSurface';
import { outline } from '../../../studio2/wardrobe';

const { abs, cos, exp, max, min, sin, sqrt } = Math;
const round = (x: number) => sqrt(max(0, 1 - x * x));
const bell = (x: number) => exp(-x * x);
function ease(y: number, low: number, high: number) {
  const t = min(1, max(0, (y - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

// Share the midpoint across adjacent triangles so that highlights move
// continuously over elbows and cuffs. Do not modify the production pattern.
function refine(panel: ReturnType<typeof patternSurface>) {
  const { positions: p, indices } = panel;
  const edges = new Map<number, number>();
  const stride = p.length / 3;
  function midpoint(a: number, b: number) {
    const key = min(a, b) * stride + max(a, b);
    const found = edges.get(key);
    if (found !== undefined) return found;
    const index = p.length / 3;
    for (let i = 0; i < 3; i++) p.push((p[3 * a + i] + p[3 * b + i]) / 2);
    edges.set(key, index);
    return index;
  }
  const triangles: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const d = midpoint(a, b),
      e = midpoint(b, c),
      f = midpoint(c, a);
    triangles.push(a, d, f, d, b, e, e, c, f, d, e, f);
  }
  return { positions: p, indices: triangles };
}

export function tailoredPanel(style: string, side: 1 | -1, w: number, h: number) {
  const mesh = refine(patternSurface(style, side, w, h));
  const p = mesh.positions;
  const ring = outline(style, side === -1)[0];
  const scale = min(w, h);
  const legs = ['wide', 'slim', 'cargo', 'shorts', 'sweat', 'jogger'].includes(style);
  const knit = ['rib', 'tank', 'strap'].includes(style);
  const long = ['crew', 'rib', 'zip'].includes(style);
  const vest = style === 'tank' || style === 'strap';
  const bag = ['tote', 'sack', 'pouch'].includes(style);
  const widths = new Map<number, number>();
  if (style === 'zip') {
    for (let i = 0; i < p.length; i += 3) {
      const key = Math.round((-p[i + 1] / h) * 1e7);
      widths.set(key, max(widths.get(key) ?? 0, abs(p[i]) / w));
    }
  }
  const rows = new Map<number, number[]>();
  // Positive half of the outline at this height, from the centre outwards.
  // A gap between body and sleeve (or the two legs) creates extra crossings.
  function section(y: number) {
    const key = Math.round(y * 1e7);
    const saved = rows.get(key);
    if (saved) return saved;
    const at = min(1 - 1e-8, y + 1e-8);
    const xs: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i],
        [x1, y1] = ring[(i + 1) % ring.length];
      if (y0 > at === y1 > at) continue;
      const x = x0 + ((x1 - x0) * (at - y0)) / (y1 - y0);
      if (x >= 0) xs.push(x);
    }
    xs.sort((a, b) => a - b);
    rows.set(key, xs);
    return xs;
  }

  function depth(x: number, y: number) {
    const u = abs(x);
    const xs = section(y);
    const edge = max(0.001, xs[xs.length - 1] ?? 0);
    const arc = round(u / edge);
    const sway = sin(22 * x + 2 * y + side * 0.32);
    if (style === 'cap') {
      // Ellipsoidal crown and a stiff peak curving away from its lower seam.
      const seam = u < 0.404 ? 0.707 - (0.028 * u) / 0.404 : 0.679 - (0.067 * (u - 0.404)) / 0.096;
      const width = y >= 0.612 - 1e-7 ? 0.5 : edge;
      const crown = 0.87 * width * round(u / width);
      if (y <= seam + 1e-7 || side === -1) return crown;
      return 0.435 * round(u * 2) + 1.06 * (y - seam);
    }
    if (style === 'beanie') return arc * (0.66 * edge + 0.023 * ease(y, 0.616, 0.661) + 0.008 * sway);
    if (bag) {
      if (style === 'tote' && y < 0.368) {
        // The two handles hang apart even when viewed edge-on.
        return 0.048 + 0.022 * cos(y * 8.5);
      }
      const volume =
        style === 'sack'
          ? 0.139 * ease(y, 0.04, 0.33)
          : style === 'pouch'
            ? 0.18 * ease(y, 0.06, 0.41)
            : 0.034 + 0.056 * ease(y, 0.39, 0.84);
      const pull =
        style === 'sack'
          ? 0.013 * cos(54 * x + 2 * y) * bell((y - 0.22) / 0.24)
          : -0.009 * bell((u - 0.224 + 0.13 * (y - 0.368)) / 0.034) * bell((y - 0.42) / 0.21);
      return arc * (volume * (1 - 0.65 * ease(y, 0.92, 1)) + pull + 0.007 * sway);
    }
    if (legs) {
      // A single curved waistband separates into an ellipse for each leg.
      const fork = style === 'shorts' ? 0.612 : 0.264;
      const split = ease(y, fork * 0.57, fork);
      const inner = xs.length === 2 ? xs[0] : 0;
      const r = max(0.001, (edge - inner) / 2);
      const t = (u - inner) / r - 1;
      const knee = y + 0.055 * t + 0.013 * side * sin(12 * x);
      const bend =
        style === 'shorts'
          ? 0
          : 0.012 * bell((knee - 0.61) / 0.09) * sin(80 * knee) +
            0.009 * bell((knee - 0.88) / 0.09) * cos(96 * knee);
      const hip = arc * (0.175 + (side < 0 ? 0.045 : 0.012) * bell((y - 0.16) / 0.092));
      const leg = round(t) * (r * (style === 'wide' ? 0.51 : 0.72) + bend + 0.007 * sway);
      return (hip * (1 - split) + leg * split) * (1 + 0.038 * cos(37 * x + 5 * y));
    }
    if (style === 'skirt') return arc * (0.183 + y * (0.015 + 0.014 * sway));

    // The shoulders carry the fabric. Tension folds radiate down from the
    // armpit and loosen below the waist. Knitted tops fit closer to the body.
    const zip = style === 'zip';
    const torso = long ? 0.289 : 0.278;
    const join = long ? 0.539 : 0.378;
    const separate = xs.length === 3;
    const bodyEdge = vest ? edge : separate ? xs[0] : min(edge, torso);
    const chest = round(u / bodyEdge);
    const amount = knit ? 0.105 : zip ? 0.143 : 0.126;
    const elbow = y + 0.7 * u;
    const sleeveEdge = separate ? xs[1] : max(0, torso - (join - y) * 0.21);
    const sleeve =
      !vest && edge > sleeveEdge && y < (long ? 0.99 : 0.464)
        ? round((2 * u - edge - sleeveEdge) / (edge - sleeveEdge))
        : 0;
    const crease = 0.0045 * bell((elbow - 0.83) / 0.12) * sin(76 * elbow + side + sin(x * 17));
    const cuff = 1 - (long ? 0.23 * ease(y, 0.865, 0.94) : 0);
    const arm = sleeve * (0.066 + crease) * cuff;
    const tension = y + 0.66 * u + 0.036 * sin(11 * x);
    const pleats =
      0.006 * ease(u, 0.03, 0.18) * bell((tension - 0.58) / 0.12) * sin(51 * tension - 2 * x) +
      ease(y, 0.4, 1) * (0.011 * sin(35 * x + 2.2 * y) + 0.004 * cos(68 * x - 5 * y));
    const waist = 1 - (long ? 0.09 * ease(y, 0.88, 0.94) : 0);
    const trunk = chest * (amount + pleats + 0.007 * sway) * waist;
    const shoulders = (1 - ease(y, join * 0.4, join)) * arc * (vest ? 0 : 0.078);
    const neck = zip ? 0.17 : 0;
    const upper = Math.hypot(max(trunk, arm), shoulders) * (0.33 + 0.67 * ease(y, neck, neck + 0.2));
    if (!zip) return upper;
    const hood =
      ease(y, 0.006, 0.036) *
      round(u / max(0.001, min(0.19, widths.get(Math.round(y * 1e7)) ?? 0.19))) *
      (0.051 + 0.095 * ease(y, 0, 0.15));
    return max(upper * ease(y, 0.16, 0.22), hood * (1 - ease(y, 0.14, side > 0 ? 0.26 : 0.39)));
  }
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] / w,
      y = -p[i + 1] / h;
    p[i + 2] = side * scale * max(0, depth(x, y));
  }
  return mesh;
}
