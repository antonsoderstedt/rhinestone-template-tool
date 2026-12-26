import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Lasso, Minus, Plus, Trash2 } from 'lucide-react';
import { NumberBox, Options, Palette } from '../Inspector';
import { holes, nice, type Point, type Project } from '../project';
import { dotBounds, type Entry, type Scene } from '../scene';
import { needsCopy, pickedStones, stoneChange, type StoneEdit } from './stoneEdit';
import c from '../Studio.module.css';

type Props = {
  p: Project;
  scene: Scene;
  id: string;
  change: (result: Project, id: string) => boolean | void;
  region?: Point[];
  tracing: boolean;
  onTrace: () => void;
  clearTrace: () => void;
};
type Review = {
  source: Project;
  region?: Point[];
  result: ReturnType<typeof stoneChange>;
  label: string;
};
const sizes = Object.fromEntries(Object.keys(holes).map((ss) => [ss, ss]));
const width = 840,
  height = 492;

// Draw only the first copy of a pair in world orientation. Both copies share the same source index.
function StoneMap({
  entry,
  selected,
  pick,
}: {
  entry: Entry;
  selected?: Set<number>;
  pick?: (index: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1);
  const dots = useMemo(() => entry.dots.slice(0, entry.local.length), [entry]);
  const frame = useMemo(() => dotBounds(dots), [dots]);
  const center = zoom > 1 && selected?.size === 1 ? (dots[[...selected][0]] ?? frame) : frame;
  const scale = 0.9 * zoom * Math.min(width / Math.max(frame.w, 1), height / Math.max(frame.h, 1));
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    for (const dot of dots) {
      const x = width / 2 + (dot.x - center.x) * scale,
        y = height / 2 + (dot.y - center.y) * scale;
      const r = Math.max(1.4, dot.d * scale * 0.42);
      if (x + r < 0 || x - r > width || y + r < 0 || y - r > height) continue;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = dot.color;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff70';
      ctx.stroke();
      if (selected?.has(dot.source)) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(5, r + 3), 0, Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ffcc43';
        ctx.stroke();
      }
    }
  }, [dots, center, scale, selected]);
  return (
    <div className={c.stackSm}>
      <canvas
        ref={ref}
        role="img"
        aria-label={pick ? 'Stenkarta för valt lager' : 'Förhandsvisning av stenändring'}
        width={width}
        height={height}
        style={{
          width: '100%',
          height: 'auto',
          cursor: pick ? 'crosshair' : 'default',
          background: '#181e39',
          borderRadius: 10,
        }}
        onClick={(event) => {
          if (!pick) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          const x = center.x + (((event.clientX - bounds.left) / bounds.width - 0.5) * width) / scale;
          const y = center.y + (((event.clientY - bounds.top) / bounds.height - 0.5) * height) / scale;
          let best = -1,
            distance = Infinity;
          for (const dot of dots) {
            const d = Math.hypot(dot.x - x, dot.y - y);
            if (d < distance && d < Math.max(36 / scale, dot.d / 2)) {
              best = dot.source;
              distance = d;
            }
          }
          if (best >= 0) pick(best);
        }}
      />
      <div className={c.between}>
        <span>Stenkarta · {zoom}×</span>
        <div className={c.row}>
          <button
            className={c.icon}
            aria-label="Minska stenkartan"
            disabled={zoom === 1}
            onClick={() => setZoom(zoom / 2)}
          >
            <Minus size={15} />
          </button>
          <button
            className={c.icon}
            aria-label="Förstora stenkartan"
            disabled={zoom === 16}
            onClick={() => setZoom(zoom * 2)}
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function StoneTools(props: Props) {
  const entry = props.scene.entries.find((e) => e.layer.id === props.id);
  if (!entry || !entry.local.length || entry.layer.material !== 'stone' || entry.layer.locked)
    return <p>Välj ett synligt och olåst strasslager på plagget eller i Lager.</p>;
  return <EditTools {...props} entry={entry} />;
}

function EditTools({
  entry,
  p,
  scene,
  id,
  change,
  region,
  tracing,
  onTrace,
  clearTrace,
}: Props & { entry: Entry }) {
  const root = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<{ layer: Entry['layer']; index: number }>();
  const [pending, setPending] = useState<Review>();
  const [error, setError] = useState('');
  const [color, chooseColor] = useState(entry.layer.color);
  const [ss, chooseSize] = useState(entry.layer.ss);
  const [amount, setAmount] = useState(20);
  const [x, moveX] = useState(0),
    [y, moveY] = useState(0);
  const [limit, setLimit] = useState(Math.max(1, Math.round(entry.dots.length * 0.8)));
  const [original, setOriginal] = useState(false);
  const index = !region && picked?.layer === entry.layer ? picked.index : undefined;
  const selected = useMemo(() => pickedStones(entry, region, index), [entry, region, index]);
  const point = index !== undefined ? entry.dots[index] : undefined;
  const review = pending?.source === p && pending.region === region && !tracing ? pending : undefined;
  const result = review?.result;
  const count = selected ? selected.size * (entry.layer.pair ? 2 : 1) : entry.dots.length;
  function pick(next?: number) {
    setPending(undefined);
    setError('');
    clearTrace();
    setPicked(next === undefined ? undefined : { layer: entry.layer, index: next });
    if (next !== undefined) {
      chooseColor(entry.local[next].color);
      chooseSize(entry.local[next].ss);
    }
    moveX(0);
    moveY(0);
  }
  function preview(label: string, edit: StoneEdit) {
    setError('');
    setOriginal(false);
    try {
      const result = stoneChange(p, scene, id, selected, edit);
      setPending({ source: p, region, result, label });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ändringen kunde inte beräknas.');
    }
    root.current?.scrollIntoView?.({ block: 'start' });
  }
  if (tracing)
    return (
      <div className={c.stack}>
        <p>Dra runt stenarna på plagget. Endast {entry.layer.name} påverkas.</p>
        <button className={c.secondary} onClick={clearTrace}>
          Avbryt lasso
        </button>
      </div>
    );
  return (
    <div className={c.stack} ref={root} style={{ scrollMarginTop: 64 }}>
      <div className={c.between}>
        <strong>{entry.layer.name}</strong>
        <span>{nice(entry.dots.length)} st</span>
      </div>
      {error && (
        <div role="alert" className={c.warn}>
          {error}
        </div>
      )}
      {review && result ? (
        <>
          <div className={c.segments}>
            <button aria-pressed={original} onClick={() => setOriginal(true)}>
              Före
            </button>
            <button aria-pressed={!original} onClick={() => setOriginal(false)}>
              Efter
            </button>
          </div>
          <StoneMap entry={original ? entry : result.entry} />
          <strong role="status">
            {review.label} · {nice(entry.dots.length)} → {nice(result.entry.dots.length)} stenar
          </strong>
          {result.blocked ? (
            <p role="alert" className={c.warn}>
              {result.blocked}
            </p>
          ) : (
            needsCopy(entry) && (
              <p>
                Ändringen blir ett eget lager med fasta stenar. Det redigerbara originalet sparas dolt i
                Lager.
              </p>
            )
          )}
          <button
            className={c.primary}
            disabled={!!result.blocked}
            onClick={() => {
              if (change(result.p, result.id)) pick();
            }}
          >
            <Check size={16} />
            Godkänn ändring
          </button>
          <button className={c.secondary} onClick={() => setPending(undefined)}>
            Tillbaka till urvalet
          </button>
        </>
      ) : (
        <>
          <div className={c.segments}>
            <button aria-pressed={!selected} onClick={() => pick()}>
              Hela lagret
            </button>
            <button aria-pressed={!!point} onClick={() => pick(index ?? 0)}>
              En sten
            </button>
            <button
              aria-pressed={!!region}
              onClick={() => {
                pick();
                onTrace();
              }}
            >
              <Lasso size={14} />
              Lasso
            </button>
          </div>
          <StoneMap entry={entry} selected={selected} pick={pick} />
          {point && index !== undefined ? (
            <>
              <div className={c.between}>
                <button
                  className={c.icon}
                  aria-label="Föregående sten"
                  disabled={!index}
                  onClick={() => pick(index - 1)}
                >
                  <ChevronLeft size={15} />
                </button>
                <NumberBox
                  label={'Sten nr av ' + entry.local.length}
                  min={1}
                  max={entry.local.length}
                  step={1}
                  value={index + 1}
                  onChange={(n) => pick(n - 1)}
                />
                <button
                  className={c.icon}
                  aria-label="Nästa sten"
                  disabled={index === entry.local.length - 1}
                  onClick={() => pick(index + 1)}
                >
                  <ChevronRight size={15} />
                </button>
              </div>
              <p>
                {point.ss} · X {nice(point.x, 2)} mm · Y {nice(point.y, 2)} mm
              </p>
            </>
          ) : region ? (
            <p role="status">
              {nice(count)} stenar inom lassot och eventuella spegelpar. Välj Lasso för att rita om.
            </p>
          ) : (
            <p>
              Klicka i stenkartan för en enskild sten eller välj Lasso och ringa in ett område på plagget.
            </p>
          )}
          {entry.layer.pair && <p>Stenkartan visar originalet. Spegelkopian följer med automatiskt.</p>}
          {count > 0 && (
            <>
              {selected && (
                <>
                  <div className={c.cols}>
                    <NumberBox label="Flytta X (mm)" min={-1200} value={x} onChange={moveX} />
                    <NumberBox label="Flytta Y (mm)" min={-1200} value={y} onChange={moveY} />
                  </div>
                  <button
                    className={c.secondary}
                    onClick={() => preview('Flytta urval', { offset: { x, y } })}
                  >
                    Förhandsvisa flytt
                  </button>
                </>
              )}
              <Palette label="Färg för urvalet" value={color} set={chooseColor} />
              <button className={c.secondary} onClick={() => preview('Byt färg', { color })}>
                Förhandsvisa färg
              </button>
              <Options label="Storlek för urvalet" value={ss} values={sizes} onChange={chooseSize} />
              <button className={c.secondary} onClick={() => preview('Byt till ' + ss, { ss })}>
                Förhandsvisa storlek
              </button>
              {!point && (
                <>
                  <NumberBox
                    label="Glesa ut (%)"
                    min={1}
                    max={99}
                    step={1}
                    value={amount}
                    onChange={setAmount}
                  />
                  <button
                    className={c.secondary}
                    onClick={() => preview(amount + ' % färre', { keep: 1 - amount / 100 })}
                  >
                    Förhandsvisa glesare
                  </button>
                  <NumberBox
                    label="Högsta antal inkl. spegelpar"
                    min={1}
                    max={80000}
                    step={1}
                    value={limit}
                    onChange={setLimit}
                  />
                  <button className={c.secondary} onClick={() => preview('Stengräns', { budget: limit })}>
                    Anpassa till gränsen
                  </button>
                  <button
                    className={c.secondary}
                    onClick={() => preview('Rensa ströstenar', { isolated: true })}
                  >
                    Rensa ströstenar
                  </button>
                </>
              )}
              {selected && (
                <button className={c.secondary} onClick={() => preview('Ta bort urval', { remove: true })}>
                  <Trash2 size={15} />
                  Ta bort markerade stenar
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
