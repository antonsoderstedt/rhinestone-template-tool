import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { collisions, reserve, type Point, type Dot } from './spacing';

export type Part = { character: string; count: number };
export type Seam = {
  guide: Point[];
  offset: number;
  start: number;
  reverse: boolean;
  tilt: number;
  anchor: 'left' | 'middle' | 'right';
};
const clearance = getDefaultMaterialProfile().minimumEdgeSpacingMm + reserve;
const valid = (x: number, limit: number) => Number.isFinite(x) && Math.abs(x) <= limit;

export function splitGlyphs<T>(dots: T[], parts: Part[]) {
  if (
    !Array.isArray(parts) ||
    !parts.length ||
    parts.length > 64 ||
    dots.length > 40000 ||
    parts.some((g) => !g?.character || !Number.isInteger(g.count) || g.count < 1) ||
    parts.reduce((n, g) => n + g.count, 0) !== dots.length
  )
    throw Error('Stenantalet stämmer inte med ordet. Uppdatera texten innan du delar.');
  let start = 0;
  return parts.map(({ character, count }) => {
    const group = dots.slice(start, start + count);
    start += count;
    return { character, dots: group };
  });
}
function span(dots: Dot[]) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const p of dots) {
    if (!valid(p.x, 20000) || !valid(p.y, 20000) || !valid(p.d, 30) || p.d < 1.5)
      throw Error('Ogiltigt hålmått.');
    l = Math.min(l, p.x - p.d / 2);
    t = Math.min(t, p.y - p.d / 2);
    r = Math.max(r, p.x + p.d / 2);
    b = Math.max(b, p.y + p.d / 2);
  }
  return { x: (l + r) / 2, y: (t + b) / 2, left: l, width: r - l };
}
// Project on the end-to-end chord when it is monotone. On a hairpin use
// cumulative lengths, keeping the actual physical distance between holes.
function measure(seam: Seam, width: number) {
  const { guide, offset, tilt, start, anchor } = seam;
  if (
    !Array.isArray(guide) ||
    guide.length < 2 ||
    guide.length > 512 ||
    guide.some((q) => !q || !valid(q.x, 3000) || !valid(q.y, 3000)) ||
    !valid(offset, 200) ||
    !valid(start, 1200) ||
    !valid(tilt, 100) ||
    tilt < 0 ||
    !['left', 'middle', 'right'].includes(anchor) ||
    typeof seam.reverse !== 'boolean'
  )
    throw Error('Kontrollera sömmens mått.');
  const raw = seam.reverse ? [...guide].reverse() : guide;
  const points = raw.filter((q, i) => !i || Math.hypot(q.x - raw[i - 1].x, q.y - raw[i - 1].y) > 1e-7);
  const first = points[0],
    last = points.at(-1)!;
  const chord = Math.hypot(last.x - first.x, last.y - first.y);
  if (chord < 0.01) throw Error('Välj en öppen söm. Start och slut ska vara olika.');
  const ux = (last.x - first.x) / chord,
    uy = (last.y - first.y) / chord;
  const lengths = points.map((q) => (q.x - first.x) * ux + (q.y - first.y) * uy);
  if (chord < width || lengths.some((v, i) => i && v <= lengths[i - 1] + 1e-6)) {
    for (let i = 1; i < points.length; i++)
      lengths[i] = lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  const length = lengths.at(-1)!;
  if (width > length + 1e-6)
    throw Error(
      'Sömmen är för kort. Ordet behöver ' +
        Math.ceil(width) +
        ' mm. Förläng sömmen eller välj mindre stenar.',
    );
  const left = (anchor === 'middle' ? (length - width) / 2 : anchor === 'right' ? length - width : 0) + start;
  if (left < -0.000001 || left + width > length + 1e-6)
    throw Error('Ordet passerar sömmens kant. Flytta tillbaka starten.');
  function at(t: number) {
    const distance = left + t;
    let i = 1;
    while (i < points.length - 1 && lengths[i] < distance) i++;
    const a = points[i - 1],
      b = points[i];
    const s = (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    return { x: a.x + (b.x - a.x) * s - offset * uy, y: a.y + (b.y - a.y) * s + offset * ux };
  }
  return { ux, uy, length, at };
}
// A rigid movement per occurrence preserves holes, colours, spacing and
// repeated characters. Try less rotation before reporting a spacing fault.
export function followWord<T extends Dot>(dots: T[], parts: Part[], seam: Seam) {
  const letters = splitGlyphs(dots, parts);
  const box = span(dots);
  const { ux, uy, length, at } = measure(seam, box.width);
  const frames = letters.map((g) => {
    const { x, width } = span(g.dots);
    const center = x - box.left;
    const a = at(center - width / 2),
      b = at(center + width / 2);
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const angle = Math.max(-0.58, Math.min(0.58, Math.atan2(dy * ux - dx * uy, dx * ux + dy * uy)));
    return { ...g, x, angle, pin: at(center) };
  });
  function trial(tilt: number) {
    const points = frames.flatMap((g) => {
      const angle = (g.angle * tilt) / 100;
      const cos = Math.cos(angle),
        sin = Math.sin(angle);
      const a = ux * cos - uy * sin,
        b = uy * cos + ux * sin;
      return g.dots.map((p) => {
        const x = p.x - g.x,
          y = p.y - box.y;
        return { ...p, x: g.pin.x + x * a - y * b, y: g.pin.y + x * b + y * a };
      });
    });
    return { dots: points, tilt, bad: collisions(points, clearance), length, width: box.width };
  }
  let best = trial(seam.tilt);
  for (const scale of [0.75, 0.5, 0.25, 0]) {
    if (!best.bad.length || !seam.tilt) break;
    const test = trial(scale * seam.tilt);
    if (test.bad.length < best.bad.length) best = test;
  }
  return best;
}
