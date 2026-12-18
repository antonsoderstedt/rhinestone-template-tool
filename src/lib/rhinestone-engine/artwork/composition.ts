import type { PolylinePoint as Point } from '../path/polyline';
import { StoneIndex, minimumHoleGap } from '../quality/artworkQuality';
import { dist, sampler, unit, type Part } from './partMap';
import { snap } from './pathRows';
import { assess, counts, fits, inside, probes, type Dot, type Pair, type Spec } from './sizeQuality';
import { sampleField } from './regionField';
import { neighbours, reflection, rhythm } from './guidedRows';
import { layoutRows } from './rowsLayout';
import type { SizeChoice } from './sizeCandidates';

// Simplify only a proposed centreline, never the source mask or its holes.
export function simplifyLine(points: Point[], tolerance: number) {
  if (points.length < 3 || points.length > 2048) return points;
  const keep = new Set([0, points.length - 1]);
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const p = points[a]!, q = points[b]!, dx = q.x - p.x, dy = q.y - p.y;
    let error = tolerance, cut = -1;
    for (let i = a + 1; i < b; i++) {
      const r = points[i]!;
      const t = Math.max(0, Math.min(1, ((r.x - p.x) * dx + (r.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(r.x - p.x - t * dx, r.y - p.y - t * dy);
      if (d > error) { error = d; cut = i; }
    }
    if (cut > 0) { keep.add(cut); stack.push([a, cut], [cut, b]); }
  }
  return points.filter((_, i) => keep.has(i));
}

// Fit entire parallel runs. Independent arc lengths let the outer bend
// carry extra stones. An infeasible chord invalidates a run, not one dot.
export function strokeRows(points: Point[], closed: boolean, width: number, size: Spec) {
  const pitch = size.pitchMm, minimum = size.minCentreDistanceMm;
  if (points.length < 2 || width > size.holeDiameterMm + 2 * pitch || points.length > 2048) return [];
  const source = closed ? [...points, points[0]!] : points;
  const line = sampler(simplifyLine(source, Math.min(.22, pitch * .052)));
  if (line.length < 2 * pitch || line.length > 3000 * pitch) return [];
  const d = Math.min(pitch * 1.04, width - size.holeDiameterMm - .12);
  const offsets = d >= minimum + .12 ? [-d / 2, d / 2] : [0];
  const rows: Dot[][] = [];
  for (const offset of offsets) {
    const n = Math.ceil(line.length / (pitch * .23));
    const at = (s: number) => line.at(closed ? (s + line.length) % line.length : s);
    const rail = sampler(Array.from({ length: n + 1 }, (_, i) => {
      const s = line.length * i / n, p = at(s);
      const v = unit(at(s - pitch * .42), at(s + pitch * .42));
      return { x: p.x - v.y * offset, y: p.y + v.x * offset };
    }));
    const target = Math.round(rail.length / (pitch * 1.045));
    let found = false;
    for (let k = target; k >= Math.max(closed ? 4 : 2, target - 3); k--) {
      if (rail.length / k > pitch * 1.22) break;
      const lane = Array.from({ length: k + (closed ? 0 : 1) }, (_, i) => ({ ...snap(rail.at(i * rail.length / k)), size, fixed: true }));
      if (minimumHoleGap([...rows.flat(), ...lane].map(center => ({ center, holeDiameterMm: size.holeDiameterMm }))) < minimum - size.holeDiameterMm + .002) continue;
      rows.push(lane); found = true; break;
    }
    if (!found) return [];
  }
  return rows;
}

// The pitch varies by stone. A comfortable interval is slightly above the
// standard step. Avoid rewarding either isolated dots or extra-tight pairs.
export function compositionCost(dots: Dot[]) {
  if (dots.length < 2) return 0;
  const index = new StoneIndex(dots, dots[0]!.size.pitchMm);
  let loss = 0;
  dots.forEach((p, i) => {
    const ratio = index.nearest(p.x, p.y, 1.55 * p.size.pitchMm, i) / p.size.pitchMm;
    loss += Math.min(.38, Math.abs(1.035 - ratio)) + .8 * Math.max(0, 1 - ratio);
  });
  return .58 * rhythm(dots) + .42 * loss / dots.length;
}

function linked(p: Dot, q: Dot) {
  return p !== q && dist(p, q) < .64 * (p.size.pitchMm + q.size.pitchMm);
}

export function isolatedCount(dots: Dot[]) {
  const near = neighbours(dots);
  return dots.filter(p => !near(p).some(q => linked(p, q))).length;
}

// Move away from the negative space and restore a steady local pitch.
// The mask gradient points inward on both sides of an opening. A sub-stone
// wiggle between two nearly opposite neighbours can be straightened, but
// never snap across a sharp corner, tip, or a protected negative region.
export function easeEdges(part: Part, pair: Pair, dots: Dot[]) {
  const { field } = part, delta = field.cell * 1.5;
  const depth = (x: number, y: number) => sampleField(field, x, y);
  const out = dots.map(p => ({ ...p }));
  const near = neighbours(out);
  const start = new Map(out.map((p, i) => [p, dots[i]!]));
  for (const p of out) {
    if (p.lockId !== undefined || part.ends.some(q => dist(p, q) < p.size.pitchMm * .65)) continue;
    const around = near(p).filter(q => q !== p);
    const links = around.filter(q => linked(p, q));
    if (links.length < 2) continue;
    const edge = depth(p.x, p.y);
    const target = p.size.holeDiameterMm * .5 + .19;
    const gx = depth(p.x + delta, p.y) - depth(p.x - delta, p.y);
    const gy = depth(p.x, p.y + delta) - depth(p.x, p.y - delta);
    const move = Math.min(.29, Math.max(0, target - edge)) / (Math.hypot(gx, gy) || 1);
    let dx = gx * move, dy = gy * move;
    let straight = -.92, offset = { x: 0, y: 0 };
    for (const a of links) {
      const u = unit(p, a);
      const slack = Math.min(0, dist(p, a) - .513 * (p.size.pitchMm + a.size.pitchMm));
      dx += u.x * slack * .38; dy += u.y * slack * .38;
      for (const b of links) {
        if (a.size.id !== p.size.id || b.size.id !== p.size.id) continue;
        const v = unit(p, b), cos = u.x * v.x + u.y * v.y;
        if (cos < straight) {
          straight = cos; offset = { x: (a.x + b.x) * .5 - p.x, y: (a.y + b.y) * .5 - p.y };
        }
      }
    }
    dx += offset.x * .32; dy += offset.y * .32;
    const scale = Math.min(1, .32 / (Math.hypot(dx, dy) || 1));
    // A tangential adjustment can pinch a tight chain. Also try moving
    // just along the field normal, leaving the row spacing intact.
    const steps = [scale, scale * .5, scale * .25].map(f => ({ x: dx * f, y: dy * f }));
    steps.push({ x: gx * move, y: gy * move });
    for (const step of steps) {
      const next = { ...p, ...snap({ x: p.x + step.x, y: p.y + step.y }) };
      if (!dist(p, next)) continue;
      if (depth(next.x, next.y) < Math.min(edge - .001, target - .04) || !inside(part, next)) continue;
      // Do not consume the next row's breathing room to clear the outline.
      // Preserve a tight pair or improve it, even above the physical minimum.
      if (around.every(q => fits(next, q, pair.gap + .003) &&
        dist(next, q) + 1e-8 >= Math.min(dist(p, start.get(q)!), .496 * (p.size.pitchMm + q.size.pitchMm)))) { Object.assign(p, next); break; }
    }
  }
  return out;
}

function drafts(part: Part, dots: Dot[], size: Spec) {
  const results: { name: string; dots: Dot[] }[] = [];
  const { field } = part, source = part.sources[0];
  const pitch = size.pitchMm, hole = size.holeDiameterMm;
  if (part.role === 'stroke' && source?.polylines.length === 1) {
    const line = source.polylines[0]!;
    const lanes = strokeRows(line.points, !!line.closed, source.strokeWidthMm, size);
    if (lanes.length) results.push({ name: lanes.length === 1 ? 'single' : 'parallel', dots: lanes.flat() });
  }
  // For broad fills try a continuous contour instead of tiny bursts of
  // lattice between two existing rows. Keep roomy, inset shoulders.
  if (dots.length >= 8 && dots.length <= 2600) {
    const outline = layoutRows(field, {
      holeDiameterMm: hole, pitchMm: pitch * 1.042,
      minCentreDistanceMm: Math.max(size.minCentreDistanceMm + .005, pitch * .975),
      edgeInsetMm: hole / 2 + Math.min(.25, pitch * .065), rows: 'all', fillRemainder: false, overhang: true
    });
    results.push({ name: 'contours', dots: outline.map(p => ({ ...snap(p), size, fixed: true })) });
  }
  // Symmetric straight rows for wide interiors, with complete short runs
  // rather than isolated stones where a grid just grazes a point or serif.
  if (dots.length >= 18 && part.peak.radius >= 1.35 * pitch && dots.length <= 1800) {
    const { originX, originY, cell, cols, rows } = field;
    const cx = originX + cols * cell / 2, cy = originY + rows * cell / 2;
    // Straight-sided blocks support an exact, centred row count. Share
    // leftover space between both margins rather than clipping the last row.
    const w = (cols - 6) * cell, h = (rows - 6) * cell;
    if (part.peak.area >= .985 * w * h && !part.holes.length) {
      const nx = Math.round((w - hole - .3) / pitch), ny = Math.round((h - hole - .3) / pitch);
      const sx = (w - hole - .3) / nx, sy = (h - hole - .3) / ny;
      if (nx >= 2 && ny >= 2 && Math.min(sx, sy) > size.minCentreDistanceMm + .01) {
        const block: Dot[] = [];
        for (let j = 0; j <= ny; j++)for (let i = 0; i <= nx; i++)block.push({
          ...snap({ x: cx + (i - nx / 2) * sx, y: cy + (j - ny / 2) * sy }), size, fixed: true
        });
        results.push({ name: 'block', dots: block });
      }
    }
    for (const phase of [0, .5]) {
      const grid: Dot[] = [];
      const step = pitch * 1.035;
      const spanX = Math.ceil(cols * cell / (2 * step)), spanY = Math.ceil(rows * cell / (2 * step));
      for (let j = -spanY; j <= spanY; j++)for (let i = -spanX; i <= spanX; i++) {
        const p = { ...snap({ x: cx + (i + phase) * step, y: cy + (j + phase) * step }), size, fixed: true };
        if (sampleField(field, p.x, p.y) >= size.visible * .46 && inside(part, p)) grid.push(p);
      }
      const index = new StoneIndex(grid, step);
      results.push({ name: 'aligned', dots: grid.filter((p, i) => index.nearest(p.x, p.y, step * 1.1, i) < step * 1.1) });
    }
  }
  return results;
}

// Only small, free islands surrounded by primary rows may be omitted.
// Never remove anchors, tips, an entire size or a separate component.
function simplifyFill(part: Part, dots: Dot[]) {
  const free = dots.filter(p => !p.fixed);
  const anchors = dots.filter(p => p.fixed);
  if (!free.length || !anchors.length || dots.length > 2600) return dots;
  const loose = new StoneIndex(free, free[0]!.size.pitchMm);
  const discard = new Set<Dot>();
  free.forEach((p, i) => {
    const pitch = p.size.pitchMm;
    if (loose.nearest(p.x, p.y, 1.32 * pitch, i) < 1.32 * pitch ||
      part.ends.some(e => dist(p, e) < 1.3 * pitch)) return;
    const close = anchors.filter(q => dist(p, q) < .62 * (pitch + q.size.pitchMm));
    if (close.length < 3) return;
    // Three or more crowded neighbours on opposite sides, with no room
    // to continue the run. A separate coverage check follows this trial.
    const sides = close.map(q => unit(p, q));
    if (sides.some(a => sides.some(b => a.x * b.x + a.y * b.y < -.65))) discard.add(p);
  });
  return dots.filter(p => !discard.has(p));
}

export function composeChoice(part: Part, pair: Pair, original: SizeChoice): SizeChoice & { layout?: string } {
  const dots = original.dots;
  if (original.reason || dots.length < 3 || dots.length > 3000 || dots.some(p => p.lockId !== undefined) ||
    part.role === 'accent' || (part.role === 'stroke' && part.sources[0]?.oval)) return original;
  const mono = dots.every(p => p.size.id === dots[0]!.size.id);
  const options = mono ? drafts(part, dots, dots[0]!.size) : [];
  const simplified = simplifyFill(part, dots);
  if (simplified.length < dots.length) options.push({ name: 'open', dots: simplified });
  options.push({ name: 'air', dots: easeEdges(part, pair, dots) });
  const samples = probes(part, pair.small.pitchMm);
  // Check support at half a pitch separately. A sparse contour can pass
  // the outer coverage test and still leave a conspicuous hollow centre.
  let isolated: number | undefined;
  let originalSupport: number | undefined;
  function support(list: Dot[]) {
    const radius = list[0]!.size.pitchMm * .53;
    const index = new StoneIndex(list, 2 * radius);
    let covered = 0;
    for (const p of samples) if (index.nearest(p.x, p.y, radius) <= radius) covered++;
    return covered / samples.length;
  }
  const cost = (list: Dot[], grade: SizeChoice['grade']) => {
    const margin = list.reduce((s, p) => s + Math.max(0, .73 - sampleField(part.field, p.x, p.y) / p.size.visible), 0) / list.length;
    return .47 * grade.error + .71 * compositionCost(list) + .12 * reflection(part, list) + .31 * margin +
      .23 * list.length / dots.length + .035 * Math.max(0, grade.worst - 1);
  };
  let winner: SizeChoice & { layout?: string } = original;
  let best = cost(dots, original.grade);
  for (const opt of options) {
    const list = opt.name === 'contours' || opt.name === 'open' ? easeEdges(part, pair, opt.dots) : opt.dots;
    if (!list.length || list.length > dots.length || list.length < dots.length * .72) continue;
    const after = counts(list, pair);
    if (Boolean(after.small) !== Boolean(original.after.small) || Boolean(after.large) !== Boolean(original.after.large)) continue;
    const grade = assess(part, pair, samples, list);
    if (grade.reason || (grade.minGap !== null && grade.minGap < pair.gap + .00001) ||
      grade.coverage < original.grade.coverage - .058 || grade.worst > Math.max(1.49, original.grade.worst + .15)) continue;
    // A candidate may open interior space, but cannot leave a previously
    // supported extremity, junction or contour run without a nearby stone.
    const index = new StoneIndex(list, pair.large.pitchMm);
    if (dots.some(p => p.fixed && index.nearest(p.x, p.y, p.size.pitchMm) > p.size.pitchMm * .93)) continue;
    const next = cost(list, grade) - (opt.name === 'open' ? .008 : 0);
    if (next + .002 >= best) continue;
    if (mono && opt.name !== 'air') {
      originalSupport ??= support(dots);
      const tolerance = grade.worst <= 1 ? .05 : .035;
      if (support(list) < originalSupport - tolerance) continue;
    }
    // A lower average error may hide a broken run. Use the same neighbour
    // radius as the edge pass and keep intentional single accents separate.
    isolated ??= isolatedCount(dots);
    if (isolatedCount(list) > isolated) continue;
    best = next; winner = { ...original, dots: list, grade, after, layout: opt.name };
  }
  return winner;
}
