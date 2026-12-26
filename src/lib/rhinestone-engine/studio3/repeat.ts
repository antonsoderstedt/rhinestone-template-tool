import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { collisions, placements, reserve, type Dot, type Point } from './spacing';
import { placementStats } from './quality';

const profile = getDefaultMaterialProfile();
const clearance = profile.minimumEdgeSpacingMm + reserve;
const diameters: Record<string, number> = Object.fromEntries(
  (profile.holePresets ?? []).map((p) => [p.stoneSize, p.holeDiameterMm]),
);
const ceiling = 40000;
const tau = 2 * Math.PI;
type Ink = { ss: string; color: string };
export type Gem = Dot & Ink;
export type Anchor = Point & { angle: number };
export type RepeatSpec = {
  mode: 'copies' | 'row' | 'board' | 'scatter';
  route: 'line' | 'neck' | 'ring' | 'curve' | 'guide' | 'tile';
  layout: 'checker' | 'alternate' | 'infill';
  master: Gem[];
  guide: Point[];
  detached: number[];
  width: number;
  height: number;
  count: number;
  rows: number;
  phase: number;
  stagger: number;
  mirror: boolean;
  reverse: boolean;
  tangent: boolean;
  begin: number;
  end: number;
  spin: number;
  startSpread: number;
  endSpread: number;
  crossing: boolean;
  sizes: { at: number; ss: string }[];
  colors: { at: number; color: string }[];
  spaces: { at: number; gap: number }[];
  cells: (Ink & { index: number })[];
  mix: (Ink & { weight: number })[];
  seed: number;
  extra: number;
};
export function defaultRepeat(): RepeatSpec {
  const white = '#ecf3ff',
    pink = '#ff9ed4',
    lilac = '#b6a4ff';
  const sizes = ['SS6', 'SS8', 'SS10', 'SS8', 'SS6'].map((ss, i) => ({ at: i * 20, ss }));
  return {
    mode: 'copies',
    route: 'neck',
    layout: 'checker',
    master: [
      { x: 0, y: 0, ss: 'SS8', d: diameters.SS8, color: pink },
      ...[0, 1, 2, 3].map((i) => ({
        x: 3.8 * Math.cos((i * tau) / 4),
        y: 3.8 * Math.sin((i * tau) / 4),
        ss: 'SS6',
        d: diameters.SS6,
        color: white,
      })),
    ],
    guide: [
      { x: -36, y: -25 },
      { x: 0, y: 25 },
      { x: 36, y: -25 },
    ],
    detached: [],
    width: 86,
    height: 30,
    count: 7,
    rows: 1,
    phase: 0,
    stagger: 50,
    mirror: false,
    reverse: false,
    tangent: true,
    begin: 0,
    end: 0,
    spin: 0,
    startSpread: 0,
    endSpread: 10,
    crossing: true,
    sizes,
    colors: [
      { at: 0, color: white },
      { at: 45, color: pink },
      { at: 65, color: white },
    ],
    spaces: [
      { at: 0, gap: 0.4 },
      { at: 100, gap: 0.4 },
    ],
    cells: [],
    mix: [
      { ss: 'SS16', color: white, weight: 70 },
      { ss: 'SS6', color: pink, weight: 20 },
      { ss: 'SS10', color: lilac, weight: 10 },
    ],
    seed: 127,
    extra: 0,
  };
}
const within = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi;
const whole = (n: number, lo: number, hi: number) => Number.isInteger(n) && within(n, lo, hi);
const color = (v: string) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);
const size = (v: string) => typeof v === 'string' && Object.hasOwn(diameters, v);
const ink = (p: Ink) => p && size(p.ss) && color(p.color);
const position = (p: Point) => p && within(p.x, -3000, 3000) && within(p.y, -3000, 3000);
const gem = (p: Gem) => position(p) && ink(p) && within(p.d, 1.5, 12);
function stops<T extends { at: number }>(arr: T[], valid: (v: T) => boolean) {
  return (
    Array.isArray(arr) &&
    whole(arr.length, 1, 16) &&
    arr.every((p, i) => p && whole(p.at, 0, 100) && (i === 0 ? p.at === 0 : p.at > arr[i - 1].at) && valid(p))
  );
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Kontrollera mönstrets storlek, stopp och antal.');
}
export function validateRepeat(value: unknown): asserts value is RepeatSpec {
  const r = value as RepeatSpec;
  check(
    r &&
      typeof r === 'object' &&
      ['copies', 'row', 'board', 'scatter'].includes(r.mode) &&
      ['line', 'neck', 'ring', 'curve', 'guide', 'tile'].includes(r.route) &&
      ['checker', 'alternate', 'infill'].includes(r.layout),
  );
  check(Array.isArray(r.master) && whole(r.master.length, 1, 10000) && r.master.every(gem));
  check(Array.isArray(r.guide) && whole(r.guide.length, 2, 512) && r.guide.every(position));
  check(
    whole(r.count, 1, 10000) &&
      whole(r.rows, 1, 100) &&
      within(r.width, 1, 1200) &&
      within(r.height, 1, 1200),
  );
  check(
    whole(r.seed, 1, 999999) &&
      within(r.extra, 0, 50) &&
      within(r.spin, -360, 360) &&
      within(r.begin, 0, 1200) &&
      within(r.end, 0, 1200),
  );
  check(
    [r.startSpread, r.endSpread, r.phase, r.stagger].every((n) => within(n, 0, 100)) &&
      [r.mirror, r.reverse, r.tangent, r.crossing].every((b) => typeof b === 'boolean'),
  );
  check(
    stops(r.sizes, (p) => size(p.ss)) &&
      stops(r.colors, (p) => color(p.color)) &&
      stops(r.spaces, (p) => within(p.gap, 0, 50)),
  );
  check(Array.isArray(r.mix) && r.mix.length === 3 && r.mix.every((p) => ink(p) && whole(p.weight, 0, 100)));
  check(
    Array.isArray(r.cells) &&
      r.cells.length <= 10000 &&
      r.cells.every((p) => ink(p) && whole(p.index, 0, 39999)) &&
      new Set(r.cells.map((p) => p.index)).size === r.cells.length,
  );
  check(
    Array.isArray(r.detached) &&
      r.detached.length <= 159 &&
      r.detached.every((v) => whole(v, 0, 39999)) &&
      new Set(r.detached).size === r.detached.length,
  );
  if (r.mode === 'copies') {
    const total = r.count * (r.route === 'tile' ? r.rows : 1);
    check(
      total * r.master.length <= ceiling && r.detached.length < total && r.detached.every((i) => i < total),
    );
  } else if (r.mode === 'board') {
    check(r.rows * r.count + (r.layout === 'infill' ? (r.count - 1) * (r.rows - 1) : 0) <= ceiling);
  } else if (r.mode === 'row') check(r.rows <= 16 && r.route !== 'tile');
  else if (r.mix.reduce((n, p) => n + p.weight, 0) !== 100)
    throw Error('Andelarna behöver bli 100 % tillsammans.');
}

type Outputs = {
  dots: Gem[];
  slots: number[];
  anchors: Anchor[];
  skipped: number;
  histogram: number[];
  outline: Point[];
};
const blank = (): Outputs => ({ dots: [], slots: [], anchors: [], skipped: 0, histogram: [], outline: [] });
function inkAt(pt: Point, p: Ink): Gem {
  return { x: pt.x, y: pt.y, color: p.color, ss: p.ss, d: diameters[p.ss] };
}
function walk(points: Point[]) {
  const segments: { a: Point; dx: number; dy: number; start: number; len: number }[] = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    if (len < 1e-8) continue;
    segments.push({ a, dx, dy, start: length, len });
    length += len;
  }
  if (length < 1e-6 || length > 32000) throw Error('Rita en kortare bana med minst två olika punkter.');
  function sample(s: number): Anchor {
    let lo = 0,
      hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].start <= s) lo = mid;
      else hi = mid - 1;
    }
    const { a, dx, dy, start, len } = segments[lo];
    const t = Math.max(0, Math.min(1, (s - start) / len));
    return { x: a.x + dx * t, y: a.y + dy * t, angle: Math.atan2(dy, dx) };
  }
  return { sample, length, segments };
}
function trace(r: RepeatSpec) {
  const { width: w, height: h } = r;
  const path =
    r.route === 'curve'
      ? Array.from({ length: 129 }, (_, i) => {
          const t = i / 128;
          return { x: t * w, y: 4 * h * t * (1 - t) };
        })
      : r.route === 'neck'
        ? [
            { x: -w / 2, y: 0 },
            { x: 0, y: h },
            { x: w / 2, y: 0 },
          ]
        : r.route === 'guide'
          ? r.guide
          : [
              { x: 0, y: 0 },
              { x: w, y: 0 },
            ];
  const track = walk(r.reverse ? [...path].reverse() : path);
  const length = r.route === 'ring' ? w * Math.PI : track.length;
  const span = length - r.begin - r.end;
  if (span < 0.1) throw Error('Start och avslut tar hela banan. Minska marginalerna.');
  function sample(dist: number): Anchor {
    if (r.route !== 'ring') return track.sample(dist + r.begin);
    const sign = r.reverse ? -1 : 1;
    const angle = ((sign * (dist + r.begin)) / length) * tau;
    return {
      x: (Math.sin(angle) * w) / 2,
      y: (-Math.cos(angle) * w) / 2,
      angle: angle + (r.reverse ? Math.PI : 0),
    };
  }
  const outline = r.route === 'ring' ? Array.from({ length: 129 }, (_, i) => sample((i / 128) * span)) : path;
  return { sample, length, span, outline, segments: track.segments };
}
function closedGuide(r: RepeatSpec) {
  if (r.route !== 'guide' || r.begin || r.end) return false;
  const first = r.guide[0],
    last = r.guide.at(-1)!;
  return Math.hypot(last.x - first.x, last.y - first.y) < 0.001;
}
function groupCopies(r: RepeatSpec) {
  const out = blank();
  if (r.route === 'tile') {
    for (let y = 0; y < r.rows; y++)
      for (let i = 0; i < r.count; i++) {
        const x = r.reverse ? r.count - 1 - i : i;
        out.anchors.push({ x: r.width * (x + ((y % 2) * r.stagger) / 100), y: r.height * y, angle: 0 });
      }
  } else {
    const { sample, length, span, outline } = trace(r);
    out.outline = outline;
    const closed = closedGuide(r);
    for (let i = 0; i < r.count; i++) {
      const t = r.count === 1 ? 0.5 : i / (r.count - 1);
      if (r.route === 'neck') {
        if (r.count % 2 === 0) throw Error('Välj udda antal för en enda mittfigur i V-ringningen.');
        const middle = length / 2 - r.begin;
        if (middle <= 0 || middle >= span)
          throw Error('Lämna plats för mittfiguren på båda sidor om spetsen.');
        const pin = sample(t <= 0.5 ? middle * t * 2 : middle + (span - middle) * (2 * t - 1));
        out.anchors.push(t === 0.5 ? { ...pin, angle: r.reverse ? Math.PI : 0 } : pin);
      } else if (r.route === 'ring' || closed) {
        const phase = r.route === 'ring' ? r.phase / 100 : 0;
        out.anchors.push(sample(((i + phase) * span) / r.count));
      } else out.anchors.push(sample(t * span));
    }
  }
  const omit = new Set(r.detached);
  out.anchors.forEach((a, i) => {
    if (omit.has(i)) return;
    const angle = (r.tangent ? a.angle : 0) + (r.spin * tau) / 360;
    const co = Math.cos(angle),
      si = Math.sin(angle);
    for (const p of r.master) {
      const x = r.mirror && i % 2 ? -p.x : p.x;
      out.dots.push({ ...p, x: a.x + co * x - si * p.y, y: a.y + si * x + co * p.y });
      out.slots.push(i);
    }
  });
  return out;
}

function board(r: RepeatSpec) {
  const out = blank();
  const edits = new Map(r.cells.map((p) => [p.index, p]));
  function put(i: number, j: number, s: number) {
    const index = out.dots.length;
    const atom = inkAt({ x: i * r.width, y: j * r.height }, edits.get(index) ?? r.mix[s]);
    out.dots.push(atom);
    out.slots.push(index);
  }
  for (let j = 0; j < r.rows; j++)
    for (let i = 0; i < r.count; i++)
      put(i, j, r.layout === 'infill' ? 0 : r.layout === 'checker' ? (i + j) % 2 : (j * r.count + i) % 2);
  if (r.layout === 'infill')
    for (let j = 1; j < r.rows; j++) for (let i = 1; i < r.count; i++) put(i - 0.5, j - 0.5, 1);
  return out;
}

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
function scatter(r: RepeatSpec) {
  const out = blank(),
    random = seeded(r.seed);

  const d = Math.max(...r.mix.filter((p) => p.weight > 0).map((p) => diameters[p.ss]));
  const g = clearance + r.extra;
  const cols = Math.floor((r.width + g) / (d + g)),
    rows = Math.floor((r.height + g) / (d + g));
  const actual = Math.min(r.count, rows * cols);
  if (!actual) throw Error('Ingen sten ryms. Öka ytan eller välj mindre stenar.');
  // Largest remainder on the actual number of places. Resolve ties by palette order.
  out.histogram = r.mix.map((m) => Math.floor((m.weight * actual) / 100));
  const remainder = r.mix
    .map((m, i) => ({ i, rest: (actual * m.weight) % 100 }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (let k = actual - out.histogram.reduce((a, b) => a + b, 0); k > 0; k--)
    out.histogram[remainder[k - 1].i]++;
  out.skipped = r.count - actual;
  // Partial Fisher–Yates draws without replacement. A sparse map keeps memory
  // proportional to the requested count, including on a large artboard.
  const sampled = new Map<number, number>();
  let n = 0;
  const cellW = (r.width + g) / cols,
    cellH = (r.height + g) / rows;
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < out.histogram[k]; i++) {
      const j = n + Math.floor(random() * (rows * cols - n));
      const cell = sampled.get(j) ?? j;
      sampled.set(j, sampled.get(n) ?? n);
      const ink = r.mix[k];
      const slackX = cellW - g - diameters[ink.ss],
        slackY = cellH - g - diameters[ink.ss];
      out.dots.push(
        inkAt(
          {
            x: ((cell % cols) + 0.5) * cellW - g / 2 + (random() - 0.5) * slackX,
            y: (Math.floor(cell / cols) + 0.5) * cellH - g / 2 + (random() - 0.5) * slackY,
          },
          ink,
        ),
      );
      out.slots.push(n++);
    }
  return out;
}

function at<T extends { at: number }>(stops: T[], percent: number) {
  let index = 0;
  while (index + 1 < stops.length && stops[index + 1].at <= percent) index++;
  return index;
}
function row(r: RepeatSpec) {
  const route = trace(r),
    out = blank();
  out.outline = route.outline;
  out.anchors = [route.sample(0), route.sample(route.span)];
  const index = placements({
    ss: 'SS20',
    d: diameters.SS20,
    gap: profile.minimumEdgeSpacingMm,
    style: 'line',
    seed: r.seed,
  });
  const pct = (s: number) => (100 * s) / route.span;
  function distance(t: number) {
    const i = at(r.spaces, t),
      a = r.spaces[i],
      b = r.spaces[i + 1];
    return b ? a.gap + ((b.gap - a.gap) * (t - a.at)) / (b.at - a.at) : a.gap;
  }
  function sample(s: number, lane: number) {
    const t = pct(s);
    const ss = r.sizes[at(r.sizes, t)].ss,
      color = r.colors[at(r.colors, t)].color;
    const a = route.sample(s);
    const shift = (lane - (r.rows - 1) / 2) * (r.startSpread + ((r.endSpread - r.startSpread) * t) / 100);
    return inkAt({ x: a.x - Math.sin(a.angle) * shift, y: a.y + Math.cos(a.angle) * shift }, { ss, color });
  }
  function put(p: Gem, lane: number) {
    if (out.dots.length >= ceiling) throw Error('Fler än 40 000 hål. Dela upp mönstret.');
    if (index.available(p)) {
      index.place(p, p);
      out.dots.push(p);
      out.slots.push(lane);
    } else out.skipped++;
  }
  // Reserve the exact crossing before either arm gets a chance to displace
  // it. The same collision guard also resolves repeated or coincident crossings.
  const closed = closedGuide(r);
  if (r.crossing && r.route === 'guide' && r.rows === 1) {
    const { segments } = route;
    for (let i = 0; i < segments.length - 2; i++)
      for (let j = i + 2; j < segments.length; j++) {
        // Adjacent segments at the seam meet at a shared endpoint.
        if (closed && i === 0 && j === segments.length - 1) continue;
        const a = segments[i],
          b = segments[j],
          den = a.dx * b.dy - b.dx * a.dy;
        if (Math.abs(den) < 1e-9) continue;
        const dx = b.a.x - a.a.x,
          dy = b.a.y - a.a.y;
        const t = (dx * b.dy - dy * b.dx) / den,
          u = (dx * a.dy - dy * a.dx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const s = a.start + a.len * t - r.begin,
          k = b.start + b.len * u - r.begin;
        if (s >= 0 && s <= route.span && k >= 0 && k <= route.span) put(sample(s, 0), 0);
      }
  }
  let proposals = 0;
  const uniformPitch =
    r.sizes.every((p) => p.ss === r.sizes[0].ss) && r.spaces.every((p) => p.gap === r.spaces[0].gap);
  const uniformRing =
    r.route === 'ring' &&
    !r.begin &&
    !r.end &&
    (r.rows === 1 || r.startSpread === r.endSpread) &&
    uniformPitch;
  // A smooth traced loop can share the remainder across all intervals too.
  // Check every chord before committing. Sharp turns and reserved crossings
  // still use the adaptive walk below.
  if (closed && r.rows === 1 && uniformPitch && !out.dots.length) {
    const pitch = sample(0, 0).d + clearance + distance(0);
    const count = Math.floor(route.span / pitch);
    if (count >= 3 && count <= ceiling) {
      const loop = Array.from({ length: count }, (_, i) => sample((route.span * i) / count, 0));
      if (
        loop.every((p, i) => {
          const q = loop[(i + 1) % count];
          return Math.hypot(p.x - q.x, p.y - q.y) >= pitch - 1e-9;
        })
      ) {
        for (const dot of loop) put(dot, 0);
        return out;
      }
    }
  }
  for (let lane = 0; lane < r.rows; lane++) {
    // Distribute the remainder across all sectors. Centre distances are
    // chords, including the last-to-first pair on each concentric row.
    if (uniformRing) {
      const first = sample(0, lane);
      const diameter = 2 * Math.hypot(first.x, first.y);
      const pitch = first.d + clearance + distance(0);
      const count = diameter < pitch ? 1 : Math.floor(Math.PI / Math.asin(pitch / diameter));
      for (let i = 0; i < count; i++) put(sample((route.span * i) / count, lane), lane);
      continue;
    }
    const laneStart = out.dots.length;
    let s = 0;
    while (s <= route.span + 1e-8) {
      if (++proposals > 100000)
        throw Error('Banan har för många steg. Minska antalet rader eller korta banan.');
      const p = sample(s, lane);
      const extra = distance(pct(s));
      const first = out.dots[laneStart];
      if (
        (r.route === 'ring' || closed) &&
        first &&
        s >= route.length / 2 &&
        Math.hypot(first.x - p.x, first.y - p.y) <
          (first.d + p.d) / 2 + clearance + Math.max(extra, distance(100)) - 1e-9
      )
        out.skipped++;
      else put(p, lane);
      const nextRadius = sample(Math.min(s + p.d + clearance + extra, route.span), lane).d / 2;
      let step = p.d / 2 + nextRadius + clearance + extra;
      // Compare the chord in mm, not just the arc length. Limit the search
      // across tight turns so the next arm gets an independent sample.
      for (let k = 0; k < 6 && s + step <= route.span; k++) {
        const q = sample(s + step, lane);
        const want = (p.d + q.d) / 2 + clearance + extra;
        const error = want - Math.hypot(q.x - p.x, q.y - p.y);
        if (error < 1e-7 || step > 2 * want) break;
        step += error + 0.0001;
      }
      s += step;
    }
  }
  return out;
}

function joints(dots: Gem[], bad: number[], slots: number[]) {
  const pairs: [number, number][] = [];
  const cells = new Map<string, number[]>();
  const side = dots.reduce((n, p) => Math.max(n, p.d), 0) + clearance;
  const seen = new Set<string>();
  let checks = 0;
  for (const i of bad) {
    const p = dots[i],
      x = Math.floor(p.x / side),
      y = Math.floor(p.y / side);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const list = cells.get(x + dx + '/' + (y + dy));
        if (!list) continue;
        for (const j of list) {
          // Diagnostic examples are bounded. Bad indices always come from
          // the full spatial collision check.
          if (++checks > 100000 || pairs.length >= 24) return pairs;
          const q = dots[j];
          if (slots[i] === slots[j] || Math.hypot(p.x - q.x, p.y - q.y) >= (p.d + q.d) / 2 + clearance - 1e-9)
            continue;
          const a = Math.min(slots[i], slots[j]),
            b = Math.max(slots[i], slots[j]),
            key = a + '/' + b;
          if (!seen.has(key)) {
            pairs.push([a, b]);
            seen.add(key);
          }
        }
      }
    const key = x + '/' + y;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(i);
  }
  return pairs;
}
export function repeatPattern(r: RepeatSpec) {
  validateRepeat(r);
  const out =
    r.mode === 'copies'
      ? groupCopies(r)
      : r.mode === 'row'
        ? row(r)
        : r.mode === 'board'
          ? board(r)
          : scatter(r);
  check(out.dots.length > 0 && out.dots.length <= ceiling);
  const bad = collisions(out.dots, clearance);
  const seams = r.mode === 'copies' ? joints(out.dots, bad, out.slots) : [];
  // In a degenerate pile the exact minimum is less useful than a bounded
  // diagnostic. The collision guard still checks every index.
  const minimumGap = bad.length ? null : placementStats(out.dots).minimumGap;
  return { ...out, bad, seams, minimumGap };
}

/** Uniformly spread an existing layer around its centre. Never commit a
 * movement or silently drop a hole. Compare all relevant pairs at scale 1
 * before increasing it. */
export function reSpace(source: Gem[], ss: string) {
  check(size(ss) && whole(source.length, 1, ceiling) && source.every(gem));
  const resized = source.map((p) => inkAt(p, { color: p.color, ss }));
  const bad = collisions(resized, clearance);
  const pitch = diameters[ss] + clearance;
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  let scale = 1;
  const cells = new Map<string, Gem[]>();
  for (const p of resized) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
    const x = Math.floor(p.x / pitch),
      y = Math.floor(p.y / pitch);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const group = cells.get(x + i + '/' + (y + j));
        if (!group) continue;
        for (const q of group) {
          const distance = Math.hypot(p.x - q.x, p.y - q.y);
          if (distance < 1e-6) throw Error('Två stenar ligger ovanpå varandra. Flytta en av dem först.');
          scale = Math.max(scale, pitch / distance);
        }
      }
    const key = x + '/' + y;
    if (!cells.has(key)) cells.set(key, []);
    if (cells.get(key)!.length >= 128) throw Error('För många stenar på samma plats. Flytta isär dem först.');
    cells.get(key)!.push(p);
  }
  const x = (right + left) / 2,
    y = (bottom + top) / 2;
  let maxMove = 0;
  const proposed = resized.map((p) => {
    const dx = (p.x - x) * (scale - 1),
      dy = (p.y - y) * (scale - 1);
    maxMove = Math.max(maxMove, Math.hypot(dx, dy));
    return { ...p, x: p.x + dx, y: p.y + dy };
  });
  if (collisions(proposed, clearance).length)
    throw Error('Förslaget har för täta hål. Välj en mindre storlek.');
  return { bad, proposed, maxMove, scale };
}
