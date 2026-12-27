import { seededRandom } from '../allOver/allOverShapes';
import { ALL_OVER_MAX_STONES } from '../allOver/allOverTemplate';
import { samples } from './brush';
import { marks, type Layout, type Paint, type Painted, type XY } from './composition';
import { fill } from './fill';
import { paintPaths } from './paintPaths';
import { placements, reserve } from './spacing';

const distance = (a: XY, b: XY) => Math.hypot(b.x - a.x, b.y - a.y);
const within = (n: number, max = 100) => Number.isFinite(n) && n >= 0 && n <= max;
const finite = ({ x, y }: XY) => Math.max(Math.abs(x), Math.abs(y)) <= 10000;
const unit = (t: number) => Math.max(0, Math.min(1, t));

export function validLayout(layout: Layout) {
  const step = (n: number) => within(n, 120) && n >= 1.5;
  return (
    !!layout &&
    typeof layout === 'object' &&
    !Array.isArray(layout) &&
    (layout.ringStep === undefined || step(layout.ringStep)) &&
    (layout.centreStone === undefined || typeof layout.centreStone === 'boolean') &&
    (layout.rows === undefined || (Number.isInteger(layout.rows) && layout.rows >= 1 && layout.rows <= 8)) &&
    (layout.rowStep === undefined || step(layout.rowStep)) &&
    (layout.wave === undefined || within(layout.wave, 200))
  );
}

function validate({ part: p, frame, sizes, limit, gap, seed, fade, layout }: Paint) {
  if (
    (layout !== undefined && !validLayout(layout)) ||
    !marks.includes(p.kind) ||
    !['outline', 'solid', 'double'].includes(p.fill) ||
    !['none', 'up', 'down', 'radial'].includes(fade) ||
    ![p.x, p.y, p.w, p.h].every((n) => within(n)) ||
    !p.w ||
    !p.h ||
    !within(Math.abs(p.tilt), 180) ||
    ![p.count, p.turns].every((n) => Number.isInteger(n) && n >= 1 && n <= 12) ||
    (p.points &&
      (p.points.length > 128 ||
        p.points.length < (p.kind === 'path' || p.kind === 'flow' ? 2 : 3) ||
        p.points.some(([x, y]) => !within(x) || !within(y)))) ||
    !finite(frame) ||
    !within(frame.w, 1600) ||
    !frame.w ||
    !within(frame.h, frame.guide ? 50000 : 1600) ||
    !frame.h ||
    (frame.guide && (frame.guide.length > 4096 || frame.guide.length < 2 || !frame.guide.every(finite))) ||
    !Number.isFinite(seed) ||
    !within(gap) ||
    !Number.isInteger(limit) ||
    !within(limit, ALL_OVER_MAX_STONES) ||
    !sizes.length ||
    sizes.length > 16 ||
    sizes.some((s) => !s.ss || !within(s.d, 30) || s.d < 1.5)
  )
    throw new RangeError('Kontrollera mått, kurvor, stenstorlekar och antal för den fria teckningen.');
}

// Interpolate by distance, keeping the original interior vertices. Pointer
// event frequency must not alter a seam's endpoints or the spacing of repeats.
function measureGuide(input: XY[]) {
  const points = [input[0]];
  const lengths = [0];
  let total = 0;
  for (const p of input.slice(1)) {
    const length = distance(points.at(-1)!, p);
    if (length < 1e-8) continue;
    total += length;
    lengths.push(total);
    points.push(p);
  }
  if (!total || total > 50000) throw new RangeError('Kontrollera längden på den ritade linjen.');
  function at(t: number) {
    const target = unit(t) * total;
    let i = 1,
      high = lengths.length - 1;
    while (i < high) {
      const mid = (i + high) >> 1;
      if (lengths[mid] < target) i = mid + 1;
      else high = mid;
    }
    const a = points[i - 1],
      b = points[i];
    const k = (target - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    const point = k === 1 ? b : { x: a.x + k * (b.x - a.x), y: a.y + k * (b.y - a.y) };
    return { point, angle: Math.atan2(a.x - b.x, b.y - a.y) };
  }
  function span(start: number, end: number) {
    return [
      at(start).point,
      ...points.filter((_, i) => lengths[i] > start * total && lengths[i] < end * total),
      at(end).point,
    ];
  }
  return { total, at, span };
}

function parallel(path: XY[], offset: (t: number) => number) {
  return path.map((p, i) => {
    const a = path[i - 1] ?? p,
      b = path[i + 1] ?? p;
    const k = offset(i / (path.length - 1)) / (distance(a, b) || 1);
    return { x: p.x + (b.y - a.y) * k, y: p.y - (b.x - a.x) * k };
  });
}

function orientation(centre: XY, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return ({ x, y }: XY) => ({ x: centre.x + c * x - s * y, y: centre.y + s * x + c * y });
}

function artBounds(paths: XY[][], preserve: boolean) {
  if (preserve) return { x: 0, y: 0, rx: 1, ry: 1 };
  const all = paths.flat(),
    xs = all.map((p) => p.x),
    ys = all.map((p) => p.y);
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys);
  return { x: (l + r) / 2, y: (t + b) / 2, rx: (r - l) / 2 || 1, ry: (b - t) / 2 || 1 };
}

// Distribute a small allowance across every contour, vein and flourish.
// Each open curve with two or more samples retains both of its endpoints.
function sampleTracks(rings: XY[][], lines: XY[][], pitch: number, limit: number) {
  const tracks = [...rings, ...lines];
  const counts = tracks.map((track, i) => {
    let length = i < rings.length ? distance(track[0], track.at(-1)!) : 0;
    for (let j = 1; j < track.length; j++) length += distance(track[j - 1], track[j]);
    return Math.max(1, Math.floor(length / pitch) + Number(i >= rings.length));
  });
  const total = counts.reduce((a, b) => a + b, 0);
  let used = 0;
  return tracks.flatMap((track, i) => {
    const previous = used;
    used += counts[i];
    const quota =
      total <= limit
        ? counts[i]
        : Math.round((used * limit) / total) - Math.round((previous * limit) / total);
    return samples(track, i < rings.length, pitch, quota);
  });
}

function retention(fade: Paint['fade'], x: number, y: number) {
  if (fade === 'none') return 1;
  const strength = fade === 'radial' ? 1 - Math.hypot(x, y) : (1 + (fade === 'up' ? y : -y)) / 2;
  return 0.055 + 0.945 * unit(strength) ** 1.45;
}

/** Expand one editable primitive in its own measured frame. The scene is
 * responsible for garment, vinyl, negative space and cross-part obstacles. */
export function paint(input: Paint): Painted {
  validate(input);
  const { frame, part, seed, sizes, limit, gap, color, fade, layout } = input;
  const { kind, count } = part;
  const guide = frame.guide && measureGuide(frame.guide);
  const largest = sizes.reduce((a, b) => (a.d >= b.d ? a : b));
  const settings = { ...largest, secondary: largest, gap, seed, style: 'hex' };
  const index = placements({ ...settings, maxCount: Math.max(1, limit) });
  const diameter = largest.d,
    pitch = diameter + index.gap + reserve;
  const radial = kind === 'radial' && layout?.ringStep;
  const stepped = (kind === 'flow' || kind === 'path') && layout?.rows;
  if ((radial && radial < pitch) || (stepped && stepped > 1 && (layout?.rowStep ?? pitch) < pitch))
    throw new RangeError(
      'Öka radavståndet till minst ' +
        (Math.ceil(100 * pitch) / 100).toFixed(2).replace('.', ',') +
        ' mm eller välj mindre stenar.'
    );
  const randomFade = seededRandom(seed + 723);
  const randomSize = seededRandom(seed + 1103);
  const pending: typeof sizes = [];
  const rings: XY[][] = [];
  const fadeBounds = frame.guide ? artBounds([frame.guide], false) : undefined;
  const fadeCentre = fadeBounds ?? frame;
  const fadeX = Math.max(fadeBounds?.rx ?? 0, frame.w / 2);
  const fadeY = fadeBounds ? Math.max(fadeBounds.ry, frame.w / 2) : frame.h / 2;
  const length = guide?.total ?? frame.h;
  const w = (frame.w * part.w) / 100;
  const h = length * Math.min(part.h / 100, count > 1 ? 0.86 / count : 1);
  const shift = (part.x / 100 - 0.5) * frame.w;
  const stroke = kind === 'path' || kind === 'flow';
  for (let copy = 0; copy < count; copy++) {
    const allowance = Math.round(((copy + 1) * limit) / count) - Math.round((copy * limit) / count);
    const fraction = (copy + part.y / 100) / count;
    const anchor = guide?.at(fraction);
    const centre = anchor
      ? orientation(anchor.point, anchor.angle)({ x: shift, y: 0 })
      : { x: frame.x + shift, y: frame.y + (fraction - 0.5) * frame.h };
    const turn = (anchor?.angle ?? 0) + (part.tilt * Math.PI) / 180;
    const transform = orientation(centre, turn);
    const copySeed = seed + 1013 * copy;
    const random = seededRandom(copySeed);
    function commit(points: XY[]) {
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const x = (p.x - fadeCentre.x) / fadeX,
          y = (p.y - fadeCentre.y) / fadeY;
        if (randomFade() > retention(fade, x, y)) continue;
        // Shuffle one set at a time. A short successful run can still use
        // every requested size. A rejected position consumes no inventory.
        if (!pending.length) pending.push(...sizes);
        const choice = Math.floor(randomSize() * pending.length);
        const before = index.dots.length;
        index.place(p, pending[choice]);
        if (index.dots.length > before) pending.splice(choice, 1);
      }
    }

    if (kind === 'scatter' || kind === 'field') {
      if (!allowance) continue;
      const scattered = kind === 'scatter';
      const minStep = part.fill === 'solid' ? 7 : part.fill === 'double' ? 9 : 11;
      const step = Math.max(pitch, scattered ? minStep : 0, Math.sqrt((w * h) / allowance));
      // A folded freehand guide can be longer than the maximum single field.
      const bands = Math.ceil(h / 1600),
        half = h / (2 * bands);
      const box = [
        { x: -w / 2, y: -half },
        { x: w / 2, y: -half },
        { x: w / 2, y: half },
        { x: -w / 2, y: half },
      ];
      const dots = Array.from({ length: bands }, (_, band) => {
        const quota = Math.round(((band + 1) * allowance) / bands) - Math.round((band * allowance) / bands);
        if (!quota) return [];
        const offsetY = h * ((band + 0.5) / bands - 0.5);
        return fill([box], {
          ...settings,
          seed: copySeed + band,
          gap: Math.min(100, step - diameter),
          style: scattered ? 'scatter' : 'hex',
          maxCount: quota,
        }).map((p) => ({ x: p.x, y: p.y + offsetY }));
      }).flat();
      // A wide sparkling stripe can also be drawn around a bent sleeve.
      // Recheck every mapped hole, since bending compresses the inner edge.
      const tilt = orientation({ x: shift, y: 0 }, (part.tilt * Math.PI) / 180);
      commit(
        dots.map(
          guide
            ? (p) => {
                const offset = tilt(p);
                const a = guide.at(fraction + offset.y / length);
                return orientation(a.point, a.angle)({ x: offset.x, y: 0 });
              }
            : transform
        )
      );
      continue;
    }

    // A circular track closes with the same physical clearance as its other
    // chords. Distribute a small budget across the whole radius before placing.
    if (radial) {
      const phase = random() * 2 * Math.PI;
      const counts = Array.from({ length: part.turns }, (_, i) =>
        Math.floor(Math.PI / Math.asin(pitch / (2 * radial * (i + 1))))
      );
      const total = counts.reduce((sum, n) => sum + n, 0);
      const centreStone = Number(!!layout?.centreStone && allowance > 0);
      const budget = Math.min(total, allowance - centreStone);
      if (centreStone) commit([centre]);
      let used = 0;
      counts.forEach((n, i) => {
        const radius = (i + 1) * radial;
        const quota = Math.round(((used + n) * budget) / total) - Math.round((used * budget) / total);
        used += n;
        const circle = (steps: number, r: number) =>
          Array.from({ length: steps }, (_, j) => {
            const a = phase + (2 * Math.PI * (j + (i % 2) / 2)) / steps;
            return transform({ x: r * Math.sin(a), y: -r * Math.cos(a) });
          });
        rings.push(circle(192, radius + diameter / 2));
        commit(circle(quota, radius));
      });
      continue;
    }
    const art = paintPaths(part, random);
    const b = artBounds(art.rings, !!part.points || !art.rings.length);
    const scaled = (inset: number) => (p: XY) => ({
      x: ((p.x - b.x) * Math.max(0, w - inset)) / (2 * b.rx),
      y: ((p.y - b.y) * Math.max(0, h - inset)) / (2 * b.ry),
    });
    const local = art.rings.map((r) => r.map(scaled(0)));
    rings.push(...local.map((r) => r.map(transform)));
    if (kind === 'void' || !allowance) continue;
    const edge = scaled(diameter);
    const contours = art.rings.map((r) => r.map(edge).map(transform));
    let lines = art.lines.map((r) => r.map(stroke ? scaled(0) : edge).map(transform));
    if (guide && stroke && !part.points) {
      const half = h / (2 * length);
      const span = guide.span(unit(fraction - half), unit(fraction + half));
      lines = [shift ? parallel(span, () => shift) : span];
    }
    if (stepped) {
      const step = layout?.rowStep ?? pitch;
      const axis = samples(lines[0], false, pitch / 3, 12000, false, 0);
      if (axis.length > 1) {
        const centre =
          guide && layout?.wave
            ? parallel(axis, (t) => layout.wave! * Math.sin(t * Math.PI * 2 * part.turns))
            : axis;
        lines = Array.from({ length: stepped }, (_, k) =>
          parallel(centre, () => (k - (stepped - 1) / 2) * step)
        );
      }
    } else if (stroke && (part.fill !== 'outline' || (kind === 'flow' && !guide))) {
      const axis = samples(lines[0], false, pitch / 3, 12000, false, 0);
      if (axis.length > 1) {
        const phase = random() * Math.PI;
        for (const direction of part.fill === 'solid' ? [-1, 1] : [1]) {
          lines.push(
            parallel(
              axis,
              (t) =>
                direction *
                pitch *
                (part.fill === 'double'
                  ? 1.025
                  : 1.16 + 0.55 * Math.sin(phase + t * Math.PI * part.turns) ** 2)
            )
          );
        }
      }
    }
    const outline = sampleTracks(contours, lines, pitch, allowance);
    commit(outline);
    if (local.length && part.fill !== 'outline' && outline.length < allowance) {
      const solid = part.fill === 'solid';
      const inner = fill(local, {
        ...settings,
        seed: copySeed,
        maxCount: allowance - outline.length,
        style: solid ? 'hex' : 'contour',
        margin: pitch * (solid ? 0.55 : 1.04),
      });
      commit(inner.map(transform));
    }
  }
  return { rings, dots: index.dots.map((d) => ({ ...d, color })) };
}
