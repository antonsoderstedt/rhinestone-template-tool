'use client';

import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { letterTargets, moveLetter, previewLetter } from './letterAdjust';
import { nice, type Layer, type Point, type Project } from './project';
import type { Entry } from './scene';
import styles from './LetterControls.module.css';

type Targets = Awaited<ReturnType<typeof letterTargets>>;
export type LetterPreview = { layer: Layer; start: number; end: number; delta: number; local?: Point[] };
type Props = {
  project: Project;
  entry: Entry;
  dx: number;
  dy: number;
  scale: number;
  axis: number;
  change: (next: Project, id?: string) => true | undefined;
  close: () => void;
  preview: (drag?: LetterPreview) => void;
  wheel: (event: WheelEvent) => void;
};

type Drag = {
  project: Project;
  pointer: number;
  index: number;
  x: number;
  clientX: number;
  clientY: number;
  delta: number;
};

export default function LetterControls({
  project,
  entry,
  dx,
  dy,
  scale,
  axis,
  change,
  close,
  preview,
  wheel,
}: Props) {
  const { layer, local } = entry;
  const [ready, setReady] = useState<{ layer: Layer; parts: Targets; error?: string }>();
  const [active, select] = useState(0);
  const [mirrored, mirror] = useState(false);
  const [drag, setDrag] = useState<Drag>();
  const [blocked, block] = useState<Drag>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const controls = useRef<HTMLDivElement>(null);
  const source = useRef<Project | null>(null);
  const parts = ready?.layer === layer ? ready.parts : undefined;
  const index = parts?.[active] ? active : 0;
  const current = parts?.[index];
  const fault = (ready?.layer === layer && ready.error) || error;

  useEffect(() => {
    source.current = project;
    return () => {
      source.current = null;
      preview();
    };
  }, [project, preview]);
  useEffect(() => {
    let cancelled = false;
    letterTargets(layer).then(
      (parts) => {
        if (!cancelled) setReady({ layer, parts });
      },
      (e) => {
        if (!cancelled)
          setReady({ layer, parts: [], error: e instanceof Error ? e.message : 'Kan inte läsa ordet.' });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [layer]);
  useEffect(() => {
    controls.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    // Reflow joins and curved text at most once per frame. Do not repeatedly
    // load external font sources while dragging. Release always verifies them.
    if (!drag?.delta || !current || drag.project !== project || layer.letterDesign?.mode !== 'own') return;
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      previewLetter(layer, drag.index, drag.delta).then(
        (local) => {
          if (!cancelled)
            preview({ layer, start: current.start, end: current.end, delta: drag.delta, local });
        },
        () => {
          if (!cancelled) block(drag);
        }
      );
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [drag, project, current, layer, preview]);

  async function apply(i: number, delta: number) {
    if (busy || !delta || !parts?.[i]) return;
    setBusy(true);
    setError('');
    try {
      const next = await moveLetter(project, layer.id, i, delta);
      if (source.current !== project) return;
      if (change(next)) setMessage(parts[i].character + ' flyttades ' + nice(Math.abs(delta), 1) + ' mm.');
    } catch (e) {
      if (source.current === project) {
        const message = e instanceof Error ? e.message : 'Prova en kortare flytt.';
        setError(
          /tätt|täta/.test(message)
            ? parts[i].character + ' hamnar för nära. Dra kortare eller åt andra hållet.'
            : message
        );
      }
    } finally {
      setBusy(false);
    }
  }
  function choose(i: number, reflected: boolean) {
    setMessage('');
    setError('');
    select(i);
    mirror(reflected);
  }
  function position(e: PointerEvent<SVGGElement>) {
    const transform = e.currentTarget.getScreenCTM()!;
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(transform.inverse());
  }
  function begin(e: PointerEvent<SVGGElement>, reflected: boolean) {
    if (busy || drag || !parts?.length || e.button !== 0) return;
    e.preventDefault();
    const point = position(e);
    // Cursive letters have overlapping rectangular bounds. Resolve the hit by
    // the nearest real stone, including descenders and accents.
    let distance = Infinity,
      picked = 0;
    parts.forEach(({ start, end, x, y, w, h }, i) => {
      if (Math.abs(point.x - x) > w / 2 + 3 / scale || Math.abs(point.y - y) > h / 2 + 3 / scale) return;
      for (let n = start; n < end; n++) {
        const d = (local[n].x - point.x) ** 2 + (local[n].y - point.y) ** 2;
        if (d < distance) {
          distance = d;
          picked = i;
        }
      }
    });
    if (!Number.isFinite(distance)) return;
    choose(picked, reflected);
    controls.current?.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      project,
      pointer: e.pointerId,
      x: point.x,
      index: picked,
      clientX: e.clientX,
      clientY: e.clientY,
      delta: 0,
    });
  }
  function movement(e: PointerEvent<SVGGElement>, start: Drag) {
    if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 3) return 0;
    return Math.round((position(e).x - start.x) * 10) / 10;
  }
  function update(e: PointerEvent<SVGGElement>) {
    if (!current || !drag || drag.project !== project || drag.pointer !== e.pointerId) return;
    const delta = movement(e, drag);
    if (delta === drag.delta) return;
    setDrag({ ...drag, delta });
    preview({ layer, start: current.start, end: current.end, delta });
  }
  function cancel() {
    preview();
    setDrag(undefined);
  }
  function end(e: PointerEvent<SVGGElement>) {
    if (!drag || drag.pointer !== e.pointerId) return;
    cancel();
    if (drag.project === project && e.type === 'pointerup') void apply(drag.index, movement(e, drag));
  }
  function nudge(amount: number) {
    if (drag) return;
    // Follow the selected copy on screen, including rotated and flipped text.
    const backwards = Math.cos((layer.rotation * Math.PI) / 180) < -1e-8;
    const sign = (layer.flip !== mirrored) !== backwards ? -1 : 1;
    void apply(index, sign * amount);
  }

  return (
    <>
      <svg aria-hidden className={styles.overlay} onWheel={wheel}>
        <g transform={'translate(' + dx + ' ' + dy + ') scale(' + scale + ')'}>
          {(layer.pair ? [false, true] : [false]).map((reflected) => (
            <g
              key={String(reflected)}
              transform={
                (reflected ? 'translate(' + 2 * axis + ' 0) scale(-1 1) ' : '') +
                'translate(' +
                layer.x +
                ' ' +
                layer.y +
                ') rotate(' +
                layer.rotation +
                ') scale(' +
                (layer.flip ? -1 : 1) +
                ' 1)'
              }
              onPointerDown={(e) => begin(e, reflected)}
              onPointerMove={update}
              onPointerUp={end}
              onPointerCancel={end}
              onLostPointerCapture={end}
            >
              {parts?.map((part, i) => {
                const selected = i === index;
                const delta = selected && drag?.project === project ? drag.delta : 0;
                const pad = 3 / scale;
                return (
                  <rect
                    key={i}
                    data-letter={i}
                    data-picked={selected}
                    data-blocked={selected && !!drag && drag === blocked}
                    className={styles.target}
                    x={part.x + delta - part.w / 2 - pad}
                    y={part.y - part.h / 2 - pad}
                    width={part.w + pad * 2}
                    height={part.h + pad * 2}
                    rx={4 / scale}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </g>
          ))}
        </g>
      </svg>
      <div
        className={styles.tools}
        ref={controls}
        role="group"
        tabIndex={-1}
        aria-label="Flytta en bokstav"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (drag) cancel();
            else close();
            return;
          }
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Backspace' || e.key === 'Delete')
            e.stopPropagation();
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.stopPropagation();
          if (e.target instanceof HTMLSelectElement) return;
          e.preventDefault();
          nudge((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.1 : 0.5));
        }}
      >
        <span className={styles.row}>
          <select
            aria-label="Välj bokstav"
            value={index}
            disabled={!current || busy || !!drag}
            onChange={(e) => choose(Number(e.target.value), false)}
          >
            {parts?.map((p, i) => (
              <option value={i} key={i}>
                {i + 1} · {p.character}
              </option>
            ))}
          </select>
          {([-1, 1] as const).map((dir) => {
            const label = 'Flytta bokstaven ' + (dir < 0 ? 'åt vänster' : 'åt höger');
            return (
              <button
                key={dir}
                aria-label={label}
                title={label + ' 0,5 mm · Skift för 0,1 mm'}
                disabled={!current || busy || !!drag}
                onClick={(e) => nudge(dir * (e.shiftKey ? 0.1 : 0.5))}
              >
                {dir < 0 ? <ArrowLeft size={17} /> : <ArrowRight size={17} />}
              </button>
            );
          })}
          <button className={styles.done} onClick={close}>
            Klar
          </button>
        </span>
        <span role="status" className={fault ? styles.error : undefined}>
          {fault ||
            (busy
              ? 'Kontrollerar avstånd…'
              : !parts
                ? 'Läser texten…'
                : drag && drag === blocked
                  ? 'För nära eller för långt. Dra tillbaka.'
                  : drag?.delta
                    ? nice(Math.abs(drag.delta), 1) + ' mm · Släpp för att flytta'
                    : message || 'Dra en bokstav eller använd pilarna.')}
        </span>
      </div>
    </>
  );
}
