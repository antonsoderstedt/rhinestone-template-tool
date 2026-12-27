import type { Layout, Paint, Part, Mark } from '@/src/lib/rhinestone-engine/studio3/composition';
import { validLayout } from '@/src/lib/rhinestone-engine/studio3/paint';
import { seededRandom } from '@/src/lib/rhinestone-engine/allOver/allOverShapes';
import { defaults, markNames, parametric, type Settings } from '../crystal/free/brief';
import { createDesign } from '../crystal/free/compose';
import type { Context } from '../crystal/propose';
import { crystal, holes, rose } from '../project';
import { validPart, validSizes } from './spec';

export type Sample = {
  part: Part;
  color: string;
  accent: string;
  sizes: string[];
  extra: number;
  layout?: Layout;
  fade: Paint['fade'];
  budget: number;
  seed: number;
  decor: 'star' | 'diamond' | 'flower' | 'leaf' | 'heart' | 'none';
  repeats: number;
  opening: number;
  leopard?: boolean;
};
export type Favorite = { name: string; sample: Sample };
export type Choice = Exclude<Mark, 'void'> | 'leopard';
export function sample(kind: Choice): Sample {
  const base = parametric(kind === 'leopard' ? 'loop' : kind);
  const part: Part =
    kind === 'path'
      ? {
          ...base,
          points: [
            [10, 0],
            [90, 30],
            [15, 60],
            [80, 100],
          ],
        }
      : kind === 'loop' || kind === 'leopard'
        ? {
            ...base,
            points: [
              [10, 18],
              [45, 0],
              [95, 25],
              [85, 70],
              [40, 100],
              [0, 80],
            ],
          }
        : kind === 'radial'
          ? { ...base, turns: 6 }
          : kind === 'flower'
            ? { ...base, turns: 7 }
            : base;
  const layout =
    kind === 'radial'
      ? { ringStep: 5, centreStone: true }
      : kind === 'flow' || kind === 'path'
        ? { rows: 2, rowStep: 6, wave: 0 }
        : undefined;
  return {
    part,
    color: crystal,
    accent: rose,
    sizes: ['SS6'],
    layout,
    extra: 0.5,
    fade: 'none',
    budget: 1800,
    seed: 173,
    decor: 'none',
    repeats: 4,
    opening: 0,
    leopard: kind === 'leopard',
  };
}
function valid(v: Sample) {
  const hex = (color: string) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
  const n = (a: number, min: number, max: number) => Number.isInteger(a) && a >= min && a <= max;
  return (
    !!v &&
    hex(v.color) &&
    hex(v.accent) &&
    validPart(v.part) &&
    validSizes(v.sizes, holes) &&
    Number.isFinite(v.extra) &&
    v.extra >= 0 &&
    v.extra <= 50 &&
    (v.layout === undefined || validLayout(v.layout)) &&
    ['none', 'down', 'up', 'radial'].includes(v.fade) &&
    n(v.budget, 1, 12000) &&
    n(v.seed, 0, 0xffffffff) &&
    ['none', 'star', 'diamond', 'flower', 'leaf', 'heart'].includes(v.decor) &&
    n(v.repeats, 1, 12) &&
    n(v.opening, 0, 85) &&
    (v.leopard === undefined || typeof v.leopard === 'boolean')
  );
}
export function savedSamples(raw: string): Favorite[] {
  if (raw.length > 400000) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data)
      ? data
          .filter(
            (x: Favorite) =>
              x && typeof x.name === 'string' && x.name.length > 0 && x.name.length <= 52 && valid(x.sample)
          )
          .slice(0, 32)
      : [];
  } catch {
    return [];
  }
}

// A small repeat of individually irregular loops, rather than an imported texture.
// Each band stays editable through its own spline control points.
function spots(s: Sample) {
  const random = seededRandom(s.seed);
  return Array.from({ length: 5 }, (_, i): Part => {
    const points = Array.from({ length: 9 }, (_, j): [number, number] => {
      const angle = (2 * Math.PI * j) / 9,
        r = 23 + 26 * random();
      return [50 + r * Math.sin(angle), 50 + r * Math.cos(angle)];
    });
    return {
      ...s.part,
      kind: 'loop',
      x: 12 + 19 * i,
      y: i % 2 ? 74 : 26,
      w: 17 + random() * 7,
      h: Math.min(s.part.h, 21),
      count: s.repeats,
      tilt: Math.round(random() * 85 - 40),
      points,
      ink: i % 2,
    };
  });
}

export function buildPattern(ctx: Context, s: Sample, options: Partial<Settings> = {}) {
  if (!valid(s)) throw Error('Kontrollera mönsterinställningarna.');
  const parts = s.leopard ? spots(s) : [s.part];
  if (s.decor !== 'none') parts.push({ ...parametric(s.decor, 1), w: 22, h: 18, count: s.repeats });
  if (s.opening) parts.push({ ...parametric('void'), w: s.opening, h: s.opening });
  const settings = { ...defaults, ...options, budget: s.budget, sizes: s.sizes, fade: s.fade };
  const title = s.leopard ? 'Leopard' : markNames[s.part.kind];
  const q = createDesign(ctx, {
    settings,
    drawing: { title, parts, palette: [s.color, s.accent] },
    seed: s.seed,
    layout: s.layout,
    extraGap: s.extra,
    manual: s.leopard ? 'spots' : 'regular',
    trace: settings.target === 'sketch' || settings.target === 'lasso' ? ctx.region : undefined,
  });
  if (q.blocked) throw Error(q.blocked);
  return q;
}
