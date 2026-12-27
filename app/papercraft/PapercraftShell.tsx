'use client';

import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Download, Pause, Play, SlidersHorizontal, Shapes } from 'lucide-react';
import { buildPapercraftDesignEntry, makeWorkspaceId, readWorkspaceVault, writeWorkspaceVault } from '../lib/workspaceVault';
import { fillHoles, flipFaces, longestSide, meshOfRecipe, moveBuildPart, reportSolid, resizeBuildPart, rotateBuildPart, simplifyMesh, turnBuildPart, type BuildPart } from '@/src/lib/papercraft-engine';
import { useStudioTheme } from '../lib/studioTheme';
import MobileStudioBar from '../components/MobileStudioBar';
import { LANGUAGE_STORAGE_KEY, translate, useLanguage, useT } from '../lib/i18n';
import { createWorkspaceBackup } from '../lib/workspaceBackup';
import { downloadJson } from '../lib/projectUtils';
import DraftFailure from './DraftFailure';
import ModelPanel from './ModelPanel';
import EditBar from './EditBar';
import { MAX_EDIT_VERTICES, useModelEdit } from './useModelEdit';
import PagesView from './PagesView';
import PapercraftTopbar from './PapercraftTopbar';
import PatternView from './PatternView';
import SettingsPanel from './SettingsPanel';
import { computePapercraft, DEFAULT_SIMPLIFY_FACES, MAX_FACES } from './papercraftCompute';
import { buildCoverContent, coverPageSize } from './papercraftCover';
import { exportBaseName, buildCricutDownload, buildPdfDownload, buildSilhouetteDownload, downloadExportFile } from './papercraftExport';
import { ModelFileError, readModelFile } from './papercraftFiles';
import PaperCheck from './PaperCheck';
import { checkPaper } from './papercraftPreflight';
import { bootPapercraft, mayReplacePapercraft } from './papercraftBoot';
import { addressedDraft, finishLocalModel, readLocalModel, writePapercraftDraft, type PapercraftDraft } from './papercraftDraft';
import { buildPapercraftShareLink, readSharedPapercraft } from './papercraftShare';
import { canSavePapercraft, deserializePapercraft, snapshotText } from './papercraftSnapshot';
import { papercraftReducer, type PapercraftAction, type PapercraftState } from './papercraftState';
import { readPapercraftVersions, recordPapercraftVersion, type PapercraftVersion } from './papercraftVersions';

// three.js is loaded when the 3D view is first opened.
const Model3D = dynamic(() => import('./Model3D'), { ssr: false });
const PartsView3D = dynamic(() => import('./PartsView3D'), { ssr: false });
const EditView3D = dynamic(() => import('./EditView3D'), { ssr: false });

// The initial state is client-only. Read the locale before assigning a persistent project name.
function initialLabel(label: string) {
  try {
    return translate(window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'sv' ? 'sv' : 'en', label);
  } catch {
    return label;
  }
}

const MAX_PROJECT_BYTES = 20 * 1024 * 1024;

function modelAddress(designId: string | null, draftId?: string) {
  const url = new URL(window.location.href);
  url.searchParams.delete('designId');
  url.searchParams.delete('draftId');
  if (designId) url.searchParams.set('designId', designId);
  else if (draftId) url.searchParams.set('draftId', draftId);
  window.history.replaceState(window.history.state, '', url.pathname + url.search);
}

export default function PapercraftShell() {
  const t = useT();
  const sv = useLanguage() === 'sv';
  const [pendingProject, setPendingProject] = useState<{ project: PapercraftState; local?: PapercraftDraft } | null>(null);
  const { theme, toggleTheme } = useStudioTheme();
  const [{ boot, draft }] = useState(() => {
    const draft = addressedDraft(window.location.search);
    const boot = bootPapercraft(window.location.search, readWorkspaceVault(), draft);
    if (boot.from === 'new' || boot.from === 'missing-design') boot.state.projectName = initialLabel(boot.state.projectName);
    return { boot, draft };
  });
  const [state, dispatch] = useReducer(papercraftReducer, boot.state);
  const [activeId, setActiveId] = useState<string | null>(boot.activeId);
  const [localId, setLocalId] = useState(draft?.draftId);
  const [savedText, setSavedText] = useState<string | null>(() => boot.entry ? snapshotText(deserializePapercraft(boot.entry.snapshot)!) : null);
  const [savedAt, setSavedAt] = useState<string | null>(boot.entry?.updatedAt ?? null);
  const [alternative, setAlternative] = useState(boot.alternative);
  const initialText = useMemo(() => snapshotText(boot.state), [boot.state]);
  const previousText = useRef(initialText);
  const expectedDraft = useRef(draft?.activeId === boot.activeId ? draft : null);
  const importId = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [versions, setVersions] = useState<PapercraftVersion[]>(() => (boot.activeId ? readPapercraftVersions(window.localStorage, boot.activeId) : []));
  const [mobilePanel, setMobilePanel] = useState<'none' | 'model' | 'settings'>('none');
  const [importError, setImportError] = useState<string | null>(null);
  const [simplifying, setSimplifying] = useState(false);
  // A saved design named in the address that is not there (deleted here or on another device) says so.
  const [toast, setToast] = useState<string | null>(() => (boot.from === 'missing-design' ? initialLabel('That saved model was not found. It may have been deleted.') : null));
  const [playing, setPlaying] = useState(false);
  /** The part of a model built from parts that is selected in the Build view and in the Model panel. */
  const [buildPartAt, setBuildPart] = useState<number | null>(null);

  // A model built from parts can be edited with the mouse in the Build view.
  const buildParts: BuildPart[] | null = state.source.kind === 'file' && state.source.recipe?.kind === 'parts' ? state.source.recipe.parts : null;
  const buildPart = buildParts && buildPartAt !== null && buildPartAt < buildParts.length ? buildPartAt : null;
  const view = state.view === 'build' && !buildParts ? 'pattern' : state.view;
  const changeBuildParts = useCallback(
    (next: BuildPart[]) => {
      const recipe = { kind: 'parts' as const, parts: next };
      const mesh = meshOfRecipe(recipe);
      if (mesh) dispatch({ type: 'SET_RECIPE', recipe, mesh, sizeMm: longestSide(mesh) });
    },
    [],
  );

  // Only the things that decide the pattern: turning the 3D view or the fold slider never recomputes it.
  const { source, size, paper, pattern, edits, detailPct, layout } = state;
  const input = useMemo(() => ({ source, size, paper, pattern, edits, detailPct, layout }), [source, size, paper, pattern, edits, detailPct, layout]);
  const deferred = useDeferredValue(input);
  const working = deferred !== input;
  const result = useMemo(() => computePapercraft(deferred), [deferred]);
  const run = result.ok ? result.run : null;
  const issue = useMemo(() => run ? checkPaper(run) : null, [run]);
  const busy = working || simplifying;
  const canExport = Boolean(run && !busy && !issue);
  const report = useMemo(() => (run ? reportSolid(run.solid) : null), [run]);
  const edit = useModelEdit({ state, dispatch, solid: run?.solid ?? null, busy: working, active: view === 'edit', notify: setToast });

  // The cover page's words, in the language in use (also shown first in the Pages view).
  const cover = useMemo(
    () => (run && state.cover ? { content: buildCoverContent(run, state.projectName, state.paper.preset, t, state.pattern.numberPartsBy === 'build'), size: coverPageSize(state.paper.preset) } : null),
    [run, state.cover, state.projectName, state.paper.preset, state.pattern.numberPartsBy, t],
  );

  // The design as text: what is saved, compared, kept as a version and put in a link. (The view and the fold amount are not part of it.)
  const currentText = useMemo(
    () => snapshotText({ ...state, view: 'pattern', selectedPartId: null, fold: 1 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.projectName, state.source, state.size, state.paper, state.pattern, state.cover, state.edits, state.layout, state.detailPct, state.colourParts],
  );
  const dirty = activeId === null || currentText !== savedText;
  const canSave = canSavePapercraft(state);

  const downloadProject = () => {
    if (!canSave || new Blob([currentText]).size > MAX_PROJECT_BYTES || !deserializePapercraft(JSON.parse(currentText))) {
      setToast(sv ? 'Förenkla först modellen så att projektfilen kan öppnas igen.' : 'Simplify the model first so the project file can be reopened.');
      return;
    }
    downloadJson(`${exportBaseName(state.projectName)}.papercraft.json`, currentText);
  };
  const [draftFailed, setDraftFailed] = useState(false);
  const untouched = (boot.from === 'new' || boot.from === 'missing-design') && currentText === initialText && !activeId;
  // A parser may finish after a user edit. Decide against the committed workspace at completion.
  const latest = useRef({ state, currentText, dirty, untouched });
  useLayoutEffect(() => {
    latest.current = { state, currentText, dirty, untouched };
  }, [state, currentText, dirty, untouched]);

  const openProject = useCallback((project: PapercraftState, local?: PapercraftDraft) => {
    importId.current++;
    setPendingProject(null);
    setAlternative(undefined);
    setMobilePanel('none');
    setBuildPart(null);
    setPlaying(false);
    const id = local?.draftId ?? makeWorkspaceId('model');
    modelAddress(null, id);
    setLocalId(id);
    setActiveId(null);
    setSavedText(null);
    setSavedAt(null);
    setVersions([]);
    // Opening a new model explicitly is an edit, even if two files have the same content.
    previousText.current = local ? snapshotText(project) : '';
    expectedDraft.current = local ?? null;
    dispatch({ type: 'LOAD_STATE', state: project });
  }, []);

  const recover = (id: string) => {
    const local = readLocalModel(id);
    if (local) {
      try {
        const project = deserializePapercraft(JSON.parse(local.snapshotText));
        if (project) {
          if (dirty && !untouched && currentText !== local.snapshotText) setPendingProject({ project, local });
          else openProject(project, local);
          return;
        }
      } catch { /* Leave the current workspace and stored model intact. */ }
    }
    setToast(sv ? 'Utkastet kunde inte öppnas.' : 'This draft could not be opened.');
  };

  const dispatchModelChange: React.Dispatch<PapercraftAction> = useCallback((action) => {
    if (action.type !== 'USE_FILE' && action.type !== 'USE_BUILT_IN' && action.type !== 'USE_RECIPE' && action.type !== 'LOAD_STATE') {
      dispatch(action);
      return;
    }
    const current = latest.current;
    const next = papercraftReducer(current.state, action);
    if (next === current.state) return;
    if (action.type === 'USE_BUILT_IN') next.projectName = t(next.projectName);
    if (current.dirty && !current.untouched && current.currentText !== snapshotText(next)) setPendingProject({ project: next });
    else openProject(next);
  }, [t, openProject]);

  useEffect(() => {
    if (pendingProject && !dialog.current?.open) dialog.current?.showModal();
  }, [pendingProject]);

  // Opening, previewing, zooming or reloading never overwrites a working copy.
  useEffect(() => {
    const editing = previousText.current;
    if (editing === currentText) return;
    previousText.current = currentText;
    const draftId = activeId ? undefined : localId ?? makeWorkspaceId('model');
    if (draftId && !localId) {
      modelAddress(null, draftId);
      queueMicrotask(() => setLocalId(draftId));
    }
    const next = { activeId, snapshotText: currentText, ...(draftId ? { draftId } : {}), ...(savedAt ? { baseUpdatedAt: savedAt } : {}) };
    const ok = canSave && writePapercraftDraft(next, expectedDraft.current, { editing });
    if (ok) expectedDraft.current = next;
    queueMicrotask(() => {
      setAlternative(undefined);
      setDraftFailed(!ok);
    });
  }, [activeId, localId, currentText, savedAt, canSave]);

  const saveDesign = useCallback(async () => {
    if (!canSavePapercraft(state)) {
      setToast(t('This model is too big to save in the browser. Keep the model file.'));
      return;
    }
    const save = () => {
      if (latest.current.currentText !== currentText) return;
      const vault = readWorkspaceVault();
      const entryAtSave = vault.papercraftDesigns.find((d) => d.designId === activeId);
      const existing = mayReplacePapercraft(entryAtSave, savedAt, savedText) ? entryAtSave : undefined;
      const conflict = Boolean(activeId && !existing);
      const project = conflict ? { ...state, projectName: state.projectName + (sv ? ' (kopia)' : ' (copy)') } : state;
      const entry = buildPapercraftDesignEntry(project, existing);
      const ok = writeWorkspaceVault({
        ...vault,
        papercraftDesigns: existing ? vault.papercraftDesigns.map((d) => (d.designId === entry.designId ? entry : d)) : [entry, ...vault.papercraftDesigns],
      }, vault);
      if (!ok) {
        setToast(sv ? 'Kunde inte spara. Ladda ner en kopia och kontrollera lagringsutrymmet.' : 'Save failed. Download a copy and check available storage.');
        return;
      }
      if (existing) recordPapercraftVersion(window.localStorage, existing.designId, { savedAt: existing.updatedAt, name: existing.name, snapshotText: JSON.stringify(existing.snapshot) });
      const text = snapshotText(project);
      previousText.current = text;
      const next = { activeId: entry.designId, snapshotText: '', baseUpdatedAt: entry.updatedAt };
      // A separate tab may already own a newer draft. Never claim that draft on save.
      const synced = writePapercraftDraft(next, existing ? expectedDraft.current : null, { editing: currentText, justSaved: text });
      if (synced && localId && !activeId) finishLocalModel({ activeId: null, draftId: localId, snapshotText: text });
      setLocalId(undefined);
      expectedDraft.current = synced ? next : null;
      setAlternative(undefined);
      setDraftFailed(false);
      if (conflict) dispatch({ type: 'SET_NAME', name: project.projectName });
      setActiveId(entry.designId);
      setSavedText(text);
      setSavedAt(entry.updatedAt);
      setVersions(readPapercraftVersions(window.localStorage, entry.designId));
      modelAddress(entry.designId);
      setToast(conflict ? (sv ? 'Originalet har ändrats eller tagits bort. Dina ändringar sparades som en ny kopia.' : 'The original changed or was deleted. Saved your edits as a new copy.') : t('Saved to My Designs.'));
    };
    if (navigator.locks) await navigator.locks.request('papercraft-save', save);
    else save();
  }, [state, currentText, activeId, localId, savedAt, savedText, sv, t]);

  const shareLink = useCallback(async () => {
    const result = await buildPapercraftShareLink(state, window.location.origin);
    if (!result.ok) {
      setToast(t('This model is too big for a link. Save it instead: it follows you to your other devices.'));
      return;
    }
    try {
      await navigator.clipboard.writeText(result.url);
      setToast(t('Link copied. Anyone who opens it gets their own copy of this model.'));
    } catch {
      window.prompt(t('Copy this link:'), result.url);
    }
  }, [state, t]);

  const restoreVersion = useCallback(
    (version: PapercraftVersion) => {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(version.snapshotText);
      } catch {
        parsed = null;
      }
      const restored = parsed ? deserializePapercraft(parsed) : null;
      if (!restored) {
        setToast(t('That version could not be opened.'));
        return;
      }
      if (dirty) {
        dispatchModelChange({ type: 'LOAD_STATE', state: restored });
        return;
      }
      // What is open now is kept as a version too, so nothing is lost by looking back.
      if (activeId) recordPapercraftVersion(window.localStorage, activeId, { savedAt: new Date().toISOString(), name: state.projectName, snapshotText: currentText });
      dispatch({ type: 'LOAD_STATE', state: restored });
      if (activeId) setVersions(readPapercraftVersions(window.localStorage, activeId));
      setToast(t('Opened the earlier version. Press Save to keep it.'));
    },
    [activeId, currentText, dirty, dispatchModelChange, state.projectName, t],
  );

  // A link someone shared (`#share=...`): their model opens as a new, unsaved one.
  useEffect(() => {
    if (!window.location.hash.startsWith('#share=')) return;
    let cancelled = false;
    readSharedPapercraft(window.location.hash)
      .then((shared) => {
        if (cancelled || !shared) return;
        dispatchModelChange({ type: 'LOAD_STATE', state: shared });
      })
      .catch(() => {
        if (!cancelled) setToast(t('That link could not be opened.'));
      })
      .finally(() => { if (!cancelled) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search); });
    return () => {
      cancelled = true;
    };
    // Once, when the studio opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const importFile = useCallback(async (file: File) => {
    const request = ++importId.current;
    setImportError(null);
    if (file.name.toLowerCase().endsWith('.json')) {
      let project: PapercraftState | null = null;
      if (file.size <= MAX_PROJECT_BYTES) {
        try {
          project = deserializePapercraft(JSON.parse(await file.text()));
        } catch {
          project = null;
        }
      }
      if (request !== importId.current) return;
      if (!project) {
        const error = sv ? 'Välj en giltig .papercraft.json-fil på högst 20 MB.' : 'Choose a valid .papercraft.json file up to 20 MB.';
        setImportError(error);
        setToast(error);
      } else {
        dispatchModelChange({ type: 'LOAD_STATE', state: project });
      }
      return;
    }
    try {
      const { fileName, mesh } = await readModelFile(file);
      if (request !== importId.current) return;
      if (mesh.faces.length > MAX_FACES) {
        // Too heavy to unfold: simplify it first (the page gets a moment to say so).
        setSimplifying(true);
        await new Promise((resolve) => setTimeout(resolve, 30));
        try {
          if (request !== importId.current) return;
          const simplified = simplifyMesh(mesh, { targetFaces: DEFAULT_SIMPLIFY_FACES });
          dispatchModelChange({ type: 'USE_FILE', fileName, mesh: simplified.mesh, original: mesh });
          setToast(t('The model had {from} faces. It was simplified to {to} so it can be unfolded; change the detail under Model.', { from: mesh.faces.length, to: simplified.outputFaces }));
        } finally {
          setSimplifying(false);
        }
      } else {
        dispatchModelChange({ type: 'USE_FILE', fileName, mesh });
      }
    } catch (error) {
      if (request !== importId.current) return;
      if (error instanceof ModelFileError) {
        setImportError(
          error.code === 'too-big'
            ? t('That file is too big (over 40 MB). Use a lighter, low-poly model.')
            : error.code === 'unsupported'
              ? t('That file type is not supported. Use OBJ, STL or GLB.')
              : error.code === 'no-faces'
                ? t('The file has no faces to build a model from.')
                : t('The file could not be read. Is it a broken or an empty model?'),
        );
      } else {
        setImportError(t('The file could not be read. Is it a broken or an empty model?'));
      }
    }
  }, [t, dispatchModelChange, sv]);

  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Play: fold or unfold the model once.
  useEffect(() => {
    if (!playing) return undefined;
    const target = state.fold > 0.5 ? 0 : 1;
    const from = state.fold;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 2200);
      dispatch({ type: 'SET_FOLD', fold: from + (target - from) * k });
      if (k < 1) frame = requestAnimationFrame(step);
      else setPlaying(false);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // Started once per press: the fold amount it reads is the one at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const exportPdf = useCallback(() => {
    if (!run || !canExport) return;
    downloadExportFile(buildPdfDownload(run, state.projectName, cover));
    setToast(t('PDF made: print it at 100 % scale.'));
  }, [run, state.projectName, cover, canExport, t]);

  const exportCricut = useCallback(() => {
    if (!run || !canExport) return;
    const file = buildCricutDownload(run, state.projectName);
    downloadExportFile(file);
    setToast(t('Cricut SVG made: {name}', { name: file.fileName }));
  }, [run, state.projectName, canExport, t]);

  const exportSilhouette = useCallback(() => {
    if (!run || !canExport) return;
    const file = buildSilhouetteDownload(run, state.projectName);
    downloadExportFile(file);
    setToast(t('Silhouette DXF made: {name}', { name: file.fileName }));
  }, [run, state.projectName, canExport, t]);

  const simplifyModel = useCallback(async (targetFaces: number) => {
    if (state.source.kind !== 'file') return;
    // Always from the imported mesh, so a second try with more faces gets the detail back.
    const from = state.source.original ?? state.source.mesh;
    setSimplifying(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const result = simplifyMesh(from, { targetFaces });
      if (latest.current.state.source !== state.source) return;
      dispatch({ type: 'SIMPLIFY_MESH', mesh: result.mesh });
      setToast(
        result.reached
          ? t('Simplified from {from} to {to} faces.', { from: from.faces.length, to: result.outputFaces })
          : t('Simplified from {from} to {to} faces. It could not go lower without breaking the model.', { from: from.faces.length, to: result.outputFaces }),
      );
    } finally {
      setSimplifying(false);
    }
  }, [state.source, t]);

  const restoreOriginal = useCallback(() => dispatch({ type: 'RESTORE_ORIGINAL' }), []);

  const closeHoles = useCallback(() => {
    if (state.source.kind !== 'file') return;
    const result = fillHoles(state.source.mesh);
    if (result.filled === 0) {
      setToast(t('No hole could be closed: they are too big or not a clean loop.'));
      return;
    }
    dispatch({ type: 'REPAIR_MESH', mesh: result.mesh });
    setToast(result.skipped > 0 ? t('Holes closed: {count}. Some openings are left: they are too big to be holes.', { count: result.filled }) : t('Holes closed: {count}.', { count: result.filled }));
  }, [state.source, t]);

  const turnInsideOut = useCallback(() => {
    if (state.source.kind !== 'file') return;
    dispatch({ type: 'REPAIR_MESH', mesh: flipFaces(state.source.mesh) });
    setToast(t('Turned the model inside out.'));
  }, [state.source, t]);

  const toggleEdge = useCallback((edgeId: number, joined: boolean) => dispatch({ type: 'TOGGLE_EDGE', edgeId, joined }), []);
  const selectPart = useCallback((partId: number | null) => dispatch({ type: 'SELECT_PART', partId }), []);

  const failure = !result.ok ? result : null;
  const failureText = failure
    ? failure.reason === 'too-many-faces'
      ? t('This model has {count} faces. Models over {max} faces are not unfolded: simplify it under Model.', { count: failure.faceCount ?? 0, max: MAX_FACES })
      : failure.reason === 'empty'
        ? t('The model has no faces.')
        : t('Something went wrong while building the pattern. Try another model.')
    : null;

  return (
    <div data-tool-scope="" data-theme={theme} className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[var(--studio-bg)] text-[var(--studio-ink)]">
      {draftFailed && <DraftFailure download={canSave ? () => downloadJson('papercraft.backup.json', JSON.stringify(createWorkspaceBackup({
        createdAt: new Date().toISOString(), rhinestoneDesigns: [], htvDesigns: [], papercraftDesigns: [buildPapercraftDesignEntry(state)],
      }))) : undefined} />}
      {alternative && <div role="status" className="flex flex-wrap items-center justify-center gap-3 bg-[var(--studio-surface)] px-4 py-2 text-sm">
        <span>{boot.from === 'draft'
          ? (sv ? 'Ditt lokala utkast är öppet. Den sparade versionen finns kvar.' : 'Your local draft is open. The saved version is still available.')
          : (sv ? 'Det sparade projektet har ändrats. Det finns även ett lokalt utkast.' : 'The saved project changed. A local draft is also available.')}</span>
        <button type="button" className="underline" onClick={() => {
          if (boot.from === 'draft') {
            previousText.current = snapshotText(alternative);
            dispatch({ type: 'LOAD_STATE', state: alternative });
            setAlternative(undefined);
          } else openProject(alternative);
        }}>{boot.from === 'draft' ? (sv ? 'Öppna sparad version' : 'Open saved version') : (sv ? 'Öppna utkast som kopia' : 'Open draft as copy')}</button>
        <button type="button" className="font-semibold underline" onClick={() => setAlternative(undefined)}>{sv ? 'Fortsätt' : 'Continue'}</button>
      </div>}
      {pendingProject && <dialog ref={dialog} aria-labelledby="paper-change-title" onCancel={() => setPendingProject(null)}
        className="m-auto w-[min(92vw,32rem)] rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-6 text-[var(--studio-ink)] shadow-xl backdrop:bg-black/45">
        <h2 id="paper-change-title" className="text-lg font-semibold">{sv ? 'Du har osparade ändringar' : 'You have unsaved changes'}</h2>
        <p className="my-3 break-words text-sm">{sv ? `Öppna ”${pendingProject.project.projectName}” i stället för ”${state.projectName}”? Ladda ner en kopia först om du vill behålla dina ändringar.` : `Open “${pendingProject.project.projectName}” instead of “${state.projectName}”? Download a copy first to keep your edits.`}</p>
        <div className="flex flex-wrap justify-end gap-2 text-sm">
          <button type="button" onClick={() => setPendingProject(null)} className="rounded-lg border border-[var(--studio-border)] px-3 py-2">{sv ? 'Avbryt' : 'Cancel'}</button>
          {canSave && <button type="button" onClick={downloadProject} className="rounded-lg border border-[var(--studio-border)] px-3 py-2">{sv ? 'Ladda ner nuvarande' : 'Download current project'}</button>}
          <button type="button" onClick={() => openProject(pendingProject.project, pendingProject.local)} className="rounded-lg bg-[#5538c7] px-3 py-2 font-medium text-white">{pendingProject.local ? (sv ? 'Öppna utkast' : 'Open draft') : (sv ? 'Öppna som kopia' : 'Open as copy')}</button>
        </div>
      </dialog>}
      <PapercraftTopbar
        revealPanel={panel => { if (panel === 'model' || panel === 'settings' || panel === 'none') setMobilePanel(panel); }}
        localId={localId}
        onRecover={recover}
        projectName={state.projectName}
        view={view}
        canBuild={buildParts !== null}
        canExport={canExport}
        canSave={canSave}
        dirty={dirty}
        onSave={saveDesign}
        dispatch={dispatch}
        onExportPdf={exportPdf}
        onExportCricut={exportCricut}
        onExportSilhouette={exportSilhouette}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <PaperCheck state={state} run={run} issue={issue} busy={busy} dispatch={dispatch} notify={setToast} />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <div className={`order-2 min-h-0 w-full shrink-0 overflow-hidden border-t border-[var(--studio-border)] max-lg:h-[44dvh] ${mobilePanel !== 'model' ? 'max-lg:hidden' : ''} lg:order-none lg:h-full lg:w-[272px] lg:border-t-0`}>
          <ModelPanel state={state} dispatch={dispatchModelChange} report={report} solid={run?.solid ?? null} importError={importError} onSaveProject={canSave ? downloadProject : undefined} onImportFile={importFile} onLoadState={(loaded) => dispatchModelChange({ type: 'LOAD_STATE', state: loaded })} selectedPart={buildPart} onSelectPart={setBuildPart} onFillHoles={closeHoles} onFlipFaces={turnInsideOut} simplifying={simplifying} onSimplify={simplifyModel} onRestoreOriginal={restoreOriginal} />
        </div>

        <main
          id="main-content"
          tabIndex={-1}
          aria-label={t('Papercraft workspace')}
          className="relative order-1 min-h-[50vh] min-w-0 flex-1 max-lg:min-h-0 lg:order-none lg:min-h-0"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files?.[0];
            if (file) void importFile(file);
          }}
        >
          <h1 className="sr-only">{t('Papercraft Studio')}</h1>
          {run && view === 'pattern' && <PatternView run={run} selectedPartId={state.selectedPartId} onSelectPart={selectPart} onToggleEdge={toggleEdge} colourParts={state.colourParts} />}
          {run && view === 'pages' && <PagesView run={run} cover={cover} layout={state.layout} dispatch={dispatch} selectedPartId={state.selectedPartId} onSelectPart={selectPart} />}
          {run && view === 'edit' && (
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                {run.solid.vertices.length > MAX_EDIT_VERTICES ? (
                  <div role="alert" className="flex h-full items-center justify-center p-6 text-center text-sm text-[var(--studio-ink-secondary)]">
                    {t('This model has {n} corners, too many to edit by hand (the limit is {max}). Make it simpler first: lower the detail, or use Simplify in the Model panel.', { n: run.solid.vertices.length, max: MAX_EDIT_VERTICES })}
                  </div>
                ) : (
                  <EditView3D solid={run.solid} selected={edit.selection.vertices} face={edit.selection.face} symmetry={edit.symmetry} onSelect={edit.select} onMove={edit.move} boxMode={edit.boxMode} />
                )}
              </div>
              <EditBar edit={edit} busy={working} />
            </div>
          )}
          {buildParts && view === 'build' && (
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <PartsView3D parts={buildParts} selected={buildPart} onSelect={setBuildPart} onMove={(index, delta) => changeBuildParts(moveBuildPart(buildParts, index, delta, 1))} onResize={(index, face, delta) => changeBuildParts(resizeBuildPart(buildParts, index, face, delta, 1))} onRotate={(index, axis, degrees) => changeBuildParts(rotateBuildPart(buildParts, index, axis, degrees, 5))} />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--studio-border)] bg-[var(--studio-surface)] px-4 py-2 text-xs text-[var(--studio-ink-secondary)]">
                <span>{buildPart === null ? t('Click a part to select it.') : t('Part {n} is selected.', { n: buildPart + 1 })}</span>
                <button type="button" disabled={buildPart === null} onClick={() => buildPart !== null && changeBuildParts(turnBuildPart(buildParts, buildPart, 'z', 15))} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-2 py-1.5 font-medium hover:bg-[var(--studio-surface-hover)] disabled:opacity-40">{t('Turn left 15°')}</button>
                <button type="button" disabled={buildPart === null} onClick={() => buildPart !== null && changeBuildParts(turnBuildPart(buildParts, buildPart, 'z', -15))} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-2 py-1.5 font-medium hover:bg-[var(--studio-surface-hover)] disabled:opacity-40">{t('Turn right 15°')}</button>
                <button type="button" disabled={buildPart === null} onClick={() => buildPart !== null && changeBuildParts(moveBuildPart(buildParts, buildPart, { dx: 0, dy: 0, dz: -buildParts[buildPart]!.z }))} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-2 py-1.5 font-medium hover:bg-[var(--studio-surface-hover)] disabled:opacity-40">{t('Down to the ground')}</button>
              </div>
            </div>
          )}
          {run && view === 'model' && (
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <Model3D run={run} fold={state.fold} selectedPartId={state.selectedPartId} onSelectPart={selectPart} colourParts={state.colourParts} />
              </div>
              <div className="flex items-center gap-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface)] px-4 py-2">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  aria-label={playing ? t('Pause') : t('Fold or unfold')}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] text-[var(--studio-ink)] hover:bg-[var(--studio-surface-hover)]"
                >
                  {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                </button>
                <label className="flex min-w-0 flex-1 items-center gap-3 text-xs text-[var(--studio-ink-secondary)]">
                  <span className="shrink-0">{t('Flat')}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(state.fold * 100)}
                    onChange={(event) => {
                      setPlaying(false);
                      dispatch({ type: 'SET_FOLD', fold: Number(event.target.value) / 100 });
                    }}
                    aria-label={t('How folded the model is')}
                    className="min-w-0 flex-1"
                  />
                  <span className="shrink-0">{t('Folded')}</span>
                </label>
              </div>
            </div>
          )}
          {failureText && (
            <div role="alert" className="flex h-full items-center justify-center p-6 text-center text-sm text-[var(--studio-ink-secondary)]">
              {failureText}
            </div>
          )}
          {working && (
            <div role="status" className="pointer-events-none absolute right-3 top-3 rounded-md bg-[var(--studio-surface)] px-3 py-1.5 text-xs text-[var(--studio-ink-secondary)] shadow">
              {t('Working…')}
            </div>
          )}
        </main>

        <div className={`order-3 min-h-0 w-full shrink-0 overflow-hidden border-t border-[var(--studio-border)] max-lg:h-[44dvh] ${mobilePanel !== 'settings' ? 'max-lg:hidden' : ''} lg:order-none lg:h-full lg:w-[288px] lg:border-t-0`}>
          <SettingsPanel canExport={canExport} state={state} dispatch={dispatch} run={run} save={{ activeId, dirty, savedAt, versions, canSave }} onSave={saveDesign} onShare={shareLink} onRestoreVersion={restoreVersion} onExportPdf={exportPdf} onExportCricut={exportCricut} onExportSilhouette={exportSilhouette} />
        </div>
      </div>

      {toast && (
        <div role="status" aria-live="polite" className="fixed bottom-4 max-lg:bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <MobileStudioBar
          items={[
            { id: 'model', label: t('Model'), icon: Shapes, active: mobilePanel === 'model', onSelect: () => setMobilePanel((c) => (c === 'model' ? 'none' : 'model')) },
            { id: 'settings', label: t('Settings'), icon: SlidersHorizontal, active: mobilePanel === 'settings', onSelect: () => setMobilePanel((c) => (c === 'settings' ? 'none' : 'settings')) },
            { id: 'export', label: t('PDF'), icon: Download, primary: true, disabled: !canExport, onSelect: exportPdf },
          ]}
      />
    </div>
  );
}
