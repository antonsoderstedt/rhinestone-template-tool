'use client';

import StudioToolSearch from '../components/StudioToolSearch';

import { useRef, useState } from 'react';
import { localModelIds, readLocalModel } from './papercraftDraft';
import { Box, FileText, Layers, Move3d, PenTool, Save, Scissors, Shapes } from 'lucide-react';
import type { StudioTheme } from '../lib/studioTheme';
import StudioThemeToggle from '../components/StudioThemeToggle';
import { translate, useLanguage, useT } from '../lib/i18n';
import type { PapercraftAction, PapercraftView } from './papercraftState';

interface PapercraftTopbarProps {
  localId?: string;
  revealPanel: (panel: string) => void;
  onRecover: (id: string) => void;
  projectName: string;
  view: PapercraftView;
  /** The model is built from parts: the Build view is offered. */
  canBuild: boolean;
  canExport: boolean;
  canSave: boolean;
  /** There are changes that are not saved. */
  dirty: boolean;
  onSave: () => void;
  dispatch: React.Dispatch<PapercraftAction>;
  onExportPdf: () => void;
  onExportCricut: () => void;
  onExportSilhouette: () => void;
  theme: StudioTheme;
  onToggleTheme: () => void;
}

export default function PapercraftTopbar({ revealPanel, localId, onRecover, projectName, view, canBuild, canExport, canSave, dirty, onSave, dispatch, onExportPdf, onExportCricut, onExportSilhouette, theme, onToggleTheme }: PapercraftTopbarProps) {
  const t = useT();
  const sv = useLanguage() === 'sv';
  const drafts = useRef<HTMLDialogElement>(null);
  const [models, setModels] = useState<{ id: string; name: string; file: string }[]>([]);
  const listModels = () => {
    setModels(localModelIds().flatMap(id => {
      try {
        const snapshot = JSON.parse(readLocalModel(id)?.snapshotText || '');
        if (typeof snapshot?.projectName !== 'string') return [];
        return [{ id, name: snapshot.projectName || t('Untitled model'), file: String(snapshot.source?.fileName ?? '') }];
      } catch { return []; }
    }));
    drafts.current?.showModal();
  };
  const views: { id: PapercraftView; label: string; tip: string; icon: typeof Box }[] = [
    { id: 'model', label: '3D model', tip: t('See the finished model in 3D and fold it up.'), icon: Box },
    { id: 'pattern', label: 'Pattern', tip: t('See the flat parts. Click an edge to change a fold into a cut, or the other way round.'), icon: Shapes },
    { id: 'pages', label: 'Pages', tip: t('See how the parts are placed on the pages that are printed or cut.'), icon: Layers },
    { id: 'edit' as const, label: 'Edit', tip: t('Change the shape by hand: select corners or faces and move them, split edges, join corners and pull faces out.'), icon: PenTool },
    ...(canBuild ? [{ id: 'build' as const, label: 'Build', tip: t('Move the parts of your model with the mouse: drag a part, hold Shift to lift it.'), icon: Move3d }] : []),
  ];
  const viewTerms: Record<PapercraftView, string> = {
    model: 'fold rotate vik rotera vrid förhandsvisning 3d',
    pattern: 'mönster plan kant skärvik utbredning platt unfold edge cut',
    pages: 'sidlayout flytta ark delar rotera packa layout placera',
    edit: 'redigera form hörn vertex hörnpunkter edit',
    build: 'bygg delar flytta ihop resize parts',
  };
  return (
    <section aria-label={t('Project actions')} className="border-b border-[var(--studio-border)] bg-[var(--studio-surface)] text-[var(--studio-ink)]">
      <div className="flex flex-wrap items-center gap-2 px-3 py-1.5">
        <div className="flex min-w-0 lg:min-w-[160px] max-w-[320px] flex-1 items-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-3 py-1 shadow-sm">
          <input
            type="text"
            value={projectName}
            onChange={(event) => dispatch({ type: 'SET_NAME', name: event.target.value })}
            aria-label={t('Project name')}
            title={t('The name of your model. It is used for the file names.')}
            placeholder={t('Untitled model')}
            className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-1 text-sm font-semibold text-[var(--studio-ink)] focus:bg-[var(--studio-surface)] focus-visible:ring-2 focus-visible:ring-violet-400"
          />
        </div>

        <StudioToolSearch
          examples={sv ? 'limflik, ark, 3D' : 'glue tab, page, 3D'}
          revealPanel={revealPanel}
          views={views.map(v => ({
            sv: translate('sv', v.label), en: v.label, terms: viewTerms[v.id] + ' ' + v.id,
            show: () => { revealPanel('none'); dispatch({ type: 'SET_VIEW', view: v.id }); },
          }))}
        />

        <div role="group" aria-label={t('View')} className="inline-flex max-lg:order-3 max-lg:w-full rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] p-1">
          {views.map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={view === v.id}
                title={v.tip}
                onClick={() => dispatch({ type: 'SET_VIEW', view: v.id })}
                className={`inline-flex max-lg:min-w-0 max-lg:flex-1 max-lg:justify-center max-lg:flex-col max-lg:gap-0.5 max-lg:px-0.5 max-lg:normal-case min-h-9 items-center gap-1.5 rounded px-1.5 py-1 text-xs font-medium uppercase 2xl:px-3 2xl:tracking-[0.1em] transition ${view === v.id ? 'bg-violet-500/35 text-[var(--studio-ink)]' : 'text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]'}`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t(v.label)}
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button type="button" aria-haspopup="dialog" onClick={listModels} className="rounded-md border border-[var(--studio-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--studio-surface-hover)]">{sv ? 'Utkast' : 'Drafts'}</button>
          <dialog ref={drafts} aria-labelledby="local-models" className="m-auto max-h-[80dvh] w-[min(92vw,30rem)] overflow-auto rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-5 text-[var(--studio-ink)] shadow-xl backdrop:bg-black/45">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="local-models" className="font-semibold">{sv ? 'Lokala utkast' : 'Local drafts'}</h2>
              <button type="button" onClick={() => drafts.current?.close()} className="p-2 text-sm underline">{sv ? 'Stäng' : 'Close'}</button>
            </div>
            {!models.length && <p className="text-sm">{sv ? 'Här visas nya modeller som du ännu inte sparat.' : 'New models appear here until you save them.'}</p>}
            {models.map(model => <button type="button" key={model.id} disabled={model.id === localId} onClick={() => {
              drafts.current?.close();
              onRecover(model.id);
            }} className="flex w-full flex-wrap items-baseline justify-between gap-2 break-all border-t border-[var(--studio-border)] px-2 py-3 text-left text-sm hover:bg-[var(--studio-surface-hover)] disabled:opacity-70">
              <span className="font-medium">{model.name}</span>
              {model.file && <span className="text-xs">{model.file}</span>}
              {model.id === localId && <span className="text-xs">{sv ? 'Öppet' : 'Current'}</span>}
            </button>)}
          </dialog>
          <button
            type="button"
            onClick={onSave} title={t('Save this model in My Designs in this browser.')}
            disabled={!canSave}
            className="hidden items-center gap-2 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-3 py-1.5 text-xs font-medium text-[var(--studio-ink)] transition hover:bg-[var(--studio-surface-hover)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40 lg:inline-flex"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {t('Save')}
            {dirty && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-400" />}
          </button>
          <button
            type="button"
            onClick={onExportPdf} title={t('Download a PDF to print at 100 % scale.')}
            disabled={!canExport}
            className="hidden items-center gap-2 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:bg-[var(--studio-hover-overlay)] disabled:text-[var(--studio-ink-subtle)] lg:inline-flex"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            {t('PDF')}
          </button>
          <button
            type="button"
            onClick={onExportCricut} title={t('Download SVG files for Cricut Design Space: black is cut, red is score.')}
            disabled={!canExport}
            className="hidden items-center gap-2 rounded-md border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-[var(--studio-ink)] transition hover:bg-violet-500/25 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40 lg:inline-flex"
          >
            <Scissors className="h-4 w-4" aria-hidden="true" />
            {t('Cricut SVG')}
          </button>
          <button
            type="button"
            onClick={onExportSilhouette} title={t('Download DXF files for Silhouette Studio: black is cut, red is score.')}
            disabled={!canExport}
            className="hidden items-center gap-2 rounded-md border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-[var(--studio-ink)] transition hover:bg-violet-500/25 focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40 lg:inline-flex"
          >
            <Scissors className="h-4 w-4" aria-hidden="true" />
            {t('Silhouette DXF')}
          </button>
          <StudioThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
    </section>
  );
}
