import { dist, type Part } from './partMap';
import { neighbours, reflection, rhythm } from './guidedRows';
import { isolatedCount } from './composition';
import { sampleField } from './regionField';
import { snap } from './pathRows';
import { assess, fits, inside, probes, type Dot, type Pair } from './sizeQuality';

// Distribute each component's visible ink to its closest stone, normalised
// for the pitch of each size. Bound the influence of unsupported pockets.
function targets(dots: Dot[], samples: ReturnType<typeof probes>) {
  const near = neighbours(dots);
  const sums = new Map(dots.map(p => [p, { x: 0, y: 0, n: 0 }]));
  for (const s of samples) {
    let owner: Dot | undefined, best = 1.2 ** 2;
    for (const p of near(s)) {
      const r = ((s.x - p.x) ** 2 + (s.y - p.y) ** 2) / p.size.pitchMm ** 2;
      if (r < best) { owner = p; best = r; }
    }
    if (!owner) continue;
    const sum = sums.get(owner)!;
    sum.x += s.x - owner.x; sum.y += s.y - owner.y; sum.n++;
  }
  const raw = dots.map(p => {
    const sum = sums.get(p)!;
    let x = .63 * sum.x / (sum.n || 1), y = .63 * sum.y / (sum.n || 1);
    // Open compressed pairs, but never attract unrelated branches together.
    for (const q of near(p)) {
      if (p === q) continue;
      const d = dist(p, q);
      if (!d) continue;
      const push = .36 * Math.max(0, .52 * (p.size.pitchMm + q.size.pitchMm) - d) / d;
      x += (p.x - q.x) * push; y += (p.y - q.y) * push;
    }
    return { x, y };
  });
  // A single centroid can kink an otherwise regular run. Share its offset
  // along the best opposing pair and equalise their projected steps.
  const shifts = new Map(dots.map((p, i) => [p, raw[i]!]));
  return dots.map((p, i) => {
    const v = raw[i]!;
    const links = near(p).filter(q => q !== p && q.size.id === p.size.id && dist(p, q) < 1.46 * p.size.pitchMm);
    let best = .18, step = v;
    for (const a of links) for (const b of links) {
      const u = dist(a, p), w = dist(b, p);
      const turn = 1 + ((a.x - p.x) * (b.x - p.x) + (a.y - p.y) * (b.y - p.y)) / (u * w);
      const cost = turn + .12 * Math.abs(u - w) / p.size.pitchMm;
      if (cost >= best) continue;
      best = cost;
      const av = shifts.get(a)!, bv = shifts.get(b)!;
      const dx = (a.x - b.x) / dist(a, b), dy = (a.y - b.y) / dist(a, b);
      const mx = (av.x + bv.x) * .5, my = (av.y + bv.y) * .5;
      const along = ((mx - v.x) * dx + (my - v.y) * dy + (u - w) * .5) * .64;
      const bend = ((a.y + b.y - 2 * p.y) * dx - (a.x + b.x - 2 * p.x) * dy) * .08;
      step = { x: .68 * v.x + .32 * mx + along * dx - bend * dy, y: .68 * v.y + .32 * my + along * dy + bend * dx };
    }
    return step;
  });
}

export function balance(part: Part, pair: Pair, input: Dot[]) {
  if (input.length < 5 || input.length > 3000 || input.some(p => p.lockId !== undefined) ||
    part.role === 'accent' || part.sources[0]?.oval && part.sources.length === 1) return input;
  const samples = probes(part, pair.small.pitchMm);
  const initial = assess(part, pair, samples, input);
  const before = rhythm(input), symmetry = reflection(part, input);
  const out = input.map(p => ({ ...p }));
  const index = new Map(out.map((p, i) => [p, i]));
  let best = input, loss = initial.error + .24 * before + .09 * symmetry;
  for (let pass = 0; pass < 2; pass++) {
    const shifts = targets(out, samples), near = neighbours(out);
    for (let k = 0; k < out.length; k++) {
      const i = pass ? out.length - 1 - k : k;
      const p = out[i]!, start = input[i]!, step = shifts[i]!;
      if (part.ends.some(e => dist(e, start) < .63 * p.size.pitchMm)) continue;
      const depth = sampleField(part.field, p.x, p.y);
      const around = near(p).filter(q => q !== p);
      for (const f of [1, .5, .25]) {
        const dx = p.x - start.x + step.x * f, dy = p.y - start.y + step.y * f;
        const t = Math.min(1, .54 / (Math.hypot(dx, dy) || 1));
        const next = { ...p, ...snap({ x: start.x + dx * t, y: start.y + dy * t }) };
        if (!inside(part, next) || sampleField(part.field, next.x, next.y) < Math.min(depth - .005, p.size.visible * .55)) continue;
        if (!around.every(q => {
          const original = dist(start, input[index.get(q)!]!);
          const floor = Math.min(original, (p.size.visible + q.size.visible) * .5 + 1.205);
          return fits(next, q, pair.gap + .002) && dist(next, q) + 1e-8 >= floor;
        })) continue;
        Object.assign(p, next); break;
      }
    }
    const grade = assess(part, pair, samples, out);
    if (grade.reason || grade.worst > initial.worst + .045 || grade.coverage < initial.coverage - .003 ||
      grade.error > initial.error + .0005 || isolatedCount(out) > isolatedCount(input)) continue;
    const beat = rhythm(out), mirror = reflection(part, out);
    const score = grade.error + .24 * beat + .09 * mirror;
    if (beat <= before + .008 && mirror <= symmetry + .008 && score + .0003 < loss) {
      best = out.map(p => ({ ...p })); loss = score;
    }
  }
  return best;
}
