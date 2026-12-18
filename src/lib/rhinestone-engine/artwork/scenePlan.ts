import type { Point } from '../types/index';
import type { Region } from './sharedBoundary';
import type { Landmark } from './character';
import type { Design } from './design';
import type { SizeChoice } from './sizeCandidates';
import { distanceToSet, sampleField, type Mask } from './regionField';
import { dist, unit, type Part } from './partMap';
import { neighbours, rhythm, reflection } from './guidedRows';
import { isolatedCount } from './composition';
import { snap } from './pathRows';
import { assess, counts, fits, inside, probes, type Dot, type Pair } from './sizeQuality';

export type CompositionRole = 'primary' | 'secondary' | 'fill';
type Choice = SizeChoice & { layout?: string; roles?: CompositionRole[] };
type Space = Point & { radius: number };
const depth = (part: Part, p: Point) => sampleField(part.field, p.x, p.y);

// Plan the background from the union of visible colours. An area painted
// by another colour is a seam, never a hole. Outside is four-connected.
function background(masks: Mask[], pitch: number) {
  const { originX, originY, cell, cols, rows } = masks[0]!;
  const ink = new Uint8Array(cols * rows);
  let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0, n = 0;
  for (const { data } of masks) for (let i = 0; i < ink.length; i++) {
    if (!data[i] || ink[i]) continue;
    ink[i] = 1;
    const x = i % cols, y = Math.floor(i / cols);
    sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y; n++;
  }
  const cx = originX + (sx / Math.max(1, n) + .5) * cell, cy = originY + (sy / Math.max(1, n) + .5) * cell;
  const axis = .5 * Math.atan2(2 * (xy * n - sx * sy), (xx - yy) * n - sx * sx + sy * sy);
  const exterior = new Uint8Array(ink.length), queue = new Int32Array(ink.length);
  let end = 0;
  function add(i: number) {
    if (!ink[i] && !exterior[i]) { exterior[i] = 1; queue[end++] = i }
  }
  for (let x = 0; x < cols; x++) { add(x); add(ink.length - cols + x) }
  for (let y = 0; y < rows; y++) { add(y * cols); add(y * cols + cols - 1) }
  for (let k = 0; k < end; k++) {
    const i = queue[k]!;
    if (i >= cols) add(i - cols);
    if (i < ink.length - cols) add(i + cols);
    if (i % cols) add(i - 1);
    if (i % cols < cols - 1) add(i + 1);
  }
  const reserve = new Uint8Array(ink.length);
  for (let i = 0; i < ink.length; i++)if (!ink[i] && !exterior[i]) reserve[i] = 1;
  // Also reserve open channels between arms of a motif or separate
  // components. A horizontal or vertical section must hit ink at both ends.
  function sweep(start: number, count: number, stride: number) {
    let last = -1;
    for (let i = 0; i < count; i++) {
      if (!ink[start + i * stride]) continue;
      if (last >= 0 && i > last + 1 && (i - last - 1) * cell < 2.35 * pitch) {
        for (let j = last + 1; j < i; j++)reserve[start + j * stride] = 1;
      }
      last = i;
    }
  }
  for (let x = 0; x < cols; x++)sweep(x, rows, cols);
  for (let y = 0; y < rows; y++)sweep(y * cols, cols, 1);
  const toSpace = distanceToSet(reserve, cols, rows), outside = distanceToSet(exterior, cols, rows);
  const index = (p: Point) => Math.floor((p.y - originY) / cell) * cols + Math.floor((p.x - originX) / cell);
  const clearance = (p: Point) => (toSpace[index(p)]! - .5) * cell;
  const edge = (p: Point) => (outside[index(p)]! - .5) * cell;
  // The sparse disks are for inspection. The solver uses the dense map.
  const spaces: Space[] = [], step = Math.max(1, Math.floor(.24 * pitch / cell));
  if (reserve.includes(1)) {
    const toInk = distanceToSet(ink, cols, rows), bins = new Map<number, Space>();
    const span = Math.max(step, Math.round(1.7 * pitch / cell));
    for (let y = 0; y < rows; y += step)for (let x = 0; x < cols; x += step) {
      const i = y * cols + x;
      if (!reserve[i]) continue;
      const radius = (toInk[i]! - .75) * cell;
      if (radius < .24 * pitch) continue;
      const id = Math.floor(y / span) * cols + Math.floor(x / span);
      if (radius > (bins.get(id)?.radius ?? 0)) bins.set(id, { ...snap({ x: originX + (x + .5) * cell, y: originY + (y + .5) * cell }), radius });
    }
    for (const s of [...bins.values()].sort((a, b) => b.radius - a.radius)) {
      if (spaces.every(p => dist(p, s) > p.radius + s.radius + .45 * pitch)) spaces.push(s);
      if (spaces.length === 100) break;
    }
  }
  return { cx, cy, axis, clearance, edge, spaces };
}
type Back = ReturnType<typeof background>;

// Redistribute step error only within a continuing line of the same role.
// The higher-priority outline has first choice of space. The second row
// can retreat from a shared boundary but cannot invade reserved ink gaps.
function guide(part: Part, pair: Pair, dots: Dot[], roles: CompositionRole[], fixed: boolean[], back: Back, foreign: (p: Point) => Dot[]) {
  const list = dots.map(p => ({ ...p })), id = new Map(list.map((p, i) => [p, i]));
  for (const role of ['primary', 'secondary', 'fill']) {
    const near = neighbours(list);
    for (const [i, p] of list.entries()) {
      if (fixed[i] || roles[i] !== role) continue;
      const pitch = p.size.pitchMm;
      const local = near(p).filter(q => q !== p);
      const adjacent = local.filter(q => dist(p, q) < 1.36 * pitch && roles[id.get(q)!] === role && p.size.id === q.size.id);
      let dx = 0, dy = 0, best = .18;
      for (const [j, a] of adjacent.entries()) for (const b of adjacent.slice(j + 1)) {
        const u = unit(p, a), v = unit(p, b);
        const bend = 1 + u.x * v.x + u.y * v.y;
        const cost = bend + .20 * Math.abs(depth(part, a) - depth(part, b)) / pitch;
        if (cost >= best) continue;
        best = cost;
        const t = unit(a, b), x = (a.x + b.x) / 2 - p.x, y = (a.y + b.y) / 2 - p.y;
        const along = x * t.x + y * t.y;
        dx = .59 * along * t.x + .13 * x; dy = .59 * along * t.y + .13 * y;
      }
      const other = foreign(p), margin = back.clearance(p);
      if (margin < .48 * pitch) {
        const step = .18 * pitch;
        const ax = back.clearance({ x: p.x + step, y: p.y }) - back.clearance({ x: p.x - step, y: p.y });
        const ay = back.clearance({ x: p.x, y: p.y + step }) - back.clearance({ x: p.x, y: p.y - step });
        const k = Math.min(.18, .48 * pitch - margin) / (Math.hypot(ax, ay) || 1);
        dx += k * ax; dy += k * ay;
      }
      for (const q of [...local, ...other]) {
        const j = id.get(q);
        if (j !== undefined && (roles[j] === role || role === 'primary' || roles[j] === 'fill')) continue;
        const target = .515 * (pitch + q.size.pitchMm);
        if (dist(p, q) >= target) continue;
        const v = unit(q, p), f = .44 * (target - dist(p, q));
        dx += v.x * f; dy += v.y * f;
      }
      if (Math.hypot(dx, dy) < .009) continue;
      const scale = Math.min(1, .34 / Math.hypot(dx, dy));
      for (const f of [scale, .5 * scale, .25 * scale]) {
        const q = { ...p, ...snap({ x: p.x + dx * f, y: p.y + dy * f }) };
        if (!inside(part, q) || depth(part, q) < Math.min(depth(part, p), p.size.visible * .58) ||
          back.clearance(q) < Math.min(margin, .48 * pitch)) continue;
        if ([...local, ...other].some(r => !fits(q, r, pair.gap + .003) || dist(q, r) + 1e-8 < Math.min(dist(p, r), .5 * (p.size.visible + r.size.visible) + 1.2))) continue;
        Object.assign(p, q); break;
      }
    }
  }
  return list;
}
// Fit runs already present in the interior to shared drawing-wide rows.
// All stones of a run move together or the entire move is shortened.
function alignRows(part: Part, pair: Pair, back: Back, dots: Dot[], keep: boolean[], design: Design, angle: number, phase: number) {
  const co = Math.cos(angle), si = Math.sin(angle), rows = new Map<string, { i: number; u: number; v: number }[]>();
  const list = dots.map(p => ({ ...p })), near = neighbours(list);
  for (const [i, p] of list.entries()) {
    if (keep[i]) continue;
    const step = p.size.pitchMm * (design === 'elegant' ? 1.145 : design === 'coverage' ? .984 : 1.009) * Math.sqrt(.75);
    const x = p.x - back.cx, y = p.y - back.cy;
    const u = x * co + y * si, v = y * co - x * si;
    const j = Math.round(v / step - phase), key = p.size.id + '/' + j;
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key)!.push({ i, u, v: v - step * (j + phase) });
  }
  let gain = 0;
  for (const row of rows.values()) {
    row.sort((a, b) => a.u - b.u);
    let a = 0;
    while (a < row.length) {
      const pitch = list[row[a]!.i]!.size.pitchMm;
      let b = a + 1;
      while (b < row.length) {
        const dx = row[b]!.u - row[b - 1]!.u;
        if (dx < .83 * pitch || dx > 1.31 * pitch || Math.abs(row[b]!.v - row[b - 1]!.v) > .22 * pitch) break;
        b++;
      }
      const run = row.slice(a, b);
      a = b;
      if (run.length < 3) continue;
      const limit = Math.max(...run.map(q => Math.abs(q.v)));
      if (limit < .018) continue;
      const group = new Set(run.map(q => list[q.i]!));
      const along = run.at(-1)!.u - run[0]!.u;
      const changes = run.map(({ i, u, v }, j) => {
        const p = list[i]!;
        const dx = Math.max(-.25, Math.min(.25, run[0]!.u + along * j / (run.length - 1) - u));
        const dy = -v * Math.min(1, .39 / limit);
        return { p, dx: dx * co - dy * si, dy: dx * si + dy * co };
      });
      for (const f of [1, .5, .25, .125]) {
        const trial = changes.map(({ p, dx, dy }) => ({ ...p, ...snap({ x: p.x + dx * f, y: p.y + dy * f }) }));
        if (trial.some((q, i) => !inside(part, q) || depth(part, q) < .84 * pitch || back.clearance(q) < .55 * pitch ||
          i > 0 && !fits(q, trial[i - 1]!, pair.gap + .003) || near(q).some(r => !group.has(r) && (!fits(q, r, pair.gap + .003) ||
            dist(q, r) + 1e-8 < Math.min(dist(changes[i]!.p, r), .5 * (q.size.visible + r.size.visible) + 1.2))))) continue;
        for (const [j, { p }] of changes.entries()) {
          gain += dist(p, trial[j]!) / pitch;
          Object.assign(p, trial[j]!);
        }
        break;
      }
    }
  }
  return gain > .045 ? { list, gain } : undefined;
}

export function planScene(masks: Mask[], regions: Region[], pair: Pair, targets: Landmark[][], skip: boolean[], design: Design) {
  const back = background(masks, pair.small.pitchMm);
  const dominant = Math.max(0, ...regions.map(r => r.part.peak.area));
  const roles = regions.map(({ part }) => {
    const minor = part.role === 'accent' || part.peak.area < .075 * dominant;
    return (p: Dot): CompositionRole => {
      const d = depth(part, p);
      if (d > .93 * p.size.pitchMm && part.peak.radius > 1.3 * p.size.pitchMm) return 'fill';
      return !minor && back.edge(p) < d + .42 * p.size.pitchMm ? 'primary' : 'secondary';
    };
  });
  const angles = Math.abs(Math.sin(2 * back.axis)) > .2 ? [0, back.axis] : [0];
  const trials = angles.flatMap(angle => [0, .5].map(phase => ({ angle, phase })));
  const samples = regions.map(r => probes(r.part, pair.small.pitchMm));
  // Among already feasible whole drawings give supporting lines a
  // lighter weight than the silhouette. Never trade away an existing
  // primary row or change the footprint of a protected component.
  function prefer<T extends { choices: Choice[] }>(first: T, pool: T[]) {
    if (design === 'coverage' || regions.length < 2 || skip.every(Boolean)) return first;
    const minor = first.choices.map((c, i) => !skip[i] && c.method !== 'locked' && c.dots.length > 0 &&
      c.dots.filter(p => roles[i]!(p) === 'secondary').length >= .68 * c.dots.length);
    if (!minor.some(Boolean)) return first;
    let winner = first, best = 0;
    for (const candidate of pool) {
      let gain = 0;
      const invalid = candidate.choices.some((c, i) => {
        const ref = first.choices[i]!;
        if (c.method === ref.method) return false;
        if (!minor[i] || c.grade.coverage < ref.grade.coverage - .008 || c.grade.error > ref.grade.error + .012 ||
          c.grade.worst > Math.max(1.05, ref.grade.worst + .06) || c.visual > ref.visual + .01) return true;
        const share = (q: Choice) => q.after.large / q.dots.length;
        if (share(c) >= share(ref)) return true;
        gain += Math.sqrt(c.dots.length) * (.019 * (share(ref) - share(c)) + ref.grade.error - c.grade.error + ref.visual - c.visual);
        return false;
      });
      if (!invalid && gain > best + .001) { best = gain; winner = candidate }
    }
    return winner;
  }
  function arrange(choices: Choice[]) {
    const all = choices.flatMap(c => c.dots), neighbourhood = neighbours(all);
    const owners = new Map<Dot, number>();
    choices.forEach((c, i) => c.dots.forEach(p => owners.set(p, i)));
    const proposals = trials.map(() => ({ gain: 0, choices: choices.slice() }));
    for (const [i, c] of choices.entries()) {
      const { part } = regions[i]!, { dots } = c, role = roles[i]!, tags = dots.map(role);
      if (skip[i] || c.method === 'locked' || dots.length < 4 || dots.length > 3000 || dots.some(p => p.lockId !== undefined)) continue;
      const fixed = dots.map(p => targets[i]!.some(m => dist(m, p) < 1.02 * p.size.pitchMm));
      const foreign = (p: Point) => neighbourhood(p).filter(q => owners.get(q) !== i);
      const before = rhythm(dots), mirror = reflection(part, dots), alone = isolatedCount(dots);
      function evaluate(list: Dot[], grid: boolean) {
        const after = counts(list, pair);
        if (!!after.small !== !!c.after.small || !!after.large !== !!c.after.large) return;
        const grade = assess(part, pair, samples[i]!, list);
        if (grade.reason || grade.error > c.grade.error + (grid ? .004 : .0025) ||
          grade.coverage < c.grade.coverage - (grid ? .005 : .003) || grade.worst > Math.max(1.05, c.grade.worst + (grid ? .09 : .04))) return;
        const beat = rhythm(list) - before;
        if (beat > (grid ? .002 : .001) || isolatedCount(list) > alone || reflection(part, list) > mirror + .012) return;
        const gain = c.grade.error - grade.error - .6 * beat;
        return { gain, choice: { ...c, dots: list, grade, after, layout: (c.layout ? c.layout + '+' : '') + (grid ? 'sharedRows' : 'lines') } };
      }
      const guided = guide(part, pair, dots, tags, fixed, back, foreign);
      const trial = guided.some((p, j) => dist(p, dots[j]!) > .004) ? evaluate(guided, false) : undefined;
      const base = trial && trial.gain >= -.0008 ? trial.choice : c;
      const keep = tags.map((tag, j) => tag !== 'fill' || fixed[j]!);
      const interior = keep.filter(v => !v).length;
      for (const [k, proposal] of proposals.entries()) {
        proposal.choices[i] = base;
        if (interior < 12 || interior < dots.length * .14) continue;
        const { angle, phase } = trials[k]!;
        const grid = alignRows(part, pair, back, base.dots, keep, design, angle, phase);
        if (!grid) continue;
        const result = evaluate(grid.list, true);
        if (!result) continue;
        const gain = result.gain - (base === c ? 0 : trial!.gain) + .032 * grid.gain / dots.length;
        if (gain <= .0001) continue;
        proposal.gain += gain * dots.length;
        proposal.choices[i] = result.choice;
      }
    }
    // Score a single phase for the whole motif. Validate simultaneous
    // changes against every other component, including unchanged locks.
    const winner = proposals.sort((a, b) => b.gain - a.gain)[0]!;
    const selected = winner.choices;
    const near = neighbours(selected.flatMap(c => c.dots));
    const owner = new Map<Dot, number>();
    selected.forEach((c, i) => c.dots.forEach(p => owner.set(p, i)));
    const conflict = selected.some((c, i) => c !== choices[i] && c.dots.some(p => near(p).some(q => owner.get(q) !== i && !fits(p, q, pair.gap + .00001))));
    return (conflict ? choices : selected).map((c, i) => ({ ...c, roles: c.dots.map(roles[i]!) }));
  }
  return { spaces: back.spaces, clearance: back.clearance, arrange, prefer };
}
