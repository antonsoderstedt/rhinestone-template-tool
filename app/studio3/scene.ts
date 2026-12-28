import { offsetPattern, validPattern } from './pattern/spec';
import { outlineSizes, outlineVersion, staleOutline } from './registration/data';
import { brush, fill, collisions, segmentDistance, vinylEnvelope } from '@/src/lib/rhinestone-engine/studio3';
import { vinylConflicts } from '@/src/lib/rhinestone-engine/studio3/vinyl';
import { thinStones } from '@/src/lib/rhinestone-engine/project/studioGeometry';
import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';
import { normalizeClosedPolylines } from '@/src/lib/rhinestone-engine/fill/compositeShape';
import { contains, type Face } from '../../studio2/wardrobe';
import { buildMotif } from '../../studio2/atelierBuilder';
import {
  add,
  arabicFont,
  bounds,
  centered,
  holes,
  gap,
  layerBase,
  matrixPoint,
  parseProject,
  type Layer,
  type Point,
  type Project,
  type Stone,
} from './project';
import { ground } from './preview/ground';
import { protectedAreas, protects } from './preview/mask';
import {cutGuard,needsFit,pointBounds,reserveArea} from './parts/data';

export function path(rings: Point[][]) {
  return rings
    .filter((r) => r.length > 2)
    .map((r) => 'M' + r.map((p) => +p.x.toFixed(4) + ' ' + +p.y.toFixed(4)).join('L') + 'Z')
    .join('');
}
export type Placed = Stone & { id: string; owner: string; source: number };
export type Foil = { owner: string; path: string; color: string; rings: Point[][] };
export function dotBounds(dots: ReadonlyArray<Pick<Stone,'x'|'y'|'d'>>) {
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
// With a vertical row, the true span of the centres is zero. Avoid dividing
// two rounding residues from e.g. a 90° rotation and scaling the y positions.
export function centreScale(width: number, original: number, largest: number) {
  const span = original - largest;
  return span > 1e-8 ? Math.max(0.001, (width - largest) / span) : 1;
}
export function renderLayer(l: Layer, face?: Face, obstacles: Stone[] = []) {
  let local: Stone[] = [],
    rings: Point[][] = [];
  const conf = {
    ss: l.ss,
    d: holes[l.ss],
    style: l.style,
    gap: gap + l.extra,
    maxCount: l.limit,
    seed: l.seed,
  };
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
    const scale = centreScale(l.width, b.w, d);
    local = l.dots.map((p) => ({ ...p, x: p.x * scale, y: p.y * scale }));
    // After a safe edit Arabic contours are a coverage mask in the dots' own
    // coordinate frame. Apply the same scale, without recentering the mask.
    if (l.font === arabicFont && l.rings)
      rings = l.rings.map((r) => r.map(({ x, y }) => ({ x: x * scale, y: y * scale })));
    if (l.letterDesign && (local.length > l.limit || (l.letterDesign.budget && local.length > l.letterDesign.budget)))
      throw Error('Strassordet överskrider stenbudgeten. Redigera ordet eller höj budgeten i Strasstypsnitt.');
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
    ).map((p) => ({
      ...p,
      x: p.x - l.x,
      y: p.y - l.y,
      color: l.style === 'infill' && p.ss !== l.ss ? l.accent : l.color,
    }));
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

// Arabic dots distinguish letters. Cutting a word that lost a whole component
// could silently change a name. Check the rendered layer, including its budget.
function checkArabic(entry: Entry, kept = entry.local) {
  if (entry.layer.font !== arabicFont || entry.layer.material !== 'stone') return;
  const loops = normalizeClosedPolylines(entry.rings.map((points) => ({ points, closed: true })));
  if (!loops.length || loops.length !== entry.rings.length)
    throw Error('De arabiska konturerna saknas. Ångra eller skapa texten på nytt.');
  for (const { bounds: b, points, isHole } of loops) {
    if (isHole) continue;
    const covered = kept.some(
      (p) => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && pointInPolygon(p, points)
    );
    if (!covered)
      throw Error(
        kept === entry.local
          ? 'Prickar eller delar av arabiska bokstäver saknas. Öka bredden, välj mindre stenar eller använd vinyl.'
          : 'Det skulle ta bort prickar eller delar av arabiska bokstäver. Behåll fler stenar eller flytta lagren isär.'
      );
  }
}
export function remainingLayer(entry: Entry, remove: Set<number>): Layer | null {
  if (remove.size === entry.local.length) {
    if (entry.layer.punch)
      throw Error('Sista stenen håller kvar en skyddad utstansning. Frigör skyddsytan i Plaggdelar först.');
    if (entry.layer.font !== arabicFont) return null;
  }
  return toStoneLayer(entry, remove);
}

export function toStoneLayer(entry: Entry, remove = new Set<number>()): Layer {
  const l = entry.layer,
    dots = entry.local.filter((_, i) => !remove.has(i)),
    b = dotBounds(dots);
  checkArabic(entry, dots);
  const protect = l.font === arabicFont;
  const centre = matrixPoint(l, b);
  let pattern = l.pattern;
  if (pattern) {
    const source = l.dots ? dotBounds(l.dots) : bounds(l.rings!.flat());
    const d = l.dots?.reduce((n, d) => Math.max(n, d.d), 0) ?? 0;
    const ratio = centreScale(l.width, source.w, d);
    const next = offsetPattern(offsetPattern(pattern, { x: 0, y: 0 }, ratio), b);
    pattern = validPattern(next, holes) ? next : undefined;
  }
  return {
    ...l,
    ...centre,
    kind: 'dots',
    drawing: undefined,
    repeat: undefined,
    letterDesign: undefined,
    pattern,
    protection: l.kind === 'dots' ? l.protection : undefined,
    textPath: undefined,
    tracking: undefined,
    material: 'stone',
    dots: dots.map((p) => ({ ...p, x: p.x - b.x, y: p.y - b.y })),
    width: b.w,
    rings: protect ? entry.rings.map((r) => r.map(({ x, y }) => ({ x: x - b.x, y: y - b.y }))) : undefined,
    recipe: undefined,
    text: protect ? l.text : undefined,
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
      const rings = geometry.rings.map((r) => r.map((p) => matrixPoint(l, p, mirrored, face.x)));
      vinyl.push({ owner: l.id, color: l.color, path: path(rings), rings });
    } else
      geometry.local.forEach((p, source) =>
        dots.push({
          ...p,
          ...matrixPoint(l, p, mirrored, face.x),
          owner: l.id,
          id: l.id + '-' + dots.length,
          source,
        })
      );
  }
  return { layer: l, ...geometry, dots, vinyl };
}
export function vinylClearance(v: Foil, clearance: number) {
  const b = bounds(v.rings.flat());
  return (p: Stone) => {
    const dist = p.d / 2 + clearance;
    if (Math.abs(p.x - b.x) > b.w / 2 + dist || Math.abs(p.y - b.y) > b.h / 2 + dist) return false;
    let inside = false;
    for (const r of v.rings) {
      if (pointInPolygon(p, r)) inside = !inside;
      if (r.some((a, i) => segmentDistance(p, a, r[(i + 1) % r.length]) < dist - 1e-8)) return true;
    }
    return inside;
  };
}
function fitsVinyl(v: Foil, face: Face) {
  // Boundary sampling misses fabric holes fully enclosed by vinyl. Once all
  // edges clear the boundary, a single vertex per ring tests containment.
  const insideVinyl = vinylClearance(v, 0);
  const edgesInside = v.rings.every((r) =>
    r.every((a, i) => {
      const b = r[(i + 1) % r.length],
        steps = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y)));
      for (let j = 0; j < steps; j++)
        if (!contains(face, a.x + ((b.x - a.x) * j) / steps, a.y + ((b.y - a.y) * j) / steps, 0.51))
          return false;
      return true;
    })
  );
  return (
    edgesInside &&
    !face.rings.some((ring) => {
      const [x, y] = ring[0];
      return insideVinyl({ x, y, d: 0, ss: '', color: '' });
    })
  );
}
export function assemble(p: Project) {
  const { face } = ground(p.garment);
  const required = Math.max(gap, p.registration?.gap ?? 0);
  const entries: Entry[] = [],
    errors: string[] = [],
    issueIds = new Set<string>(),
    bad = new Set<string>();
  const visible = p.layers.filter((l) => l.side === p.garment.side && !l.hidden);
  const free=p.panels && reserveArea(p.panels,p.garment.side,face);
  const punches = visible.flatMap(l => l.punch ? [l.punch] : []);
  const guards = punches.map(mask => cutGuard(mask, 0));
  const edges = punches.reduce((sum,mask)=>sum+(mask.rings?.reduce((n,r)=>n+r.length,0)??0),0);
  let remainingChecks = 50000000;
  if(p.panels){
    const issue=needsFit(p.panels,p.garment)?'Plagget har ändrats. Kontrollera passpunkterna i Verkstad → Plaggdelar.':pointBounds(p.panels,p.garment);
    if(issue)errors.push(issue);
  }
  for(const l of visible) if(staleOutline(l,visible)){
    issueIds.add(l.id);
    errors.push('Inaktuell strasskontur · '+l.name+'. Räkna om eller frigör konturen i Passning.');
  }
  const ordered = [...visible].sort((a, b) => Number(a.kind === 'fabric') - Number(b.kind === 'fabric'));
  let dots: Placed[] = [];
  const vinyl: Foil[] = [];
  for (const l of ordered) {
    try {
      const entry = place(l, face, dots);
      // Count the actual pair after projection. Leave all dots visible so
      // the user can see the cost and correct the word without losing work.
      if (l.letterDesign?.budget && entry.dots.length > l.letterDesign.budget) {
        issueIds.add(l.id);
        errors.push(l.name + ' · ' + entry.dots.length + ' stenar överskrider stenbudgeten på ' +
          l.letterDesign.budget + '. Ändra texten eller höj budgeten i Strasstypsnitt.');
      }
      remainingChecks -= edges * entry.dots.length;
      if (remainingChecks<0) throw Error('För komplex utstansning. Dela upp skyddsytan.');
      if (l.kind === 'fabric' && (vinyl.length || l.protection || free || guards.length)) {
        const blocked = vinyl.map(v=>vinylClearance(v,required));
        blocked.push(...guards);
        if(free)blocked.push(free);
        if (l.protection) {
          const mask = protectedAreas(p.garment, l.protection);
          blocked.push((dot) => protects(mask, dot));
        }
        const skip = new Set(
          entry.dots.filter((d) => blocked.some((check) => check(d))).map((d) => d.source)
        );
        entry.local = entry.local.filter((_, i) => !skip.has(i));
        const remaining = entry.local.length;
        entry.dots = entry.dots
          .filter((d) => !skip.has(d.source))
          .map((d, i) => ({ ...d, source: i % remaining }));
      }
      if(free&&l.kind!=='fabric'&&entry.dots.some(free)){
        issueIds.add(l.id);
        errors.push(l.name+' · Stenar når en fri yta. Kontrollera Plaggdelar.');
      }
      if(l.kind!=='fabric' && guards.some(blocked => entry.dots.some(blocked))){
        issueIds.add(l.id);
        errors.push(l.name+' · Stenar går in i utstansningen. Kontrollera skyddsytan i Plaggdelar.');
      }
      if (l.kind === 'dots' && l.protection) {
        const mask = protectedAreas(p.garment, l.protection);
        if (entry.dots.some(d => protects(mask, d))) {
          issueIds.add(l.id);
          errors.push('Stenar når en skyddad söm eller ficka. Flytta motivet eller minska ytan.');
        }
      }
      if (dots.length + entry.dots.length > 80000) throw Error('Högst 80 000 stenar per sida.');
      dots = dots.concat(entry.dots);
      vinyl.push(...entry.vinyl);
      entries.push(entry);
      checkArabic(entry);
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
    const links = new Map(visible.filter(l=>l.outlineLink?.source===v.owner && l.outlineLink.gap>required)
      .map(l=>[l.id,vinylClearance(v,l.outlineLink!.gap)]));
    const standard = vinylClearance(v,required);
    const conflict = dots.filter(d=>(links.get(d.owner)??standard)(d));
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

// The generated shape is independent. Offset in local coordinates and apply the
// original transform once, including any shift of the outline's bounding box.
export function outlineVinyl(p: Project, id: string, ss = 'SS6', clearance = 1) {
  const source = p.layers.find((l) => l.id === id);
  if (!source || source.material !== 'vinyl' || source.side !== p.garment.side || source.hidden)
    throw Error('Välj ett synligt vinyllager på den här sidan.');
  if (source.locked) throw Error('Lås upp vinyllagret först.');
  if (!Object.hasOwn(outlineSizes,ss) || !holes[ss]) throw Error('Välj en kontursten med hålprofil.');
  if (p.layers.length >= 160) throw Error('Projektet har redan 160 lager.');
  // An automatic garment fill adapts to each new obstacle on the same side.
  if (p.layers.some((l) => l.kind === 'fabric' && l.side === source.side && l.locked && !l.hidden))
    throw Error('Heltäckningen är låst. Lås upp den så att den kan ge plats åt konturen.');

  const b = centered(vinylEnvelope(renderLayer(source).rings, holes[ss], clearance));
  if (b.width > 1200 || b.width < 5) throw Error('Konturen behöver vara 5–1 200 mm bred.');
  const outline = layerBase('shape', ('Strasskontur · ' + source.name).slice(0, 295), {
    ...matrixPoint(source, b),
    side: source.side,
    pair: source.pair,
    flip: source.flip,
    rotation: source.rotation,
    width: b.width,
    rings: b.rings,
    style: 'contour',
    ss,
    limit: 40000,
  });
  outline.outlineLink = { source: source.id, gap: clearance, geometry: outlineVersion(source,outline) };
  const project = add(p, [outline]);
  const added = project.layers[project.layers.length - 1];
  try {
    parseProject(JSON.stringify(project));
  } catch {
    throw Error('Konturen ryms inte i projektfilen. Förenkla motivet.');
  }
  const scene = assemble(project);
  const entry = scene.entries.find((e) => e.layer.id === added.id);
  if (!entry?.dots.length || scene.issueIds.has(added.id) || scene.issueIds.has(id))
    throw Error(scene.errors[0] || 'Prova en mindre sten eller en större form.');
  const pieces = scene.vinyl.filter((v) => v.owner === source.id);
  if (!pieces.length || pieces.some((v) => entry.dots.some(vinylClearance(v, clearance))))
    throw Error('Stenarna kommer för nära vinylen. Prova mindre stenar eller mer mellanrum.');
  return { project, id: added.id, count: entry.dots.length };
}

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
  const checks = scene.vinyl.map(v=>vinylClearance(v, Math.max(gap,project.registration?.gap??0)));
  const edits = new Map<string, Layer | null>();
  const bins = new Map<string, Stone[]>();
  const key = (p: Point, i = 0, j = 0) => Math.floor(p.x / 14) + i + ',' + (Math.floor(p.y / 14) + j);
  function conflict(p: Stone) {
    if (!contains(scene.face, p.x, p.y, p.d / 2) || checks.some((check) => check(p))) return true;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        if (
          bins.get(key(p, i, j))?.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < (p.d + q.d) / 2 + gap - 1e-8)
        )
          return true;
    return false;
  }
  // Preserve protected text before removable decoration. If a lock still
  // conflicts with a required letter dot, reject the repair atomically.
  const priority = ({ layer }: Entry) => (layer.locked ? 2 : layer.font === arabicFont ? 1 : 0);
  for (const entry of [...scene.entries].sort((a, b) => priority(b) - priority(a))) {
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
    if (remove.size) edits.set(l.id, remainingLayer(entry, remove));
  }
  return {
    ...project,
    layers: project.layers.flatMap((l) => (edits.has(l.id) ? (edits.get(l.id) ?? []) : l)),
  };
}
