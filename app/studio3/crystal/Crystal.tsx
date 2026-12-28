'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ImagePlus,
  Lasso,
  MessageCircle,
  Shapes,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { nice, type Point, type Project } from '../project';
import { hasFamilyPack } from '../alphabets/families';
import { localCall } from '../ideas/ideas';
import { instruction } from './intents.mjs';
import { findGuide } from './help';
import type { IdeaRequest, Readiness } from '../ideas/Preview';
import MacHandoff from '../ideas/MacHandoff';
import { studioTask, explicitSteps, composeSteps, type Task } from './design';
import DesignLab, { DesignTools } from './DesignLab';
import { parseCommand, WidthChoice, type Destination, type Command } from './commands';
import { marked, propose, versions, type Context, type Proposal } from './propose';
import { CrystalFigure } from './Companion';
import Variants from './Variants';
import c from './Crystal.module.css';
import Composer, { type Start } from './free/Composer';
import { wantsDrawing } from './free/brief';
import Notebook, { useNotebook } from './Notebook';

export type DraftChange = {
  source: Project;
  selected: string;
  proposal?: Proposal;
  original?: boolean;
  viewing?: 'front' | 'back';
  whole?: boolean;
  region?: Point[];
  tracing?: boolean;
  traceMode?: 'lasso' | 'sketch';
};
// A different view of a two-sided proposal still has to match the live draft.
export type ApplyProposal = (result: Proposal, preview?: Proposal) => void | false;
type Props = Context & {
  projectKey?: string;
  text: string;
  write: (text: string) => void;
  onThinking: (busy: boolean) => void;
  draft?: DraftChange;
  update: (d?: DraftChange) => void;
  apply: ApplyProposal;
  status: Readiness;
  navigate: (tool: Destination, prompt?: string, file?: File, style?: IdeaRequest['style']) => void;
  undo: () => void;
  canUndo: boolean;
};
const help =
  'Skriv en ändring eller klicka på ett förslag. Du får se resultatet på plagget innan du bestämmer dig.';
const start = [
  'Lägg till ett hjärta',
  'Lägg till en cirkel med ringar',
  ...(hasFamilyPack
    ? ['Skriv ”Queen” med Queen', 'Skriv ”LOVE” med Simple Sport Narrow']
    : ['Skriv ”Habibi” i guld']),
];
const fallback = 'Prova ”gör den rosa” eller ”flytta 5 mm upp”. Du kan också skapa en ny bild från din idé.';
export function Jewel({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" width={size} height={size}>
      <path fill="#7450e3" d="M2 12 9 4h14l7 8-14 17Z" />
      <path fill="#a493ff" d="M2 12h9L9 4Zm19 0h9l-7-8Z" />
      <path fill="#5133bd" d="m16 29 5-17h9Z" />
      <path fill="#c4c0ff" d="m11 12 5-8 5 8Z" />
      <path fill="#9876f3" d="M11 12h10l-5 17Z" />
      <path fill="white" d="m8 9 1.2 3.6L13 14l-3.8 1L8 19l-1-4-4-1 4-1.4Z" />
    </svg>
  );
}
export default function Crystal({
  p,
  projectKey,
  id,
  scene,
  zone,
  draft,
  text,
  write,
  onThinking,
  update,
  apply,
  status,
  navigate,
  undo,
  canUndo,
}: Props) {
  const layer = p.layers.find((l) => l.id === id && l.side === p.garment.side);
  const entry = scene.entries.find((e) => e.layer.id === id);
  type Clarification =
    | Extract<Command, { kind: 'distance' | 'swatch' }>
    | { kind: 'width'; text: string; minimum: number }
    | { kind: 'alphabet' };
  const [clarification, askFor] = useState<Clarification>();
  const [distance, setDistance] = useState('');
  const [shade, setShade] = useState('#d51b59');
  const [message, say] = useState('');
  const [creator, create] = useState<Start>();
  const [lab, work] = useState<{ task: Task; prompt: string; project: Project }>();
  const context = useMemo(() => ({ p, id, scene, zone }), [p, id, scene, zone]);
  const currentLab = lab?.project === p ? lab : undefined;
  const labTop = useRef<HTMLDivElement>(null);
  const [busy, loading] = useState(false);
  useEffect(() => {
    onThinking(busy);
    return () => onThinking(false);
  }, [busy, onThinking]);
  const [guide, guideTo] = useState<ReturnType<typeof findGuide>>();
  const [free, offer] = useState('');
  const [choices, show] = useState<string[]>([]);
  const [prompt, remember] = useState('');
  const [history, save] = useState<string[]>([]);
  const notebook = useNotebook(projectKey, p);
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const q = draft?.proposal;
  const candidateEntry = q?.scene.entries.find((e) => e.layer.id === q.id);
  const focusLayer = candidateEntry?.layer ?? layer;
  const focusEntry = candidateEntry ?? entry;
  const area = draft?.region;
  const valid = !!entry?.local.length && !layer?.locked;
  const n = useMemo(() => (entry && area ? marked(entry, area).size : 0), [entry, area]);
  useEffect(() => {
    if (!window.matchMedia('(max-width:840px)').matches) input.current?.focus({ preventScroll: true });
    return () => controller.current?.abort();
  }, []);
  useEffect(() => () => controller.current?.abort(), [p, id, area]);
  function reset() {
    controller.current?.abort();
    askFor(undefined);
    update();
    show([]);
    loading(false);
    say('');
    offer('');
    guideTo(undefined);
    remember('');
    work(undefined);
    create(undefined);
  }
  function openLab(next: { task: Task; prompt: string }) {
    reset();
    work({ ...next, project: p });
    requestAnimationFrame(() => labTop.current?.scrollIntoView({ block: 'nearest' }));
  }
  function draw() {
    if (!valid) {
      say('Markera först ett synligt, olåst lager med stenar.');
      return;
    }
    reset();
    update({ source: p, selected: id, tracing: true });
  }
  function log(value: string, answer: string) {
    save((h) => [value, ...h.filter((a) => a !== value)].slice(0, 8));
    notebook.save({ turn: { prompt: value, answer } });
  }
  function submitProposal() {
    if (!q || q.blocked || draft?.source !== p || draft.selected !== id) return;
    if (apply(q) === false) return;
    reset();
    say('Ändringen är på plagget. Du kan ångra eller be mig justera mer.');
  }
  async function run(raw: string, useModel = false, fromBase = false, minimumWidth?: number) {
    const value = raw.trim();
    if (!value || busy) return;
    function answerWith(answer: string) {
      say(answer);
      log(value, answer);
    }
    askFor(undefined);
    const exactRequest = /(?:båda (?:bak|fram)?fick|hallon|nyans|färg|en liten bit|bokstav|teckenavstånd|böj|räta ut text|simple sport|sport narrow|\bqueen\b)/iu.test(value);
    const resume =
      /^(?:gör (?:den|det|högra|vänstra)|ta bort .+och ersätt|ersätt |byt .+ mot |jag har (?:bara )?\d)|behåll resten|anpassa designen/i.test(
        value
      )
        ? notebook.applied
        : undefined;
    if (!q && !area && !currentLab && !exactRequest && (resume || wantsDrawing(value, !!status?.text))) {
      reset();
      write('');
      create({ project: p, prompt: value, auto: true, resume });
      return;
    }
    const task = new AbortController();
    controller.current?.abort();
    controller.current = task;
    const current = { source: p, selected: id, region: area };
    loading(true);
    say('');
    offer('');
    guideTo(undefined);
    try {
      const design = studioTask(value);
      if (design) {
        if (q || area) {
          answerWith('Avsluta markeringen eller det aktuella förslaget först.');
          return;
        }
        log(value, 'Öppnade designverktyget.');
        openLab({ task: design, prompt: value });
        write('');
        return;
      }
      const route = findGuide(value);
      if (route) {
        show([]);
        guideTo(route);
        answerWith(route.steps + (q ? ' Använd eller avbryt förslaget först.' : ''));
        return;
      }
      const steps = explicitSteps(value);
      if (steps) {
        if (q || area) {
          answerWith('Avsluta markeringen eller det aktuella förslaget först.');
          return;
        }
        const proposed = await composeSteps(context, steps);
        if (task.signal.aborted) return;
        update({ ...current, proposal: proposed });
        show([]);
        remember(steps.map((s) => s.label).join(' · '));
        log(value, proposed.blocked || proposed.change);
        write('');
        requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'nearest' }));
        return;
      }
      // Translation into one model action would discard literal measurements,
      // quoted lettering and artwork prompts. Keep those exact when possible.
      const literal = /["“”'«]|\d\s*(?:cm|mm|%|grader|°)|\bss\s*\d|#[0-9a-f]{6}|^(?:skriv|generera)\s/iu.test(
        value
      );
      const direct = parseCommand(value);
      // The intent vocabulary has no colour parameter. Preserve explicit
      // palette choices the same way we preserve a hex value or a measurement.
      if (direct.kind === 'distance' || direct.kind === 'swatch') {
        askFor(direct);
        show([]);
        setDistance('');
        answerWith(
          direct.kind === 'distance'
            ? direct.direction
              ? 'Hur långt ' + direct.direction + ' vill du flytta motivet?'
              : 'Åt vilket håll vill du flytta motivet?'
            : direct.prompt
              ? 'Vilken nyans vill du använda till det nya motivet? Välj färg här.'
              : 'Vilken nyans vill du använda? Välj färg för det markerade motivet.'
        );
        return;
      }
      const exact = literal || (direct.kind === 'edit' && (
        !!direct.edit.color || !!direct.edit.pockets || !!direct.edit.alphabet || !!direct.edit.variant || !!direct.edit.replacement ||
        direct.edit.bend !== undefined || direct.edit.letterSpacing !== undefined ||
        direct.edit.letterShift !== undefined || !!direct.edit.letterMove
      ));
      let command: Command = useModel && !exact ? { kind: 'unknown' as const } : direct;
      let via = useModel && exact ? 'Jag behöll dina exakta uppgifter. ' : '';
      if (command.kind === 'unknown') {
        if (!status?.text) {
          offer(value);
          answerWith(
            status?.web
              ? 'Jag känner inte igen det direktkommandot. Prova ”gör den rosa” eller ”flytta 5 mm upp”.'
              : 'Språkmodellen är inte ansluten. ' + fallback
          );
          return;
        }
        const response = await localCall('crystal', task.signal, {
          prompt: value,
          kind: layer?.kind ?? 'none',
        });
        if (task.signal.aborted) return;
        const action = instruction(response.intent);
        if (!action || response.intent === 'help') {
          offer(value);
          answerWith(fallback);
          return;
        }
        via = 'Lokal AI föreslår ”' + action + '”. ';
        command = parseCommand(action);
        if (command.kind === 'open') {
          if (command.tool === 'image') offer(value);
          answerWith(via + 'Välj verktyg här nedanför.');
          show([action]);
          return;
        }
      }
      if (command.kind === 'open') {
        if (q) {
          answerWith('Använd eller avbryt förslaget först.');
          return;
        }
        navigate(command.tool, command.tool === 'image' ? (command.prompt ?? '') : command.prompt);
        return;
      }
      if (command.kind === 'region') {
        draw();
        return;
      }
      if (command.kind === 'undo') {
        reset();
        if (!q && canUndo) undo();
        else if (!q) answerWith('Det finns ingen ändring att ångra.');
        return;
      }
      if (command.kind === 'cancel') {
        reset();
        return;
      }
      if (command.kind === 'variants' || command.kind === 'compare') {
        if (q) {
          answerWith('Använd eller avbryt förslaget först för att jämföra nya varianter.');
          return;
        }
        if (!layer || layer.locked || layer.hidden || area) {
          answerWith('Välj först ett helt, olåst lager.');
          return;
        }
        update();
        show(command.kind === 'compare' ? command.sizes : versions(layer));
        answerWith(via + 'Välj en variant för att granska den på plagget. Alla utgår från originalet.');
        return;
      }
      if (command.kind === 'quality') {
        const displayed = q && !draft?.original ? q.scene : scene;
        const count =
          (q ? (draft?.original ? 'Original · ' : 'Förslag · ') : '') +
          nice(displayed.dots.length, 0) +
          ' stenar på ' +
          (p.garment.side === 'back' ? 'baksidan' : 'framsidan') +
          '. ';
        const answer =
          count +
          (displayed.errors.join(' ') ||
            'Inga placeringsfel hittades på den här sidan. Kontrollera båda sidor under Produktion.');
        answerWith(answer);
        return;
      }
      if (command.kind !== 'edit') {
        answerWith(help + ' Prova Skriv ”Habibi” i rosa eller välj Egen bild för en färdig förlaga.');
        return;
      }
      // Variants always branch from the same source. A typed follow-up can instead
      // refine a pending preview without storing intermediate steps in history.
      const refine = q && !fromBase && !area;
      const ctx = refine ? { p: q.p, id: q.id, scene: q.scene, zone } : { p, id, scene, zone, region: area };
      const candidate = await propose(
        ctx,
        minimumWidth ? { ...command.edit, width: minimumWidth } : command.edit
      );
      if (task.signal.aborted) return;
      if (refine) {
        candidate.note = [q.note, candidate.note].filter(Boolean).join(' ');
        candidate.change =
          nice(scene.dots.length, 0) + ' → ' + nice(candidate.scene.dots.length, 0) + ' stenar på sidan';
      }
      update({ ...current, proposal: candidate });
      if (!fromBase) show([]);
      const requested = minimumWidth ? value + ' · justerat till ' + nice(minimumWidth) + ' mm' : value;
      remember(refine ? prompt + ' · ' + requested : requested);
      log(value, via + (candidate.blocked || candidate.change));
      say(via);
      write('');
      requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'nearest' }));
    } catch (err) {
      if (!task.signal.aborted) {
        if (err instanceof WidthChoice) askFor({ kind: 'width', text: value, minimum: err.minimum });
        else if (err instanceof Error && /alfabet|strasstypsnitt/i.test(err.message))
          askFor({ kind: 'alphabet' });
        answerWith(err instanceof Error ? err.message : 'Kunde inte skapa förslaget. Försök igen.');
      }
    } finally {
      if (task === controller.current) loading(false);
    }
  }
  const letters = focusLayer?.letterDesign;
  const options =
    !area && !focusLayer?.locked && !focusLayer?.hidden && letters && !letters.seam && letters.mode !== 'warp'
      ? [
          letters.bend ? 'Räta ut texten' : 'Böj texten 10 grader',
          'Mer luft mellan bokstäverna',
          'Gör texten rosa',
          ...(q ? [] : ['Hur flyttar jag en bokstav?', 'Hur gör jag schabloner?']),
        ]
    : q && !area
      ? focusLayer?.kind === 'fabric'
        ? ['Fyll med ringar', 'Tona nedåt', 'Gör den rosa']
        : ['Flytta 5 mm upp', 'Gör 10 % mindre', 'Gör den guld']
      : area
        ? ['Gör dem rosa', '20 % färre stenar', 'Ta bort markerade stenar']
        : !layer || layer.hidden || layer.locked
          ? start
          : layer.material === 'vinyl'
            ? ['Lägg till strasskant', 'Gör den guld', 'Byt till strass', 'Gör 10 % mindre']
            : layer.recipe
              ? ['Byt dekor till hjärtan', '20 % färre stenar', 'Gör dekoren guld', 'Visa fem varianter']
              : layer.kind === 'dots' || layer.kind === 'stroke'
                ? ['Rensa ensamma stenar', '20 % färre stenar', 'Gör den guld', 'Visa fem varianter']
                : ['Fyll med ringar', 'Fyll i spiral', 'Fyll luckor', 'Visa fem varianter'];
  if (creator && creator.project !== p) create(undefined);
  if (creator?.project === p)
    return (
      <Composer
        start={creator}
        ctx={context}
        draft={draft}
        status={status}
        update={update}
        onNote={notebook.save}
        storageError={notebook.error}
        apply={apply}
        onThinking={onThinking}
        onClose={reset}
      />
    );
  if (draft?.tracing)
    return (
      <div className={c.box}>
        <strong>Markera med lasso</strong>
        <p>
          Rita runt stenarna på {layer?.name}. Släpp för att välja.{' '}
          {layer?.pair ? 'Båda sidor i paret följer med.' : ''}
        </p>
        <button className={c.link} onClick={reset}>
          Avbryt markering
        </button>
      </div>
    );
  return (
    <div className={c.box}>
      <div className={c.lead}>
        <CrystalFigure
          size={43}
          mood={busy ? 'thinking' : q ? (q.blocked ? 'check' : 'ready') : 'listening'}
        />
        <div>
          <strong>{focusLayer?.name || 'Din design'}</strong>
          <p>
            {focusLayer?.locked
              ? 'Låst lager'
              : focusLayer?.hidden
                ? 'Dolt lager'
                : focusEntry
                  ? (q ? 'Förslag · ' : '') +
                    (focusEntry.vinyl.length ? 'Vinyl' : nice(focusEntry.dots.length, 0) + ' stenar') +
                    (focusLayer?.pair ? ' · spegelpar' : '')
                  : 'Lägg till ett motiv eller välj ett lager'}
          </p>
        </div>
        <kbd>⌘ K</kbd>
      </div>
      {!q && !area && !currentLab && (
        <div className={c.launch}>
          <button
            className={c.submit}
            disabled={busy}
            onClick={() => {
              reset();
              create({ project: p, prompt: text, auto: false });
              write('');
            }}
          >
            <Sparkles size={16} />
            Skapa på plagget
          </button>
          {notebook.preview && (
            <button
              className={c.link}
              disabled={busy}
              onClick={() => {
                reset();
                create({ project: p, prompt: '', auto: false, resume: notebook.preview });
              }}
            >
              Öppna senaste skiss
            </button>
          )}
          {notebook.applied && (
            <button
              className={c.link}
              disabled={busy}
              onClick={() => {
                reset();
                create({ project: p, prompt: '', auto: false, resume: notebook.applied });
              }}
            >
              Fortsätt med mönstret
            </button>
          )}
        </div>
      )}
      {area && (
        <div className={c.selection}>
          <span>
            {n
              ? nice(n, 0) + ' markerade' + (layer?.pair ? ' per sida i paret' : '')
              : 'Inga stenar i området'}
          </span>
          <button className={c.link} onClick={reset}>
            Avmarkera
          </button>
        </div>
      )}
      {!currentLab && !q && !area && (
        <p>{layer?.locked ? 'Lås upp lagret för att redigera eller be om ett nytt motiv.' : help}</p>
      )}
      {q && (
        <div ref={anchor} className={c.proposal} aria-live="polite">
          <strong>{prompt}</strong>
          <p>{q.change}</p>
          {q.note && <p>{q.note}</p>}
          {q.blocked && <p role="alert">{q.blocked} Justera förslaget innan du använder det.</p>}
          <div className={c.tabs}>
            {['Original', 'Förslag'].map((s, i) => (
              <button
                key={s}
                aria-pressed={i === 0 ? !!draft.original : !draft.original}
                onClick={() => update({ ...draft, original: i === 0 })}
              >
                {s}
              </button>
            ))}
          </div>
          <div className={c.actions}>
            <button className={c.link} onClick={reset}>
              Avbryt
            </button>
            <button
              className={c.submit}
              disabled={!!q.blocked || busy || draft.original}
              onClick={submitProposal}
            >
              <Check size={15} />
              Använd förslag
            </button>
          </div>
          {area && <p>Varje förslag för markeringen utgår från originalet.</p>}
          {draft.original && <p>Välj Förslag för att godkänna ändringen.</p>}
        </div>
      )}
      {currentLab ? (
        <div ref={labTop}>
          <DesignLab
            ctx={context}
            brief={currentLab}
            pending={q}
            vision={!!status?.vision}
            onThinking={onThinking}
            navigate={navigate}
            onClose={reset}
            onEdit={() => update()}
            onPreview={(proposal, label) => {
              update({
                source: p,
                selected: id,
                proposal,
                viewing: draft?.viewing,
                whole: currentLab.task === 'legs' || currentLab.task === 'hoodie',
              });
              remember(label);
              requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'nearest' }));
            }}
          />
        </div>
      ) : (
        <>
          <div className={c.form}>
            <label htmlFor="crystal-message">
              {q && !area ? 'Justera förslaget' : area ? 'Ändra markerade stenar' : 'Vad vill du göra?'}
            </label>
            <textarea
              id="crystal-message"
              ref={input}
              maxLength={600}
              value={text}
              onChange={(e) => {
                askFor(undefined);
                write(e.target.value);
              }}
              placeholder={area ? 'Gör dem guld…' : 'Flytta 5 mm upp och gör den rosa…'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void run(text);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  reset();
                  input.current?.blur();
                }
              }}
            />
            <div className={c.actions}>
              <input
                type="file"
                hidden
                ref={file}
                accept="image/jpeg,image/png,image/webp"
                aria-label="Välj fil till Crystal"
                onChange={(e) => {
                  const pick = e.target.files?.[0];
                  e.target.value = '';
                  if (pick) navigate('reference', undefined, pick);
                }}
              />
              <button
                className={c.link}
                title="Gör en strassmall av din bild"
                aria-label="Ladda upp egen bild"
                disabled={!!q}
                onClick={() => file.current?.click()}
              >
                <ImagePlus size={16} />
                Egen bild
              </button>
              {busy ? (
                <button
                  className={c.link}
                  onClick={() => {
                    controller.current?.abort();
                    loading(false);
                  }}
                >
                  <X size={14} />
                  Avbryt
                </button>
              ) : (
                <button className={c.submit} onClick={() => void run(text)} disabled={!text.trim()}>
                  <ArrowUpRight size={16} />
                  Visa förslag
                </button>
              )}
            </div>
          </div>
          <div className={c.actions}>
            {status?.text ? (
              <button
                className={c.link}
                onClick={() => void run(text, true)}
                title="Tolka fritext med Ollama på datorn"
                disabled={busy || !text.trim()}
              >
                <Sparkles size={15} /> Tolka med lokal AI
              </button>
            ) : (
              <small>
                {status?.web
                  ? 'Direktkommandon på webben'
                  : status
                    ? 'Direktkommandon utan AI'
                    : 'Kontrollerar lokal AI…'}
              </small>
            )}
            {valid && !q && (
              <button className={c.link} onClick={draw}>
                <Lasso size={15} />
                {area ? 'Ringa in igen' : 'Ringa in'}
              </button>
            )}
          </div>
          <div role="status" className={c.reply}>
            {busy ? 'Tar fram förslaget…' : message}
            {guide && !q && !busy && (
              <button className={c.link} onClick={() => navigate(guide.tool)}>
                {guide.button}
                <ArrowUpRight size={15} />
              </button>
            )}
            {!!free && !q && (
              <button className={c.link} onClick={() => navigate('image', free)}>
                {status?.web ? 'Förbered bildidé för Mac' : 'Använd som bildidé'} <ArrowUpRight size={14} />
              </button>
            )}
          </div>
          {!busy && clarification?.kind === 'distance' && !clarification.direction && (
            <div className={c.actions} role="group" aria-label="Välj riktning">
              {(['upp', 'ner', 'vänster', 'höger'] as const).map((direction) => (
                <button
                  className={c.link}
                  key={direction}
                  onClick={() => {
                    askFor({ kind: 'distance', direction });
                    say('Hur långt ' + direction + ' vill du flytta motivet?');
                  }}
                >
                  {direction}
                </button>
              ))}
            </div>
          )}
          {!busy && clarification?.kind === 'distance' && clarification.direction && (
            <div className={c.actions} role="group" aria-label="Välj avstånd">
              {[2, 5, 10].map((amount) => (
                <button
                  className={c.link}
                  key={amount}
                  onClick={() => void run('Flytta ' + amount + ' mm ' + clarification.direction)}
                >
                  {amount} mm
                </button>
              ))}
              <label>
                Eget mått (mm){' '}
                <input
                  style={{ width: 80 }}
                  inputMode="decimal"
                  value={distance}
                  onChange={(event) => setDistance(event.target.value)}
                />
              </label>
              <button
                className={c.submit}
                disabled={!/^\d+(?:[.,]\d+)?$/.test(distance) || Number(distance.replace(',', '.')) <= 0}
                onClick={() => void run('Flytta ' + distance + ' mm ' + clarification.direction)}
              >
                Prova måttet
              </button>
            </div>
          )}
          {!busy && clarification?.kind === 'swatch' && (
            <div className={c.actions}>
              <label>
                Nyans <input type="color" value={shade} onChange={(ev) => setShade(ev.target.value)} />
              </label>
              <button
                className={c.submit}
                onClick={() => void run((clarification.prompt ?? 'Byt färg till') + ' ' + shade)}
              >
                Prova färgen
              </button>
            </div>
          )}
          {!busy && clarification?.kind === 'width' && (
            <button
              className={c.submit}
              onClick={() => void run(clarification.text, false, false, clarification.minimum)}
            >
              Prova {nice(clarification.minimum)} mm
            </button>
          )}
          {!busy && !q && (clarification?.kind === 'alphabet' || clarification?.kind === 'width') && (
            <button className={c.link} onClick={() => navigate('alphabets')}>
              Välj strasstypsnitt själv
            </button>
          )}
          {status?.web && !q && !area && <MacHandoff tool="crystal" prompt={text} />}
          {!q && !area && (
            <Notebook
              log={notebook}
              disabled={busy}
              clear={() => save([])}
              reuse={(value) => {
                write(value);
                input.current?.focus();
              }}
            />
          )}
          {!q && !area && !busy && <DesignTools ctx={context} open={openLab} vision={!!status?.vision} />}
          {choices.length > 1 ? (
            <Variants
              p={p}
              id={id}
              scene={scene}
              labels={choices}
              selected={q ? prompt : ''}
              busy={busy}
              pick={(label, original) => {
                if (original) {
                  update();
                  say('Du tittar på originalet.');
                  remember('');
                } else void run(label, false, true);
              }}
            />
          ) : (
            <div className={c.options}>
              {(choices.length ? choices : options).map((s) => (
                <button key={s} disabled={busy} onClick={() => void run(s, false, !!choices.length)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {!!choices.length && (
            <button className={c.link} onClick={() => show([])}>
              Fler tips
            </button>
          )}
          {!q && (
            <div className={c.actions}>
              <button className={c.link} onClick={() => void run('Kontrollera motivet')}>
                <Check size={15} />
                Kontrollera motivet
              </button>
              <button className={c.link} onClick={undo} disabled={!canUndo}>
                <Undo2 size={14} />
                Ångra steg
              </button>
            </div>
          )}
          {!!scene.errors.length && !q && <p role="alert">{scene.errors[0]}</p>}
          {!q && (
            <div className={c.handoffs}>
              <button onClick={() => navigate('image', text.trim())}>
                <Sparkles size={17} />
                <span>
                  {status?.web ? 'Förbered en AI-bild' : 'Skapa en ny AI-bild'}
                  <small>
                    {status?.web
                      ? 'Beskriv här och skapa på din Mac'
                      : status?.image
                        ? 'Beskriv fritt · lokal modell redo'
                        : 'Beskriv fritt · kräver Draw Things'}
                  </small>
                </span>
                <ArrowUpRight size={15} />
              </button>
              <button onClick={() => navigate('motif')}>
                <Shapes size={17} />
                <span>
                  Former och text<small>Fasta motiv med redigerbara val</small>
                </span>
                <ArrowUpRight size={15} />
              </button>
              <button onClick={() => navigate('review')}>
                <Check size={17} />
                <span>
                  Produktion<small>Båda sidor, material och kostnad</small>
                </span>
                <ArrowUpRight size={15} />
              </button>
            </div>
          )}
          <details className={c.tips}>
            <summary>
              <MessageCircle size={15} />
              Exempel och senaste frågor
              <ChevronDown size={15} />
            </summary>
            <p>
              Enter skickar. Skriv mått i mm eller cm. Välj ett lager eller högerklicka på motivet. Frågor
              finns kvar medan panelen är öppen.
            </p>
            {Array.from(
              new Set([
                ...history,
                ...start,
                ...(hasFamilyPack ? ['Skriv ”MAX” med Simple Sport Narrow kontur', 'Sätt bokstavsavståndet till 7 mm', 'Flytta bokstav 2 1 mm åt höger'] : []),
                'Flytta 5 mm upp',
                'Rotera 15 grader',
                'Jämför SS6 och SS10',
                'Visa plagget i 3D',
                'Öppna strasstext',
                'Gör den rosa, sedan flytta 5 mm upp',
                'Titta på min design och förbättra helheten',
                'Gör ögonen mer uttrycksfulla',
                'Kom ihåg min personliga designstil',
              ])
            ).map((s) => (
              <button
                className={c.link}
                key={s}
                onClick={() => {
                  write(s);
                  input.current?.focus();
                }}
              >
                {s}
              </button>
            ))}
            <p>
              Direktkommandon fungerar offline. För friare önskemål kan den lokala textmodellen välja en
              åtgärd. Den får frågan och lagertypen.
            </p>
          </details>
        </>
      )}
    </div>
  );
}
