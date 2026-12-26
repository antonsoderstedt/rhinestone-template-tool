import type { Frame, Layout, Paint, Part, XY } from '@/src/lib/rhinestone-engine/studio3/composition';
import { validLayout } from '@/src/lib/rhinestone-engine/studio3/paint';
import { drawingData } from '../crystal/free/schema.mjs';

// No session, prompt or garment photo. A recipe is local to a single layer.
// Export always uses the actual accepted positions until a user applies a new preview.
export type Pattern = {
  part: Part;
  frame: Frame;
  sizes: string[];
  seed: number;
  extra: number;
  fade: Paint['fade'];
  budget: number;
  mirror: boolean;
  mask: Part[];
  boundary?: XY[];
  layout?: Layout;
};

const finite = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi;
const whole = (n: number, hi: number) => Number.isInteger(n) && finite(n, 1, hi);
const trace = (points: XY[], min: number, max: number) =>
  Array.isArray(points) &&
  points.length >= min &&
  points.length <= max &&
  points.every((p) => p && finite(p.x, -10000, 10000) && finite(p.y, -10000, 10000));
export function validPart(p: Part, voidPart = false) {
  // Automatic fitting, after the planner, may scale a 1% control below 1%.
  return (
    !!p &&
    typeof p === 'object' &&
    (voidPart ? p.kind === 'void' : p.kind !== 'void') &&
    finite(p.w, 0.00001, 100) &&
    finite(p.h, 0.00001, 100) &&
    !!drawingData({
      title: 'Form',
      palette: ['#ffffff'],
      parts: [
        {
          ...p,
          kind: voidPart ? 'circle' : p.kind,
          w: Math.max(1, p.w),
          h: Math.max(1, p.h),
        },
      ],
    })
  );
}
export function validSizes(sizes: string[], holes: Record<string, number>) {
  return (
    Array.isArray(sizes) &&
    sizes.length > 0 &&
    sizes.length <= 16 &&
    sizes.every((s) => typeof s === 'string' && Object.hasOwn(holes, s))
  );
}
export function validPattern(r: Pattern, holes: Record<string, number>) {
  return (
    !!r &&
    validPart(r.part) &&
    validSizes(r.sizes, holes) &&
    Number.isInteger(r.seed) &&
    finite(r.seed, 0, 0xffffffff) &&
    finite(r.extra, 0, 50) &&
    ['up', 'down', 'none', 'radial'].includes(r.fade) &&
    whole(r.budget, 12000) &&
    typeof r.mirror === 'boolean' &&
    Array.isArray(r.mask) &&
    r.mask.length <= 9 &&
    r.mask.every((p) => validPart(p, true)) &&
    (r.boundary === undefined || trace(r.boundary, 3, 512)) &&
    (r.layout === undefined || validLayout(r.layout)) &&
    !!r.frame &&
    finite(r.frame.w, 0.00001, 1600) &&
    finite(r.frame.h, 0.00001, r.frame.guide ? 50000 : 1600) &&
    finite(r.frame.x, -10000, 10000) &&
    finite(r.frame.y, -10000, 10000) &&
    (r.frame.guide === undefined || trace(r.frame.guide, 2, 4096))
  );
}

export function offsetPattern(r: Pattern, origin: XY, scale = 1): Pattern {
  const shift = ({ x, y }: XY) => ({ x: (x - origin.x) * scale, y: (y - origin.y) * scale });
  const frame = {
    ...shift(r.frame),
    w: r.frame.w * scale,
    h: r.frame.h * scale,
    guide: r.frame.guide?.map(shift),
  };
  const { layout } = r;
  return {
    ...r,
    frame,
    boundary: r.boundary?.map(shift),
    layout:
      !layout || scale === 1
        ? layout
        : {
            ...layout,
            ringStep: layout.ringStep === undefined ? undefined : layout.ringStep * scale,
            rowStep: layout.rowStep === undefined ? undefined : layout.rowStep * scale,
            wave: layout.wave === undefined ? undefined : layout.wave * scale,
          },
  };
}
