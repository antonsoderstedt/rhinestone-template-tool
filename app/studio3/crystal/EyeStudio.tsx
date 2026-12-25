import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Eye, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import { clamp, nice, swatches, type Point } from '../project';
import type { Entry } from '../scene';
import type { Context, Proposal } from './propose';
import {
  defaultEyes,
  eyeEntry,
  eyeFrame,
  eyeProposal,
  eyeRange,
  eyeSelection,
  eyeSpan,
  type EyeArea,
  type EyeDot,
  type EyeLocator,
} from './eyes';
import { conflictsWithEyes, suggestEyes } from './eyesDetection';
import c from './EyeStudio.module.css';

type Props = {
  ctx: Context;
  onPreview: (proposal: Proposal) => void;
  onEdit?: () => void;
  onClose: () => void;
  locate?: EyeLocator;
  color?: string;
};
const accents = ['Kristall', 'Rosa', 'Rubin', 'Violett', 'Safir', 'Mint', 'Guld', 'Svart'];
const original = new Map<number, string>();
const center = { x: 0.5, y: 0.5 };

// Display and local image analysis only. The cutter uses the original mm data.
function draw(canvas: HTMLCanvasElement, dots: EyeDot[], tone: string, colors = original, area?: EyeArea) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const { width, height } = canvas;
  const side = area ? Math.min(width / area.rx, height / area.ry) / 2.5 : width;
  const origin = area ?? center;
  g.fillStyle = tone;
  g.fillRect(0, 0, width, height);
  dots.forEach((d, i) => {
    const x = width / 2 + (d.x - origin.x) * side;
    const y = height / 2 + (d.y - origin.y) * side;
    const radius = (d.d * side) / 2;
    if (x < -radius || y < -radius || x > width + radius || y > height + radius) return;
    g.fillStyle = colors.get(i) ?? d.color;
    g.beginPath();
    g.arc(x, y, radius, 0, 2 * Math.PI);
    g.fill();
  });
}

function position(e: PointerEvent<HTMLButtonElement>) {
  const { x, y, width, height } = e.currentTarget.getBoundingClientRect();
  return { x: clamp((e.clientX - x) / width, 0, 1), y: clamp((e.clientY - y) / height, 0, 1) };
}

function Editor({ ctx, entry, onClose, onPreview, onEdit, locate, color }: Props & { entry: Entry }) {
  const [source] = useState(entry.layer);
  const frame = useMemo(() => eyeFrame(entry), [entry]);
  const local = useMemo(() => suggestEyes(frame), [frame]);
  const [areas, setAreas] = useState(local);
  const [style, setStyle] = useState({ color: color ?? defaultEyes.color, contrast: !color });
  const [active, select] = useState(0);
  const [cursor, moveCursor] = useState(center);
  const [note, say] = useState(local.length ? 'Förslag från stenmönstret. Kontrollera båda ringarna.' : '');
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [error, fail] = useState('');
  const request = useRef<AbortController | undefined>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const dragging = useRef<{ pointer: number; index: number; offset: Point } | undefined>(undefined);
  const area = areas[active];
  const diameter = (k: 'rx' | 'ry') => (area ? nice(2 * area[k] * eyeSpan(entry)) + ' mm' : '–');
  const tone = ctx.p.garment.tone;
  const { colors, warning } = useMemo(() => {
    if (areas.length < 2) return { colors: original, warning: '' };
    try {
      const colors = eyeSelection(frame, areas, style);
      return { colors, warning: colors.size ? '' : 'Välj en annan färg för att se skillnad.' };
    } catch (err) {
      return { colors: original, warning: (err as Error).message };
    }
  }, [frame, areas, style]);
  useEffect(() => {
    if (canvas.current) draw(canvas.current, frame, tone, colors);
  }, [colors, frame, tone]);
  useEffect(() => {
    if (zoom && areas.length === 2)
      detail.current?.querySelectorAll('canvas').forEach((target, i) => {
        draw(target, frame, tone, colors, areas[i]);
      });
  }, [areas, colors, frame, tone, zoom]);
  useEffect(() => () => request.current?.abort(), [entry.layer]);

  if (source !== entry.layer)
    return (
      <div className={c.editor}>
        <p role="alert">Porträttet har ändrats. Öppna ögonverktyget igen.</p>
        <button className={c.link} type="button" onClick={onClose}>
          Tillbaka till Crystal
        </button>
      </div>
    );

  function invalidate() {
    fail('');
    onEdit?.();
  }
  function reset(next: EyeArea[], message: string) {
    setAreas(next);
    setZoom(false);
    moveCursor(center);
    select(0);
    invalidate();
    say(message);
  }
  function mark(index: number, point: Point) {
    const next = areas.slice();
    const { rx, ry } = next[index] ?? next[0] ?? { rx: 0.075, ry: 0.048 };
    next[index] = { rx, ry, ...point };
    setAreas(next);
    select(next.length === 1 ? 1 : index);
    invalidate();
    say('');
  }
  function abort() {
    request.current?.abort();
    setBusy(false);
    say('');
  }
  async function find() {
    if (!locate) return;
    const run = new AbortController();
    request.current = run;
    setBusy(true);
    invalidate();
    say('Lokal AI söker efter ögonen…');
    try {
      const input = document.createElement('canvas');
      input.width = input.height = 512;
      draw(input, frame, tone);
      const pair = await locate(input.toDataURL('image/png'), run.signal);
      if (run.signal.aborted) return;
      eyeSelection(frame, pair, style);
      if (conflictsWithEyes(areas, pair)) {
        say(
          'AI hittade andra punkter. Jag behöll ringarna. Välj Markera själv och sök igen om du vill se AI-förslaget.'
        );
        return;
      }
      setAreas(pair);
      select(0);
      say('Förslag från lokal AI. Kontrollera båda ringarna.');
    } catch {
      if (!run.signal.aborted) say('Lokal AI gav inget användbart ögonpar. Dina markeringar är kvar.');
    } finally {
      if (!run.signal.aborted) setBusy(false);
    }
  }
  function preview() {
    try {
      onPreview(eyeProposal(ctx, areas, style));
    } catch (err) {
      fail((err as Error).message);
    }
  }
  const layer = entry.layer;
  return (
    <section className={c.editor} aria-label="Markera ögonen">
      <div className={c.row}>
        <h3>
          <Eye size={16} /> Bara ögonen
        </h3>
        {areas.length === 2 && (
          <button className={c.link} type="button" aria-expanded={zoom} onClick={() => setZoom(!zoom)}>
            {zoom ? <ZoomOut size={15} /> : <ZoomIn size={15} />} Närbild
          </button>
        )}
      </div>
      {(layer.pair || !!layer.rotation || layer.flip) && (
        <p>
          {layer.pair ? 'Båda i spegelparet ändras. ' : ''}
          {layer.rotation || layer.flip ? 'Visas före rotation och spegling.' : ''}
        </p>
      )}
      <button
        type="button"
        className={c.map}
        aria-label="Placera ögon i stenmotivet"
        aria-describedby="eye-instructions"
        disabled={busy}
        onPointerDown={(e) => {
          if (e.button !== 0 || dragging.current) return;
          const p = position(e);
          const hit = areas.findIndex((a) => Math.hypot((p.x - a.x) / a.rx, (p.y - a.y) / a.ry) <= 1);
          const index = hit < 0 ? active : hit;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const origin = hit < 0 ? p : areas[hit];
          dragging.current = {
            index,
            pointer: e.pointerId,
            offset: { x: origin.x - p.x, y: origin.y - p.y },
          };
          if (hit < 0) mark(index, p);
          else select(index);
        }}
        onPointerMove={(e) => {
          const drag = dragging.current;
          if (!drag || drag.pointer !== e.pointerId) return;
          const p = position(e);
          mark(drag.index, { x: clamp(p.x + drag.offset.x, 0, 1), y: clamp(p.y + drag.offset.y, 0, 1) });
        }}
        onPointerUp={() => {
          dragging.current = undefined;
        }}
        onPointerCancel={() => {
          dragging.current = undefined;
        }}
        onKeyDown={(e) => {
          const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
          const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
          if (!dx && !dy) return;
          e.preventDefault();
          const step = e.shiftKey ? 0.03 : 1 / 256;
          const from = area ?? cursor;
          const p = { x: clamp(from.x + dx * step, 0, 1), y: clamp(from.y + dy * step, 0, 1) };
          if (area) mark(active, p);
          else moveCursor(p);
        }}
        onClick={(e) => {
          if (e.detail !== 0) return;
          if (area) select(1 - active);
          else mark(active, cursor);
        }}
      >
        <canvas width={512} height={512} ref={canvas} />
        {areas.map((a, i) => (
          <span
            key={i}
            data-active={i === active}
            style={{
              left: a.x * 100 + '%',
              top: a.y * 100 + '%',
              width: a.rx * 200 + '%',
              height: a.ry * 200 + '%',
            }}
          >
            <b>{i + 1}</b>
          </span>
        ))}
        {!area && <i style={{ left: cursor.x * 100 + '%', top: cursor.y * 100 + '%' }}>+</i>}
      </button>
      {zoom && areas.length === 2 && (
        <div className={c.detail} ref={detail} role="img" aria-label="Ögonen i närbild utan markeringar">
          <canvas width={300} height={168} />
          <canvas width={300} height={168} />
        </div>
      )}
      <p role="status" id="eye-instructions">
        {note && note + ' '}
        {!busy &&
          (areas.length < 2
            ? 'Klicka på öga ' + (areas.length + 1) + ' eller använd piltangenterna och Enter.'
            : 'Dra ringarna eller flytta vald ring med piltangenterna.')}
      </p>
      <div className={c.row}>
        {locate && (
          <button className={c.link} type="button" onClick={busy ? abort : find}>
            <Sparkles size={14} />
            {busy ? 'Avbryt sökning' : 'Hitta med lokal AI'}
          </button>
        )}
        {!!(areas.length || local.length) && (
          <button
            className={c.link}
            type="button"
            disabled={busy}
            onClick={() => (areas.length ? reset([], '') : reset(local, 'Förslag från stenmönstret.'))}
          >
            {areas.length ? 'Markera själv' : 'Visa lokalt förslag'}
          </button>
        )}
      </div>
      <div className={c.tabs}>
        {[0, 1].map((i) => (
          <button
            type="button"
            key={i}
            aria-pressed={active === i}
            disabled={busy || i > areas.length}
            onClick={() => select(i)}
          >
            Öga {i + 1}
          </button>
        ))}
      </div>
      {(['rx', 'ry'] as const).map((k) => (
        <label className={c.slider} key={k}>
          {k === 'rx' ? 'Bredd' : 'Höjd'}
          <input
            type="range"
            disabled={!area || busy}
            step={0.001}
            min={eyeRange[k][0]}
            max={eyeRange[k][1]}
            value={area?.[k] ?? eyeRange[k][0]}
            aria-valuetext={diameter(k)}
            onChange={(e) => {
              setAreas(areas.map((a, i) => (i === active ? { ...a, [k]: Number(e.target.value) } : a)));
              invalidate();
            }}
          />
          <span aria-hidden="true">{diameter(k)}</span>
        </label>
      ))}
      <div className={c.palette} role="group" aria-label="Ögonfärg">
        {[...new Set([...swatches, ...(color ? [color] : [])])].map((value, i) => (
          <button
            type="button"
            key={value}
            aria-label={accents[i] ?? 'Önskad färg'}
            title={accents[i] ?? 'Önskad färg'}
            aria-pressed={style.color === value}
            onClick={() => {
              if (style.color === value) return;
              setStyle({ ...style, color: value });
              invalidate();
            }}
          >
            <span style={{ backgroundColor: value }} />
          </button>
        ))}
      </div>
      <label className={c.check}>
        <input
          type="checkbox"
          checked={style.contrast}
          onChange={(e) => {
            setStyle({ ...style, contrast: e.target.checked });
            invalidate();
          }}
        />
        Ljusreflex och mörk pupill där stenar finns
      </label>
      {(warning || error) && <p role="alert">{error || warning}</p>}
      <button type="button" className={c.primary} disabled={busy || !colors.size} onClick={preview}>
        Visa på plagget{colors.size ? ' · ' + nice(colors.size * (layer.pair ? 2 : 1), 0) + ' stenar' : ''}
      </button>
    </section>
  );
}

export default function EyeStudio(props: Props) {
  let entry: Entry;
  try {
    entry = eyeEntry(props.ctx);
  } catch (err) {
    return (
      <div className={c.editor}>
        <p role="alert">{(err as Error).message}</p>
        <button className={c.link} type="button" onClick={props.onClose}>
          Tillbaka till Crystal
        </button>
      </div>
    );
  }
  return <Editor key={entry.layer.id} entry={entry} {...props} />;
}
