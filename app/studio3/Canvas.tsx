'use client';
import { useEffect, useRef, useState, type PointerEvent as Pointer, type WheelEvent } from 'react';
import {
  Crosshair,
  Hand,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Ruler,
  Scan,
  Shirt,
  ZoomIn,
} from 'lucide-react';
import { brush } from '@/src/lib/rhinestone-engine/studio3';
import {
  add,
  alter,
  arabicFont,
  centered,
  clamp,
  gap,
  holes,
  layerBase,
  matrixPoint,
  nice,
  resize,
  type Layer,
  type Point,
  type Project,
  type Stone,
} from './project';
import { toStoneLayer, type Scene, type Entry } from './scene';
import { ground } from './preview/ground';
import GroundArt from './preview/GroundArt';
import c from './Studio.module.css';

export type Pen = {
  style: string;
  ss: string;
  color: string;
  extra: number;
  pair: boolean;
  erase: boolean;
  radius: number;
};
type View = Point & { scale: number };
type Gesture = {
  type: 'move' | 'rotate' | 'size' | 'draw' | 'pan' | 'lasso';
  start: Point;
  layer?: Layer;
  reverse?: boolean;
  view: View;
  pointer: number;
  trace: Point[];
};
type Props = {
  companion?: React.ReactNode;
  project: Project;
  frame?: Point & { w: number; h: number };
  scene: Scene;
  selected: string;
  select: (id: string) => void;
  change: (p: Project, id?: string) => void;
  side: (s: 'front' | 'back') => void;
  pen?: Pen;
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
  const r = Math.max(0.78 / z, p.d * 0.425);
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
function removeTrace(scene: Scene, p: Project, pen: Pen, trace: Point[]) {
  let removed = 0;
  const changes = new Map<string, Layer | null>();
  for (const e of scene.entries) {
    if (e.layer.locked || !e.dots.length) continue;
    const skip = new Set<number>();
    for (const d of e.dots)
      if (trace.some((pt) => Math.hypot(pt.x - d.x, pt.y - d.y) <= pen.radius + d.d / 2)) skip.add(d.source);
    if (!skip.size) continue;
    changes.set(
      e.layer.id,
      skip.size === e.local.length && e.layer.font !== arabicFont ? null : toStoneLayer(e, skip)
    );
    removed += skip.size * (e.layer.pair ? 2 : 1);
  }
  return {
    removed,
    p: { ...p, layers: p.layers.flatMap((l) => (changes.has(l.id) ? (changes.get(l.id) ?? []) : l)) },
  };
}

export default function Canvas({
  project: p,
  frame,
  scene,
  selected,
  select,
  change,
  side,
  pen,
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
  const [move, setMove] = useState(false),
    [ruler, setRuler] = useState(true),
    [fabric, setFabric] = useState(true);
  const [snap, setSnap] = useState('');
  const { face, zones, w: gw, h: gh } = ground(p.garment);
  const zoneInfo = zone ? zones[zone] : undefined;
  const { w, h } = size;
  const fullScale = Math.max(0.04, Math.min((w - 64) / face.w, (h - 140) / face.h));
  const full = { x: face.x, y: face.y, scale: fullScale };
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
      artwork ??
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
    for (const e of scene.entries) {
      const l = drag?.id === e.layer.id ? drag : e.layer;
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
          drag?.id === e.layer.id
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
      } else {
        const preview = brush(trace, {
          gap: gap + pen.extra,
          d: holes[pen.ss],
          ss: pen.ss,
          style: pen.style,
          seed: 7,
          maxCount: 5000,
        });
        preview.forEach((d, i) => {
          sparkle(ctx, { ...d, color: pen.color }, z, i);
          if (pen.pair) sparkle(ctx, { ...d, x: 2 * face.x - d.x, color: pen.color }, z, i);
        });
      }
    }
  }, [scene, z, dx, dy, w, h, drag, trace, pen, face.x]);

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
    area.current!.setPointerCapture(e.pointerId);
    gesture.current = {
      type,
      start,
      layer: found?.layer,
      reverse: found?.mirror,
      view: v,
      pointer: e.pointerId,
      trace: [start],
    };
    if (type === 'draw' || type === 'lasso') setTrace([start]);
  }
  function update(e: Pointer<SVGSVGElement>) {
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
      const n = pen?.erase ? Math.ceil(distance / pen.radius) : 1;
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
    let x = l.x + (q.x - from.x) * (g.reverse ? -1 : 1),
      y = l.y + q.y - from.y;
    const anchor = Object.values(zones).find((k) => Math.hypot(k[1] - x, k[2] - y) < 10 / z);
    if (!e.altKey && anchor) {
      x = anchor[1];
      y = anchor[2];
      setSnap(anchor[0]);
    } else if (!e.altKey && Math.abs(x - face.x) < 5 / z) {
      x = face.x;
      setSnap('Mittlinje');
    } else setSnap('');
    setDrag({ ...l, x: clamp(x, -1500, 1500), y: clamp(y, -1500, 2000) });
  }
  function end(e: Pointer<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    setDrag(null);
    setTrace([]);
    setSnap('');
    if (e.type === 'pointercancel') return;
    if (g.type === 'lasso') {
      if (g.trace.length >= (traceMode === 'sketch' ? 2 : 3)) lasso?.(g.trace);
      else notice(traceMode === 'sketch' ? 'Håll ned och dra en längre linje över plagget.' : traceMode ? 'Håll ned och ringa in en yta på plagget.' : 'Håll ned och rita runt stenarna på det valda lagret.');
      return;
    }
    if (preview || lasso || region) return;
    if (drag) {
      change(alter(p, drag.id, drag));
      return;
    }
    if (g.type !== 'draw' || !pen) return;
    if (pen.erase) {
      let answer;
      try {
        answer = removeTrace(scene, p, pen, g.trace);
      } catch (error) {
        notice(error instanceof Error ? error.message : 'Det gick inte att sudda. Alla lager är kvar.');
        return;
      }
      if (answer.removed) change(answer.p);
      notice(
        answer.removed
          ? 'Tog bort ' + answer.removed + ' stenar. Ångra återställer originalet.'
          : 'Ingen olåst sten under suddet.'
      );
      return;
    }
    const b = centered([g.trace]);
    const width = b.width || b.height || holes[pen.ss];
    const added = add(p, [
      layerBase('stroke', 'Penseldrag', {
        x: b.x,
        y: b.y,
        width,
        rings: b.rings,
        style: pen.style,
        ss: pen.ss,
        extra: pen.extra,
        pair: pen.pair,
        color: pen.color,
        side: p.garment.side,
      }),
    ]);
    change(added, added.layers.at(-1)!.id);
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
  const boxScale = active && entry ? active.width / entry.layer.width : 1;
  const bw = entry ? Math.max(20, entry.width * boxScale * z) : 0,
    bh = entry ? Math.max(20, entry.height * boxScale * z) : 0;
  return (
    <section className={c.stage} aria-label="Arbetsyta">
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
      <canvas ref={material} aria-hidden className={c.base} />
      <svg
        className={c.base}
        role="application"
        ref={area}
        tabIndex={0}
        aria-label="Designyta i millimeter"
        onPointerDown={begin}
        onPointerMove={update}
        onPointerUp={end}
        onPointerCancel={end}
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
          if (active && !preview && !lasso && !region) {
            focus();
            inspect();
          }
        }}
        style={{
          touchAction: 'none',
          cursor: lasso ? 'crosshair' : move || preview || region ? 'grab' : pen ? 'crosshair' : 'default',
        }}
      >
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
              {snap || nice(entry.width * boxScale) + ' × ' + nice(entry.height * boxScale) + ' mm'}
            </text>
          </g>
        )}
        {ruler && (
          <g pointerEvents="none">
            <rect width="100%" height="20" fill="#ffffffeb" />
            <rect width="21" height="100%" fill="#ffffffeb" />
            {ticks(dx + face.x * z, w, false)}
            {ticks(dy + (face.y - face.h / 2) * z, h, true)}
            <rect width="21" height="20" fill="#fff" />
            <text x="2" y="13" fontSize="10" fill="#605e71">
              mm
            </text>
          </g>
        )}
      </svg>
      <div className={c.viewTop}>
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
            {lasso ? (traceMode === 'sketch' ? 'Rita en linje' : traceMode ? 'Ringa in tyget' : 'Ringa in stenar') : preview === 'proposal' ? 'Förslag' : 'Original'}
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
          <button title="Linjal" aria-label="Linjal" aria-pressed={ruler} onClick={() => setRuler(!ruler)}>
            <Ruler size={17} />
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
    </section>
  );
}
