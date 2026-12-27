'use client';

import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ScanEye } from 'lucide-react';
import { onMac } from '../../ideas/ideas';
import { resultOnSide, type Result } from './compose';
import { reviewPlan } from './reviewPlan';
import c from './Review.module.css';

type Props = {
  result: Result;
  viewing?: 'front' | 'back';
  vision: boolean;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onTry: (text: string) => void;
};

type State = {
  source: Result;
  status: 'busy' | 'failed' | 'ready';
  reading?: Awaited<ReturnType<typeof reviewPlan>>;
};

function Reading({ result, disabled, onBusy, onTry }: Props) {
  const [state, set] = useState<State>();
  const active = useRef<{ controller: AbortController; release: () => void } | null>(null);
  // The same layer ID can be reused in a different candidate.
  if (state && state.source !== result) set(undefined);
  function stop() {
    const job = active.current;
    if (!job) return;
    active.current = null;
    job.controller.abort();
    job.release();
  }
  useLayoutEffect(() => stop, [result]);

  async function review() {
    if (disabled || active.current) return;
    const job = { controller: new AbortController(), release: () => onBusy(false) };
    active.current = job;
    set({ source: result, status: 'busy' });
    onBusy(true);
    try {
      const reading = await reviewPlan(result, job.controller.signal);
      if (active.current === job) set({ source: result, status: 'ready', reading });
    } catch {
      if (active.current === job) set({ source: result, status: 'failed' });
    } finally {
      if (active.current === job) {
        active.current = null;
        job.release();
      }
    }
  }

  const reading = state?.reading;
  const face = result.p.garment.side === 'front' ? 'framsidan' : 'baksidan';
  const bothSides = result.added.some((layer) => layer.side !== result.p.garment.side);
  return (
    <>
      <small>Crystal granskar en bild av {face} på din Mac. AI kan misstolka bilden.</small>
      {state?.status === 'busy' ? (
        <>
          <p role="status">Crystal granskar {face}…</p>
          <button
            type="button"
            onClick={() => {
              stop();
              set(undefined);
            }}
          >
            Avbryt granskning
          </button>
        </>
      ) : (
        <button type="button" onClick={review} disabled={disabled}>
          {reading ? 'Granska igen' : 'Granska med lokal AI'}
        </button>
      )}
      {state?.status === 'failed' && <p role="alert">Crystal kunde inte granska bilden. Försök igen.</p>}
      {reading && (
        <>
          <div className={c.reading} role="status">
            <strong>På bilden</strong>
            <p>{reading.observation}</p>
            <strong>Råd från Crystal</strong>
            <p>{reading.advice}</p>
          </div>
          {reading.options.length > 0 && (
            <small>
              {bothSides
                ? 'En ändring kan påverka båda sidor. Crystal har bara granskat ' + face + '.'
                : 'Välj en ändring för att förhandsvisa den.'}
            </small>
          )}
          {reading.options.map((option) => (
            <button
              key={option.group}
              className={c.option}
              type="button"
              disabled={disabled}
              onClick={() => onTry(option.text)}
            >
              {option.label}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ))}
        </>
      )}
    </>
  );
}

export default function Review(props: Props) {
  const [open, expand] = useState(false);
  const panel = useId();
  const { result, viewing = result.p.garment.side } = props;
  const shown = useMemo(() => {
    if (!open || !result.added.some((layer) => layer.side === viewing && !layer.hidden)) return;
    return resultOnSide(result, viewing);
  }, [open, result, viewing]);
  return (
    <section className={c.panel}>
      <button
        className={c.toggle}
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => expand(!open)}
      >
        <ScanEye size={16} aria-hidden="true" /> Visuell granskning
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div className={c.content} id={panel} hidden={!open}>
        {open &&
          (!shown ? (
            <small>Vänd på plagget för att granska sidan där motivet ligger.</small>
          ) : props.vision && onMac() ? (
            <Reading {...props} result={shown} />
          ) : (
            <small>Starta Studio 3 med den lokala bildmodellen för att granska förslaget.</small>
          ))}
      </div>
    </section>
  );
}
