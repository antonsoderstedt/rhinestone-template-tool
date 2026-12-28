'use client';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  AlignStartVertical,
  AlertTriangle,
  Blocks,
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
  Search,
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
import { arrange, groupMembers, movable } from './layout/arrange';
import Toolbar, { type Proof } from './toolbar/Toolbar';
import { letterEditIssue } from './letterAdjust';
import { editDrawing } from './drawing/model';
import ToolFinder from './ToolFinder';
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
import type { Readiness } from './ideas/Preview';
import { lockedFillError } from './changeGuard';
import { applyIdeas } from './apply';
import { cleanRecipe } from '../../studio2/atelierRecipes';
import { garmentName, ground, type Garment } from './preview/ground';
import garmentStyles from './profile/Garments.module.css';
import {
  add,
  alter,
  commit,
  checkEditableProject,
  fitsProjectFile,
  createProject,
  crystal,
  historyOf,
  next,
  nice,
  parseProject,
  past,
  projectName,
  type Layer,
  type Project,
  type Point,
} from './project';
import { assemble, dotBounds, renderLayer } from './scene';
import { keyOf, listDrafts, saveDraft, type Draft } from './storage';
import { copyDraft, useArchive } from './profile/LocalCopies';
import c from './Studio.module.css';
import w from './Workshop.module.css';
import RepeatPanel from './repeat/RepeatPanel';
import AlphabetPanel from './alphabets/AlphabetPanel';
import ManualReview from './crystal/ManualReview';
import { CutProfileProvider } from './production/CutProfile';
import type { LetterDesign } from './alphabets/data';
import RegistrationPanel from './registration/RegistrationPanel';
import PartsPanel from './parts/PartsPanel';
import SourcesPanel from './sources/SourcesPanel';
import CurvedPanel from './curved/CurvedPanel';

const tools = {
  crystal: ['Crystal', Jewel, 'Fråga Crystal'],
  projects: ['Projekt', FolderOpen, 'Mina projekt'],
  garment: ['Plagg', Shirt, 'Garderob'],
  reference: ['Egen bild', ImagePlus, 'Bild till strass'],
  repeat: ['Mönsterdel', Blocks, 'Mönsterdelar & rader'],
  alphabets: ['Alfabet', Type, 'Strasstypsnitt'],
  parts: ['Plaggdelar', Shirt, 'Plaggdelar'],
  registration: ['Passning', AlignStartVertical, 'Strass & vinyl'],
  sources: ['Tekniker', LibraryBig, 'Teknikbibliotek'],
  curved: ['Välvda ytor', Orbit, 'Välvda ytor & pärlor'],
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
const workshop = ['repeat', 'alphabets', 'parts', 'registration', 'sources', 'curved'] as const;
const inWorkshop = (t: Tool | null) => workshop.some((k) => k === t);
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
  const archiveFailed = useArchive();
  const [projectKey, setProjectKey] = useState('');
  const [ready, setReady] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [history, setHistory] = useState(() => historyOf(createProject()));
  const p = history.present;
  const [selected, setSelected] = useState('l1');
  const [picks, setPicks] = useState<string[]>();
  const [letters, editLetters] = useState(false);
  const [proof, preview] = useState<Proof>();
  const [collapsed, hideLayers] = useState(false);
  const [desktop, wide] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1131px)');
    const resize = () => wide(media.matches);
    resize();
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  function select(id: string) {
    setSelected(id);
    setPicks(undefined);
    editLetters(false);
  }
  function pickMany(ids: string[]) {
    const next = Array.from(new Set(ids)).filter((id) => p.layers.some((l) => l.id === id && movable(p, l)));
    setSelected(next[0] ?? '');
    setPicks(next);
    editLetters(false);
  }
  function toggleSelection(id: string) {
    pickMany(selectedIds.includes(id) ? selectedIds.filter((v) => v !== id) : [...selectedIds, id]);
  }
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
  const [readiness, setReadiness] = useState<Readiness>(null);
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
  const [profileTab, showProfile] = useState<boolean>();
  const [finder, showFinder] = useState(false);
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
  const [textDraft, remember] = useState<{ session: number; word: string; letters?: LetterDesign }>();
  const pendingWord = textDraft?.session === session ? textDraft : undefined;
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
  const selectedIds = useMemo(() => {
    if (!l) return [];
    if (!movable(p, l)) return [l.id];
    const group = picks ?? groupMembers(p, l.id);
    return [
      l.id,
      ...group.filter((v) => v !== l.id && p.layers.some((item) => item.id === v && movable(p, item))),
    ];
  }, [l, p, picks]);
  const chosen = useMemo(
    () => selectedIds.map((id) => p.layers.find((item) => item.id === id)!),
    [p, selectedIds]
  );
  const letterMode =
    letters && selectedIds.length === 1 && !letterEditIssue(active) && !candidate && !mark && !drawing;
  const visibleProof =
    proof?.source === p && proof.selection === selectedIds.join(',') && !candidate && !mark && !drawing
      ? proof
      : undefined;
  const expanded = desktop ? !collapsed : drawer;
  function closeInspector() {
    if (desktop) hideLayers(true);
    showDrawer(false);
  }
  function editSelected() {
    if (drawing) {
      setTool('draw');
      return;
    }
    if (selectedIds.length > 1) return choose('arrange');
    if (l?.letterDesign) return choose('alphabets');
    if (l?.drawing) {
      choose('draw');
      setPen(editDrawing(pen, l));
      return;
    }
    if (l?.repeat) return choose('repeat');
    if (l?.kind === 'dots' && !l.pattern) return choose('stones');
    inspect();
    requestAnimationFrame(() =>
      document
        .getElementById('studio3-properties')
        ?.querySelector('section')
        ?.scrollIntoView({ block: 'start' })
    );
  }
  function toggleLetters() {
    if (!letterMode && narrow()) choose(null);
    showDrawer(false);
    editLetters(!letterMode);
  }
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
    if (result.name !== p.name && !fitsProjectFile(result)) {
      tell('Projektet skulle bli större än 25 MB. Korta namnet eller dela upp arbetet.');
      return;
    }
    if (result.layers.length > 160) {
      tell('Högst 160 lager i ett projekt. Spara en kopia och dela upp arbetet.');
      return;
    }
    if (
      p.layers !== result.layers ||
      p.garment !== result.garment ||
      p.panels !== result.panels ||
      p.registration !== result.registration ||
      p.curved !== result.curved
    ) {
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
    setProjectKey(draft.current.key);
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
  async function openCopy(project: Project, frameArtwork = false, existing?: Draft, saveExample = true) {
    // The previous canvas stays mounted until the new draft has committed.
    // A fast rename here would otherwise modify the previous project.
    if (switching) return;
    setSwitching(true);
    try {
      await switchProject(project, frameArtwork, existing, saveExample);
    } finally {
      setSwitching(false);
    }
  }
  async function switchProject(
    project: Project,
    frameArtwork: boolean,
    existing: Draft | undefined,
    saveExample: boolean
  ) {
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
    if (task.saved !== p && (edited.current || saveExample)) {
      try {
        const saved = await saveDraft(task.key || keyOf(), task.revision, p);
        copyDraft(saved);
        if (task !== draft.current || version !== work.current) return;
        task.saved = p;
        task.key = saved.key;
        setProjectKey(saved.key);
        task.revision = saved.revision;
      } catch {
        setDialog(undefined);
        offer(undefined);
        tell('Kunde inte spara originalet. Hämta en projektfil innan du byter projekt.');
        return;
      }
    }
    setDialog(undefined);
    if (existing && existing.key === task.key && existing.revision !== task.revision) {
      tell('Du arbetar redan med en nyare version av projektet.');
      return;
    }
    // Commit a new draft before replacing the canvas and its undo history.
    // A full disk or a denied IndexedDB transaction must leave the work open.
    if (!existing) {
      try {
        existing = await saveDraft(keyOf(), '', project);
        copyDraft(existing);
      } catch {
        if (task === draft.current && version === work.current)
          tell('Kunde inte spara det nya projektet lokalt. Ditt nuvarande projekt är kvar.');
        return;
      }
      if (task !== draft.current || version !== work.current) return;
    }
    open(project, existing, frameArtwork);
  }
  const resume = useEffectEvent((rows: Draft[] | undefined) => {
    if (edited.current) return;
    let assistantVisible = true;
    try {
      assistantVisible = localStorage.getItem('studio3.showCrystal') !== 'false';
      showAssistant(assistantVisible);
    } catch {
      /* Storage unavailable. */
    }
    const params = new URLSearchParams(location.search);
    const key = params.get('project');
    const requested = params.get('tool');
    if (!rows) {
      setStatus(statusError);
      tell('Kunde inte läsa lokala projekt. Tillåt lagring i webbläsaren och ladda om sidan.');
      // Keep an explicit project URL intact for a retry. Standalone tools can still open.
      if (key !== null || !requested) {
        choose('projects');
        return;
      }
    }
    const d = key === null ? rows?.[0] : rows?.find((row) => row.key === key);
    if (key !== null && !d) {
      choose('projects');
      tell('Projektet finns inte i den här webbläsaren. Välj ett lokalt projekt eller öppna en fil.');
      return;
    }
    if (d) {
      try {
        parseProject(JSON.stringify(d.project));
        open(d.project, d);
      } catch {
        choose('projects');
        tell('Utkastet kunde inte läsas. Välj ett annat projekt eller en säkerhetskopia.');
        return;
      }
      if (!narrow()) setTool('reference');
    } else if (narrow()) setTool(null);
    if (requested === 'profile-export' || requested === 'profile-import') {
      choose('projects');
      showProfile(requested === 'profile-import');
    } else if (requested === 'inspiration' || requested === 'motif' || requested === 'preview') {
      openFromCrystal(requested);
    } else if (requested === 'crystal' && !assistantVisible) {
      choose('projects');
      tell('Crystal är dold. Aktivera Visa Crystal på arbetsytan för att öppna henne.');
    } else if (requested && Object.hasOwn(tools, requested)) {
      // The first Crystal conversation needs a draft key before the ready render.
      choose(requested as Tool, !!rows);
    }
    if (key !== null || requested) {
      const url = new URL(location.href);
      url.searchParams.delete('project');
      url.searchParams.delete('tool');
      window.history.replaceState(window.history.state, '', url);
    }
  });
  useEffect(() => {
    let ignore = false;
    listDrafts()
      .catch(() => undefined)
      .then((rows) => {
        if (!ignore) resume(rows);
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
        copyDraft(saved);
        if (task === draft.current) {
          setProjectKey(saved.key);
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
  function choose(t: Tool | null, canStartDraft = ready && status !== statusError) {
    if (t === 'crystal' && !draft.current.key && canStartDraft) {
      draft.current.key = keyOf();
      setProjectKey(draft.current.key);
      edited.current = true;
      start((i) => i + 1);
    }
    trace(undefined);
    editLetters(false);
    if (drawing && t !== 'draw') clearDrawing();
    setDraftChange(undefined);
    minimize(false);
    setTool(t);
    showDrawer(false);
    draw(t === 'draw');
    if (t === 'library') menu((r) => (r?.mode === 'inspiration' ? undefined : r));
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
    if (drawing && pen.draft) {
      tell('Avsluta ritningen eller avbryt den först.');
      return;
    }
    hideLayers(false);
    editLetters(false);
    if (drawing) clearDrawing();
    showDrawer(true);
    if (narrow()) setTool(null);
    draw(false);
  }
  function remove() {
    if (l && !l.locked) change({ ...p, layers: p.layers.filter((it) => !selectedIds.includes(it.id)) }, '');
  }
  function copy() {
    if (!l) return;
    if (selectedIds.length > 1) {
      const copies = p.layers
        .filter((it) => selectedIds.includes(it.id))
        .map((it) => ({
          ...it,
          name: it.name.slice(0, 270) + ' · kopia',
          neckLabel: undefined,
          sleeveArc: undefined,
          x: it.x + 10,
          y: it.y + 10,
        }));
      const result = add(p, copies);
      const fresh = result.layers.slice(p.layers.length).map((item) => item.id);
      try {
        const next = chosen.every((a) => a.group && a.group === l.group)
          ? arrange(result, fresh, { type: 'group' })
          : result;
        if (change(next, fresh[0])) setPicks(fresh);
      } catch (error) {
        tell(failure(error));
      }
      return;
    }
    const { height } = renderLayer(l, scene.face);
    const result = add(p, [
      {
        ...l,
        name: l.name.slice(0, 270) + ' · kopia',
        neckLabel: undefined,
        sleeveArc: undefined,
        hidden: false,
        locked: false,
        y: l.kind === 'fabric' ? l.y : l.y + height + 8,
      },
    ]);
    change(result, result.layers.at(-1)!.id);
  }
  function travel(back: boolean) {
    if (drawing && pen.draft) {
      clearDrawing();
      return;
    }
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
  function goToTool(destination: string) {
    showFinder(false);
    if (candidate || mark || pen.draft) {
      tell('Avsluta förslaget eller markeringen innan du byter verktyg.');
      return;
    }
    if (destination === 'rotate') return setDialog('rotate');
    if (destination === 'layers') return inspect();
    if (
      destination === 'motif' ||
      destination === 'inspiration' ||
      destination === 'preview' ||
      destination === 'review'
    )
      return openFromCrystal(destination);
    if (Object.hasOwn(tools, destination)) choose(destination as Tool);
  }
  const keyPress = useEffectEvent((e: KeyboardEvent) => {
    if (!ready || switching) return;
    if (letterMode && !(e.metaKey || e.ctrlKey)) return;
    if (
      !e.defaultPrevented &&
      (e.metaKey || e.ctrlKey) &&
      e.key === '/' &&
      !document.querySelector('dialog[open]')
    ) {
      e.preventDefault();
      showFinder(true);
      return;
    }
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
      const x = key === 'arrowright' ? d : key === 'arrowleft' ? -d : 0;
      const y = key === 'arrowdown' ? d : key === 'arrowup' ? -d : 0;
      try {
        change(
          selectedIds.length > 1
            ? arrange(p, selectedIds, { type: 'shift', x, y })
            : alter(p, active.id, { x: active.x + x, y: active.y + y }, false)
        );
      } catch (error) {
        tell(failure(error));
      }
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
  const switchTools = (
    <nav className={w.menu} aria-label="Verkstad">
      {workshop.map((k) => (
        <button key={k} aria-pressed={tool === k} onClick={() => choose(k)}>
          {tools[k][0]}
        </button>
      ))}
    </nav>
  );
  return (
    <CutProfileProvider session={session}>
      <main
        className={c.studio}
        lang="sv"
        aria-busy={!ready || switching}
        inert={!ready || switching}
        id="main-content"
        tabIndex={-1}
      >
        <header className={c.head}>
          <button
            className={c.brand}
            title="Mina projekt"
            aria-label="Mina projekt"
            onClick={() => choose('projects')}
          >
            <Gem size={23} />
          </button>
          <a
            className={c.version}
            href={(process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/workspace'}
            title="Till startsidan och alla verktyg"
          >
            Alla studior
          </a>
          <input
            className={c.name}
            aria-label="Projektnamn"
            disabled={!ready || switching}
            value={p.name}
            onChange={(e) => change({ ...p, name: e.target.value })}
            onBlur={() => {
              if (p.name !== projectName(p.name)) change({ ...p, name: projectName(p.name) });
            }}
            maxLength={72}
          />
          <button
            className={c.saved}
            data-error={status === statusError || archiveFailed}
            onClick={() => choose('projects')}
          >
            {status === statusError || archiveFailed ? <AlertTriangle size={16} /> : <Check size={16} />}
            {archiveFailed && status !== statusError ? 'Kontrollera backup' : status}
          </button>
          <div className={c.row}>
            <button
              className={c.icon}
              aria-label="Ångra"
              title="Ångra · ⌘Z"
              disabled={!history.past.length && !pen.draft}
              onClick={() => travel(true)}
            >
              <Undo2 />
            </button>
            <button
              className={c.icon}
              aria-label="Gör om"
              title="Gör om · ⇧⌘Z"
              disabled={!history.next.length || !!pen.draft}
              onClick={() => travel(false)}
            >
              <Redo2 />
            </button>
          </div>
          <div className={c.spacer} />
          <button
            className={c.icon}
            onClick={() => showFinder(true)}
            aria-label="Hitta verktyg"
            title="Hitta verktyg · ⌘/"
          >
            <Search size={18} />
          </button>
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
        <div className={c.body} data-open={!!tool} data-collapsed={collapsed}>
          <nav className={c.tools} aria-label="Verktyg">
            {(
              [
                'crystal',
                'projects',
                'garment',
                'shapes',
                'reference',
                'text',
                'draw',
                'library',
                'image',
                'stones',
                'patterns',
                'fabric',
                'arrange',
                'repeat',
              ] as Tool[]
            ).map((key) => {
              if (key === 'crystal' && !showCrystal) return null;
              if (inWorkshop(key) && key !== 'repeat') return null;
              const current =
                key === 'repeat'
                  ? inWorkshop(tool) && tool !== 'alphabets'
                  : key === 'text'
                    ? tool === 'text' || tool === 'alphabets'
                    : tool === key;
              const [label, Icon] = tools[key];
              return (
                <button
                  key={key}
                  title={key === 'crystal' ? 'Fråga Crystal · ⌘K' : undefined}
                  data-crystal={key === 'crystal'}
                  data-break={['shapes', 'stones', 'arrange'].includes(key)}
                  aria-pressed={current}
                  onClick={() => choose(current && tool !== 'alphabets' ? null : key)}
                >
                  <Icon size={20} />
                  {key === 'repeat' ? 'Verkstad' : label}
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
            {tool === 'alphabets' ? (
              <details className={w.switcher}>
                <summary>Verkstad · Byt verktyg</summary>
                {switchTools}
              </details>
            ) : (
              inWorkshop(tool) && switchTools
            )}
            {tool === 'repeat' && (
              <RepeatPanel
                key={[session, selected, p.garment.side].join()}
                p={p}
                id={selected}
                change={change}
              />
            )}
            {tool === 'alphabets' && (
              <AlphabetPanel
                zone={zone}
                draft={pendingWord}
                remember={(letters) => remember({ session, word: letters.word, letters })}
                key={[
                  session,
                  selected,
                  p.garment.side,
                  active?.width,
                  active?.color,
                  JSON.stringify(active?.letterDesign),
                ].join()}
                p={p}
                id={selected}
                change={(next, id) => {
                  if (!change(next, id)) return false;
                  if (narrow()) choose(null);
                  return true;
                }}
              />
            )}
            {tool === 'registration' && (
              <RegistrationPanel key={session} p={p} id={selected} projectKey={projectKey} change={change} />
            )}
            {tool === 'parts' && (
              <PartsPanel
                key={[
                  session,
                  selected,
                  p.garment.side,
                  JSON.stringify(p.panels),
                  JSON.stringify(active?.punch),
                ].join()}
                p={p}
                id={selected}
                change={change}
              />
            )}
            {tool === 'sources' && (
              <SourcesPanel
                key={session}
                open={(candidate) => void openCopy(candidate, true)}
                place={place}
                onReference={() => openFromCrystal('inspiration')}
              />
            )}
            {tool === 'curved' && (
              <CurvedPanel key={[session, JSON.stringify(p.curved)].join()} p={p} change={change} />
            )}
            {tool === 'crystal' && (
              <>
                {proposal && (
                  <button className={c.mobileCompare} onClick={() => minimize(true)}>
                    Se förslaget på plagget
                  </button>
                )}
                <Crystal
                  projectKey={projectKey}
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
                  apply={(q, preview = q) => {
                    if (
                      preview !== proposal ||
                      preview.blocked ||
                      q.p.layers !== preview.p.layers ||
                      q.blocked ||
                      !change(q.p, q.id)
                    )
                      return false;
                    if (candidate?.whole) setFrame(undefined);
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
                <ManualReview
                  key={[session, selected, p.garment.side].join()}
                  p={p}
                  id={selected}
                  scene={scene}
                  apply={(q) => change(q.p, q.id)}
                  locate={locate}
                  review={review}
                />
                <Projects
                  p={p}
                  open={(project, existing) => void openCopy(project, false, existing, false)}
                  copy={openCopy}
                  profile={profileTab}
                  clearProfile={() => showProfile(undefined)}
                />
              </>
            )}
            {tool === 'garment' && (
              <button className={w.jump} onClick={() => choose('parts')}>
                Plaggdelar · passpunkter och ärmbåge
              </button>
            )}
            {tool === 'library' && (
              <button className={w.jump} onClick={() => choose('sources')}>
                Teknikbibliotek · Pinterest och egna källor
              </button>
            )}
            {tool === 'patterns' && (
              <button className={w.jump} onClick={() => choose('repeat')}>
                Egen mönsterdel och rader längs en kurva
              </button>
            )}
            {tool === 'fabric' && (
              <button className={w.jump} onClick={() => choose('parts')}>
                Dela upp fram, bak och ben
              </button>
            )}
            {tool === 'arrange' && active?.punch && (
              <button className={w.jump} onClick={() => choose('parts')}>
                Redigera skyddsytan
              </button>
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
            {tool === 'text' && (
              <>
                <button className={w.jump} onClick={() => choose('alphabets')}>
                  <strong>Strasstypsnitt</strong>
                  <span>Studio 3 och 2, SVG-schabloner, egna alfabet och klippark →</span>
                </button>
                <h3 className={w.sub}>Vanliga typsnitt</h3>
                <TextForm
                  key={session}
                  project={p}
                  done={place}
                  draft={pendingWord?.word}
                  remember={(word) => remember({ ...pendingWord, session, word })}
                />
              </>
            )}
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
                key={[session, p.garment.side].join()}
                selectedIds={selectedIds}
                pickMany={pickMany}
                toggleSelection={toggleSelection}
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
          <div className={c.workarea}>
            <Toolbar
              key={[session, ...selectedIds, p.garment.side, drawing].join()}
              p={p}
              scene={scene}
              chosen={chosen}
              preview={preview}
              change={change}
              onEdit={editSelected}
              onLetters={toggleLetters}
              letters={letterMode}
              inspect={inspect}
              expanded={expanded}
              toggleLayers={expanded ? closeInspector : inspect}
              blocked={
                mark
                  ? 'Avsluta markeringen på plagget'
                  : candidate
                    ? 'Granska ändringen med Crystal'
                    : undefined
              }
              notice={tell}
              pen={drawing ? pen : undefined}
              setPen={setPen}
            />
            <Canvas
              letterMode={letterMode}
              closeLetters={() => editLetters(false)}
              selectedIds={candidate || mark || visibleProof?.selected ? undefined : selectedIds}
              toggleSelection={candidate || mark || drawing ? undefined : toggleSelection}
              quickActions={
                active && !candidate && !mark && !drawing && !visibleProof
                  ? { copy, remove, edit: editSelected }
                  : undefined
              }
              wardrobe={tool === 'garment'}
              key={[session, p.garment.model, p.garment.side, p.garment.size].join()}
              project={visibleProof?.project ?? projected}
              overview={candidate?.traceMode ? p : candidate?.whole ? proposal?.p : undefined}
              frame={
                frame &&
                frame.garment.model === p.garment.model &&
                frame.garment.size === p.garment.size &&
                frame.garment.side === p.garment.side
                  ? frame.area
                  : undefined
              }
              scene={visibleProof?.scene ?? projectedScene}
              selected={otherFace ? '' : (visibleProof?.selected ?? show?.id ?? selected)}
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
                    ? (region) =>
                        setDraftChange({ source: p, selected, region, traceMode: candidate.traceMode })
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
          </div>
          <div id="studio3-properties" className={c.inspector} data-show={drawer} inert={!!candidate}>
            <Inspector
              selectedIds={candidate ? undefined : selectedIds}
              pickMany={pickMany}
              toggleSelection={toggleSelection}
              openAlphabet={() => choose('alphabets')}
              key={session}
              p={candidate?.whole ? projected : p}
              scene={candidate?.whole ? projectedScene : scene}
              id={candidate?.whole ? (otherFace ? '' : (show?.id ?? selected)) : selected}
              select={select}
              change={change}
              close={closeInspector}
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
            <span className={garmentStyles.active} title={garmentName(p.garment)}>
              {garmentName(p.garment)}
            </span>
            <ChevronRight size={14} />
          </button>
          <span>
            {projected.garment.photos?.[projected.garment.side]
              ? 'Mått för fotot'
              : projected.garment.measurement
                ? 'Egna mått'
                : 'Uppskattade mått'}{' '}
            · {nice(projectedScene.face.w, 1)} × {nice(projectedScene.face.h, 1)} mm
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
        {finder && (
          <Modal title="Hitta verktyg" close={() => showFinder(false)}>
            <ToolFinder go={goToTool} close={() => showFinder(false)} />
          </Modal>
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
              <Review
                p={p}
                projectKey={projectKey}
                scene={scene}
                change={change}
                onLocate={locate}
                onCopy={openCopy}
              />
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
                  <button className={c.primary} onClick={() => void openCopy(transfer.separate!)}>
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
    </CutProfileProvider>
  );
}
