import { useId, useRef, useState, type PointerEvent } from 'react';
import { ChevronDown, PenLine } from 'lucide-react';
import { bounds, matrixPoint, type Point, type Layer, type Project } from '../project';
import { renderLayer } from '../scene';
import { textGuide, type Guide } from './path';
import c from '../Studio.module.css';
import s from './Lettering.module.css';

export type { Guide } from './path';
type Props = { value?: Guide; set: (g?: Guide) => void; project: Project; editing: boolean; stale: boolean };
const templates = {
  'Mjuk våg': Array.from({ length: 49 }, (_, i) => ({ x: i * 4, y: 4 * Math.sin((i * Math.PI) / 24) })),
  'Längs benet': [
    { x: 0, y: 0 },
    { x: 0, y: 155 },
  ],
};
function display(g: Guide) {
  const angle = (g.rotation * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const world = g.points.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c }));
  const { x, y, w, h } = bounds(world);
  const scale = Math.min(195 / w, 104 / h);
  return world.map((p) => ({ x: 116 + (p.x - x) * scale, y: 64 + (p.y - y) * scale }));
}

export function GuideControl({ value, set, project, editing, stale }: Props) {
  const [error, warn] = useState('');
  const [draft, draw] = useState<Point[]>([]);
  const track = useRef<Point[]>([]);
  const origin = useRef<DOMRect | null>(null);
  const help = useId();
  const choices = editing
    ? []
    : project.layers.filter(
        (l) =>
          l.kind === 'stroke' &&
          l.rings?.length &&
          l.side === project.garment.side &&
          !l.hidden &&
          !l.locked &&
          !l.pair
      );
  const shown = draft.length ? draft : value && !stale ? display(value) : [];
  function reset() {
    track.current = [];
    origin.current = null;
    draw([]);
  }
  function choose(next?: Guide) {
    reset();
    warn('');
    set(next);
  }
  function commit(line: Point[], source?: Layer) {
    try {
      const { points, rotation, x, y, width } = textGuide(line);
      if (source && (width < 5 || width > 1200))
        throw Error('Välj ett penseldrag med 5–1 200 mm mellan ändpunkterna.');
      choose({ points, rotation, ...(source ? { anchor: { x, y, width, source } } : {}) });
    } catch (e) {
      reset();
      warn((e as Error).message);
    }
  }
  function coordinate(e: PointerEvent<SVGSVGElement>) {
    // Font loading, wrapping or scrolling can move the pad during a stroke.
    // Keep the pointer-down frame until this gesture ends.
    const b = origin.current ?? e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(232, (232 * (e.clientX - b.left)) / b.width)),
      y: Math.max(0, Math.min(128, (128 * (e.clientY - b.top)) / b.height)),
    };
  }
  function append(p: Point) {
    const last = track.current.at(-1);
    if (last && Math.hypot(last.x - p.x, last.y - p.y) < 1) return;
    track.current.push(p);
    if (track.current.length > 500) track.current = track.current.filter((_, i) => !(i % 2));
    draw([...track.current]);
  }
  return (
    <details className={s.details}>
      <summary>
        <PenLine size={15} />
        {value ? 'Ändra textbana' : 'Rita en textbana'}
        <ChevronDown size={15} />
      </summary>
      <div className={s.body}>
        <small id={help}>
          Rita i läsriktningen. Ringen visar startpunkten. Du kan även rita med piltangenterna och bekräfta med
          Retur.
        </small>
        <svg
          className={s.pad}
          viewBox="0 0 232 128"
          preserveAspectRatio="none"
          tabIndex={0}
          aria-label="Rita textbana"
          aria-describedby={help}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            reset();
            origin.current = e.currentTarget.getBoundingClientRect();
            append(coordinate(e));
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) append(coordinate(e));
          }}
          onPointerUp={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            append(coordinate(e));
            commit(track.current);
          }}
          onPointerCancel={reset}
          onKeyDown={(e) => {
            const keys: Record<string, [number, number]> = {
              ArrowUp: [0, -8],
              ArrowDown: [0, 8],
              ArrowLeft: [-8, 0],
              ArrowRight: [8, 0],
            };
            if (!Object.hasOwn(keys, e.key) && e.key !== 'Enter' && e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Enter') {
              if (track.current.length) commit(track.current);
              return;
            }
            if (e.key === 'Escape') {
              reset();
              return;
            }
            const [dx, dy] = keys[e.key];
            const a = track.current.at(-1) ?? { x: 112, y: 64 };
            if (!track.current.length) append(a);
            append({ x: Math.max(0, Math.min(232, a.x + dx)), y: Math.max(0, Math.min(128, a.y + dy)) });
          }}
        >
          {shown.length > 0 ? (
            <>
              <polyline
                points={shown.map((a) => a.x + ',' + a.y).join(' ')}
                stroke="currentColor"
                fill="none"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={shown[0].x} cy={shown[0].y} r={4} fill="white" stroke="currentColor" strokeWidth={2} />
            </>
          ) : (
            <text x="116" y="68" fill="currentColor" textAnchor="middle">
              Rita här
            </text>
          )}
        </svg>
        <div className={c.cols}>
          {Object.entries(templates).map(([name, line]) => (
            <button key={name} type="button" className={s.choice} onClick={() => commit(line)}>
              {name}
            </button>
          ))}
        </div>
        {!!choices.length && (
          <label className={c.input}>
            Följ penseldrag
            <select
              value={stale ? '' : (value?.anchor?.source.id ?? '')}
              onChange={(e) => {
                const l = choices.find((layer) => layer.id === e.target.value);
                if (!l) {
                  choose();
                  return;
                }
                const path = renderLayer(l).rings[0];
                if (path)
                  commit(
                    path.map((p) => matrixPoint(l, p)),
                    l
                  );
              }}
            >
              <option value="">Välj linje på plagget</option>
              {choices.map((l, i) => (
                <option key={l.id} value={l.id}>
                  {i + 1} · {l.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {value?.anchor && !stale && (
          <small>Penseldraget döljs när du lägger till texten. Det finns kvar i Lager.</small>
        )}
        {value && (
          <div className={c.cols}>
            <button
              type="button"
              className={s.choice}
              disabled={stale}
              onClick={() =>
                choose({
                  ...value,
                  rotation: value.rotation > 0 ? value.rotation - 180 : value.rotation + 180,
                  points: value.points
                    .slice()
                    .reverse()
                    .map((p) => ({ x: 100 - p.x, y: -p.y })),
                })
              }
            >
              Byt riktning
            </button>
            <button type="button" className={s.choice} onClick={() => choose()}>
              Ta bort textbanan
            </button>
          </div>
        )}
        {error && (
          <small role="alert" className={c.warn}>
            {error} {value ? 'Den förra banan är kvar.' : ''}
          </small>
        )}
      </div>
    </details>
  );
}
