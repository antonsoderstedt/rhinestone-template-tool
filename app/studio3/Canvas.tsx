'use client';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as Pointer,
  type WheelEvent,
} from 'react';
import {
  Crosshair,
  Grid3X3,
  Hand,
  Keyboard,
  Magnet,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Ruler,
  Scan,
  Shirt,
  ZoomIn,
} from 'lucide-react';
import { holdShape } from '@/src/lib/rhinestone-engine/studio3/drawing';
import { STONE_SIZE_PROFILES } from '@/src/lib/rhinestone-engine/profiles/stoneSizes';
import { dragGuide, eraseTrace, makeDrawing, storeDrawing, title, type Pen } from './drawing/model';
import { Guides } from './drawing/Guides';
import { Alignment, Shortcuts, useCanvasOptions } from './drawing/ViewAids';
import { magnet, targets } from './drawing/snap';
import aids from './drawing/ViewAids.module.css';
import {
  alter,
  clamp,
  gap,
  holes,
  matrixPoint,
  nice,
  resize,
  type Layer,
  type Point,
  type Project,
  type Stone,
} from './project';
import type { Scene, Entry } from './scene';
import { ground } from './preview/ground';
import GroundArt from './preview/GroundArt';
import { frame as garmentFrame } from './preview/framing';
import { libraryDrop } from './ideas/libraryDrop';
import c from './Studio.module.css';

export type { Pen } from './drawing/model';
type Held = ReturnType<typeof holdShape>;
type View = Point & { scale: number };
type Gesture = {
  type: 'move' | 'rotate' | 'size' | 'draw' | 'pan' | 'lasso';
  start: Point;
  layer?: Layer;
  reverse?: boolean;
  targets?: ReturnType<typeof targets>;
  position?: Point;
  view: View;
  pointer: number;
  trace: Point[];
  guide: number;
  held?: Held;
  timer?: number;
  pen?: Pen;
};
type Props = {
  companion?: React.ReactNode;
  project: Project;
  wardrobe?: boolean;
  frame?: Point & { w: number; h: number };
  scene: Scene;
  selected: string;
  select: (id: string) => void;
  change: (p: Project, id?: string) => true | undefined;
  side: (s: 'front' | 'back') => void;
  pen?: Pen;
  setPen: (pen: Pen) => void;
  zone?: string;
  notice: (s: string) => void;
  inspect: () => void;
  ask?: (id?: string) => void;
  lasso?: (points: Point[]) => void;
  region?: Point[];
  traceMode?: 'lasso' | 'sketch';
  preview?: 'original' | 'proposal';
  overview?: Project;
};
function find(entry: Entry, p: Point, z: number, axis: number) {
  for (const mirror of entry.layer.pair ? [false, true] : [false]) {
    const l = entry.layer,
      x = (mirror ? 2 * axis - p.x : p.x) - l.x,
      y = p.y - l.y,
      a = (l.rotation * Math.PI) / 180;
    const dx = x * Math.cos(a) + y * Math.sin(a),
      dy = y * Math.cos(a) - x * Math.sin(a);
    if (Math.abs(dx) < entry.width / 2 + 5 / z && Math.abs(dy) < entry.height / 2 + 5 / z)
      return { layer: l, mirror };
  }
}
function sparkle(ctx: CanvasRenderingContext2D, p: Stone, z: number, i: number) {
  const physical = STONE_SIZE_PROFILES[p.ss as keyof typeof STONE_SIZE_PROFILES]?.stoneDiameterMm;
  const r = Math.max(0.78 / z, physical ? physical/2 : p.d * 0.425);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, 2 * Math.PI);
  ctx.fillStyle = p.color;
  ctx.fill();
  if (z * r < 1.25) return;
  ctx.lineWidth = 0.65 / z;
  ctx.strokeStyle = '#15153177';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.75, 0.1 * Math.PI, 0.92 * Math.PI);
  ctx.fillStyle = '#17164342';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x - r * 0.23, p.y - r * 0.34, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffffbf';
  ctx.fill();
  if (i % 71 === 9 && r * z > 1.45) {
    ctx.strokeStyle = '#ffffffd0';
    ctx.lineWidth = 0.88 / z;
    ctx.beginPath();
    ctx.moveTo(p.x - 2.6 * r, p.y);
    ctx.lineTo(p.x + 2.6 * r, p.y);
    ctx.moveTo(p.x, p.y - 3.6 * r);
    ctx.lineTo(p.x, p.y + 3.6 * r);
    ctx.stroke();
  }
}
export default function Canvas({
  project: p,
  frame,
  wardrobe,
  scene,
  selected,
  select,
  change,
  side,
  pen,
  setPen,
  zone,
  notice,
  inspect,
  ask,
  companion,
  lasso,
  traceMode,
  region,
  preview,
  overview,
}: Props) {
  const TracePath = traceMode === 'sketch' ? 'polyline' : 'polygon';
  const area = useRef<SVGSVGElement>(null),
    material = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [size, setSize] = useState({ w: 640, h: 760 });
  // Compare a whole composition without losing the user's previous zoom.
  const [normalView, setNormalView] = useState<View | null>(null);
  const [comparison, setComparison] = useState<{ source: Project; view: View } | null>(null);
  function setCamera(view: View | null) {
    if (overview) setComparison(view ? { source: overview, view } : null);
    else setNormalView(view);
  }
  const [drag, setDrag] = useState<Layer | null>(null);
  const [trace, setTrace] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point>();
  const [held, setHeld] = useState<Held>();
  const [shift, setShift] = useState(false);
  const [guide, setGuide] = useState(-1);
  const live = useMemo(() => {
    if (!pen || pen.erase) return;
    const guiding = pen.tool === 'seam' || !!pen.draft;
    const draft = guiding && trace.length ? dragGuide(pen, guide, trace) : pen.draft;
    const brush = { ...pen, draft, ...(held ? { tool: held.tool, bend: held.bend } : {}) };
    const points =
      draft?.points ?? held?.points ?? (pen.tool === 'dot' && !trace.length && cursor ? [cursor] : trace);
    if (!points.length) return { brush };
    try {
      return { brush, result: makeDrawing(scene, brush, points, shift && !held) };
    } catch {
      // Never interrupt an edit on an out-of-range preview. Commit reports the error.
      return { brush };
    }
  }, [pen, scene, cursor, trace, guide, held, shift]);
  useEffect(() => {
    const activeGesture = gesture;
    return () => window.clearTimeout(activeGesture.current?.timer);
  }, []);
  const [move, setMove] = useState(false),
    [help, setHelp] = useState(false),
    [fabric, setFabric] = useState(true);
  const gridId = useId();
  const { grid, ruler, magnet: magnetic, toggle } = useCanvasOptions();
  const [snap, setSnap] = useState<ReturnType<typeof magnet>>();
  const { face, zones, w: gw, h: gh } = ground(p.garment);
  const zoneInfo = zone ? zones[zone] : undefined;
  const { w, h } = size;
  // The usable print area can exclude the hood, straps or tote handles.
  const box = garmentFrame(p.garment);
  const fullScale = Math.max(0.04, Math.min((w - 42) / box.w, (h - 104) / box.h));
  const full = { x: box.x, y: box.y, scale: fullScale };
  const pocket =
    p.garment.model === 'jeans' &&
    p.garment.side === 'back' &&
    p.layers.some((l) => l.pair && l.y < 240) &&
    !p.layers.some((l) => l.side === 'back' && !l.hidden && l.y > 430);
  const artwork =
    frame && frame.w > 0 && frame.h > 0
      ? {
          x: frame.x,
          y: frame.y,
          scale: Math.max(fullScale, Math.min((w - 110) / frame.w, (h - 192) / frame.h, fullScale * 12)),
        }
      : undefined;
  const v = overview
    ? comparison?.source === overview
      ? comparison.view
      : full
    : (normalView ??
      (wardrobe ? full : artwork) ??
      (pocket ? { x: 0, y: 234, scale: Math.min((w - 58) / face.w, (h - 118) / 420) } : full));
  const z = v.scale,
    dx = w / 2 - v.x * z,
    dy = h / 2 - v.y * z;
  const entry = scene.entries.find((e) => e.layer.id === selected);
  const active = drag ?? entry?.layer;
  const showBox = entry && active && !pen && !lasso && !region && !preview && active.kind !== 'fabric';
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const observer = new ResizeObserver(([r]) =>
      setSize({ w: Math.max(180, r.contentRect.width), h: Math.max(236, r.contentRect.height) })
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const canvas = material.current,
      ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.max(1, Math.min(devicePixelRatio, 3));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.translate(dx, dy);
    ctx.scale(z, z);
    // Resolve grouped moves through the exact same lock, side and visibility
    // rules used on release. Preserve the cached geometry during the drag.
    const moved = drag?.group ? new Map(alter(p, drag.id, drag).layers.map((l) => [l.id, l])) : undefined;
    for (const e of scene.entries) {
      if (live?.brush.draft?.source === e.layer && live.result?.layer) continue;
      const l = moved?.get(e.layer.id) ?? (drag?.id === e.layer.id ? drag : e.layer);
      const scale = l.width / e.layer.width;
      if (l.material === 'vinyl') {
        for (const mirror of l.pair ? [false, true] : [false]) {
          ctx.save();
          if (mirror) {
            ctx.translate(2 * face.x, 0);
            ctx.scale(-1, 1);
          }
          ctx.translate(l.x, l.y);
          ctx.rotate((l.rotation * Math.PI) / 180);
          ctx.scale(scale * (l.flip ? -1 : 1), scale);
          ctx.beginPath();
          for (const ring of e.rings) {
            ring.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
            ctx.closePath();
          }
          ctx.fillStyle = l.color;
          ctx.fill('evenodd');
          ctx.restore();
        }
        continue;
      }
      e.dots.forEach((d, i) => {
        const source = e.local[d.source];
        const s =
          l !== e.layer
            ? {
                ...d,
                ...matrixPoint(l, { x: source.x * scale, y: source.y * scale }, i >= e.local.length, face.x),
              }
            : d;
        if (s.x * z + dx < -12 || s.x * z + dx > w + 12 || s.y * z + dy < -12 || s.y * z + dy > h + 12)
          return;
        sparkle(ctx, s, z, i);
        if (!drag && scene.bad.has(d.id)) {
          ctx.strokeStyle = '#ff3059';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.d * 0.51 + 1 / z, 0, Math.PI * 2);
          ctx.lineWidth = 1.6 / z;
          ctx.stroke();
        }
      });
    }
    if (pen && trace.length) {
      if (pen.erase) {
        ctx.lineWidth = pen.radius * 2;
        ctx.strokeStyle = '#ff295873';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        trace.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.stroke();
        const hover = trace.at(-1)!;
        ctx.beginPath();
        ctx.arc(hover.x, hover.y, pen.radius, 0, 2 * Math.PI);
        ctx.lineWidth = 1 / z;
        ctx.strokeStyle = '#d72245';
        ctx.stroke();
      }
    }
    live?.result?.dots.forEach((d, i) => sparkle(ctx, d, z, i));
  }, [p, scene, z, dx, dy, w, h, drag, trace, pen, face.x, live]);

  function coords(e: { clientX: number; clientY: number }) {
    const rect = area.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left - dx) / z, y: (e.clientY - rect.top - dy) / z };
  }
  function begin(e: Pointer<SVGSVGElement>) {
    if (gesture.current || e.button > 1) return;
    const start = coords(e);
    const handle = (e.target as Element).getAttribute('data-handle');
    const found =
      handle && active
        ? { layer: active, mirror: false }
        : [...scene.entries]
            .reverse()
            .filter((e) => e.layer.kind !== 'fabric')
            .map((item) => find(item, start, z, face.x))
            .find(Boolean);
    const type =
      lasso && e.button === 0
        ? 'lasso'
        : move || e.button === 1 || preview || region
          ? 'pan'
          : pen
            ? 'draw'
            : handle === 'rotate'
              ? 'rotate'
              : handle === 'size'
                ? 'size'
                : found && !found.layer.locked
                  ? 'move'
                  : 'pan';
    if (!lasso && !region && !preview && !pen && !move && e.button !== 1) select(found?.layer.id ?? '');
    area.current!.focus({ preventScroll: true });
    area.current!.setPointerCapture(e.pointerId);
    const index = Number((e.target as Element).getAttribute('data-guide') ?? -1);
    gesture.current = {
      type,
      guide: index,
      pen,
      start,
      layer: found?.layer,
      reverse: found?.mirror,
      targets: type === 'move' && found ? targets(scene.entries, found.layer, found.mirror) : undefined,
      view: v,
      pointer: e.pointerId,
      trace: [start],
    };
    if (type === 'draw' || type === 'lasso') {
      setGuide(index);
      setShift(e.shiftKey);
      setTrace([start]);
    }
  }
  function update(e: Pointer<SVGSVGElement>) {
    if (pen && !move && (pen.erase || pen.protect || pen.tool === 'dot' || pen.tool === 'scatter'))
      setCursor(coords(e));
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const q = coords(e),
      l = g.layer,
      from = g.start;
    if (g.type === 'pan') {
      const rect = area.current!.getBoundingClientRect();
      setCamera({
        ...v,
        x: from.x - (e.clientX - rect.left - w / 2) / z,
        y: from.y - (e.clientY - rect.top - h / 2) / z,
      });
      return;
    }
    if (g.type === 'draw' || g.type === 'lasso') {
      const last = g.trace.at(-1)!,
        distance = Math.hypot(q.x - last.x, q.y - last.y);
      if (distance < 0.32 || g.trace.length >= 12000) return;
      if (g.type === 'lasso' && (distance * z < 1.4 || g.trace.length >= 512)) return;
      if (g.type === 'draw' && pen) {
        setShift(e.shiftKey);
        if (g.held && distance * z < 3) return;
        window.clearTimeout(g.timer);
        g.held = undefined;
        setHeld(undefined);
        if (!pen.erase && !pen.draft && (pen.tool ?? 'free') === 'free' && !e.shiftKey) {
          g.timer = window.setTimeout(() => {
            if (gesture.current !== g) return;
            g.held = holdShape(g.trace, holes[pen.ss] + gap + pen.extra);
            setHeld(g.held);
          }, 440);
        }
      }
      const radius = pen?.erase ? pen.radius : pen?.protect ? (pen.guardRadius ?? 5) : 0;
      const n = radius ? Math.min(12000 - g.trace.length, Math.ceil(distance / radius)) : 1;
      for (let j = 1; j <= n; j++)
        g.trace.push({ x: last.x + ((q.x - last.x) * j) / n, y: last.y + ((q.y - last.y) * j) / n });
      setTrace([...g.trace]);
      return;
    }
    if (!l) return;
    const distance = (pt: Point) => Math.hypot(pt.x - l.x, pt.y - l.y);
    if (g.type === 'size') {
      setDrag(resize(l, (l.width * distance(q)) / Math.max(1, distance(from))));
      return;
    }
    if (g.type === 'rotate') {
      const a = Math.atan2(q.y - l.y, q.x - l.x) - Math.atan2(from.y - l.y, from.x - l.x);
      const step = e.shiftKey ? 15 : 1;
      setDrag({ ...l, rotation: (Math.round((l.rotation + (a * 180) / Math.PI) / step) * step) % 360 });
      return;
    }
    g.position = { x: l.x + (q.x - from.x) * (g.reverse ? -1 : 1), y: l.y + q.y - from.y };
    moveLayer(g, e.altKey);
  }
  function moveLayer(g: Gesture, bypass: boolean) {
    if (!g.layer || !g.targets || !g.position) return;
    const result = magnet(g.position, g.targets, face, Object.values(zones), magnetic && !bypass ? 5 / z : 0);
    const x = clamp(result.x, -1500, 1500),
      y = clamp(result.y, -1500, 2000);
    setSnap(x === result.x && y === result.y ? result : undefined);
    setDrag({ ...g.layer, x, y });
  }
  function end(e: Pointer<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    window.clearTimeout(g.timer);
    setHeld(undefined);
    setShift(false);
    setGuide(-1);
    setCursor(undefined);
    setDrag(null);
    setTrace([]);
    setSnap(undefined);
    if (e.type === 'pointercancel') return;
    if (g.type === 'lasso') {
      if (g.trace.length >= (traceMode === 'sketch' ? 2 : 3)) lasso?.(g.trace);
      else
        notice(
          traceMode === 'sketch'
            ? 'Håll ned och dra en längre linje över plagget.'
            : traceMode
              ? 'Håll ned och ringa in en yta på plagget.'
              : 'Håll ned och rita runt stenarna på det valda lagret.'
        );
      return;
    }
    if (preview || lasso || region) return;
    if (drag) {
      change(alter(p, drag.id, drag));
      return;
    }
    if (g.type !== 'draw' || !pen || g.pen !== pen) return;
    if (!pen.erase && (pen.tool === 'seam' || pen.draft)) {
      if (!pen.protect && g.guide < 0 && (pen.tool !== 'seam' || pen.draft?.points.length === 3)) {
        notice('Dra i en punkt eller välj Uppdatera i ritverktygen.');
        return;
      }
      const draft = dragGuide(pen, g.guide, g.trace);
      setPen({ ...pen, draft });
      if (draft.guards.length >= 1024)
        notice('Nitskyddet är fullt. Välj en större radie eller ta bort skyddet.');
      return;
    }
    if (pen.erase) {
      let answer;
      try {
        answer = eraseTrace(scene, p, pen, g.trace, selected);
      } catch (error) {
        notice(error instanceof Error ? error.message : 'Det gick inte att sudda. Alla lager är kvar.');
        return;
      }
      if (answer.removed && !change(answer.p)) return;
      notice(
        answer.removed
          ? 'Tog bort ' + answer.removed + ' stenar. Ångra återställer originalet.'
          : 'Ingen olåst sten under suddet.'
      );
      return;
    }
    try {
      const brush = g.held ? { ...pen, tool: g.held.tool, bend: g.held.bend } : pen;
      const result = makeDrawing(
        scene,
        brush,
        g.held?.points ?? g.trace,
        e.shiftKey && !g.held,
        g.held ? g.trace : undefined
      );
      const updated = storeDrawing(p, pen, result);
      if (!change(updated.p, updated.id)) return;
      if (pen.tool === 'dot') setPen({ ...pen, batch: updated.p.layers.find((l) => l.id === updated.id) });
      if (result.skipped) notice('Hoppade över ' + result.skipped + ' upptagna platser.');
      if (result.shifted) notice('Stenen flyttades till närmaste fria plats.');
    } catch (error) {
      notice(error instanceof Error ? error.message : 'Det gick inte att rita här.');
    }
  }
  function zoom(factor: number, at: Point = v) {
    const scale = clamp(z * factor, fullScale * 0.42, fullScale * 30);
    setCamera({ scale, x: at.x - ((at.x - v.x) * z) / scale, y: at.y - ((at.y - v.y) * z) / scale });
  }
  function wheel(e: WheelEvent) {
    zoom(Math.exp(-clamp(e.deltaY, -120, 120) / 490), coords(e));
  }
  function focus() {
    if (entry && active)
      setCamera({
        scale: Math.min(
          (w - 110) / Math.max(entry.width, 20),
          (h - 192) / Math.max(entry.height, 20),
          fullScale * 24
        ),
        x: active.x,
        y: active.y,
      });
    else if (zoneInfo)
      setCamera({
        x: zoneInfo[1],
        y: zoneInfo[2],
        scale: Math.min((w - 90) / zoneInfo[3], (h - 140) / zoneInfo[4]),
      });
  }
  const tick = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((n) => z * n >= 52) ?? 500;
  function ticks(offset: number, total: number, vertical: boolean) {
    const start = Math.floor(-offset / z / tick);
    return Array.from({ length: Math.ceil(total / (tick * z)) + 2 }, (_, i) => {
      const value = (start + i) * tick,
        coord = offset + value * z;
      return (
        <g
          key={i}
          transform={vertical ? 'translate(0 ' + coord + ') rotate(-90)' : 'translate(' + coord + ' 0)'}
        >
          <path d={vertical ? 'M0 14V21' : 'M0 13V20'} stroke="#a6a5b4" />
          <text x="4" y="13" fontSize="10" fill="#68687a">
            {value}
          </text>
        </g>
      );
    });
  }
  const originX = dx + face.x * z,
    originY = dy + (face.y - face.h / 2) * z;
  const cell = (tick * z) / 5;
  const gapGuide = snap?.guides.find((g) => 'gap' in g);
  const label = snap?.name ?? (gapGuide ? nice(gapGuide.gap, 1) + ' mm mellan' : undefined);
  const boxScale = active && entry ? active.width / entry.layer.width : 1;
  const dropTools = () => libraryDrop(p, coords, change, notice, !!(pen || lasso || region || preview || overview));
  const bw = entry ? Math.max(20, entry.width * boxScale * z) : 0,
    bh = entry ? Math.max(20, entry.height * boxScale * z) : 0;
  return (
    <section
      className={c.stage + ' ' + aids.stage}
      aria-label="Arbetsyta"
      onDragOver={(event) => dropTools().onDragOver(event)}
      onDrop={(event) => dropTools().onDrop(event)}
    >
      <svg className={c.base} width="100%" height="100%" aria-hidden>
        <g transform={`translate(${dx} ${dy}) scale(${z})`}>
          {fabric ? (
            <GroundArt garment={p.garment} />
          ) : (
            <rect x={-gw / 2} y="0" width={gw} height={gh} fill="#292d41" />
          )}
          {zoneInfo && (
            <rect
              fill="#7265ff11"
              stroke="#9681f9"
              strokeDasharray={5 / z}
              strokeWidth={1.4 / z}
              x={zoneInfo[1] - zoneInfo[3] / 2}
              y={zoneInfo[2] - zoneInfo[4] / 2}
              width={zoneInfo[3]}
              height={zoneInfo[4]}
            />
          )}
        </g>
      </svg>
      {grid && (
        <svg aria-hidden className={c.base} pointerEvents="none" data-grid="mm">
          <defs>
            <pattern
              id={gridId}
              x={originX}
              y={originY}
              width={cell}
              height={cell}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={'M0 ' + cell + 'V0H' + cell}
                fill="none"
                stroke="#605899"
                strokeOpacity=".24"
                strokeWidth="1.4"
              />
              <path
                d={'M1 ' + cell + 'V1H' + cell}
                fill="none"
                stroke="#fff"
                strokeOpacity=".17"
                strokeWidth=".8"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={'url(#' + gridId + ')'} />
        </svg>
      )}
      <canvas ref={material} aria-hidden className={c.base} />
      <svg
        className={c.base}
        role="application"
        ref={area}
        tabIndex={0}
        aria-label="Designyta i millimeter"
        aria-keyshortcuts="G L M ?"
        onKeyDown={(e) => {
          if (e.key === 'Alt' && gesture.current?.type === 'move') moveLayer(gesture.current, true);
          if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || gesture.current) return;
          const key = e.key.toLowerCase();
          if (key === '?') setHelp(true);
          else if (key === 'g') toggle('grid');
          else if (key === 'l') toggle('ruler');
          else if (key === 'm') toggle('magnet');
          else return;
          e.preventDefault();
        }}
        onKeyUp={(e) => {
          if (e.key === 'Alt' && gesture.current?.type === 'move') moveLayer(gesture.current, false);
        }}
        onPointerDown={begin}
        onPointerMove={update}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={() => setCursor(undefined)}
        onWheel={wheel}
        onContextMenu={(e) => {
          if (!ask || pen || lasso || preview || region) return;
          e.preventDefault();
          const point = coords(e);
          const hit = [...scene.entries]
            .reverse()
            .find((r) => r.layer.kind !== 'fabric' && find(r, point, z, face.x));
          ask(hit?.layer.id);
        }}
        onDoubleClick={() => {
          if (active && !pen && !preview && !lasso && !region) {
            focus();
            inspect();
          }
        }}
        style={{
          touchAction: 'none',
          cursor: lasso ? 'crosshair' : move || preview || region ? 'grab' : pen ? 'crosshair' : 'default',
        }}
      >
        {pen && !lasso && !preview && !region && !move && (
          <Guides
            pen={live?.brush ?? pen}
            x={dx}
            y={dy}
            z={z}
            w={w}
            h={h}
            scene={scene}
            preview={live?.result}
            cursor={cursor}
            held={held && title[held.tool]}
          />
        )}
        {(lasso || region) && (
          <TracePath
            pointerEvents="none"
            points={(lasso ? trace : (region ?? []))
              .map((q) => dx + q.x * z + ',' + (dy + q.y * z))
              .join(' ')}
            fill={traceMode === 'sketch' ? 'none' : 'rgba(131,112,252,.18)'}
            stroke="#8564ff"
            strokeWidth="2.5"
            strokeDasharray="6 3"
          />
        )}
        {drag && snap && <Alignment guides={snap.guides} dx={dx} dy={dy} z={z} />}
        {showBox && (
          <g transform={`translate(${dx + active.x * z} ${dy + active.y * z}) rotate(${active.rotation})`}>
            <rect
              x={-bw / 2 - 5}
              y={-bh / 2 - 5}
              width={bw + 10}
              height={bh + 10}
              fill="transparent"
              stroke="#b6a9ff"
              strokeWidth={1.5}
              style={{ cursor: 'move' }}
            />
            {!active.locked && (
              <>
                <path stroke="#c1b6ff" d={`M0 ${-bh / 2 - 5}v-23`} />
                <circle
                  data-handle="rotate"
                  cx="0"
                  cy={-bh / 2 - 28}
                  r="7"
                  fill="white"
                  stroke="#6247dc"
                  strokeWidth="1.6"
                  cursor="grab"
                >
                  <title>Rotera · Skift för 15°</title>
                </circle>
                {[-1, 1].flatMap((x) =>
                  [-1, 1].map((y) => (
                    <circle
                      key={x + ',' + y}
                      data-handle="size"
                      cx={x * (bw / 2 + 5)}
                      cy={y * (bh / 2 + 5)}
                      r="5.4"
                      fill="white"
                      stroke="#6247dc"
                      strokeWidth="1.6"
                      cursor="nwse-resize"
                    >
                      <title>Ändra storlek</title>
                    </circle>
                  ))
                )}
              </>
            )}
          </g>
        )}
        {showBox && (
          <g
            pointerEvents="none"
            transform={`translate(${clamp(dx + active.x * z, 72, w - 66)} ${clamp(dy + active.y * z + bh / 2 + 24, 50, h - 56)})`}
          >
            <rect x="-61" y="-11" width="122" height="22" rx="6" fill="#28223e" />
            <text textAnchor="middle" y="4" fill="white" fontSize="11.5" fontWeight="550">
              {label || nice(entry.width * boxScale) + ' × ' + nice(entry.height * boxScale) + ' mm'}
            </text>
          </g>
        )}
        {ruler && (
          <g pointerEvents="none">
            <rect width="100%" height="20" fill="#ffffffeb" />
            <rect width="21" height="100%" fill="#ffffffeb" />
            {ticks(originX, w, false)}
            {ticks(originY, h, true)}
            <rect width="21" height="20" fill="#fff" />
            <text x="2" y="13" fontSize="10" fill="#605e71">
              mm
            </text>
          </g>
        )}
      </svg>
      <div className={c.viewTop + ' ' + aids.view}>
        <div className={c.floating}>
          {(['front', 'back'] as const).map((s) => (
            <button
              key={s}
              aria-pressed={p.garment.side === s}
              onClick={() => {
                setCamera(null);
                side(s);
              }}
            >
              {s === 'front' ? 'Fram' : 'Bak'}
            </button>
          ))}
        </div>
        {(lasso || preview) && (
          <span className={c.editBadge}>
            {lasso
              ? traceMode === 'sketch'
                ? 'Rita en linje'
                : traceMode
                  ? 'Ringa in tyget'
                  : 'Ringa in stenar'
              : preview === 'proposal'
                ? 'Förslag'
                : 'Original'}
          </span>
        )}
        <div className={c.floating}>
          <button
            title="Visa plagg"
            aria-label="Visa plagg"
            aria-pressed={fabric}
            onClick={() => setFabric(!fabric)}
          >
            <Shirt size={17} />
          </button>
          <button
            title="Visa rutnät · G"
            aria-label="Visa rutnät"
            aria-pressed={grid}
            onClick={() => toggle('grid')}
          >
            <Grid3X3 size={17} />
          </button>
          <button
            title="Visa linjaler · L"
            aria-label="Visa linjaler"
            aria-pressed={ruler}
            onClick={() => toggle('ruler')}
          >
            <Ruler size={17} />
          </button>
          <button
            title="Fäst mot stödlinjer · M · Håll Alt för att dra fritt"
            aria-label="Fäst mot stödlinjer"
            aria-pressed={magnetic}
            onClick={() => toggle('magnet')}
          >
            <Magnet size={17} />
          </button>
          <button
            title="Kortkommandon · ?"
            aria-label="Kortkommandon"
            aria-haspopup="dialog"
            onClick={() => setHelp(true)}
          >
            <Keyboard size={17} />
          </button>
        </div>
      </div>
      <div className={c.viewBottom}>
        <div className={c.floating}>
          <button
            title={move ? 'Markera' : 'Panorera'}
            aria-label={move ? 'Markera' : 'Panorera'}
            aria-pressed={move}
            onClick={() => setMove(!move)}
          >
            {move ? <MousePointer2 size={17} /> : <Hand size={17} />}
          </button>
          <button title="Zooma ut" aria-label="Zooma ut" onClick={() => zoom(0.8)}>
            <Minus size={16} />
          </button>
          <button title="Återställ vy" onClick={() => setCamera(null)}>
            {nice((z / fullScale) * 100, 0)} %
          </button>
          <button title="Zooma in" aria-label="Zooma in" onClick={() => zoom(1.25)}>
            <Plus size={16} />
          </button>
          <button title="Hela plagget" aria-label="Hela plagget" onClick={() => setCamera(full)}>
            <Maximize size={16} />
          </button>
          <button
            title="Zooma till motiv"
            aria-label="Zooma till motiv"
            disabled={!entry && !zoneInfo}
            onClick={focus}
          >
            {entry ? <ZoomIn size={17} /> : zoneInfo ? <Crosshair size={17} /> : <Scan size={17} />}
          </button>
        </div>
      </div>
      {!lasso && companion}
      {help && <Shortcuts crystal={!!ask} close={() => setHelp(false)} />}
    </section>
  );
}
