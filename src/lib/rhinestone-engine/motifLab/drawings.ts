import { seededRandom } from '../allOver/allOverShapes';
import { MOTIFS } from '../allOver/motifs';
import { curve, ellipse, heart, star, transform, type Strand } from './paths';
import type { MotifOptions } from './index';
import type { Point } from '../types';

// Draw at a nominal 100 mm, then fit the actual clear width before placing any
// stones. In symmetric artwork the right half owns the decisions on both sides.
export function drawing(o: MotifOptions) {
  const random = seededRandom(o.seed + 157);
  const range = (low: number, high: number) => low + (high - low) * random();
  const strands: Strand[] = [];
  const { style, detail } = o;
  const wild = style === 'tribal',
    dark = style === 'gothic',
    soft = style === 'coquette';
  const simple = style === 'minimal',
    ornate = detail > 1,
    rich = detail > 2;
  const variant = Math.abs(o.seed) % 5;
  const stretch = range(0.92, 1.08) * (dark ? 1.12 : soft ? 0.96 : simple ? 0.88 : wild ? 1.04 : 1);
  let mirror = true;

  const ink = (points: Point[], accent = false, region?: Strand['region'], fine = false) =>
    strands.push({ points, accent, region, fine });
  const trace = (points: Point[], accent = false) => ink(points, accent, undefined, true);
  const panel = (points: Point[], accent = false) => ink(points, accent, 'solid');
  const opening = (points: Point[], accent = true) => ink(points, accent, 'void');
  function gem(x: number, y: number, r: number) {
    if (o.decoration === 'none') return;
    if (o.decoration === 'hearts') trace(heart(x, y, r), true);
    if (o.decoration === 'stars') trace(star(x, y, r, 5, 0.5), true);
    if (o.decoration === 'sparkles') {
      trace(curve([x, y - r], [x, y + r]), true);
      trace(curve([x - 0.72 * r, y], [x + 0.72 * r, y]), true);
    }
  }

  switch (o.kind) {
    case 'butterfly': {
      const auto = soft ? 'round' : wild ? 'fire' : dark ? 'sharp' : ['sharp', 'round', 'fire'][o.seed % 3] || 'sharp';
      const wing = o.wing && o.wing !== 'auto' ? o.wing : auto;
      const top = -range(30, 40),
        bottom = range(26, 35),
        waist = range(28, 36);
      const knot = soft ? 8.5 : simple ? 5.2 : 7.3;
      ink(heart(0, 0, knot), true, 'void');
      ink(curve([0, 8], [0, 20]));
      ink(curve([2, -8], [4, -17, 4, -24, range(10, 15), -28]));
      if (wing === 'round') {
        panel(
          curve(
            [7, -6],
            [13, -18, 27, top, 40, top],
            [50, top, 52, -24, 52, -19],
            [52, -7, 44, 2, 27, 2],
            [16, 2, 13, 1, 9, 0]
          )
        );
        panel(
          curve(
            [9, 6],
            [20, 5, waist, 7, waist, 18],
            [waist, bottom, 26, bottom + 4, 19, bottom],
            [11, bottom - 4, 9, 19, 6, 9]
          )
        );
        if (ornate)
          opening(
            curve(
              [15, -6],
              [24, -16, 33, top + 6, 40, top + 8],
              [47, top + 10, 44, -12, 37, -9],
              [30, -5, 22, -6, 15, -6]
            )
          );
        if (rich) trace(curve([25, -15], [32, -23, 41, -21, 36, -16]), true);
      } else if (wing === 'fire') {
        panel(
          curve(
            [6, -6],
            [12, -24, 23, -25, 30, top - 2],
            [26, top + 8],
            [38, -25, 43, -23, 52, top + 1],
            [49, -16, 42, -14, 37, -12],
            [49, -14],
            [40, -3, 26, 2, 9, 0]
          )
        );
        panel(
          curve(
            [9, 6],
            [19, 6, 30, 6, 37, 4],
            [33, 11, 30, 11, 27, 13],
            [30, 20, 37, 21, 39, bottom - 3],
            [30, bottom - 6, 26, bottom - 7, 22, bottom - 7],
            [20, bottom - 3, 23, bottom, 25, bottom + 3],
            [12, bottom - 3, 8, 19, 6, 10]
          )
        );
        if (ornate) opening(curve([15, -6], [21, -16, 26, -11, 35, -18], [29, -8, 22, -6, 15, -6]));
        if (rich) trace(curve([31, -5], [36, -6], [37, -7]), true);
      } else {
        const tip = dark ? 39 : simple ? 28 : range(30, 37);
        panel(curve([6, -6], [15, -24, 32, -18, 52, top], [50, -16, 46, -2, 31, 1], [18, 4, 10, 1, 9, 0]));
        panel(
          curve(
            [10, 6],
            [24, 7, 31, 7, 39, 5],
            [30, 15, 34, bottom - 7, tip, bottom],
            [24, bottom - 6, 11, bottom - 6, 6, 10]
          )
        );
        if (ornate) opening(curve([15, -6], [22, -14, 28, -14, 42, top + 12], [38, -7, 25, -7, 15, -6]));
        if (rich) trace(curve([29, -2], [37, -4], [42, -9]), true);
      }
      if (ornate) {
        const q = wing === 'round' ? 26 : 22;
        opening(curve([15, 12], [q, 12, q + 3, 14, q + 1, bottom - 9], [18, bottom - 11, 17, 17, 15, 12]));
        if (rich) trace(ellipse(13, -28, 3.8), true);
      }
      gem(45, 16, 6.6);
      if (wing === 'asymmetric') {
        mirror = false;
        // The shared knot and upright tail are drawn only once.
        strands.slice(2).forEach((s) =>
          ink(
            s.points.map(({ x, y }) => ({ x: -x * 0.97, y: y * 0.9 + x * 0.24 })),
            s.accent,
            s.region,
            s.fine
          )
        );
      }
      break;
    }
    case 'heart': {
      const notch = range(-24, -14),
        point = range(36, 49),
        rise = range(-40, -31);
      const lobe = soft ? 61 : simple ? 52 : 56;
      function half(k: number) {
        return curve(
          [0, notch * k],
          [16 * k, (rise - 19) * k, lobe * k, (rise + 4) * k, 46 * k, -4 * k],
          [42 * k, 13 * k, 21 * k, (point - 20) * k, 0, point * k]
        );
      }
      panel(half(1));
      if (dark || wild || (!simple && !soft && variant === 4)) {
        panel(
          curve(
            [24, rise + 4],
            [33, rise - 3, 41, rise - 8, 43, rise - 19],
            [50, rise - 6, 47, rise + 4, 42, rise + 10]
          ),
          true
        );
        if (ornate) trace(curve([33, 23], [50, 15, 51, 3, 44, -3], [60, -7], [55, 14, 46, 19, 33, 23]), true);
      }
      if (ornate && variant === 2) {
        trace(curve([23, -28], [34, -30, 43, -17, 35, -6]), true);
        trace(star(0, 3, 17, 4, 0.34), true);
      } else if (ornate && variant === 3) {
        opening(soft ? heart(0, 0, 22) : star(0, 0, 23, 4, 0.32));
        trace(curve([12, -17], [29, -37, 47, -21, 34, -8]), true);
      } else if (ornate) opening(half(soft ? 0.72 : 0.78), true);
      if (rich && variant === 2) trace(half(0.78), true);
      else if (rich || (ornate && variant === 1)) trace(soft ? heart(0, 0, 12) : star(0, 0, 15, 4, 0.32), true);
      if (variant === 0 && !simple) trace(curve([0, -34], [9, -52], [0, -60]), true);
      gem(43, 32, 8);
      break;
    }
    case 'bow': {
      const tip = range(23, 39),
        tail = range(35, 51),
        crown = -range(22, 33);
      if (soft || dark) opening(heart(0, 0, 8));
      else panel(ellipse(0, 0, 7, 8), true);
      if (wild || dark || (variant === 0 && !soft))
        panel(
          curve([6, -4], [26, crown - 4], [27, crown + 6], [51, crown], [44, -14, 43, -3, 48, 8], [25, 8, 21, 4, 7, 4])
        );
      else
        panel(
          curve([6, -4], [17, -16, 36, crown - 9, 43, crown], [52, crown + 6, 53, 4, 41, 9], [32, 14, 17, 5, 7, 4])
        );
      if (variant === 2 || simple) {
        ink(curve([4, 7], [20, 20, 7, tail, tip, tail], [tip + 7, tail, tip + 10, tail - 6, tip + 7, tail - 12]));
      } else {
        panel(
          curve(
            [5, 6],
            [14, 14, 8, tail - 9, tip - 6, tail + 2],
            [tip - 3, tail - 6],
            [tip + 8, tail - 3],
            [tip - 6, tail - 12, 24, 17, 9, 5]
          )
        );
      }
      if (variant === 4) trace(curve([10, 8], [24, 12, 25, 29, 44, 28]), true);
      if (ornate) opening(curve([14, -1], [26, -4, 40, -9, 41, 0], [39, 6, 23, 1, 14, -1]));
      if (rich) trace(curve([16, -7], [24, -11, 27, -17, 36, crown + 7]), true);
      gem(44, 23, 7);
      break;
    }
    case 'flame': {
      const high = -range(53, 76),
        side = -range(17, 35),
        flick = range(11, 19);
      panel(
        curve(
          [0, high],
          [2, high + 21, flick + 3, -21, 10, 0],
          [6, 14, 18, 16, 22, 4],
          [26, -5, 21, -11, 19, side],
          [33, side + 11, 38, 0, 32, 19],
          [27, 32, 36, 35, 39, 28],
          [45, 21, 42, 11, 41, 4],
          [53, 15, 54, 38, 39, 46],
          [29, 52, 12, 52, 0, 52]
        )
      );
      if (ornate) {
        if (variant === 2 || soft) opening(heart(0, 31, 16));
        else opening(curve([0, -13], [5, 18, 0, 30, 21, 20], [26, 35, 14, 44, 0, 44]));
      }
      if (rich) trace(curve([27, 39], [39, 42, 43, 33, 46, 26]), true);
      if (wild || dark || variant === 0)
        panel(curve([14, high + 12], [28, -39, 19, -33, 17, -29], [10, -36, 17, -38, 14, high + 12]), true);
      if (variant === 4) trace(curve([0, 57], [29, 57, 48, 57, 55, 33]), true);
      gem(41, side - 8, 8);
      break;
    }
    case 'star': {
      const spikes = dark ? 8 : simple ? 5 : soft ? 6 : wild ? 4 : [4, 5, 5, 5, 6][Math.abs(o.seed) % 5];
      const waist = range(0.32, 0.54) * (wild ? 0.75 : 1);
      panel(star(0, 0, 50, spikes, waist));
      if (ornate) opening(variant === 3 ? heart(0, 0, 16) : star(0, 0, 32, spikes, waist));
      if (variant === 2) trace(ellipse(0, 0, 51, 14), true);
      if (rich) trace(ellipse(0, 0, 7), true);
      if (wild) trace(curve([19, 11], [32, 22], [37, 35], [22, 27], [19, 11]), true);
      gem(43, -38, 7);
      break;
    }
    case 'flower': {
      const petals = simple ? 5 : soft ? 6 : dark ? 8 : 5 + (Math.abs(o.seed) % 4);
      const radius = range(40, 50),
        w = radius * Math.sin(Math.PI / petals) * range(0.62, 0.85);
      const core = range(8, 12);
      panel(ellipse(0, 0, core), true);
      for (let j = 0; j <= petals / 2; j++) {
        const angle = (2 * Math.PI * j) / petals;
        const head = wild || dark ? 0.58 * w : 1.55 * w;
        const petal = curve(
          [0, -core - 3],
          [-w, -16, -head, -radius, 0, -radius],
          [head, -radius, w, -16, 0, -core - 3]
        );
        panel(transform(petal, 0, 0, angle));
        if (ornate) trace(transform(curve([0, -core - 9], [0, -radius + 7]), 0, 0, angle), true);
        if (rich) trace(transform(ellipse(0, -radius + 8, 4), 0, 0, angle), true);
      }
      gem(40, -39, 7);
      break;
    }
    case 'orbit': {
      mirror = false;
      const tilt = -range(0.18, 0.62),
        ring = range(10, 15),
        planet = range(23, 29);
      // The back arc disappears behind the planet along two tangents.
      const cut = Math.asin(Math.sqrt((planet * planet - ring * ring) / (50 * 50 - ring * ring)));
      panel(transform(ellipse(0, 0, planet), 0, 0, tilt));
      ink(transform(ellipse(0, 0, 50, ring, cut, 2 * Math.PI - cut), 0, 0, tilt), true);
      if (ornate) trace(transform(ellipse(0, 0, 57, ring + 6, Math.PI * 0.52, Math.PI * 1.41), 0, 0, tilt), true);
      if (soft) trace(heart(0, -7, 9), true);
      else if (dark || wild) trace(star(0, -8, 12, 4, 0.34), true);
      else if (!simple) trace(transform(ellipse(0, 0, planet - 7, planet - 7, -1.2, -0.25), 0, 0, tilt));
      if (rich || variant === 2) trace(ellipse(32, 23, 6), true);
      if (rich) trace(ellipse(-18, -35, 4), true);
      if (variant === 0) trace(transform(ellipse(0, 0, 53, ring + 7, cut, 2 * Math.PI - cut), 0, 0, -tilt), true);
      gem(-37, -24, 8);
      gem(48, 17, 6);
      break;
    }
    case 'skull': {
      const dome = range(37, 44),
        chin = range(30, 40),
        temple = range(22, 31);
      panel(
        curve([0, -dome], [30, -dome, 42, -19, 35, 3], [32, 9, 38, 12, temple, 16], [21, 18], [18, chin - 1], [0, chin])
      );
      if (soft || (style === 'y2k' && variant < 3)) opening(heart(16, -4, 10));
      else if (dark || variant === 3) opening(star(16, -4, 12, 5, 0.54));
      else opening(transform(ellipse(0, 0, 11, 8), 16, -5, -0.4));
      opening(curve([0, 5], [6, 14], [0, 13]), false);
      ink(curve([0, 22], [19, 21]));
      ink(curve([6, 22], [6, chin]));
      ink(curve([13, 22], [12, chin]));
      if (wild || dark) panel(curve([22, -dome + 6], [38, -dome - 12], [31, -dome + 17]), true);
      if (ornate) trace(variant === 2 ? heart(0, -23, 8) : star(0, -23, 8, 4, 0.35), true);
      if (rich) trace(curve([26, -22], [33, -15, 32, -10, 31, -5]));
      gem(36, 28, 8);
      break;
    }
    case 'pocket': {
      const rise = -range(17, 29),
        shoulder = range(24, 36),
        r = range(12, 16);
      function seam(offset: number) {
        if (variant === 0) return curve([0, -4 + offset], [50, rise + offset]);
        if (variant === 2)
          return curve(
            [0, -4 + offset],
            [8, rise + offset, 17, rise + offset, 25, -10 + offset],
            [30, rise + offset, 41, rise + offset, 50, -9 + offset]
          );
        if (variant === 3) return curve([0, -4 + offset], [8, -13 + offset, 41, -5 + offset, 50, rise + offset]);
        return curve([0, -4 + offset], [14, rise + offset, shoulder, rise + offset, 50, -12 + offset]);
      }
      ink(seam(0));
      if (!simple || ornate) ink(seam(-6), true);
      if (dark) panel(star(0, 16, r + 2, 5, 0.5), true);
      else if (wild) panel(star(0, 14, r + 3, 4, 0.36), true);
      else panel(heart(0, 14, r), true);
      if (ornate && !simple && variant !== 4) {
        ink(curve([17, 12], [30, 11, 39, 7, 48, -2]));
        if (soft || rich) trace(curve([18, 19], [32, 17, 38, 14, 46, 8]), true);
      }
      if (variant === 4) trace(curve([0, 35], [19, 27], [45, 3]), true);
      gem(34, 28, 8);
      break;
    }
    case 'dragon': {
      mirror = false;
      const high = -range(36, 51),
        horn = -range(39, 48),
        tail = range(36, 49);
      // Swept wing and scalloped membrane above the arch of a curled tail.
      panel(
        curve(
          [3, 5],
          [-5, -12, 0, -22, -18, high],
          [-18, high + 11],
          [-31, high + 6, -44, high + 6, -53, high + 15],
          [-38, -19, -42, -13, -49, -7],
          [-32, -12, -28, -8, -31, 1],
          [-20, -7, -13, 1, -17, 9],
          [3, 5]
        )
      );
      panel(
        curve(
          [-17, 9],
          [4, 5, 0, -10, 17, -23],
          [5, -29],
          [19, -29],
          [12, horn],
          [32, -33],
          [41, -21],
          [55, -18],
          [51, -8],
          [35, -8],
          [24, -7, 31, 6, 16, 16],
          [3, 26, -13, 19, -24, 18],
          [-44, 16, -44, tail, -20, tail - 3],
          [-9, tail - 4, -3, tail - 6, 9, tail - 9],
          [-8, tail + 6, -51, tail + 6, -50, 24],
          [-50, 10, -34, 5, -17, 9]
        )
      );
      ink([{ x: 31, y: -21 }], true);
      panel(curve([7, tail - 5], [3, tail - 13], [21, tail - 13], [7, tail - 1]), true);
      if (ornate) {
        trace(curve([-7, -5], [-16, -16, -25, -19, -39, high + 15]), true);
        trace(curve([-27, -13], [-22, -13, -19, -10, -14, -6]), true);
        trace(curve([19, -12], [14, -7, 15, 7, 5, 11]), true);
      }
      if (wild || dark || variant === 0) panel(curve([-15, high + 11], [-1, high + 1], [-1, -13]), true);
      if (rich || variant === 3) ink(curve([21, 12], [32, 21], [40, 14], [42, 22]), true);
      gem(42, 5, 7);
      gem(-13, tail - 13, 6);
      break;
    }
    case 'grid': {
      const count = o.repeat ?? detail + 1,
        n = Math.max(2, count - 1);
      const pitch = 100 / count,
        radius = pitch * range(0.3, 0.43);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < count; i++) {
          const x = (i - (count - 1) / 2) * pitch,
            y = (j - (n - 1) / 2) * pitch;
          if (x < 0) continue;
          const odd = (i + j + variant) % 2 === 0;
          if (soft) panel(heart(x, y, radius), odd);
          else if (simple) panel(ellipse(x, y, radius), odd);
          else panel(star(x, y, radius, dark ? 8 : 4, wild ? 0.32 : range(0.4, 0.64)), odd);
          if (ornate) trace([{ x, y }], !odd);
          if (rich) trace(star(x, y, radius * 0.48, 4, 0.56), !odd);
          if (j < n - 1 && i < count - 1) gem(x + pitch / 2, y + pitch / 2, pitch * 0.2);
        }
        if (!(count % 2) && j < n - 1) gem(0, (j - (n - 2) / 2) * pitch, pitch * 0.2);
      }
      break;
    }
    case 'zodiac': {
      mirror = false;
      const sign = MOTIFS.find((m) => m.id === (o.sign ?? 'aries'));
      if (!sign) throw new RangeError('Ogiltigt stjärntecken.');
      for (const { points, closed } of sign.parts) {
        ink(
          (closed ? [...points, points[0]] : points).map((p) => ({ x: p.x * 52, y: p.y * 52 })),
          true
        );
      }
      const angle = range(-0.35, 0.35);
      const rim = (r: number, a: number, b: number) => transform(ellipse(0, 0, r, r, a, b), 0, 0, angle);
      // A broken halo gives the glyph visual priority. The outer stars are decorative.
      if (o.fill !== 'outline') {
        opening(rim(31, 0, Math.PI * 2), false);
        panel(rim(46, 0, Math.PI * 2));
      }
      for (const phase of [0, Math.PI]) {
        if (o.fill === 'outline') ink(rim(37, phase + 0.34, phase + Math.PI - 0.34));
        if (ornate && !simple) trace(rim(43, phase + 0.54, phase + 1.35 + 0.19 * variant), true);
        if (rich) trace(rim(43, phase + 1.93, phase + Math.PI - 0.54), true);
      }
      for (const y of [-37, 37]) {
        const points = soft ? heart(0, y, 8) : star(0, y, 9, dark ? 8 : wild ? 5 : 4, 0.36);
        panel(transform(points, 0, 0, angle), true);
      }
      gem(-39, -34, 6);
      gem(39, 34, 6);
      break;
    }
  }
  for (const s of strands) for (const p of s.points) p.y *= stretch;
  return { strands, mirror };
}
