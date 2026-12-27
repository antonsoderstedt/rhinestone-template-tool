'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Bookmark, Eye, ImagePlus, ScanEye, Shirt, Sparkles } from 'lucide-react';
import { upload, type Picture } from '../ideas/pictures';
import { learnStyle } from '../ideas/styleProfile';
import type { IdeaRequest } from '../ideas/Preview';
import { parseCommand, type Destination } from './commands';
import { canvasOptions, composeSteps, describeCanvas, selectedSteps, stepAdvice, type Task } from './design';
import { composeLook, lookLabels, lookSupports, type LookKind } from './looks';
import type { Context, Proposal } from './propose';
import { garmentView, locateEyes, reviewImage, type Analysis } from './visionClient';
import { useTaste, type Taste } from './styleMemory';
import StyleMemoryPanel from './StyleMemoryPanel';
import EyeStudio from './EyeStudio';
import c from './DesignLab.module.css';

type Brief = { task: Task; prompt: string };
type Props = {
  ctx: Context;
  brief: Brief;
  vision: boolean;
  pending?: Proposal;
  onEdit: () => void;
  onPreview: (q: Proposal, label: string) => void;
  onClose: () => void;
  onThinking: (v: boolean) => void;
  navigate: (dest: Destination, prompt?: string, file?: File, style?: IdeaRequest['style']) => void;
};
const labels: Record<Task, string> = {
  canvas: 'Granska designen',
  style: 'Stil från bild',
  eyes: 'Framhäv ögon',
  memory: 'Mitt stilminne',
  legs: 'Båda byxbenen',
  hoodie: 'Hela hoodien',
};

export function DesignTools({
  ctx,
  open,
  vision,
}: {
  ctx: Context;
  open: (b: Brief) => void;
  vision: boolean;
}) {
  const memory = useTaste();
  const clothing = lookSupports(ctx.p, 'hoodie') ? 'hoodie' : 'legs';
  return (
    <section className={c.tools} aria-label="Kreativa verktyg">
      <div className={c.row}>
        <strong>Skapa med Crystal</strong>
        <small className={c.status} data-ready={vision}>
          {vision ? 'Lokal bildanalys' : 'Lokala verktyg'}
        </small>
      </div>
      <button
        className={c.main}
        onClick={() =>
          open({ task: 'canvas', prompt: 'Granska min design. Hur kan jag förbättra helheten?' })
        }
      >
        <ScanEye size={20} />
        <span>
          Granska min design<small>Se vad du kan förbättra på plagget</small>
        </span>
        <ArrowRight size={16} />
      </button>
      <div className={c.grid}>
        <button onClick={() => open({ task: 'style', prompt: '' })}>
          <ImagePlus size={16} />
          Stil från bild
        </button>
        <button onClick={() => open({ task: 'eyes', prompt: '' })}>
          <Eye size={16} />
          Framhäv ögon
        </button>
        <button onClick={() => open({ task: clothing, prompt: '' })}>
          <Shirt size={16} />
          {lookSupports(ctx.p, clothing) ? labels[clothing] : 'Plaggidéer'}
        </button>
        <button onClick={() => open({ task: 'memory', prompt: '' })}>
          <Bookmark size={16} fill={memory ? 'currentColor' : 'none'} />
          Min stil{memory ? ' · på' : ''}
        </button>
      </div>
    </section>
  );
}

function Swatches({ colors }: { colors: string[] }) {
  return (
    <span className={c.swatches}>
      {colors.map((color, i) => (
        <i key={i} style={{ backgroundColor: color }} title={color} />
      ))}
    </span>
  );
}
function Reading({ result }: { result: Analysis }) {
  return (
    <div className={c.reading}>
      <strong>Crystals bildanalys</strong>
      <p>{result.observation}</p>
      <p>{result.advice}</p>
    </div>
  );
}

// The changing project/side/layer key in the editor unmounts a stale request.
// Every pending generation also owns an abort signal, including on file change.
function useRun(onThinking: Props['onThinking']) {
  const running = useRef<AbortController | null>(null);
  const [error, fail] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(
    () => () => {
      running.current?.abort();
      onThinking(false);
    },
    [onThinking]
  );
  function stop() {
    running.current?.abort();
    running.current = null;
    setBusy('');
    onThinking(false);
  }
  async function run(label: string, job: (signal: AbortSignal) => Promise<void>) {
    running.current?.abort();
    const ctrl = new AbortController();
    running.current = ctrl;
    setBusy(label);
    onThinking(true);
    fail('');
    try {
      await job(ctrl.signal);
    } catch (e) {
      if (!ctrl.signal.aborted) fail(e instanceof Error ? e.message : 'Kunde inte läsa förslaget.');
    } finally {
      if (running.current === ctrl) stop();
    }
  }
  const message = (
    <>
      {busy && (
        <div className={c.row} role="status">
          <span>{busy}…</span>
          <button onClick={stop}>Avbryt</button>
        </div>
      )}
      {error && (
        <p role="alert" className={c.error}>
          {error}
        </p>
      )}
    </>
  );
  return { run, busy, message };
}

function Inspiration({ onThinking, vision, navigate, brief }: Props) {
  const [picture, set] = useState<Picture>();
  const [style, change] = useState<Taste>();
  const [analysis, save] = useState<Analysis>();
  const [subject, write] = useState('');
  const [support, include] = useState(false);
  const [editor, edit] = useState(false);
  const { busy, message, run } = useRun(onThinking);
  function read(file: File) {
    set(undefined);
    save(undefined);
    change(undefined);
    edit(false);
    include(false);
    void run('Läser bilden', async (signal) => {
      const pic = await upload(file);
      signal.throwIfAborted();
      set(pic);
      const base = learnStyle([pic.raw ?? pic.image]);
      change({ words: base.words, palette: base.palette });
      if (!vision) return;
      const ai = await reviewImage({ mode: 'style', reference: pic.reference, prompt: brief.prompt }, signal);
      save(ai);
      change({ words: ai.words, palette: base.palette.length ? base.palette : ai.palette });
    });
  }
  return (
    <>
      <p>
        Välj en sparad pin eller ett eget foto. Crystal hämtar stil och färger lokalt. Du väljer vad den nya
        bilden ska föreställa.
      </p>
      <label
        className={c.pick}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) read(f);
        }}
      >
        {picture ? (
          <span style={{ backgroundImage: 'url(' + picture.reference + ')' }} className={c.thumb} />
        ) : (
          <ImagePlus size={23} />
        )}
        {picture ? 'Byt referensbild' : 'Välj eller släpp en bild'}
        <input
          type="file"
          aria-label="Välj stilreferens"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) read(f);
          }}
        />
      </label>
      {message}
      {analysis && <Reading result={analysis} />}
      {style && !busy && (
        <>
          <div className={c.row}>
            <strong>{analysis ? 'Färger och stil' : 'Färger och kontrast · utan AI'}</strong>
            <Swatches colors={style.palette} />
          </div>
          <label>
            Stilord för bildmodellen
            <textarea
              maxLength={180}
              rows={3}
              value={style.words}
              onChange={(e) => change({ ...style, words: e.target.value })}
            />
          </label>
          <label>
            Nytt motiv
            <textarea
              maxLength={500}
              rows={2}
              placeholder="T.ex. en panter med en halvmåne"
              value={subject}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <label className={c.line}>
            <input type="checkbox" checked={support} onChange={(e) => include(e.target.checked)} />
            Använd även bilden som stöd
          </label>
          <small>
            {support ? 'Även kompositionen kan följa originalet.' : 'Bara stilorden följer med till AI-bild.'}
          </small>
          <button
            className={c.primary}
            disabled={!subject.trim() || !style.words.trim()}
            onClick={() =>
              navigate('image', subject.trim(), support ? picture?.file : undefined, {
                words: style.words.trim(),
                translate: true,
                strength: 80,
              })
            }
          >
            Fortsätt till AI-bild <ArrowRight size={15} />
          </button>
          <small>Granska beskrivningen och starta bildgenereringen där.</small>
          {editor ? (
            <StyleMemoryPanel suggestion={style} onClose={() => edit(false)} />
          ) : (
            <button onClick={() => edit(true)}>Spara stilen till nästa gång</button>
          )}
        </>
      )}
      {picture && !busy && (
        <button onClick={() => navigate('reference', undefined, picture.file)}>
          Gör strass av originalbilden
        </button>
      )}
    </>
  );
}

function Critique({ ctx, brief, vision, onPreview, onThinking, onEdit }: Props) {
  const memory = useTaste();
  const { choices, findings } = useMemo(() => canvasOptions(ctx, memory), [ctx, memory]);
  const [response, set] = useState<Analysis & { steps: ReturnType<typeof selectedSteps> }>();
  const [picture, show] = useState('');
  const [intent, write] = useState(brief.prompt);
  const { run, busy, message } = useRun(onThinking);
  const [saving, edit] = useState(false);
  const entry = ctx.scene.entries;
  const steps = response?.steps ?? [];
  const view = steps.length ? steps : choices.slice(0, 4).map((t) => t.step);
  const showSteps = (actions: typeof view) =>
    run('Provar ändringar', async (signal) => {
      onEdit();
      const proposal = await composeSteps(ctx, actions);
      signal.throwIfAborted();
      onPreview(proposal, actions.map((a) => a.label).join(' · '));
    });
  function review() {
    onEdit();
    set(undefined);
    edit(false);
    void run('Crystal tittar på plagget', async (signal) => {
      const reference = await garmentView(ctx.p, ctx.scene, signal);
      signal.throwIfAborted();
      show(reference);
      const result = await reviewImage(
        {
          mode: 'canvas',
          prompt: intent,
          reference,
          context: describeCanvas(ctx, memory),
          choices: choices.map((c) => c.title),
        },
        signal
      );
      // Bind ordinals to the options in this request, including its exact palette.
      set({ ...result, steps: selectedSteps(choices, result.picks) });
    });
  }
  return (
    <>
      <p>
        Crystal ser {ctx.p.garment.side === 'front' ? 'framsidan' : 'baksidan'} med {entry.length} synliga
        lager och {ctx.scene.dots.length.toLocaleString('sv-SE')} stenar. Ändringar föreslås för upp till sex
        olåsta lager, med det valda först.
      </p>
      {vision ? (
        <>
          <label>
            Vad ska Crystal titta på?
            <textarea
              rows={2}
              maxLength={600}
              value={intent}
              disabled={!!busy}
              onChange={(e) => {
                onEdit();
                set(undefined);
                write(e.target.value);
              }}
            />
          </label>
          <button className={c.primary} disabled={!!busy} onClick={review}>
            <ScanEye size={16} />
            {response ? 'Analysera igen' : 'Analysera med lokal AI'}
          </button>
          <small>En översiktsbild läses av Qwen3-VL på din Mac. Bildtolkningen kan bli fel.</small>
        </>
      ) : (
        <p>Bildmodellen är avstängd. Du kan fortfarande använda de uppmätta värdena och prova en ändring.</p>
      )}
      {message}
      {picture && (
        <div
          className={c.seen}
          role="img"
          aria-label="Bilden som Crystal granskar"
          style={{ backgroundImage: 'url(' + picture + ')' }}
        />
      )}
      {response && (
        <Reading result={steps.length ? { ...response, advice: stepAdvice(steps[0]) } : response} />
      )}
      {[...ctx.scene.errors, ...findings].slice(0, 3).map((finding, i) => (
        <p key={i} className={c.error}>
          {finding}
        </p>
      ))}
      {view.length > 0 && !busy && (
        <>
          <strong>{steps.length ? 'AI-förslag att prova' : 'Förslag från stenverktyget'}</strong>
          {view.map((s, i) => (
            <button key={i} className={c.option} onClick={() => showSteps([s])}>
              {s.label}
              <ArrowRight size={14} />
            </button>
          ))}
          {steps.length > 1 && (
            <button className={c.primary} onClick={() => showSteps(steps)}>
              Visa alla {steps.length} ändringar ihop
            </button>
          )}
        </>
      )}
      {!view.length && <p>Välj ett olåst lager för att kunna prova en ändring.</p>}
      {response &&
        (saving ? (
          <StyleMemoryPanel suggestion={response} onClose={() => edit(false)} />
        ) : (
          <button onClick={() => edit(true)}>Kom ihåg den här stilen</button>
        ))}
    </>
  );
}

function Wardrobe(props: Props & { kind: LookKind }) {
  const { ctx, brief, onThinking, vision, kind, navigate, onPreview } = props;
  const [review, set] = useState<Analysis>();
  const [index, pick] = useState<number>();
  const [useMemory, toggle] = useState(true);
  const taste = useTaste(),
    memory = useMemory ? taste : undefined;
  const [palette, colour] = useState(false);
  const { message, run, busy } = useRun(onThinking);
  const labels = lookLabels(kind);
  const colors = memory?.palette.length ? memory.palette : palette ? review?.palette : undefined;
  const [cards, draw] = useState<{ image?: string; error?: string }[]>([]);
  const supported = lookSupports(ctx.p, kind);
  function choose(i: number) {
    void run('Kontrollerar placering', async (signal) => {
      props.onEdit();
      pick(undefined);
      const q = composeLook(ctx, kind, i, colors);
      signal.throwIfAborted();
      pick(i);
      onPreview(q, labels[i]);
    });
  }
  function ask() {
    void run('Jämför med ditt plagg', async (signal) => {
      colour(false);
      set(undefined);
      const reference = await garmentView(ctx.p, ctx.scene, signal);
      const result = await reviewImage(
        {
          mode: 'looks',
          reference,
          context: describeCanvas(ctx, memory),
          prompt: brief.prompt || 'Vilket förslag passar mitt plagg bäst?',
          choices: labels,
        },
        signal
      );
      set(result);
    });
  }
  useEffect(() => {
    if (!supported) return;
    const job = new AbortController();
    const signal = job.signal;
    const items: { image?: string; error?: string }[] = [];
    void (async () => {
      for (let i = 0; i < labels.length; i++) {
        await new Promise((r) => setTimeout(r, 8));
        if (signal.aborted) return;
        try {
          const q = composeLook(ctx, kind, i, colors);
          items.push({ image: await garmentView(q.p, q.scene, signal, 252), error: q.blocked });
        } catch (e) {
          items.push({ error: (e as Error).message });
        }
        if (signal.aborted) return;
        draw([...items]);
      }
    })();
    return () => job.abort();
  }, [ctx, colors, kind, labels.length, supported, useMemory]);
  if (!supported)
    return (
      <>
        <p>
          Välj {kind === 'hoodie' ? 'en hoodie' : 'ett par långbyxor'} under Plagg. Öppna sedan Crystal igen
          för fem förslag.
        </p>
        <button className={c.primary} onClick={() => navigate('garment')}>
          Välj plagg
        </button>
      </>
    );
  return (
    <>
      <p>
        {kind === 'hoodie'
          ? 'Välj en hel design för fram, bak och ärmar. Den ersätter synliga, olåsta lager först när du godkänner.'
          : 'Prova slingor längs båda benen. Dina befintliga lager ligger kvar.'}
      </p>
      {kind === 'hoodie' && ctx.p.layers.some((l) => !l.locked && !l.hidden) && (
        <details>
          <summary>Vilka lager ersätts?</summary>
          <p>
            {ctx.p.layers
              .filter((l) => !l.locked && !l.hidden)
              .map((l) => l.name + ' · ' + (l.side === 'front' ? 'fram' : 'bak'))
              .join(', ')}
          </p>
        </details>
      )}
      {vision && (
        <button disabled={!!busy || !!props.pending} onClick={ask}>
          <Sparkles size={15} />
          Låt lokal AI rekommendera en stil
        </button>
      )}
      {message}
      {review && (
        <>
          <Reading result={review} />
          {review.picks[0] && <strong>Crystal föreslår {labels[review.picks[0] - 1]}</strong>}
          {!memory?.palette.length && !!review.palette.length && (
            <label className={c.line}>
              <input
                type="checkbox"
                disabled={!!busy || !!props.pending}
                checked={palette}
                onChange={(e) => {
                  colour(e.target.checked);
                  draw([]);
                }}
              />
              AI-färger <Swatches colors={review.palette} />
            </label>
          )}
        </>
      )}
      {taste && (
        <label className={c.line}>
          <input
            type="checkbox"
            checked={useMemory}
            disabled={!!busy || !!props.pending}
            onChange={(e) => {
              toggle(e.target.checked);
              draw([]);
              set(undefined);
              colour(false);
            }}
          />
          Min stil <Swatches colors={taste.palette} />
        </label>
      )}
      <div className={c.cards}>
        {labels.map((name, i) => (
          <button key={name} aria-pressed={index === i} disabled={!!busy} onClick={() => choose(i)}>
            {cards[i]?.image ? (
              <span style={{ backgroundImage: 'url(' + cards[i].image + ')' }} />
            ) : (
              <span>{cards[i]?.error ? '–' : '…'}</span>
            )}
            {name}
            {cards[i]?.error ? <small>Granska</small> : review?.picks[0] === i + 1 && <small>AI-val</small>}
          </button>
        ))}
      </div>
      <small>
        Fem redigerbara kompositioner. Varje förslag utgår från samma original.{' '}
        {kind === 'hoodie' ? 'Byt mellan Fram och Bak på plagget.' : ''}
      </small>
    </>
  );
}

export default function DesignLab(props: Props) {
  const {
    brief: { task, prompt },
    onClose,
    ctx,
  } = props;
  const layer = ctx.p.layers.find((l) => l.id === ctx.id && l.side === ctx.p.garment.side && !l.hidden);
  let edit;
  if (task === 'eyes') {
    try {
      edit = parseCommand(prompt.replace(/utan att ändra resten/gi, ''));
    } catch {
      edit = undefined;
    }
  }
  return (
    <section className={c.lab} aria-label={labels[task]}>
      <div className={c.row}>
        <button className={c.back} onClick={onClose}>
          <ArrowLeft size={15} />
          Tillbaka
        </button>
        <strong>{labels[task]}</strong>
      </div>
      {task === 'canvas' ? (
        <Critique {...props} />
      ) : task === 'memory' ? (
        <StyleMemoryPanel layer={layer} onClose={onClose} />
      ) : task === 'style' ? (
        <Inspiration {...props} />
      ) : task === 'eyes' ? (
        <EyeStudio
          onEdit={props.onEdit}
          key={ctx.id}
          ctx={ctx}
          color={edit?.kind === 'edit' ? edit.edit.color : undefined}
          onPreview={(q) => props.onPreview(q, 'Framhäv ögon')}
          onClose={onClose}
          locate={props.vision ? locateEyes : undefined}
        />
      ) : (
        <Wardrobe {...props} kind={task} />
      )}
    </section>
  );
}
