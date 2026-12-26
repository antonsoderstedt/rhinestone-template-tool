'use client';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  AlignStartVertical,
  AlertTriangle,
  Check,
  ChevronRight,
  Download,
  Eye,
  FolderOpen,
  Gem,
  ImagePlus,
  Layers,
  LibraryBig,
  Paintbrush,
  Redo2,
  Shapes,
  Shirt,
  Sparkles,
  Type,
  Undo2,
  X,
  Grid2X2,
  Orbit,
} from 'lucide-react';
import { models } from '../../studio2/wardrobe';
import LayoutPanel from './layout/LayoutPanel';
import StoneTools from './layout/StoneTools';
import PatternPanel from './pattern/PatternPanel';
import Canvas, { type Pen } from './Canvas';
import Inspector, { TextForm } from './Inspector';
import { Draw, Fabric, Look, Modal, Projects, Review, Shapes as ShapeChooser, Wardrobe } from './Panels';
import { techniqueProject } from './crystal/technique';
import Companion from './crystal/Companion';
import Crystal, { Jewel, type DraftChange } from './crystal/Crystal';
import type { Destination } from './crystal/commands';
import IdeasPanel, { type IdeaItem, type IdeaRequest } from './ideas/IdeasPanel';
import { lockedFillError } from './changeGuard';
import { applyIdeas } from './apply';
import { cleanRecipe } from '../../studio2/atelierRecipes';
import { ground, type Garment } from './preview/ground';
import {
  add,
  alter,
  commit,
  checkEditableProject,
  createProject,
  crystal,
  historyOf,
  next,
  nice,
  past,
  projectName,
  type Layer,
  type Project,
  type Point,
} from './project';
import { assemble, dotBounds, renderLayer } from './scene';
import { keyOf, listDrafts, saveDraft, type Draft } from './storage';
import c from './Studio.module.css';

const tools = {
  crystal: ['Crystal', Jewel, 'Fråga Crystal'],
  projects: ['Projekt', FolderOpen, 'Mina projekt'],
  garment: ['Plagg', Shirt, 'Garderob'],
  reference: ['Egen bild', ImagePlus, 'Bild till strass'],
  image: ['AI-bild', Sparkles, 'Motivateljén'],
  library: ['Bibliotek', LibraryBig, 'Motivbibliotek'],
  text: ['Text', Type, 'Text på plagget'],
  shapes: ['Former', Shapes, 'Former'],
  draw: ['Rita', Paintbrush, 'Stenpensel'],
  patterns: ['Mönster', Orbit, 'Bygg mönster'],
  stones: ['Stenar', Gem, 'Redigera stenar'],
  arrange: ['Ordna', AlignStartVertical, 'Ordna lager'],
  fabric: ['All-over', Grid2X2, 'Heltäckande strass'],
} as const;
type Tool = keyof typeof tools;
type Transfer = { candidate: Project; separate?: Project; id: string; reason: string };
const getSelected = (p: Project) => p.layers.find((l) => l.side === p.garment.side && !l.hidden)?.id ?? '';
const statusError = 'Kunde inte spara · hämta projektfil';
const narrow = () => window.matchMedia('(max-width: 840px)').matches;
const failure = (e: unknown) => (e instanceof Error ? e.message : 'Kunde inte lägga till motivet.');

function newBack(layers: Layer[]): Project | undefined {
  if (layers.length !== 1 || layers[0].pair) return;
  const l = layers[0];
  for (const size of ['L', 'XL', 'XXL']) {
    const garment = { model: 'boxy', tone: '#16161d', side: 'back' as const, size };
    const { face } = ground(garment);
    const p = add({ format: 'studio3.1', name: projectName(l.name), garment, layers: [] }, [
      { ...l, side: 'back', x: face.x, y: face.y, rotation: 0 },
    ]);
    if (!assemble(p).errors.length) return p;
  }
}
export default function Studio() {
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState(() => historyOf(createProject()));
  const p = history.present;
  const [selected, select] = useState('l1');
  const [tool, setTool] = useState<Tool | null>('reference');
  const [manual, trace] = useState<{
    project: Project;
    id: string;
    tool: Tool | null;
    mode?: 'lasso' | 'sketch';
    points?: Point[];
  }>();
  const mark = manual?.project === p && manual.id === selected && manual.tool === tool ? manual : undefined;
  const tracing = !!mark && !mark.points;
  function beginTrace(mode?: 'lasso' | 'sketch') {
    trace({ project: p, id: selected, tool, mode });
  }
  const [showCrystal, showAssistant] = useState(true);
  function toggleCrystal(enabled: boolean) {
    showAssistant(enabled);
    try {
      localStorage.setItem('studio3.showCrystal', String(enabled));
    } catch {
      tell('Valet gäller tills du stänger sidan.');
    }
  }
  const [request, menu] = useState<IdeaRequest>();
  const [readiness, setReadiness] = useState<{ text: boolean; image: boolean; vision?: boolean } | null>(
    null
  );
  const [draftChange, setDraftChange] = useState<DraftChange>();
  const candidate =
    tool === 'crystal' && draftChange?.source === p && draftChange.selected === selected
      ? draftChange
      : undefined;
  const proposal = candidate?.proposal;
  const show = candidate?.original ? undefined : proposal;
  const canvasProject = show?.p ?? p;
  const otherFace =
    proposal && candidate?.viewing !== canvasProject.garment.side ? candidate?.viewing : undefined;
  const projected = useMemo(
    () =>
      otherFace
        ? { ...canvasProject, garment: { ...canvasProject.garment, side: otherFace } }
        : canvasProject,
    [canvasProject, otherFace]
  );
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<Record<string, string>>({});
  const messageKey = p.garment.side + '/' + selected;
  const [minimized, minimize] = useState(false);
  const [drawer, showDrawer] = useState(false);
  const [dialog, setDialog] = useState<'look' | 'rotate' | 'review'>();
  const [transfer, offer] = useState<Transfer>();
  const [pen, setPen] = useState<Pen>({
    style: 'smooth',
    ss: 'SS6',
    color: crystal,
    extra: 0,
    erase: false,
    radius: 8,
    pair: false,
  });
  const [zone, setZone] = useState('');
  const [notice, tell] = useState('');
  const [status, setStatus] = useState('Lokalt utkast');
  const [session, start] = useState(0);
  const [frame, setFrame] = useState<{ area: ReturnType<typeof dotBounds>; garment: Garment }>();
  const [drawing, draw] = useState(false);
  const draft = useRef({
    key: '',
    revision: '',
    queue: Promise.resolve(),
    pending: 0,
    saved: undefined as Project | undefined,
  });
  const edited = useRef(false),
    work = useRef(0);
  const panel = useRef<HTMLElement>(null);
  const { zones } = useMemo(() => ground(p.garment), [p.garment]);
  const scene = useMemo(() => assemble(p), [p]);
  const projectedScene = useMemo(
    () => (otherFace ? assemble(projected) : (show?.scene ?? scene)),
    [projected, scene, otherFace, show]
  );
  const l = p.layers.find((item) => item.id === selected && item.side === p.garment.side);
  const active = l?.locked || l?.hidden ? undefined : l;
  const area = zones[zone] ?? zones.mid ?? Object.values(zones)[0];
  const available = useMemo(() => ({ label: area[0], width: area[3], height: area[4] }), [area]);
  const currentRecipe = useMemo(
    () =>
      active?.recipe
        ? cleanRecipe({
            ...active.recipe,
            width: active.width,
            ss: active.ss,
            seed: active.seed,
            budget: active.limit,
            pair: active.pair,
          })
        : undefined,
    [active]
  );

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => tell(''), 4800);
    return () => clearTimeout(t);
  }, [notice]);
  function clearDrawing() {
    setPen((old) => ({ ...old, draft: undefined, protect: false, batch: undefined, axis: 0 }));
  }
  function change(result: Project, id?: string) {
    if (result === p) return;
    if (result.layers.length > 160) {
      tell('Högst 160 lager i ett projekt. Spara en kopia och dela upp arbetet.');
      return;
    }
    if (p.layers !== result.layers || p.garment !== result.garment) {
      try {
        checkEditableProject(result);
      } catch (error) {
        tell(failure(error));
        return;
      }
      const locked = lockedFillError(p, result, scene);
      if (locked) {
        tell(locked);
        return;
      }
    }
    trace(undefined);
    setDraftChange(undefined);
    work.current++;
    edited.current = true;
    if (p.garment !== result.garment) clearDrawing();
    setHistory((h) => commit(h, result));
    if (id !== undefined) select(id);
    else if (!result.layers.find((item) => item.id === selected)) select('');
    return true;
  }
  function open(result: Project, d?: Draft, frameArtwork = false) {
    setFrame(frameArtwork ? { area: dotBounds(assemble(result).dots), garment: result.garment } : undefined);
    trace(undefined);
    setDraftChange(undefined);
    work.current++;
    edited.current = true;
    draft.current = {
      key: d?.key ?? keyOf(),
      revision: d?.revision ?? '',
      queue: Promise.resolve(),
      pending: 0,
      saved: d?.project,
    };
    clearDrawing();
    setHistory(historyOf(result));
    setMessages({});
    select(getSelected(result));
    start((i) => i + 1);
    setStatus(d ? 'Sparat lokalt' : 'Sparar…');
    setZone('');
    offer(undefined);
    setTool(null);
    showDrawer(false);
    draw(false);
  }
  async function openCopy(project: Project, frameArtwork = false) {
    try {
      checkEditableProject(project);
    } catch (error) {
      tell(failure(error));
      return;
    }
    const task = draft.current;
    const version = ++work.current;
    await task.queue;
    if (task !== draft.current || version !== work.current) return;
    if (task.saved !== p) {
      try {
        const saved = await saveDraft(task.key || keyOf(), task.revision, p);
        if (task !== draft.current || version !== work.current) return;
        task.saved = p;
        task.key = saved.key;
        task.revision = saved.revision;
      } catch {
        setDialog(undefined);
        tell('Kunde inte spara originalet. Hämta en projektfil innan du öppnar en kopia.');
        return;
      }
    }
    setDialog(undefined);
    open(project, undefined, frameArtwork);
  }
  const resume = useEffectEvent((d?: Draft) => {
    if (edited.current) return;
    try {
      showAssistant(localStorage.getItem('studio3.showCrystal') !== 'false');
    } catch {
      /* Storage unavailable. */
    }
    if (d) {
      open(d.project, d);
      if (!narrow()) setTool('reference');
    } else if (narrow()) setTool(null);
  });
  useEffect(() => {
    let ignore = false;
    listDrafts()
      .then((rows) => {
        if (!ignore) resume(rows[0]);
      })
      .catch(() => {
        if (!ignore) setStatus(statusError);
      })
      .finally(() => {
        if (!ignore) setReady(true);
      });
    return () => {
      ignore = true;
    };
  }, []);
  useEffect(() => {
    if (!edited.current) return;
    const task = draft.current;
    if (!task.key) task.key = keyOf();
    task.pending++;
    task.queue = task.queue
      .then(async () => {
        if (task.saved === p) {
          if (task === draft.current && task.pending === 1) setStatus('Sparat lokalt');
          return;
        }
        if (task === draft.current) setStatus('Sparar…');
        const saved = await saveDraft(task.key, task.revision, p);
        if (task === draft.current) {
          if (task.pending === 1) setStatus('Sparat lokalt');
          if (saved.key !== task.key) tell('Projektet ändrades i en annan flik. En egen kopia är sparad.');
        }
        task.key = saved.key;
        task.revision = saved.revision;
        task.saved = p;
      })
      .catch(() => {
        if (task === draft.current && task.pending === 1) setStatus(statusError);
      })
      .finally(() => {
        task.pending--;
      });
  }, [p, session]);
  useEffect(() => {
    function pending(e: BeforeUnloadEvent) {
      if (edited.current && (draft.current.pending || draft.current.saved !== p)) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener('beforeunload', pending);
    return () => window.removeEventListener('beforeunload', pending);
  }, [p]);
  function choose(t: Tool | null) {
    trace(undefined);
    if (drawing && t !== 'draw') clearDrawing();
    setDraftChange(undefined);
    minimize(false);
    setTool(t);
    showDrawer(false);
    draw(t === 'draw');
    if (t === 'image' || t === 'reference') menu((r) => ({ mode: t, version: (r?.version ?? 0) + 1 }));
    if (panel.current) panel.current.scrollTop = 0;
  }
  function ask(id?: string) {
    if (!showCrystal) return;
    if (id) select(id);
    if (tool === 'crystal' && (!id || id === selected) && !candidate?.tracing) {
      minimize(false);
      showDrawer(false);
      panel.current?.scrollTo({ top: 0 });
    } else choose('crystal');
    requestAnimationFrame(() => document.getElementById('crystal-message')?.focus({ preventScroll: true }));
  }
  function openFromCrystal(dest: Destination, prompt?: string, file?: File, style?: IdeaRequest['style']) {
    if (dest === 'lettering') return choose('text');
    if (dest === 'preview' || dest === 'review') {
      if (proposal) {
        tell('Använd eller avbryt förslaget innan du går vidare.');
        return;
      }
      setDialog(dest === 'preview' ? 'look' : 'review');
      return;
    }
    if (['image', 'reference', 'text', 'motif', 'inspiration'].includes(dest)) {
      const target = dest === 'reference' ? 'reference' : dest === 'inspiration' ? 'library' : 'image';
      setTool(target);
      showDrawer(false);
      draw(false);
      setDraftChange(undefined);
      minimize(false);
      menu((r) => ({
        mode: dest as IdeaRequest['mode'],
        version: (r?.version ?? 0) + 1,
        prompt,
        file,
        style,
      }));
      if (panel.current) panel.current.scrollTop = 0;
    } else choose(dest as Tool);
  }
  function inspect() {
    if (drawing) clearDrawing();
    showDrawer(true);
    if (narrow()) setTool(null);
    draw(false);
  }
  function remove() {
    if (active) change({ ...p, layers: p.layers.filter((it) => it !== active) }, '');
  }
  function copy() {
    if (!l) return;
    const { height } = renderLayer(l, scene.face);
    const result = add(p, [
      {
        ...l,
        name: l.name.slice(0, 270) + ' · kopia',
        hidden: false,
        locked: false,
        y: l.kind === 'fabric' ? l.y : l.y + height + 8,
      },
    ]);
    change(result, result.layers.at(-1)!.id);
  }
  function travel(back: boolean) {
    trace(undefined);
    setDraftChange(undefined);
    const h = back ? past(history) : next(history);
    if (h === history) return;
    work.current++;
    clearDrawing();
    setHistory(h);
    if (!h.present.layers.some((layer) => layer.id === selected && layer.side === h.present.garment.side))
      select(getSelected(h.present));
  }
  const keyPress = useEffectEvent((e: KeyboardEvent) => {
    if (
      !e.defaultPrevented &&
      !document.querySelector('dialog[open]') &&
      (e.metaKey || e.ctrlKey) &&
      showCrystal &&
      e.key.toLowerCase() === 'k'
    ) {
      e.preventDefault();
      ask();
      return;
    }
    if (
      e.defaultPrevented ||
      document.querySelector('dialog[open]') ||
      (e.target as HTMLElement).closest('textarea,input,select,[contenteditable=true]')
    )
      return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mark && e.key === 'Escape') {
      e.preventDefault();
      trace(undefined);
      return;
    }
    if (mark && ['arrowleft', 'arrowup', 'arrowright', 'arrowdown', 'backspace', 'delete'].includes(key))
      return;
    if (candidate && e.key === 'Escape') {
      e.preventDefault();
      setDraftChange(undefined);
      minimize(false);
      return;
    }
    if (candidate) {
      if (['delete', 'backspace', 'arrowup', 'arrowright', 'arrowdown', 'arrowleft'].includes(key))
        e.preventDefault();
      return;
    }
    if (drawing && (pen.draft || pen.tool === 'seam')) {
      if (key === 'escape') {
        e.preventDefault();
        if (pen.draft) clearDrawing();
        else choose(null);
      } else if (
        ['delete', 'backspace', 'arrowup', 'arrowright', 'arrowdown', 'arrowleft'].includes(key) ||
        (mod && key === 'd')
      ) {
        e.preventDefault();
      } else if (mod && key === 'z') {
        e.preventDefault();
        if (pen.draft) clearDrawing();
        else travel(!e.shiftKey);
      }
      return;
    }
    if (mod && key === 'z') {
      e.preventDefault();
      travel(!e.shiftKey);
    } else if (mod && key === 'd') {
      e.preventDefault();
      copy();
    } else if (key === 'escape') {
      choose(null);
    } else if (active && ['delete', 'backspace'].includes(key)) {
      e.preventDefault();
      remove();
    } else if (
      active &&
      active.kind !== 'fabric' &&
      key.startsWith('arrow') &&
      !(e.target as HTMLElement).closest('button')
    ) {
      e.preventDefault();
      const d = e.shiftKey ? 10 : 1;
      change(
        alter(p, active.id, {
          x: active.x + (key === 'arrowright' ? d : key === 'arrowleft' ? -d : 0),
          y: active.y + (key === 'arrowdown' ? d : key === 'arrowup' ? -d : 0),
        })
      );
    }
  });
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyPress(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);
  function place(layer: Layer, onPath = false, guideId?: string, source?: Layer) {
    if (
      guideId &&
      (!onPath ||
        !p.layers.some(
          (l) =>
            l === source &&
            l.id === guideId &&
            l.kind === 'stroke' &&
            !l.hidden &&
            !l.locked &&
            !l.pair &&
            l.side === p.garment.side
        ))
    ) {
      tell('Linjen har ändrats. Välj ett synligt, olåst penseldrag på den här sidan.');
      return;
    }
    const result = add(guideId ? alter(p, guideId, { hidden: true }) : p, [
      { ...layer, x: onPath ? layer.x : area[1], y: onPath ? layer.y : area[2], side: p.garment.side },
    ]);
    finish(result, result.layers.at(-1)!.id);
  }
  function finish(candidate: Project, id: string, single = true) {
    const result = assemble(candidate);
    if (single && result.issueIds.has(id)) {
      const layer = candidate.layers.find((a) => a.id === id)!;
      const separate = newBack([layer]);
      if (separate) {
        offer({ candidate, id, separate, reason: result.errors.join(' ') });
        return;
      }
    }
    if (!change(candidate, id)) return;
    if (narrow()) choose(null);
    tell(result.errors.length ? result.errors[0] : 'Motivet är på plagget. Dra det till rätt plats.');
  }
  async function apply(items: IdeaItem[], action: 'add' | 'replace') {
    const version = ++work.current;
    const target = action === 'replace' ? active : undefined;
    if (!items.length || (action === 'replace' && !target)) return;
    try {
      const candidate = await applyIdeas(p, items, target, zone || undefined);
      if (work.current !== version) {
        tell('Projektet har ändrats. Lägg till motivet igen.');
        return;
      }
      finish(candidate, target?.id ?? candidate.layers[p.layers.length].id, items.length === 1);
    } catch (e) {
      tell(failure(e));
    }
  }
  function side(side: Garment['side']) {
    if (side === p.garment.side) return;
    const updated = { ...p, garment: { ...p.garment, side } };
    setZone('');
    change(updated, getSelected(updated));
  }
  const under = tool === 'image' || tool === 'reference' || tool === 'library';
  const review = () => openFromCrystal('review');
  function locate(face: Garment['side'], id?: string) {
    setDialog(undefined);
    choose(null);
    side(face);
    if (id && p.layers.some((a) => a.side === face && a.id === id)) select(id);
    if (id && narrow()) showDrawer(true);
  }
  return (
    <main className={c.studio} lang="sv" aria-busy={!ready} inert={!ready} id="main-content" tabIndex={-1}>
      <header className={c.head}>
        <button
          className={c.brand}
          title="Mina projekt"
          aria-label="Mina projekt"
          onClick={() => choose('projects')}
        >
          <Gem size={23} />
        </button>
        <span className={c.version}>Studio 3.0</span>
        <input
          className={c.name}
          aria-label="Projektnamn"
          value={p.name}
          onChange={(e) => change({ ...p, name: e.target.value })}
          onBlur={() => {
            if (p.name !== projectName(p.name)) change({ ...p, name: projectName(p.name) });
          }}
          maxLength={72}
        />
        <button className={c.saved} data-error={status === statusError} onClick={() => choose('projects')}>
          {status === statusError ? <AlertTriangle size={16} /> : <Check size={16} />}
          {status}
        </button>
        <div className={c.row}>
          <button
            className={c.icon}
            aria-label="Ångra"
            title="Ångra · ⌘Z"
            disabled={!history.past.length}
            onClick={() => travel(true)}
          >
            <Undo2 />
          </button>
          <button
            className={c.icon}
            aria-label="Gör om"
            title="Gör om · ⇧⌘Z"
            disabled={!history.next.length}
            onClick={() => travel(false)}
          >
            <Redo2 />
          </button>
        </div>
        <div className={c.spacer} />
        <button className={c.ai} aria-label="Skapa med AI" onClick={() => choose('image')}>
          <Sparkles size={17} />
          <span>Skapa med AI</span>
        </button>
        <button
          className={c.secondary}
          aria-label="Förhandsvisa"
          title="Förhandsvisa i foto eller 3D"
          onClick={() => openFromCrystal('preview')}
        >
          <Eye size={17} />
          <span>Foto & 3D</span>
        </button>
        <button className={c.primary} aria-label="Exportera" onClick={review}>
          <Download size={16} />
          <span>Exportera</span>
        </button>
      </header>
      <div className={c.body} data-open={!!tool}>
        <nav className={c.tools} aria-label="Verktyg">
          {(Object.keys(tools) as Tool[]).map((key) => {
            if (key === 'crystal' && !showCrystal) return null;
            const [label, Icon] = tools[key];
            return (
              <button
                key={key}
                title={key === 'crystal' ? 'Fråga Crystal · ⌘K' : undefined}
                data-crystal={key === 'crystal'}
                aria-pressed={tool === key}
                onClick={() => choose(tool === key ? null : key)}
              >
                <Icon size={20} />
                {label}
              </button>
            );
          })}
          <button className={c.mobile} aria-pressed={drawer} onClick={inspect}>
            <Layers size={20} />
            Lager
          </button>
        </nav>
        <aside
          data-pen={tool === 'draw'}
          data-minimized={
            tracing || (tool === 'crystal' && (candidate?.tracing || (!!proposal && minimized)))
          }
          ref={panel}
          className={c.panel}
          hidden={!tool}
          id="studio-tool-panel"
          aria-label="Verktygspanel"
        >
          <div className={c.title}>
            <h2>{tool ? tools[tool][2] : ''}</h2>
            <button className={c.icon} aria-label="Stäng verktyg" onClick={() => choose(null)}>
              <X />
            </button>
          </div>
          {tool === 'crystal' && (
            <>
              {proposal && (
                <button className={c.mobileCompare} onClick={() => minimize(true)}>
                  Se förslaget på plagget
                </button>
              )}
              <Crystal
                key={[session, selected, p.garment.side].join()}
                p={p}
                id={selected}
                scene={scene}
                zone={zone}
                onThinking={setThinking}
                text={messages[messageKey] ?? ''}
                write={(value) => setMessages((m) => ({ ...m, [messageKey]: value }))}
                draft={candidate}
                status={readiness}
                update={(d) => {
                  minimize(false);
                  setDraftChange(d);
                }}
                apply={(q) => {
                  if (q === proposal && !q.blocked && change(q.p, q.id) && candidate?.whole)
                    setFrame(undefined);
                }}
                undo={() => travel(true)}
                canUndo={history.past.length > 0}
                navigate={openFromCrystal}
              />
            </>
          )}
          <div hidden={!under}>
            <IdeasPanel
              mode={tool === 'library' ? 'library' : 'ideas'}
              initialMode="reference"
              menuRequest={request}
              onStatus={setReadiness}
              onModeChange={(mode) =>
                setTool((prev) =>
                  prev === 'library' || prev === 'reference' || prev === 'image'
                    ? mode === 'reference'
                      ? 'reference'
                      : 'image'
                    : prev
                )
              }
              available={available}
              selected={active?.name}
              selectedRecipe={currentRecipe}
              libraryContext={{ p, active, zone }}
              onTechnique={place}
              onApply={apply}
            />
          </div>
          {tool === 'projects' && (
            <>
              <label className={c.assistantToggle}>
                <input
                  type="checkbox"
                  checked={showCrystal}
                  onChange={(e) => toggleCrystal(e.target.checked)}
                />
                Visa Crystal på arbetsytan
              </label>
              <div className={c.demo}>
                <button className={c.secondary} onClick={() => void openCopy(techniqueProject(), true)}>
                  <Jewel size={17} />
                  Prova sex stenfyllningar
                </button>
                <p>
                  Öppna ett eget exempel med sex cirklar på 60 mm. Jämför ringar, spiral och blandade
                  storlekar.
                </p>
              </div>
              <Projects p={p} open={open} />
            </>
          )}
          {tool === 'garment' && (
            <Wardrobe
              rotate={() => setDialog('rotate')}
              p={p}
              change={change}
              zone={zone}
              setZone={setZone}
            />
          )}
          {tool === 'shapes' && <ShapeChooser place={place} />}
          {tool === 'text' && <TextForm project={p} done={place} />}
          {tool === 'draw' && (
            <>
              <Draw
                pen={pen}
                set={setPen}
                finish={() => choose(null)}
                paint={() => setTool(null)}
                p={p}
                scene={scene}
                selected={selected}
                change={change}
                notice={tell}
                describeSeam={
                  !showCrystal
                    ? undefined
                    : () => {
                        setMessages((m) => ({
                          ...m,
                          [messageKey]: m[messageKey] || 'Skapa två rader kristaller längs yttersömmen',
                        }));
                        ask();
                      }
                }
              />
            </>
          )}
          {tool === 'arrange' && (
            <LayoutPanel
              key={[session, selected, p.garment.side].join()}
              p={p}
              scene={scene}
              id={selected}
              change={change}
            />
          )}
          {tool === 'stones' && (
            <StoneTools
              key={[session, selected, p.garment.side].join()}
              p={p}
              scene={scene}
              id={selected}
              change={change}
              region={mark?.points}
              tracing={tracing}
              onTrace={() => beginTrace()}
              clearTrace={() => trace(undefined)}
            />
          )}
          {tool === 'patterns' && (
            <PatternPanel
              key={[session, selected, p.garment.side].join()}
              p={p}
              id={selected}
              zone={zone}
              change={(project, id) => {
                const ok = change(project, id);
                if (ok) setFrame(undefined);
                return ok;
              }}
              region={mark?.points}
              tracing={tracing}
              traceMode={mark?.mode}
              onTrace={beginTrace}
              clearTrace={() => trace(undefined)}
            />
          )}
          {tool === 'fabric' && (
            <Fabric
              p={p}
              change={(proj, id) => {
                change(proj, id);
                if (narrow()) choose(null);
              }}
            />
          )}
        </aside>
        <Canvas
          wardrobe={tool === 'garment'}
          key={[session, p.garment.model, p.garment.side, p.garment.size].join()}
          project={projected}
          overview={candidate?.traceMode ? p : candidate?.whole ? proposal?.p : undefined}
          frame={
            frame &&
            frame.garment.model === p.garment.model &&
            frame.garment.size === p.garment.size &&
            frame.garment.side === p.garment.side
              ? frame.area
              : undefined
          }
          scene={projectedScene}
          selected={otherFace ? '' : (show?.id ?? selected)}
          ask={showCrystal ? ask : undefined}
          companion={
            showCrystal && (
              <Companion
                open={tool === 'crystal' && !minimized}
                busy={thinking}
                blocked={!!proposal?.blocked}
                review={!!proposal}
                compact={drawing || minimized}
                activate={() => ask()}
              />
            )
          }
          region={mark?.points ?? candidate?.region}
          traceMode={mark?.mode ?? candidate?.traceMode}
          lasso={
            tracing && mark
              ? (points) => trace({ ...mark, points })
              : candidate?.tracing
                ? (region) => setDraftChange({ source: p, selected, region, traceMode: candidate.traceMode })
                : undefined
          }
          preview={proposal ? (show ? 'proposal' : 'original') : undefined}
          select={select}
          change={change}
          side={proposal && candidate ? (viewing) => setDraftChange({ ...candidate, viewing }) : side}
          pen={drawing ? pen : undefined}
          setPen={setPen}
          zone={zone}
          notice={tell}
          inspect={inspect}
        />
        {tracing && (
          <button className={c.miniAction} onClick={() => trace(undefined)}>
            Avbryt markering
          </button>
        )}
        {candidate?.tracing && (
          <button className={c.miniAction} onClick={() => setDraftChange(undefined)}>
            Avbryt markering
          </button>
        )}
        {proposal && minimized && (
          <button className={c.miniAction} onClick={() => ask()}>
            Tillbaka till Crystal
          </button>
        )}
        <div className={c.inspector} data-show={drawer} inert={!!candidate}>
          <Inspector
            key={session}
            p={candidate?.whole ? projected : p}
            scene={candidate?.whole ? projectedScene : scene}
            id={candidate?.whole ? (otherFace ? '' : (show?.id ?? selected)) : selected}
            select={select}
            change={change}
            close={() => showDrawer(false)}
            copy={copy}
            remove={remove}
            review={review}
          />
        </div>
      </div>
      {drawing && !tool && (
        <button className={c.finish} onClick={() => choose(pen.draft ? 'draw' : null)}>
          {pen.draft ? 'Visa ritverktygen' : 'Klar med penseln'}
        </button>
      )}
      <footer className={c.foot}>
        <button onClick={() => choose('garment')}>
          <Shirt size={15} />
          {models[p.garment.model][0]} · {p.garment.size}
          <ChevronRight size={14} />
        </button>
        <span>
          {projected.garment.photos?.[projected.garment.side] || projected.garment.measurement
            ? 'Egna mått'
            : 'Uppskattade mått'}{' '}
          · {nice(projectedScene.face.w, 0)} × {nice(projectedScene.face.h, 0)} mm
        </span>
        <div className={c.spacer} />
        <button className={c.layers} onClick={inspect}>
          <Layers size={15} />
          Lager
        </button>
        <button data-error={!!projectedScene.errors.length} onClick={review}>
          {projectedScene.errors.length ? (
            <>
              <AlertTriangle size={15} />
              Kontrollera placering
            </>
          ) : (
            <>
              <Gem size={15} />
              {nice(projectedScene.dots.length)} stenar
            </>
          )}
          <ChevronRight size={14} />
        </button>
      </footer>
      {notice && (
        <div className={c.toast} role="status" onClick={() => tell('')}>
          {notice}
        </div>
      )}
      {dialog && (
        <Modal
          wide
          title={
            dialog !== 'review' ? 'Förhandsvisning · ' + models[p.garment.model][0] : 'Kontroll och export'
          }
          close={() => setDialog(undefined)}
        >
          {dialog !== 'review' ? (
            <Look p={p} scene={scene} initial3d={dialog === 'rotate'} />
          ) : (
            <Review p={p} scene={scene} change={change} onLocate={locate} onCopy={openCopy} />
          )}
        </Modal>
      )}
      {transfer && (
        <Modal title="Behåll motivets storlek" close={() => offer(undefined)}>
          <div className={c.stack}>
            <p>{transfer.reason}</p>
            {transfer.separate && (
              <>
                <p>
                  Motivet får plats på ryggen av en oversize T-shirt i {transfer.separate.garment.size}. Det
                  nuvarande projektet ligger kvar under Projekt.
                </p>
                <button className={c.primary} onClick={() => open(transfer.separate!)}>
                  Öppna på ny T-shirt
                </button>
              </>
            )}
            <button
              className={c.secondary}
              onClick={() => {
                change(transfer.candidate, transfer.id);
                offer(undefined);
                if (narrow()) choose(null);
              }}
            >
              Placera här och justera själv
            </button>
            <button className={c.link} onClick={() => offer(undefined)}>
              Tillbaka till förslaget
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
