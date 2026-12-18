import { dist, unit, type Part } from './partMap';
import { neighbours, reflection, rhythm } from './guidedRows';
import { sampleField } from './regionField';
import { layoutRows } from './rowsLayout';
import { isolatedCount, strokeRows } from './composition';
import { snap } from './pathRows';
import { assess, counts, fits, inside, probes, type Dot, type Pair, type Spec } from './sizeQuality';
import type { SizeChoice } from './sizeCandidates';
import { StoneIndex } from '../quality/artworkQuality';

export const designs = ['elegant', 'balanced', 'coverage'] as const;
export type Design = typeof designs[number];
type Choice = SizeChoice & { layout?: string };
const depth = (part: Part, p: Dot) => sampleField(part.field, p.x, p.y);

// Find paths with reciprocal continuations. Do not let a nearby parallel
// lane take over, or average two directions at a crossing.
export function flowRows(part: Part, pair: Pair, dots: Dot[]) {
  if (dots.length < 5 || dots.some(p => p.lockId !== undefined)) return dots;
  const near = neighbours(dots), ids = new Map(dots.map((p, i) => [p, i]));
  const links = dots.map(p => {
    const pitch = p.size.pitchMm;
    const candidates = near(p).filter(q => q !== p && p.size.id === q.size.id && dist(p, q) < 1.39 * pitch);
    let cost = Infinity, second = Infinity, link: number[] = [];
    for (const [i, a] of candidates.entries()) for (const b of candidates.slice(i + 1)) {
      const u = unit(p, a), v = unit(p, b);
      const turn = 1 + u.x * v.x + u.y * v.y;
      if (turn > .13) continue;
      const step = Math.abs(dist(p, a) - pitch) + Math.abs(dist(p, b) - pitch);
      const mismatch = Math.abs(depth(part, a) - depth(part, b)) / pitch;
      const score = turn + .12 * step / pitch + .10 * mismatch;
      if (score < cost) { second = cost; cost = score; link = [ids.get(a)!, ids.get(b)!]; }
      else second = Math.min(second, score);
    }
    return second - cost < .038 ? [] : link;
  });
  const active = links.map((ends, i) => ends.length === 2 && ends.every(j => !links[j]!.length || links[j]!.includes(i))
    && ends.some(j => links[j]!.includes(i)) && !part.ends.some(e => dist(dots[i]!, e) < .68 * dots[i]!.size.pitchMm));
  const out = dots.map(p => ({ ...p }));
  // Propagate step error along the row. The normal term damps jitter,
  // retaining curvature by subtracting the bend of adjacent stations.
  for (let pass = 0; pass < 4; pass++) {
    const before = out.map(p => ({ ...p })), local = neighbours(out);
    const bend = links.map((l, i) => l.length ? {
      x: (before[l[0]!]!.x + before[l[1]!]!.x) / 2 - before[i]!.x,
      y: (before[l[0]!]!.y + before[l[1]!]!.y) / 2 - before[i]!.y
    } : { x: 0, y: 0 });
    for (let k = 0; k < out.length; k++) {
      const i = pass % 2 ? out.length - 1 - k : k;
      if (!active[i]) continue;
      const p = out[i]!, start = dots[i]!, a = links[i]![0]!, b = links[i]![1]!;
      const t = unit(before[a]!, before[b]!), v = bend[i]!;
      const tangent = v.x * t.x + v.y * t.y;
      const nx = v.x - (bend[a]!.x + bend[b]!.x) / 2, ny = v.y - (bend[a]!.y + bend[b]!.y) / 2;
      const normal = ny * t.x - nx * t.y;
      const dx = .43 * tangent * t.x - .18 * normal * t.y, dy = .43 * tangent * t.y + .18 * normal * t.x;
      const around = local(p);
      for (const f of [1, .5, .25]) {
        const q = { ...p, ...snap({ x: p.x + dx * f, y: p.y + dy * f }) };
        if (dist(q, start) > .60 || !inside(part, q) || depth(part, q) < Math.min(depth(part, start) - .08, p.size.visible * .54)) continue;
        if (!around.every(r => p === r || (fits(q, r, pair.gap + .003) && dist(q, r) + 1e-8 >= Math.min(dist(p, r), .5 * (p.size.visible + r.size.visible) + 1.201)))) continue;
        Object.assign(p, q); break;
      }
    }
  }
  return out;
}

// Interior rows use one common direction and phase across the component.
// Hold the outline, counters and terminals in place before laying any fill.
function grids(part: Part, dots: Dot[], size: Spec, design: Design, adaptive: boolean) {
  const { originX, originY, cell, cols, rows } = part.field;
  const pitch = size.pitchMm;
  // A medial branch in a broad lobe is not a terminal of the drawing.
  // Keep real terminals, thin features and the original perimeter.
  const ends = adaptive ? part.ends.filter(e => sampleField(part.field, e.x, e.y) < 2 * pitch) : part.ends;
  const anchors = dots.filter(p => depth(part, p) < .96 * p.size.pitchMm || ends.some(e => dist(e, p) < pitch));
  if (dots.length - anchors.length < 5) return [];
  const step = design === 'coverage' ? size.minCentreDistanceMm + .015 : pitch * (design === 'elegant' ? 1.185 : 1.005);
  const dy = step * Math.sqrt(.75), cx = originX + cols * cell / 2, cy = originY + rows * cell / 2;
  const vertical = rows > cols;
  const u = Math.ceil((vertical ? rows : cols) * cell / (2 * step)), v = Math.ceil((vertical ? cols : rows) * cell / (2 * dy));
  if (u * v > 4800) return [];
  const edge = neighbours(anchors), out: Dot[][] = [];
  const shifts = adaptive && !vertical && dots.length < 1500 ? [0, -.33, .33] : [0];
  for (const shift of shifts) for (const phase of [0, .5]) {
    const list = anchors.slice();
    for (let j = -v; j <= v; j++) {
      let run: Dot[] = [];
      function finish() {
        if (run.length >= 2) list.push(...run);
        run = [];
      }
      for (let i = -u; i <= u; i++) {
        const a = step * (i + (Math.abs(j) % 2) * .5 + phase), b = dy * (j + shift);
        const p = { ...snap({ x: cx + (vertical ? b : a), y: cy + (vertical ? a : b) }), size, fixed: false };
        if (depth(part, p) < .98 * pitch || !inside(part, p) || edge(p).some(q => !fits(p, q, Math.max(.006 + size.minCentreDistanceMm - size.holeDiameterMm,
          design === 'coverage' ? 0 : (size.pitchMm + q.size.pitchMm) * .5 - (size.holeDiameterMm + q.size.holeDiameterMm) * .5)))) finish();
        else run.push(p);
      }
      finish();
    }
    out.push(list);
  }
  return out;
}

// Give the primary row a clear role. Secondary accents that do not
// complete a run can be omitted in the open style. In the dense style,
// fill a pocket only when it extends an existing straight sequence.
function secondary(part: Part, pair: Pair, dots: Dot[], open: boolean) {
  const near = neighbours(dots);
  if (open) {
    return dots.filter(p => {
      if (depth(part, p) < .89 * p.size.pitchMm || part.ends.some(q => dist(p, q) < 1.2 * p.size.pitchMm)) return true;
      const ns = near(p).filter(q => q !== p && dist(p, q) < .64 * (p.size.pitchMm + q.size.pitchMm));
      if (ns.length < 3) return true;
      const inner = ns.filter(q => depth(part, q) > .82 * q.size.pitchMm);
      return inner.some(q => inner.some(r => {
        const a = unit(p, q), b = unit(p, r);
        return a.x * b.x + a.y * b.y < -.85;
      }));
    });
  }
  const extra: Dot[] = [];
  for (const p of dots) {
    for (const a of near(p)) {
      if (p === a || a.size.id !== p.size.id || dist(p, a) > 1.21 * p.size.pitchMm) continue;
      const step = unit(a, p);
      for (const pitch of [p.size.pitchMm, p.size.minCentreDistanceMm + .02]) {
        const q = { ...snap({ x: p.x + step.x * pitch, y: p.y + step.y * pitch }), size: p.size, fixed: false };
        if (depth(part, q) < .74 * q.size.pitchMm || !inside(part, q)) continue;
        const around = near(q);
        if (around.some(r => !fits(q, r, pair.gap + .005)) || extra.some(r => !fits(q, r, pair.gap + .005))) continue;
        if (around.filter(r => dist(q, r) < .64 * (q.size.pitchMm + r.size.pitchMm)).length < 3) continue;
        extra.push(q); break;
      }
    }
    if (extra.length >= Math.min(180, dots.length * .12)) break;
  }
  return extra.length ? dots.concat(extra) : dots;
}

export function designChoice(part: Part, pair: Pair, choice: Choice, design: Design, adaptive = false): Choice {
  const dots = choice.dots;
  if (dots.length < 5 || dots.length > 3000 || choice.method === 'locked' || part.role === 'accent' || dots.some(p => p.lockId !== undefined)) return choice;
  const size = dots[0]!.size, mono = dots.every(p => p.size.id === size.id);
  const reshape = adaptive && part.role === 'fill' && mono && !part.holes.length;
  const options: [string, Dot[]][] = [['flow', flowRows(part, pair, dots)]];
  const wide = part.peak.radius >= 1.15 * size.pitchMm;
  if (wide) {
    const inner = choice.after.large > choice.after.small ? pair.large : pair.small;
    for (const grid of grids(part, dots, inner, design, reshape)) options.push(['grid', grid]);
  }
  if (design !== 'balanced' && choice.layout !== 'crossing') {
    const alt = secondary(part, pair, dots, design === 'elegant');
    if (alt.length !== dots.length) options.push([design === 'elegant' ? 'clear' : 'extend', alt]);
  }
  if (design !== 'balanced' && mono && choice.layout !== 'crossing') {
    const pitch = design === 'elegant' ? size.pitchMm * 1.155 : size.minCentreDistanceMm + .045;
    if (part.role === 'stroke' && part.sources[0]?.polylines.length === 1) {
      const source = part.sources[0]!, line = source.polylines[0]!;
      const lanes = strokeRows(line.points, !!line.closed, source.strokeWidthMm, { ...size, pitchMm: pitch / 1.045 });
      if (lanes.length) options.push(['arc', lanes.flat().map(p => ({ ...p, size }))]);
    }
    if (dots.length >= 12 && part.field.mask.length < 1300000) {
      const trial = layoutRows(part.field, {
        holeDiameterMm: size.holeDiameterMm, pitchMm: pitch,
        minCentreDistanceMm: Math.max(size.minCentreDistanceMm + .01, pitch * .963), edgeInsetMm: size.holeDiameterMm * .5 + .09,
        rows: 'all', fillRemainder: false, overhang: true
      });
      options.push(['inset', trial.map(p => ({ ...snap(p), size, fixed: p.row === 0 }))]);
    }
  }
  const samples = probes(part, pair.small.pitchMm);
  const visible = (list: Dot[]) => list.reduce((s, p) => s + p.size.visible ** 2, 0);
  const area = visible(dots), startBeat = rhythm(dots), startMirror = reflection(part, dots), alone = isolatedCount(dots);
  const primary = dots.filter(p => depth(part, p) < .93 * p.size.pitchMm || part.ends.some(e => dist(e, p) < p.size.pitchMm));
  // Score the largest interior void separately from outline fit. Repair
  // by re-phasing complete rows, never by bypassing a distance constraint.
  const pitch = size.pitchMm;
  const core = reshape ? samples.filter(p => sampleField(part.field, p.x, p.y) >= 2 * pitch) : [];
  function voidLoss(list: Dot[]) {
    if (!core.length) return 0;
    const index = new StoneIndex(list, pitch);
    let largest = 0;
    for (const p of core) {
      largest = Math.max(largest, Math.min(1, index.nearest(p.x, p.y, pitch) / pitch));
    }
    return Math.max(0, largest - .62);
  }
  const initialVoid = voidLoss(dots);
  const elegant = design === 'elegant', dense = design === 'coverage';
  let winner = choice, best = 0;
  for (const [name, list] of options) {
    if (!list.length || list.length > 3600 || list.length < .65 * dots.length) continue;
    const after = counts(list, pair);
    if (Boolean(after.small) !== Boolean(choice.after.small) || Boolean(after.large) !== Boolean(choice.after.large)) continue;
    const ratio = visible(list) / area;
    if (dense && ratio < .999 || elegant && ratio > 1.001) continue;
    if (name !== 'flow') {
      const index = new StoneIndex(list, pair.large.pitchMm);
      if (primary.some(p => index.nearest(p.x, p.y, p.size.pitchMm) > .74 * p.size.pitchMm)) continue;
    }
    const grade = assess(part, pair, samples, list);
    if (grade.reason || grade.minGap !== null && grade.minGap < pair.gap + .00001 ||
      grade.coverage < choice.grade.coverage - (elegant ? .10 : .019) ||
      grade.worst > Math.max(elegant ? 1.31 : 1, choice.grade.worst + (elegant ? .26 : .09)) ||
      isolatedCount(list) > alone) continue;
    const beat = rhythm(list) - startBeat, mirror = reflection(part, list) - startMirror;
    if (beat > (name === 'flow' ? .0001 : elegant ? .067 : .026) || mirror > .028) continue;
    const error = grade.error - choice.grade.error;
    if (error > (elegant ? .145 : name === 'grid' ? .022 : .008)) continue;
    const rowBonus = name === 'grid' && design === 'balanced' && ratio >= .96 ? .014 : 0;
    const delta = error + .15 * (voidLoss(list) - initialVoid) + .54 * beat + .15 * mirror - rowBonus + (elegant ? 1.12 : dense ? -.9 : .025) * (ratio - 1);
    if (delta < best - .0001) {
      best = delta; winner = { ...choice, dots: list, grade, after, layout: name };
    }
  }
  return winner;
}
