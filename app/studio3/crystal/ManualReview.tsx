'use client';
import { useEffect, useRef, useState } from 'react';
import { ScanEye } from 'lucide-react';
import { nice, type Project } from '../project';
import type { Context, Proposal } from './propose';
import { manualCard, manualChoices, reviewProject, sharedFrame, type Card } from './manual';
import c from './ManualReview.module.css';

type Props = Context & {
  apply: (q: Proposal) => boolean | void;
  locate: (side: 'front' | 'back', id?: string) => void;
  review: () => void;
};

function Sample({ card, frame }: { card: Card; frame: ReturnType<typeof sharedFrame> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !card.entry) return;
    const { width, height } = ctx.canvas;
    const ratio = 0.93 * Math.min(width / frame.w, height / frame.h);
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.translate(width / 2, height / 2);
    ctx.scale(ratio, ratio);
    ctx.translate(-frame.x, -frame.y);
    for (const v of card.entry.vinyl) {
      ctx.fillStyle = v.color;
      ctx.beginPath();
      for (const ring of v.rings) {
        ring.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
    for (const dot of [...card.entry.dots, ...(card.row ?? [])]) {
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.d / 2, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }, [card, frame]);
  return (
    <canvas ref={canvas} width={680} height={460} aria-label={card.label + ' · ' + card.note} role="img" />
  );
}

type Comparison = {
  project: Project;
  id: string;
  cards: Card[];
  selected?: string;
  total: number;
};

export default function ManualReview({ p, id, scene, apply, locate, review }: Props) {
  const ctx = { p, id, scene };
  const [report, showReport] = useState<{ project: Project; results: ReturnType<typeof reviewProject> }>();
  const [comparison, show] = useState<Comparison>();
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [p, id]
  );
  const layer = scene.entries.find((e) => e.layer.id === id)?.layer;
  const current = comparison?.project === p && comparison.id === id ? comparison : undefined;
  const frame = sharedFrame(current?.cards ?? []);
  const selected = current?.cards.find((c) => c.label === current.selected);
  const done = current?.cards.length === current?.total;
  function cancel() {
    generation.current++;
    show(undefined);
  }
  async function compare(sizes: boolean) {
    const request = ++generation.current;
    const labels = manualChoices(ctx, sizes);
    const cards: Card[] = [];
    show({ project: p, id, total: labels.length, cards: [] });
    for (const label of labels) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (request !== generation.current) return;
      cards.push(await manualCard(ctx, label));
      if (request !== generation.current) return;
      show({ project: p, id, total: labels.length, cards: [...cards] });
    }
  }
  return (
    <section className={c.panel} aria-label="Manuell granskning">
      <button
        className={c.main}
        aria-expanded={report?.project === p}
        onClick={() =>
          showReport(report?.project === p ? undefined : { project: p, results: reviewProject(ctx) })
        }
      >
        <ScanEye size={18} /> Granska designen
      </button>
      {report?.project === p && (
        <div className={c.report}>
          {report.results.map((row) => (
            <div key={row.side}>
              <strong>
                {row.side === 'back' ? 'Bak' : 'Fram'} · {nice(row.count, 0)} stenar
              </strong>
              {row.messages.length ? (
                <p>
                  {row.messages.join(' ')} {row.marked > 0 && nice(row.marked, 0) + ' markerade hål.'}
                </p>
              ) : (
                <p>Inga placeringsfel hittades.</p>
              )}
              {row.layers.map((l) => (
                <button key={l.id} onClick={() => locate(row.side, l.id)}>
                  Visa {l.name}
                  {l.locked ? ' · låst' : ''}
                </button>
              ))}
            </div>
          ))}
          <button onClick={review}>Öppna produktionskontrollen</button>
        </div>
      )}
      {layer && !layer.locked ? (
        <>
          <p>
            <strong>{layer.name}</strong> · {p.garment.side === 'back' ? 'Bak' : 'Fram'}
          </p>
          <div className={c.row}>
            <button onClick={() => void compare(false)}>Jämför fem varianter</button>
            {layer.material === 'stone' && <button onClick={() => void compare(true)}>SS6 och SS10</button>}
          </div>
        </>
      ) : (
        <p>
          {layer?.locked
            ? 'Lagret är låst. Välj ett olåst motiv för jämförelse.'
            : 'Markera ett motiv på plagget för att jämföra varianter.'}
        </p>
      )}
      {current && (
        <>
          <p role="status">
            {done
              ? 'Samma utgångsläge och skala. Välj ett förslag för att se ändringen.'
              : 'Beräknar ' + current.cards.length + ' av ' + current.total + '…'}
          </p>
          <div className={c.cards}>
            {current.cards.map((card) => (
              <button
                key={card.label}
                aria-pressed={card === selected}
                onClick={() => show({ ...current, selected: card.label })}
                disabled={!done}
              >
                {card.entry && <Sample card={card} frame={frame} />}
                <strong>{card.label}</strong>
                <small>{card.note}</small>
                {card.error && <small className={c.issue}>{card.error}</small>}
              </button>
            ))}
          </div>
          {selected?.proposal && (
            <p>
              {selected.proposal.change} · {selected.proposal.note}
            </p>
          )}
          {current.cards.some((card) => card.row?.length) && (
            <small>Turkos visar en möjlig extra rad. Den följer inte med i motivet.</small>
          )}
          <div className={c.row}>
            <button onClick={cancel}>Avbryt</button>
            <button
              className={c.main}
              disabled={!selected?.proposal}
              onClick={() => {
                if (selected?.proposal && apply(selected.proposal) !== false) cancel();
              }}
            >
              Använd på lagret
            </button>
          </div>
        </>
      )}
    </section>
  );
}
