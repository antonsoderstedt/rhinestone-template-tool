'use client';
import { useState, useRef, useEffect, useEffectEvent } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Shuffle,
  Undo2,
  X,
  Star,
  PenLine,
  Lasso,
  Sparkles,
  History,
} from 'lucide-react';
import { models } from '../../../../studio2/wardrobe';
import { ground } from '../../preview/ground';
import { nice, type Project } from '../../project';
import { CrystalFigure } from '../Companion';
import type { Taste } from '../styleMemory';
import { useTaste } from '../styleMemory';
import type { DraftChange } from '../Crystal';
import type { Context, Proposal } from '../propose';
import { defaults, destinations, markNames, type Plan, type Settings } from './brief';
import {
  proposeDrawing,
  record,
  lastDrawing,
  saveDrawing,
  sketch,
  type Step,
  type Preview,
  type Engine,
  type Journey,
} from './session';
import References from './References';
import Collection from './Collection';
import Review from './Review';
import Options from './Options';
import c from './Composer.module.css';
import { snapshot, type Note } from '../journal';
function Illustration({ art }: { art: NonNullable<Plan['art']> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const image = new ImageData(new Uint8ClampedArray(art.rgba), art.widthPx, art.heightPx);
    canvas.getContext('2d')?.putImageData(image, 0, 0);
  }, [art]);
  return (
    <canvas
      className={c.illustration}
      ref={ref}
      width={art.widthPx}
      height={art.heightPx}
      role="img"
      aria-label="Illustration före stensättning"
    />
  );
}
export type Start = { project: Project; prompt: string; auto: boolean; resume?: Journey };
type Props = {
  start: Start;
  onNote?: (note: Note) => void;
  storageError?: string;
  ctx: Context;
  draft?: DraftChange;
  update: (draft?: DraftChange) => void;
  apply: (proposal: Proposal) => void;
  onClose: () => void;
  onThinking: (busy: boolean) => void;
  status: { text: boolean; image: boolean; vision?: boolean } | null;
};
const examples = [
  'Låt två silverrankor slingra sig uppåt med små rosa stjärnor. Glesare mot toppen.',
  'Blommandala med 7 kronblad i rosa och guld. Högst 900 stenar.',
];
function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export default function Composer({
  start,
  ctx,
  draft,
  update,
  apply,
  onClose,
  onThinking,
  status,
  onNote,
  storageError,
}: Props) {
  const source = start.resume?.source ?? ctx;
  const seedStep = start.resume?.steps.at(-1);
  const [preview, setPreview] = useState<Preview>();
  const [steps, setSteps] = useState<Step[]>(start.resume?.steps ?? []);
  const [text, write] = useState(start.prompt);
  const [override, choose] = useState<Engine | undefined>(seedStep?.engine);
  const engine = override ?? (status?.text ? 'local' : 'manual');
  const [progress, report] = useState('');
  const [error, fail] = useState('');
  const [references, readRefs] = useState<Taste>();
  const [useMemory, remember] = useState(false);
  const memory = useTaste();
  const [translate, translation] = useState(true);
  const [custom, configure] = useState<Settings>(seedStep?.base.settings ?? defaults);
  const [refsBusy, reading] = useState(false);
  const [reviewBusy, reviewing] = useState(false);
  const task = useRef<AbortController | null>(null);
  const form = useRef<HTMLTextAreaElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const busy = !!progress || refsBusy || reviewBusy;
  const pending = draft?.traceMode && draft.region ? draft.traceMode : undefined;
  const settings: Settings = pending ? { ...custom, target: pending, hand: 'both', side: 'current' } : custom;
  const { q, plan, step } = preview ?? {};
  const showing = !!q && draft?.proposal === q;
  const dirty = !!plan && (JSON.stringify(settings) !== JSON.stringify(plan.settings) || !!pending);
  const active = { source: ctx.p, selected: ctx.id };
  const zone = source.zone ? ground(source.p.garment).zones[source.zone]?.[0] : undefined;
  useEffect(() => {
    onThinking(busy);
    return () => onThinking(false);
  }, [busy, onThinking]);
  function display(next: Step, history: Step[], save = true) {
    const proposal = proposeDrawing(source, next);
    if (save)
      onNote?.({
        turn: {
          prompt: next.label,
          answer:
            proposal.q.blocked ||
            proposal.plan.drawing.title + ' · variant ' + (next.index + 1) + ' · ' + proposal.q.note,
        },
        preview: snapshot(ctx.p, { source, steps: history }),
      });
    setPreview(proposal);
    configure(proposal.plan.settings);
    setSteps(history);
    update({ ...active, proposal: proposal.q, viewing: proposal.q.p.garment.side, whole: true });
    fail('');
    write('');
    requestAnimationFrame(() => head.current?.closest('aside')?.scrollTo({ top: 0 }));
  }
  function convert(label: string, change: Pick<Plan, 'tone' | 'process'>) {
    if (!preview || dirty || busy) return;
    const next = { ...preview.step, label, base: { ...preview.plan, ...change } };
    try {
      display(next, record(steps, next));
    } catch (err) {
      problem(err);
    }
  }
  function restore(index: number, save = true) {
    try {
      display(steps[index], steps.slice(0, index + 1), save);
      choose(steps[index].engine);
    } catch (e) {
      problem(e);
    }
  }
  function problem(e: unknown) {
    fail(e instanceof Error ? e.message : 'Försök igen med en annan beskrivning.');
  }
  function cancel() {
    task.current?.abort();
    task.current = null;
    report('');
  }
  async function submit(message: string, fresh = false, prior = preview, exactOnly = false, method = engine) {
    if (task.current || busy) return;
    const job = new AbortController();
    task.current = job;
    fail('');
    const value = message.trim();
    report(
      method === 'picture' ? 'Ritar med Draw Things på din dator…' : 'Skissar och kontrollerar placeringen…'
    );
    try {
      const next = await sketch(
        {
          prompt: value,
          ctx: source,
          engine: method,
          settings,
          previous: prior,
          exactOnly,
          trace: pending ? draft?.region : undefined,
          zone: source.zone,
          seed: randomSeed(),
          fresh,
          translate: translate && !!status?.text,
          taste: references ?? (useMemory ? memory : undefined),
        },
        job.signal
      );
      job.signal.throwIfAborted();
      display(next, record(steps, next));
      if (method !== engine) choose(method);
    } catch (e) {
      if (!job.signal.aborted) {
        problem(e);
        if (value && e instanceof Error) onNote?.({ turn: { prompt: value, answer: e.message } });
      }
    } finally {
      if (task.current === job) {
        task.current = null;
        report('');
      }
    }
  }
  const begin = useEffectEvent(() => {
    if (start.auto && start.prompt) {
      try {
        void submit(start.prompt, false, seedStep ? proposeDrawing(source, seedStep) : undefined);
      } catch (e) {
        problem(e);
      }
    } else if (seedStep) restore(steps.length - 1, false);
    if (!matchMedia('(max-width:840px)').matches) form.current?.focus({ preventScroll: true });
  });
  useEffect(() => {
    const id = requestAnimationFrame(() => begin());
    return () => {
      cancelAnimationFrame(id);
      task.current?.abort();
      task.current = null;
    };
  }, []);
  function draw(mode: 'sketch' | 'lasso') {
    fail('');
    update({ ...active, tracing: true, traceMode: mode });
  }
  function done() {
    if (!q || !showing || q.blocked || draft?.original || busy || dirty) return;
    saveDrawing(q.p, { source, steps });
    onNote?.({ applied: snapshot(q.p, lastDrawing(q.p)!) });
    apply(q);
    onClose();
  }
  const garment = ctx.p.garment;
  const isPicture = engine === 'picture';
  const tip = garment.model.startsWith('jeans')
    ? 'Ett lyxigt Y2K-mönster med slingor från anklarna, glesare uppåt. Små stjärnor och större fjärilar.'
    : examples[0];
  const title = step && plan ? plan.drawing.title : 'Skapa på plagget';
  return (
    <div className={c.box} ref={head} data-testid="crystal-composer">
      <div className={c.lead}>
        <button aria-label="Tillbaka till Crystal" onClick={onClose}>
          <ArrowLeft size={17} />
        </button>
        <CrystalFigure size={38} mood={busy ? 'thinking' : q ? 'ready' : 'listening'} />
        <div>
          <strong>{title}</strong>
          <p>
            {models[garment.model][0]} · {garment.size} ·{' '}
            {(showing ? (draft?.viewing ?? q.p.garment.side) : garment.side) === 'front' ? 'Fram' : 'Bak'}
          </p>
        </div>
      </div>
      {storageError && <small role="alert">{storageError}</small>}
      {draft?.tracing && (
        <p role="status">
          {draft.traceMode === 'lasso'
            ? 'Ringa in tyget där du vill ha mönstret.'
            : 'Rita den linje som mönstret ska följa.'}{' '}
          Släpp för att fortsätta.
        </p>
      )}
      {preview && showing && q && plan && step && (
        <div className={c.result}>
          <div className={c.summary}>
            <strong>{nice(q.count, 0)} nya stenar</strong>
            <span>{q.added.length} lager</span>
          </div>
          <p>{q.stats.zones.join(' · ')}</p>
          {plan.art && (
            <>
              <details className={c.info}>
                <summary>Visa bilden före strass</summary>
                <Illustration art={plan.art} />
              </details>
              <label>
                Gör bilden till strass
                <select
                  value={plan.process ?? 'detail'}
                  disabled={busy || dirty}
                  onChange={(e) =>
                    convert('Bildtolkning · ' + e.target.selectedOptions[0].text, {
                      process: e.target.value as Plan['process'],
                    })
                  }
                >
                  <option value="detail">Bevara detaljer</option>
                  <option value="outline">Följ konturen</option>
                  <option value="filled">Fyll silhuetten</option>
                </select>
              </label>
              <label>
                Placera stenar på
                <select
                  value={plan.tone?.invert ? 'light' : 'dark'}
                  disabled={busy || dirty}
                  onChange={(e) => {
                    const invert = e.target.value === 'light';
                    convert(e.target.selectedOptions[0].text, {
                      tone: { invert, threshold: plan.tone?.threshold ?? 128 },
                    });
                  }}
                >
                  <option value="dark">Mörka partier</option>
                  <option value="light">Ljusa partier</option>
                </select>
              </label>
            </>
          )}
          {step.engine !== 'picture' && (
            <div className={c.choices} aria-label="Varianter av skissen">
              {[0, 1, 2, 3, 4].map((index) => (
                <button
                  key={index}
                  aria-label={'Variant ' + (index + 1)}
                  aria-pressed={step.index === index}
                  disabled={busy || dirty}
                  onClick={() => {
                    const next = { ...step, index };
                    try {
                      display(next, record(steps, next, true));
                    } catch (e) {
                      problem(e);
                    }
                  }}
                >
                  {index + 1}
                </button>
              ))}
            </div>
          )}
          {status?.image && !plan.art && plan.drawing.parts.some((p) => p.points) && (
            <div>
              <p>Svårt att känna igen motivet? Rita samma idé i Draw Things och jämför på plagget.</p>
              <button
                disabled={busy || dirty}
                className={c.redraw}
                onClick={() => void submit(step.idea, true, preview, false, 'picture')}
              >
                Prova som illustration
              </button>
            </div>
          )}
          <div className={c.row}>
            <button aria-pressed={!!draft.original} onClick={() => update({ ...draft, original: true })}>
              Original
            </button>
            <button aria-pressed={!draft.original} onClick={() => update({ ...draft, original: false })}>
              Förslag
            </button>
          </div>
          <details className={c.info}>
            <summary>
              {q.blocked
                ? 'Kontrollera skissen'
                : preview.sheets + ' skärark · ' + nice(q.stats.total, 0) + ' stenar totalt'}
            </summary>
            <p>
              {step.engine === 'local' || step.engine === 'curves'
                ? 'Lokal AI'
                : step.engine === 'manual'
                  ? 'Lokal geometri'
                  : 'Draw Things'}{' '}
              · {plan.art ? 'Illustration' : plan.drawing.parts.map((p) => markNames[p.kind]).join(', ')}
            </p>
            <p>
              {q.stats.minimumGap === null ? '' : 'Minsta mellanrum ' + nice(q.stats.minimumGap, 3) + ' mm. '}
              {q.stats.adjusted} delar flyttade eller anpassade. {q.stats.skipped} positioner utanför fri yta.{' '}
              {q.stats.thinned} bortvalda för att klara antalet.
            </p>
            <p>{q.added.map((l) => l.name).join(' • ')}</p>
            <p>Kontrollera måtten på det verkliga plagget före skärning.</p>
          </details>
          {!!q.stats.missing.length && (
            <p className={c.alert}>Fick inte plats · {q.stats.missing.join(', ')}</p>
          )}
          {plan.settings.target === 'sketch' && !plan.trace && (
            <p>Det valda penseldraget döljs när du godkänner.</p>
          )}
          {q.blocked && (
            <p className={c.alert} role="alert">
              {q.blocked}
            </p>
          )}
          <button
            className={c.primary}
            onClick={done}
            disabled={busy || !!q.blocked || draft.original || dirty}
          >
            <Check size={16} />
            Använd förslag
          </button>
          {draft.original && <p>Välj Förslag för att lägga till mönstret.</p>}
          {dirty && <p>Uppdatera förslaget för att se dina nya inställningar.</p>}
        </div>
      )}
      {!preview && (
        <p>
          Beskriv ett motiv och var du vill ha det. Du får se det på plagget och kan be mig ändra det innan du
          godkänner.
        </p>
      )}
      {(pending || (preview && !showing)) && (
        <div className={c.message}>
          <p>
            {pending
              ? (pending === 'sketch' ? 'Linjen är ritad.' : 'Ytan är inringad.') +
                ' Beskriv ditt mönster eller uppdatera förslaget.'
              : 'Förslaget är pausat.'}
          </p>
          <button onClick={() => (preview ? restore(steps.length - 1) : update())}>
            {preview ? 'Tillbaka till förslaget' : 'Rensa markering'}
          </button>
        </div>
      )}
      <div className={c.form}>
        <label htmlFor="crystal-message">{preview ? 'Vad vill du ändra?' : 'Vad ska jag skapa?'}</label>
        <textarea
          ref={form}
          id="crystal-message"
          maxLength={600}
          rows={3}
          value={text}
          disabled={busy}
          placeholder={
            plan?.art
              ? 'Gör hela motivet silver…'
              : preview
                ? 'Byt fjärilarna mot små kors…'
                : isPicture
                  ? 'En svala som flyger över en halvmåne…'
                  : 'Slingor med små stjärnor längs sömmen…'
          }
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit(text);
            }
          }}
        />
        {progress ? (
          <>
            <p role="status">{progress}</p>
            <button onClick={cancel}>
              <X size={15} />
              Avbryt
            </button>
          </>
        ) : (
          <button
            className={c.primary}
            disabled={busy || (!preview && !text.trim())}
            onClick={() => void submit(text)}
          >
            {preview ? 'Uppdatera förslag' : isPicture ? 'Rita och gör till strass' : 'Skapa mönster'}
            <ArrowUp size={16} />
          </button>
        )}
      </div>
      {error && (
        <p className={c.alert} role="alert">
          {error}
          {preview ? ' Föregående förslag ligger kvar.' : ''}
        </p>
      )}
      {preview && step ? (
        <div className={c.row}>
          <button disabled={busy || steps.length < 2} onClick={() => restore(steps.length - 2)}>
            <Undo2 size={14} />
            Ångra steg
          </button>
          <button disabled={busy} onClick={() => void submit(text.trim() || step.idea, true)}>
            <Shuffle size={14} />
            Ny skiss
          </button>
        </div>
      ) : (
        <div className={c.row}>
          <button
            disabled={busy}
            onClick={() => {
              write(tip);
              form.current?.focus();
            }}
          >
            <Star size={14} />
            Prova en idé
          </button>
          <button
            disabled={busy}
            onClick={() => {
              choose('manual');
              write(examples[1]);
              form.current?.focus();
            }}
          >
            <Sparkles size={14} />
            Blommandala
          </button>
        </div>
      )}
      {preview && steps.length > 0 && (
        <details className={c.fold}>
          <summary>
            <History size={15} />
            Skisshistorik ({steps.length})
          </summary>
          <p>Gå tillbaka till ett steg för att fortsätta därifrån. Senare steg tas bort.</p>
          {steps.map((s, i) => (
            <button className={c.entry} key={i} onClick={() => restore(i)} disabled={busy}>
              {i + 1} · {s.label} {s.index ? '· ' + (s.index + 1) : ''}
            </button>
          ))}
        </details>
      )}
      {preview && (
        <p>
          Ny skiss tolkar beskrivningen på nytt. Uppdatera förslag behåller den aktuella skissen när det går.
        </p>
      )}
      <label>
        Skapa med
        <select value={engine} disabled={busy} onChange={(e) => choose(e.target.value as Engine)}>
          <option disabled={!status?.text} value="local">
            Lokal AI · fri skiss
          </option>
          <option disabled={!status?.text} value="curves">
            Lokal AI · bara frihand
          </option>
          <option value="manual">Lokal geometri</option>
          <option disabled={!status?.image} value="picture">
            Draw Things · illustration
          </option>
        </select>
      </label>
      <p>
        {engine === 'curves'
          ? 'Crystal ritar hela motivet med egna kurvor. Inga färdiga former används.'
          : engine === 'local'
            ? 'Crystal ritar egna kurvor och former. Välj illustration för ett detaljerat bildmotiv.'
            : isPicture
              ? 'Draw Things ritar en ny bild som görs till strass. Ändra färg och mått här. Välj Ny skiss för att byta motiv.'
              : (status?.text ? '' : 'Språkmodellen är inte ansluten. ') +
                'Prova en blommandala med 3–9 kronblad. Ny skiss ritar nya kurvor. Fungerar även utan AI.'}
      </p>
      {isPicture && status?.text && (
        <label className={c.check}>
          <input
            type="checkbox"
            disabled={busy}
            checked={translate}
            onChange={(e) => translation(e.target.checked)}
          />
          Översätt först med lokal AI
        </label>
      )}
      {!preview && (
        <div className={c.row}>
          <button disabled={busy} onClick={() => draw('lasso')}>
            <Lasso size={15} />
            Ringa in yta
          </button>
          <button disabled={busy} onClick={() => draw('sketch')}>
            <PenLine size={15} />
            Rita linje
          </button>
        </div>
      )}
      <p>
        {destinations[settings.target]} ·{' '}
        {settings.material === 'vinyl'
          ? 'HTV'
          : settings.sizes.join(' + ') + ' · max ' + settings.budget + (settings.total ? ' totalt' : ' nya')}
      </p>
      <Options
        picture={!!plan?.art || isPicture}
        settings={settings}
        zone={zone}
        disabled={busy}
        set={configure}
        trace={draw}
      />
      <References
        vision={!!status?.vision}
        disabled={!!progress || reviewBusy}
        onChange={readRefs}
        onBusy={reading}
      />
      {memory && !references && (
        <label className={c.check}>
          <input
            type="checkbox"
            disabled={busy}
            checked={useMemory}
            onChange={(e) => remember(e.target.checked)}
          />
          Använd mitt stilminne
        </label>
      )}
      {!!(references || (memory && useMemory)) && (
        <p>Stilord följer med nästa nya skiss. Uppdatera utan text för att byta till referensens färger.</p>
      )}
      {showing && q && plan && (
        <>
          <Review
            result={q}
            vision={!!status?.vision}
            disabled={!!progress || refsBusy}
            onBusy={reviewing}
            onTry={(message) => void submit(message, false, preview, true)}
          />
          <Collection plan={plan} side={q.p.garment.side} disabled={busy || dirty || !!q.blocked} />
        </>
      )}
      <button className={c.back} onClick={onClose}>
        {preview ? 'Avbryt förslag' : 'Tillbaka'}
      </button>
    </div>
  );
}
