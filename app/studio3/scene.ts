import { brush, fill, collisions } from '@/src/lib/rhinestone-engine/studio3';
import { vinylConflicts } from '@/src/lib/rhinestone-engine/studio3/vinyl';
import { thinStones } from '@/src/lib/rhinestone-engine/project/studioGeometry';
import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';
import { contains, type Face } from '../../studio2/wardrobe';
import { buildMotif } from '../../studio2/atelierBuilder';
import {
  bounds,
  centered,
  holes,
  gap,
  matrixPoint,
  type Layer,
  type Point,
  type Project,
  type Stone,
} from './project';
import { ground } from './preview/ground';

export function path(rings: Point[][]) {
  return rings
    .filter((r) => r.length > 2)
    .map((r) => 'M' + r.map((p) => +p.x.toFixed(4) + ' ' + +p.y.toFixed(4)).join('L') + 'Z')
    .join('');
}
export type Placed = Stone & { id: string; owner: string; source: number };
export type Foil = { owner: string; path: string; color: string; rings: Point[][] };
export function dotBounds(dots: Stone[]) {
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const p of dots) {
    x = Math.min(x, p.x - p.d / 2);
    y = Math.min(y, p.y - p.d / 2);
    r = Math.max(r, p.x + p.d / 2);
    b = Math.max(b, p.y + p.d / 2);
  }
  return dots.length ? { x: (r + x) / 2, y: (b + y) / 2, w: r - x, h: b - y } : { x: 0, y: 0, w: 0, h: 0 };
}
export function renderLayer(l: Layer, face?: Face, obstacles: Stone[] = []) {
  let local: Stone[] = [],
    rings: Point[][] = [];
  const conf = { ss: l.ss, d: holes[l.ss], style: l.style, gap: gap + l.extra, maxCount: l.limit, seed: l.seed };
  let width = l.width,
    height = 0;
  if (l.kind === 'recipe') {
    const drawing = buildMotif(
      { ...l.recipe, ss: l.ss, width: l.width, budget: l.limit, seed: l.seed },
      conf.d,
      conf.gap
    );
    width = drawing.width;
    height = drawing.height;
    local = drawing.stones.map((p) => ({
      x: p.x - width / 2,
      y: p.y - height / 2,
      d: conf.d,
      ss: l.ss,
      color: p.accent ? l.accent : l.color,
    }));
  } else if (l.dots) {
    const b = dotBounds(l.dots),
      d = l.dots.reduce((v, p) => Math.max(v, p.d), 0);
    const scale = b.w > d ? Math.max(0.001, (l.width - d) / (b.w - d)) : 1;
    local = l.dots.map((p) => ({ ...p, x: p.x * scale, y: p.y * scale }));
    if (local.length > l.limit) local = thinStones(local, l.limit).map((i) => local[i]);
    const size = dotBounds(local);
    width = size.w;
    height = size.h;
  } else if (l.kind === 'fabric' && face) {
    width = face.w;
    height = face.h;
    local = fill(
      face.rings.map((r) => r.map(([x, y]) => ({ x, y }))),
      { ...conf, margin: 4, obstacles }
    ).map((p) => ({ ...p, x: p.x - l.x, y: p.y - l.y, color: l.color }));
  } else if (l.rings) {
    const source = centered(l.rings, l.width);
    rings = source.rings;
    width = source.width;
    height = source.height;
    if (l.material === 'stone') {
      const dots = l.kind === 'stroke' ? brush(rings[0], conf) : fill(rings, conf);
      local = dots.map((p) => ({ ...p, color: p.ss === l.ss ? l.color : l.accent }));
      if (l.kind === 'stroke') {
        width += conf.d;
        height += conf.d;
      }
    }
  }
  return { local, width, height, rings };
}
export type Entry = ReturnType<typeof renderLayer> & { layer: Layer; dots: Placed[]; vinyl: Foil[] };
export function toStoneLayer(entry: Entry, remove = new Set<number>()): Layer {
  const l = entry.layer,
    dots = entry.local.filter((_, i) => !remove.has(i)),
    b = dotBounds(dots);
  const centre = matrixPoint(l, b);
  return {
    ...l,
    ...centre,
    kind: 'dots',
    material: 'stone',
    dots: dots.map((p) => ({ ...p, x: p.x - b.x, y: p.y - b.y })),
    width: b.w,
    rings: undefined,
    recipe: undefined,
    text: undefined,
    limit: Math.max(1, dots.length),
    extra: 0,
  };
}
function place(l: Layer, face: Face, obstacles: Stone[]): Entry {
  const geometry = renderLayer(l, face, obstacles);
  const dots: Placed[] = [],
    vinyl: Foil[] = [];
  for (const mirrored of l.pair ? [false, true] : [false]) {
    if (l.material === 'vinyl') {
      const rings = geometry.rings.map((r) => r.map((p) => matrixPoint(l, p, mirrored)));
      vinyl.push({ owner: l.id, color: l.color, path: path(rings), rings });
    } else
      geometry.local.forEach((p, source) =>
        dots.push({ ...p, ...matrixPoint(l, p, mirrored), owner: l.id, id: l.id + '-' + dots.length, source })
      );
  }
  return { layer: l, ...geometry, dots, vinyl };
}
function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function vinylCheck(v: Foil) {
  const b = bounds(v.rings.flat());
  return (p: Stone) => {
    const dist = p.d / 2 + gap;
    if (Math.abs(p.x - b.x) > b.w / 2 + dist || Math.abs(p.y - b.y) > b.h / 2 + dist) return false;
    let inside = false;
    for (const r of v.rings) {
      if (pointInPolygon(p, r)) inside = !inside;
      if (r.some((a, i) => segmentDistance(p, a, r[(i + 1) % r.length]) < dist)) return true;
    }
    return inside;
  };
}
function fitsVinyl(v: Foil, face: Face) {
  return v.rings.every((r) =>
    r.every((a, i) => {
      const b = r[(i + 1) % r.length],
        steps = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y)));
      for (let j = 0; j < steps; j++)
        if (!contains(face, a.x + ((b.x - a.x) * j) / steps, a.y + ((b.y - a.y) * j) / steps, 0.51)) return false;
      return true;
    })
  );
}
export function assemble(p: Project) {
  const { face } = ground(p.garment);
  const entries: Entry[] = [],
    errors: string[] = [],
    issueIds = new Set<string>(),
    bad = new Set<string>();
  const visible = p.layers.filter((l) => l.side === p.garment.side && !l.hidden);
  const ordered = [...visible].sort((a, b) => Number(a.kind === 'fabric') - Number(b.kind === 'fabric'));
  let dots: Placed[] = [];
  const vinyl: Foil[] = [];
  for (const l of ordered) {
    try {
      const entry = place(l, face, dots);
      if (l.kind === 'fabric' && vinyl.length) {
        const blocked = vinyl.map(vinylCheck);
        const skip = new Set(entry.dots.filter((d) => blocked.some((check) => check(d))).map((d) => d.source));
        entry.local = entry.local.filter((_, i) => !skip.has(i));
        entry.dots = entry.dots.filter((d) => !skip.has(d.source)).map((d, i) => ({ ...d, source: i }));
      }
      if (dots.length + entry.dots.length > 80000) throw Error('Högst 80 000 stenar per sida.');
      dots = dots.concat(entry.dots);
      vinyl.push(...entry.vinyl);
      entries.push(entry);
      if (!entry.dots.length && !entry.vinyl.length)
        throw Error('Inga stenar får plats. Prova ett större motiv eller mindre stenar.');
    } catch (e) {
      errors.push(l.name + ' · ' + (e instanceof Error ? e.message : 'Kunde inte placera lagret.'));
      issueIds.add(l.id);
    }
  }
  const colliding = collisions(dots, gap);
  if (colliding.length) errors.push(colliding.length + ' stenar ligger för tätt.');
  for (const i of colliding) {
    bad.add(dots[i].id);
    issueIds.add(dots[i].owner);
  }
  const outside = dots.filter((s) => !contains(face, s.x, s.y, s.d / 2));
  if (outside.length) errors.push(outside.length + ' stenar ligger utanför tyget.');
  for (const d of outside) {
    bad.add(d.id);
    issueIds.add(d.owner);
  }
  const onFabric: Foil[] = [];
  for (const v of vinyl) {
    if (!fitsVinyl(v, face)) {
      issueIds.add(v.owner);
      errors.push('Vinyl utanför tyget. Flytta eller förminska.');
    } else onFabric.push(v);
    const conflict = dots.filter(vinylCheck(v));
    if (conflict.length) {
      issueIds.add(v.owner);
      errors.push(conflict.length + ' stenar för nära vinylen.');
      for (const d of conflict) {
        bad.add(d.id);
        issueIds.add(d.owner);
      }
    }
  }
  const overlaps = vinylConflicts(onFabric);
  if (overlaps.size) {
    for (const id of overlaps) issueIds.add(id);
    errors.push(
      'Vinyl i samma färg överlappar eller delar en skärlinje. Flytta isär delarna eller kontrollera spegelparet.'
    );
  }
  return { entries, dots, vinyl, errors: [...new Set(errors)], issueIds, bad, face };
}
export type Scene = ReturnType<typeof assemble>;
export function describePoints(dots: Stone[]) {
  const rows = new Map<string, { ss: string; color: string; count: number }>();
  for (const d of dots) {
    const key = d.ss + d.color;
    const row = rows.get(key) ?? { ss: d.ss, color: d.color, count: 0 };
    row.count++;
    rows.set(key, row);
  }
  return Array.from(rows.values());
}
// Explicit repair gives locked artwork priority. Remove a mirrored source in both
// copies and only convert affected layers to individual stones. One undo restores recipes.
export function reduceConflicts(project: Project) {
  const scene = assemble(project);
  if (!scene.bad.size) return project;
  const checks = scene.vinyl.map(vinylCheck);
  const edits = new Map<string, Layer | null>();
  const bins = new Map<string, Stone[]>();
  const key = (p: Point, i = 0, j = 0) => Math.floor(p.x / 14) + i + ',' + (Math.floor(p.y / 14) + j);
  function conflict(p: Stone) {
    if (!contains(scene.face, p.x, p.y, p.d / 2) || checks.some((check) => check(p))) return true;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        if (bins.get(key(p, i, j))?.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < (p.d + q.d) / 2 + gap - 1e-8))
          return true;
    return false;
  }
  for (const entry of [...scene.entries].sort((a, b) => Number(b.layer.locked) - Number(a.layer.locked))) {
    const l = entry.layer,
      remove = new Set<number>();
    const bySource = new Map<number, Stone[]>();
    for (const dot of entry.dots) {
      const both = bySource.get(dot.source) ?? [];
      both.push(dot);
      bySource.set(dot.source, both);
    }
    for (const [source, both] of bySource) {
      if (!l.locked && (both.some(conflict) || collisions(both, gap).length)) {
        remove.add(source);
        continue;
      }
      for (const d of both) {
        const bucket = bins.get(key(d)) ?? [];
        bucket.push(d);
        bins.set(key(d), bucket);
      }
    }
    if (remove.size) edits.set(l.id, remove.size === entry.local.length ? null : toStoneLayer(entry, remove));
  }
  return { ...project, layers: project.layers.flatMap((l) => (edits.has(l.id) ? (edits.get(l.id) ?? []) : l)) };
}
