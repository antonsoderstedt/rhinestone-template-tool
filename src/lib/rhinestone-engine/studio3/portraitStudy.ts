import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { thinStones } from '../project/studioGeometry';
import { inFocus, type FocusArea } from './portrait';
import { collisions, type Dot, type Point } from './spacing';

type Source = { widthPx: number; heightPx: number; rgba: ArrayLike<number>; alpha?: ArrayLike<number> };
type Settings = {
  width: number;
  d: number;
  threshold: number;
  invert: boolean;
  focus?: readonly FocusArea[];
};
const minimum = getDefaultMaterialProfile().minimumEdgeSpacingMm;
const horizontal = 1, vertical = 2, coversGap = 4, besideGap = 8;

// Every second sample survives a contraction, then subsequent samples follow
// the same stride. Long, noisy scans cannot grow the comparison indefinitely.
function probes(capacity = 4096) {
  let seen = 0,
    stride = 1;
  const list: Point[] = [];
  function record(x: number, y: number) {
    if (seen++ % stride) return;
    if (list.length === capacity) {
      for (let j = 0; j < capacity / 2; j++) list[j] = list[2 * j];
      list.length = capacity / 2;
      stride *= 2;
    }
    list.push({ x, y });
  }
  return { list, record };
}

/** Source-relative evaluation of real, single-stock hole centres before recentering.
 * The grid supplies luminance only. All geometry and tolerances are in mm. */
export function portraitStudy(image: Source, { width, d, threshold, invert, focus = [] }: Settings) {
  const { widthPx: w, heightPx: h, rgba, alpha } = image;
  const height = (width * h) / w,
    mm = width / w;
  if (
    !Number.isSafeInteger(w) ||
    !Number.isSafeInteger(h) ||
    w < 1 ||
    h < 1 ||
    w > 8192 ||
    h > 8192 ||
    w * h > 4194304 ||
    rgba?.length !== 4 * w * h ||
    (alpha && alpha.length !== w * h) ||
    !Number.isFinite(width) ||
    width < 1 ||
    width > 1200 ||
    height > 1200 ||
    !Number.isFinite(d) ||
    d < 1.5 ||
    d > 30 ||
    !Number.isFinite(threshold) ||
    threshold < 0 ||
    threshold > 255 ||
    typeof invert !== 'boolean' ||
    focus.length > 12 ||
    focus.some(
      (a) => !(a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1 && a.rx > 0 && a.rx <= 1 && a.ry > 0 && a.ry <= 1)
    )
  )
    throw new RangeError('Kontrollera bild, markeringar, stenstorlek och mått.');
  const pitch = d + minimum + 0.01;
  const tone = new Uint8Array(w * h),
    ink = new Uint8Array(w * h);
  const cutoff = invert ? 255 - threshold : threshold;
  for (let i = 0; i < tone.length; i++) {
    const j = 4 * i,
      r = rgba[j],
      g = rgba[j + 1],
      b = rgba[j + 2],
      a = rgba[j + 3];
    if (
      !(r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255 && a >= 0 && a <= 255) ||
      (alpha && !(alpha[i] >= 0 && alpha[i] <= 255))
    )
      throw new RangeError('Ogiltiga bildpunkter.');
    if (!a || alpha?.[i] === 0) continue;
    const gray = Math.round(r * 0.2126 + g * 0.7152 + b * 0.0722);
    tone[i] = Math.round(((invert ? gray : 255 - gray) * a) / 255);
    ink[i] = Number(tone[i] >= 255 - cutoff);
  }

  // Scan the two axes independently. A crop can touch a fine stroke.
  // Only gaps need ink on both sides, so margins do not inflate the score.
  const lines = probes(),
    open = probes();
  // A probe list is deliberately sampled for display. Use every run for
  // allocation so an eye cannot drop out when the preview list is thinned.
  const features = new Uint8Array(w * h);
  function scan(start: number, stride: number, n: number, axis: number, direction: number) {
    let first = 0;
    for (let i = 1; i <= n; i++) {
      const previous = ink[start + (i - 1) * stride];
      if (i < n && previous === ink[start + i * stride]) continue;
      if ((previous || (first > 0 && i < n)) && (i - first) * mm <= pitch * (previous ? 1.65 : 2.5)) {
        const center = (mm * (i + first)) / 2;
        const alongY = direction === vertical;
        (previous ? lines : open).record(alongY ? axis : center, alongY ? center : axis);
        if (previous) {
          for (let j = first; j < i; j++) features[start + j * stride] |= direction;
        } else {
          // Mark both ink shoulders until the next break. A cut crossing
          // the white centre gets lower priority than one alongside it.
          for (const side of [-1, 1]) {
            for (let j = side < 0 ? first - 1 : i; j >= 0 && j < n; j += side) {
              const offset = start + j * stride;
              const distance = Math.abs((j + 0.5) * mm - center);
              if (!ink[offset] || distance > 1.1 * pitch) break;
              features[offset] |= distance < d / 2 ? coversGap : besideGap;
            }
          }
        }
      }
      first = i;
    }
  }
  for (let y = 0; y < h; y++) scan(y * w, 1, w, (y + 0.5) * mm, horizontal);
  for (let x = 0; x < w; x++) scan(x, w, h, (x + 0.5) * mm, vertical);

  // Probe convex tips independently of contour generation. An exposed pixel
  // with one compact arc of ink in eight directions is a possible corner,
  // whereas a straight edge has a half-circle and a line crosses twice.
  const tips = probes();
  const radius = Math.max(2, Math.round((pitch * 0.65) / mm));
  const diagonal = Math.round(radius / Math.SQRT2);
  const offsets = [
    [radius, 0],
    [diagonal, diagonal],
    [0, radius],
    [-diagonal, diagonal],
    [-radius, 0],
    [-diagonal, -diagonal],
    [0, -radius],
    [diagonal, -diagonal],
  ];
  const cellsAcross = Math.ceil(w / radius);
  const occupied = new Uint8Array(cellsAcross * Math.ceil(h / radius));
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const index = y * w + x;
      if (!ink[index] || (ink[index - 1] && ink[index + 1] && ink[index - w] && ink[index + w])) continue;
      const cell = Math.floor(x / radius) + cellsAcross * Math.floor(y / radius);
      if (occupied[cell]) continue;
      let bits = 0,
        count = 0;
      for (let j = 0; j < 8; j++) {
        const i = x + offsets[j][0],
          k = y + offsets[j][1];
        if (i >= 0 && k >= 0 && i < w && k < h && ink[k * w + i]) {
          bits |= 1 << j;
          count++;
        }
      }
      if (count < 1 || count > 3) continue;
      const ends = bits & ~((bits << 1) | (bits >> 7));
      if (ends && !(ends & (ends - 1))) {
        tips.record((x + 0.5) * mm, (y + 0.5) * mm);
        occupied[cell] = 1;
      }
    }

  function inspect(dots: readonly Dot[], span = width) {
    if (!(span > 0 && span <= 1200) || dots.length > 40000)
      throw new RangeError('Kontrollera motivets mått och antal.');
    // Trace and fill reserve one hole across the frame. Transport each
    // probe to that same span, without stretching the hole or its radius.
    const scale = span / width;
    const buckets = new Map<number, Dot[]>();
    const key = (x: number, y: number) => x + 4096 * y;
    for (const p of dots) {
      if (p.d !== d || !Number.isFinite(p.x + p.y) || Math.abs(p.x) > 3000 || Math.abs(p.y) > 3000)
        throw new RangeError('Kontrollera stenarnas mått och placering.');
      const k = key(Math.floor(p.x / pitch), Math.floor(p.y / pitch));
      const list = buckets.get(k);
      if (list) list.push(p);
      else buckets.set(k, [p]);
    }
    function near(x: number, y: number, r: number) {
      const col = Math.floor(x / pitch),
        row = Math.floor(y / pitch);
      for (let j = row - 1; j <= row + 1; j++)
        for (let i = col - 1; i <= col + 1; i++) {
          const cell = buckets.get(key(i, j));
          if (cell) for (const p of cell) if ((p.x - x) ** 2 + (p.y - y) ** 2 < r * r) return true;
        }
      return false;
    }
    function coverage(samples: Point[], gap: boolean) {
      if (!samples.length) return null;
      let hits = 0;
      const missed = probes(128);
      for (const p of samples) {
        if (near(p.x * scale, p.y * scale, gap ? d / 2 : pitch * 0.75) !== gap) hits++;
        else missed.record(p.x / width, p.y / height);
      }
      return {
        samples: samples.length,
        lost: samples.length - hits,
        percent: Math.round((100 * hits) / samples.length),
        missed: missed.list,
      };
    }
    return {
      lines: coverage(lines.list, false),
      open: coverage(open.list, true),
      ...(tips.list.length ? { corners: coverage(tips.list, false) } : {}),
    };
  }

  // Keep the medial and contour placements. Vary the interior by local
  // tone instead of removing the same fraction from every feature.
  function select(dots: readonly Dot[], budget: number, density?: number) {
    if (
      !Number.isInteger(budget) ||
      budget < 1 ||
      budget > 40000 ||
      (density !== undefined && !(density >= 1 && density <= 100)) ||
      dots.length > 40000 ||
      dots.some(
        (p) => p.d !== d || p.x < d / 2 || p.x > width - d / 2 || p.y < d / 2 || p.y > height - d / 2
      ) ||
      collisions(dots, minimum).length
    )
      throw new RangeError('Kontrollera stengränsen, tätheten och hålavstånden.');
    const groups = new Map<string, Group>();
    const tones = new Map<number, Group>();
    function at(x: number, y: number) {
      return Math.floor(y / mm) * w + Math.floor(x / mm);
    }
    const ring = Array.from({ length: 16 }, (_, i) => {
      const angle = (i * Math.PI) / 4,
        radius = pitch * (i < 8 ? 0.55 : 1);
      return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
    });
    for (const p of dots) {
      const center = at(p.x, p.y);
      if (!rgba[center * 4 + 3] || alpha?.[center] === 0) continue;
      let clear = 0,
        outer = 0,
        sides = 0;
      for (let i = 0; i < ring.length; i++) {
        const shift = ring[i];
        const x = p.x + shift.x,
          y = p.y + shift.y;
        if (x < 0 || y < 0 || x >= width || y >= height || !ink[at(x, y)]) {
          clear++;
          if (i >= 8) outer++;
          else sides |= 1 << i;
        }
      }
      const focused = inFocus(focus, p.x / width, p.y / height);
      const ridge = clear >= 6,
        edge = clear >= 2;
      const band = ridge
        ? 5
        : edge
          ? 4
          : Math.max(0, Math.min(3, Math.floor((4 * (tone[center] - 255 + cutoff)) / Math.max(1, cutoff))));
      const fraction = density === undefined || edge || focused ? 1 : ((density / 100) * (band + 1)) / 4;
      const toneId = band + (focused ? 6 : 0);
      if (density !== undefined) {
        // When all requested shading fits, thin each tone in one pass.
        // Extra priority groups would otherwise perturb an unrestricted layout.
        let toneGroup = tones.get(toneId);
        if (!toneGroup) {
          toneGroup = { points: [], focused, strength: 1, fraction };
          tones.set(toneId, toneGroup);
        }
        toneGroup.points.push(p);
        if (dots.length <= budget) continue;
      }
      const bits = features[center];
      const line = bits & (horizontal | vertical);
      // Opposite clear rays detect oblique strokes that the two axes miss.
      const fine = clear >= 10 || (clear >= 5 && (sides & (sides >> 4)) !== 0) || outer >= 7;
      const weight =
        line === (horizontal | vertical)
          ? 96
          : line
            ? 48
            : fine
              ? 24
              : ridge || bits & besideGap
                ? 6
                : edge
                  ? 3
                  : 1;
      const strength = bits & coversGap ? Math.max(1, weight / 16) : weight;
      const key = toneId + '/' + strength;
      let group = groups.get(key);
      if (!group) {
        group = { points: [], focused, strength: strength * (focused ? 3 : 1), fraction };
        groups.set(key, group);
      }
      group.points.push(p);
    }
    const allTones = [...tones.values()];
    const target = allTones.reduce((count, group) => count + group.points.length * group.fraction, 0);
    const cohorts = density !== undefined && target <= budget ? allTones : [...groups.values()];
    const keep = new Set<Dot>();
    if (density === undefined && focus.length) {
      // Preserve the editor's exact 3:1 stock split between regions.
      const inside = cohorts.filter((g) => g.focused);
      const outside = cohorts.filter((g) => !g.focused);
      const near = inside.reduce((n, g) => n + g.points.length, 0);
      const far = outside.reduce((n, g) => n + g.points.length, 0);
      if (!near && !far) return [];
      const count = Math.min(near, Math.max(budget - far, Math.ceil((budget * 3 * near) / (3 * near + far))));
      allocate(inside, count, keep);
      allocate(outside, budget - count, keep);
    } else allocate(cohorts, budget, keep);
    return dots.filter((p) => keep.has(p));
  }
  type Group = { points: Dot[]; strength: number; fraction: number; focused: boolean };
  function allocate(quotas: Group[], budget: number, keep: Set<Dot>) {
    if (!budget || !quotas.length) return;
    const before = keep.size;
    const total = (factor: number) =>
      quotas.reduce((sum, g) => sum + g.points.length * g.fraction * Math.min(1, g.strength * factor), 0);
    let lo = 0,
      hi = 1;
    if (total(1) <= budget) lo = 1;
    else
      for (let i = 0; i < 32; i++) {
        const test = (lo + hi) / 2;
        if (total(test) > budget) hi = test;
        else lo = test;
      }
    let sum = 0;
    for (const g of quotas) {
      sum += g.points.length * g.fraction * Math.min(1, g.strength * lo);
      const count = Math.min(g.points.length, Math.round(sum) - (keep.size - before));
      if (count === g.points.length) for (const p of g.points) keep.add(p);
      else if (count > 0) for (const i of thinStones(g.points, count)) keep.add(g.points[i]);
    }
    if (keep.size === before) keep.add(quotas[0].points[0]);
  }
  function limit(dots: readonly Dot[], budget: number) {
    return select(dots, budget);
  }
  function shade(dots: readonly Dot[], density: number, budget: number) {
    return select(dots, budget, density);
  }
  return { inspect, shade, limit };
}
