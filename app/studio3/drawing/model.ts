import { geometry, snapTrace, type Guard, type Tool } from '@/src/lib/rhinestone-engine/studio3/drawing';
import { placements, reserve } from '@/src/lib/rhinestone-engine/studio3/spacing';
import {
  add,
  alter,
  arabicFont,
  centered,
  gap,
  holes,
  layerBase,
  matrixPoint,
  type Layer,
  type Point,
  type Project,
  type Stone,
} from '../project';
import { dotBounds, toStoneLayer, vinylClearance, type Scene } from '../scene';
import { validDrawing, type Drawing } from './recipe';

export type Draft = { points: Point[]; original?: Point[]; guards: Guard[]; source?: Layer };
export type Pen = {
  style: string;
  ss: string;
  color: string;
  extra: number;
  pair: boolean;
  erase: boolean;
  radius: number;
  tool?: Tool;
  smoothing?: number;
  bend?: number;
  rows?: number;
  flank?: 1 | -1;
  edge?: number;
  heart?: boolean;
  axis?: number;
  protect?: boolean;
  guardRadius?: number;
  selectedOnly?: boolean;
  avoid?: boolean;
  loupe?: boolean;
  batch?: Layer;
  draft?: Draft;
};
export type Result = { layer?: Layer; dots: Stone[]; path: Point[]; skipped: number; shifted: boolean };
export const title: Record<Tool, string> = {
  free: 'Frihand',
  line: 'Rak linje',
  arc: 'Båge',
  oval: 'Ellips',
  scatter: 'Strössel',
  seam: 'Följ söm',
  dot: 'En sten',
};

export function editDrawing(pen: Pen, layer: Layer): Pen {
  const d = layer.drawing;
  if (!d || layer.hidden || layer.locked) throw Error('Välj en synlig, olåst ritning.');
  // Match renderLayer's scaling in mm. Resizing a dots layer changes its centres
  // without stretching the physical holes.
  let scale = 1;
  if (layer.dots) {
    const w = dotBounds(layer.dots).w,
      max = layer.dots.reduce((n, q) => Math.max(n, q.d), 0);
    if (w > max) scale = Math.max(0.001, (layer.width - max) / (w - max));
  } else if (layer.rings) {
    const b = centered(layer.rings);
    scale = layer.width / (b.width || b.height || layer.width);
  }
  const scaled = (q: Point) => ({ x: q.x * scale, y: q.y * scale });
  return {
    ...pen,
    erase: false,
    protect: false,
    batch: undefined,
    tool: d.tool,
    ss: layer.ss,
    color: layer.color,
    style: layer.style,
    extra: layer.extra,
    pair: layer.pair || d.axis !== undefined,
    axis: (d.axis ?? 0) * scale,
    smoothing: d.smoothing,
    bend: d.bend,
    rows: d.rows,
    flank: d.flank,
    edge: d.edge,
    heart: d.heart,
    radius: d.radius,
    draft: {
      points: d.points.map(scaled),
      original: d.original?.map(scaled),
      guards: d.guards.map((g) => ({ ...scaled(g), r: g.r })),
      source: layer,
    },
  };
}
export function toWorld(source: Layer | undefined, p: Point): Point {
  return source ? matrixPoint(source, p) : { x: p.x, y: p.y };
}
export function toLocal(source: Layer | undefined, p: Point): Point {
  if (!source) return p;
  const dx = p.x - source.x,
    dy = p.y - source.y,
    a = (source.rotation * Math.PI) / 180;
  return {
    x: (dx * Math.cos(a) + dy * Math.sin(a)) * (source.flip ? -1 : 1),
    y: dy * Math.cos(a) - dx * Math.sin(a),
  };
}

export function makeDrawing(
  scene: Scene,
  pen: Pen,
  trace: Point[],
  shift = false,
  original?: Point[]
): Result {
  const source = pen.draft?.source;
  const tool: Tool =
    shift && !pen.draft && (!pen.tool || pen.tool === 'free') ? 'line' : (pen.tool ?? 'free');
  const points = snapTrace(tool, trace, shift);
  const settings = {
    smoothing: pen.smoothing ?? 65,
    bend: pen.bend ?? (tool === 'seam' ? 0 : 25),
    rows: pen.rows ?? 2,
    flank: pen.flank ?? 1,
    edge: pen.edge ?? 6,
    heart: !!pen.heart,
    radius: pen.radius,
    guards: pen.draft?.guards ?? [],
  };
  const style =
    tool === 'free' ? (settings.smoothing === 0 && pen.style === 'smooth' ? 'raw' : pen.style) : 'raw';
  const conf = {
    ss: pen.ss,
    d: holes[pen.ss],
    gap: gap + pen.extra,
    style,
    seed: source?.seed ?? 7,
    maxCount: source && (!source.dots || source.limit < source.dots.length) ? source.limit : 5000,
  };
  const { path, dots } = geometry(tool, points, { ...conf, ...settings });
  // Dynamic all-over fills reflow around the new source. Locked fills still
  // participate as obstacles and Studio's lockedFillError remains authoritative.
  const obstacles = scene.entries.flatMap((e) =>
    e.layer === source || (e.layer.kind === 'fabric' && !e.layer.locked) ? [] : e.dots
  );
  const checks = scene.vinyl.map((v) => vinylClearance(v, conf.gap));
  const room = placements({ ...conf, obstacles, maxCount: 40000 });
  const baseAxis = scene.face.x;
  const displaced = pen.pair && (Math.abs(pen.axis ?? 0) > 0.0001 || source?.drawing?.axis !== undefined);
  const localAxis = (source ? 0 : baseAxis) + (pen.axis ?? 0);
  const pair = pen.pair && !displaced;
  const accepted: Stone[] = [],
    preview: Stone[] = [];
  const masked = (q: Stone) => settings.guards.some((g) => Math.hypot(g.x - q.x, g.y - q.y) < g.r + q.d / 2);
  const valid = (s: Stone) => room.available(s) && !checks.some((check) => check(s));
  function place(pt: Stone) {
    const first = { ...pt, ...toWorld(source, pt) };
    const opposite = { ...pt, x: 2 * localAxis - pt.x };
    const second = displaced
      ? { ...opposite, ...toWorld(source, opposite) }
      : { ...first, x: 2 * baseAxis - first.x };
    if (
      !valid(first) ||
      (pen.pair &&
        (!valid(second) ||
          Math.hypot(first.x - second.x, first.y - second.y) < first.d + conf.gap + reserve - 1e-9))
    )
      return false;
    if (room.dots.length + (pen.pair ? 2 : 1) > room.maxCount)
      throw Error('För många stenar i samma ritning. Dela upp draget eller välj större mellanrum.');
    room.place(first, first);
    accepted.push(pt);
    preview.push(first);
    if (pen.pair) {
      room.place(second, second);
      preview.push(second);
      if (displaced) accepted.push(opposite);
    }
    return true;
  }
  let skipped = 0,
    shifted = false;
  for (const q of dots) {
    const pt = { ...q, color: q.ss === pen.ss ? pen.color : (source?.accent ?? '#ff9ed4') };
    if (masked(pt) || (displaced && masked({ ...pt, x: 2 * localAxis - pt.x }))) continue;
    if (place(pt)) continue;
    // A single click can move by up to two pitches. Search outward, and show
    // the exact result under the pointer before committing the stone.
    if (tool === 'dot' && pen.avoid !== false) {
      const pitch = conf.d + conf.gap + reserve;
      for (let r = 1; r <= 32 && !shifted; r++) {
        const distance = (r * pitch) / 16;
        for (let i = 0; i < 32; i++) {
          const a = (i * Math.PI) / 16;
          if (place({ ...pt, x: pt.x + distance * Math.cos(a), y: pt.y + distance * Math.sin(a) })) {
            shifted = true;
            break;
          }
        }
      }
      if (shifted) continue;
    }
    skipped++;
  }
  const worldPath = path.map((q) => toWorld(source, q));
  if (!accepted.length || (skipped && pen.avoid === false))
    return { path: worldPath, dots: [], skipped, shifted };
  // Keep open strokes as true paths so they are still available for text.
  const asLine =
    !skipped &&
    !settings.guards.length &&
    !displaced &&
    ['free', 'line', 'arc'].includes(tool) &&
    !(
      tool === 'free' &&
      trace.length > 8 &&
      Math.hypot(trace[0].x - trace.at(-1)!.x, trace[0].y - trace.at(-1)!.y) <
        1.4 * (conf.d + conf.gap + reserve)
    );
  const line = centered([path]);
  const origin = asLine ? line : dotBounds(accepted);
  const local = (q: Point) => ({ x: q.x - origin.x, y: q.y - origin.y });
  const drawing: Drawing | undefined =
    tool === 'dot'
      ? undefined
      : {
          ...settings,
          tool,
          points: points.map(local),
          original: (original ?? pen.draft?.original)?.map(local),
          guards: settings.guards.map((q) => ({ ...local(q), r: q.r })),
          axis: displaced ? localAxis - origin.x : undefined,
        };
  const layer = layerBase(
    asLine ? 'stroke' : 'dots',
    source?.name ?? (tool === 'dot' ? 'Enskilda stenar' : title[tool]),
    {
      ...toWorld(source, origin),
      rotation: source?.rotation ?? 0,
      flip: source?.flip ?? false,
      drawing,
      pair,
      color: pen.color,
      ss: pen.ss,
      extra: pen.extra,
      seed: conf.seed,
      limit: conf.maxCount,
      style,
      accent: source?.accent ?? '#ff9ed4',
      ...(asLine
        ? { rings: line.rings, width: line.width || line.height || conf.d }
        : { dots: accepted.map((q) => ({ ...q, ...local(q) })), width: origin.w, limit: accepted.length }),
    }
  );
  return { layer, dots: preview, path: worldPath, skipped, shifted };
}

export function storeDrawing(p: Project, pen: Pen, result: Result) {
  if (!result.layer)
    throw Error(
      result.skipped
        ? 'Det är för trångt. Flytta linjen eller välj mindre stenar.'
        : 'En längre linje behövs.'
    );
  const layer = { ...result.layer, side: p.garment.side };
  const source = pen.draft?.source;
  if (source) {
    if (!p.layers.includes(source) || source.side !== layer.side || source.hidden || source.locked)
      throw Error('Lagret ändrades under ritningen. Avbryt och välj det på nytt.');
    return { p: alter(p, source.id, { ...layer, rings: layer.rings, dots: layer.dots }), id: source.id };
  }
  const batch = pen.batch;
  if (
    pen.tool === 'dot' &&
    batch?.dots &&
    p.layers.includes(batch) &&
    !batch.locked &&
    !batch.hidden &&
    batch.side === layer.side &&
    layer.pair === batch.pair
  ) {
    const dots = [
      ...batch.dots.map((d) => ({ ...d, x: d.x + batch.x, y: d.y + batch.y })),
      ...layer.dots!.map((d) => ({ ...d, x: d.x + layer.x, y: d.y + layer.y })),
    ];
    const b = dotBounds(dots);
    return {
      p: alter(p, batch.id, {
        x: b.x,
        y: b.y,
        width: b.w,
        limit: dots.length,
        dots: dots.map((d) => ({ ...d, x: d.x - b.x, y: d.y - b.y })),
      }),
      id: batch.id,
    };
  }
  const updated = add(p, [layer]);
  return { p: updated, id: updated.layers.at(-1)!.id };
}

export function eraseTrace(scene: Scene, p: Project, pen: Pen, trace: Point[], selected: string) {
  let removed = 0;
  const changes = new Map<string, Layer | null>();
  for (const e of scene.entries) {
    if (e.layer.locked || !e.dots.length || (pen.selectedOnly && e.layer.id !== selected)) continue;
    const skip = new Set<number>();
    for (const d of e.dots)
      if (trace.some((pt) => Math.hypot(pt.x - d.x, pt.y - d.y) <= pen.radius + d.d / 2)) skip.add(d.source);
    if (!skip.size) continue;
    const kept = skip.size === e.local.length && e.layer.font !== arabicFont ? null : toStoneLayer(e, skip);
    if (kept && e.layer.drawing) {
      // Keep erased positions local to the new centre, so they remain empty
      // when editing the same curve again after a move, rotation or file save.
      const edit = editDrawing(pen, e.layer);
      const draft = edit.draft!;
      const offset = toLocal(e.layer, kept);
      const local = (q: Point) => ({ x: q.x - offset.x, y: q.y - offset.y });
      const drawing: Drawing = {
        ...e.layer.drawing,
        points: draft.points.map(local),
        original: draft.original?.map(local),
        guards: [
          ...draft.guards.map((g) => ({ ...local(g), r: g.r })),
          ...[...skip].map((i) => ({ ...local(e.local[i]), r: e.local[i].d / 2 })),
        ],
        axis: e.layer.drawing.axis !== undefined ? edit.axis! - offset.x : undefined,
      };
      if (!validDrawing(drawing))
        throw Error('För många skyddade områden. Minska suddytan eller ta bort befintliga skydd.');
      kept.drawing = drawing;
      kept.extra = e.layer.extra;
    }
    changes.set(e.layer.id, kept);
    removed += skip.size * (e.layer.pair ? 2 : 1);
  }
  return {
    removed,
    p: { ...p, layers: p.layers.flatMap((l) => (changes.has(l.id) ? (changes.get(l.id) ?? []) : l)) },
  };
}

// Separate tentative pointer gestures from the accepted guide until pointerup.
// This lets a system pointercancel revert a moved handle or a painted guard.
export function dragGuide(pen: Pen, target: number, trace: Point[]): Draft {
  const draft = pen.draft ?? { points: [], guards: [] };
  const p = toLocal(draft.source, trace.at(-1)!);
  if (pen.protect) {
    const r = pen.guardRadius ?? 5;
    const guards = [...draft.guards];
    for (const q of trace) {
      if (guards.length >= 1024) break;
      const next = toLocal(draft.source, q);
      const prev = guards.at(-1);
      if (!prev || Math.hypot(next.x - prev.x, next.y - prev.y) > r * 0.32) guards.push({ ...next, r });
    }
    return { ...draft, guards };
  }
  const points = [...draft.points];
  if (target >= 0 && target < points.length) points[target] = p;
  else if (pen.tool === 'seam' && points.length < 3) points.push(p);
  return { ...draft, points };
}
