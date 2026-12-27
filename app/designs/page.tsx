'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { studio3Default, studioStart } from '../lib/studioRoutes';
import { readLayouts, type SavedLayout } from '../combine/layoutStorage';
import { readPlans, type SavedPlan } from '../garment/measuredPlans';
import { useRouter } from 'next/navigation';
import { Archive, Box, FolderHeart, Gem, Pencil, Search, Star, SwatchBook, Trash2 } from 'lucide-react';
import { LocalStorageTemplateLibraryRepository, type TemplateLibraryEntry } from '@/src/lib/rhinestone-engine/index';
import {
  type DesignPreference,
  type HtvDesignEntry,
  type PapercraftDesignEntry,
  type WorkspaceVault,
  EMPTY_WORKSPACE_VAULT,
  getDesignArchived,
  readWorkspaceVault,
} from '../lib/workspaceVault';
import {
  WorkspaceEmptyState,
  WorkspaceHero,
  WorkspaceMetricCard,
  WorkspacePage,
  WorkspaceSurface,
  WorkspaceTag,
  workspaceInputClassName,
  workspaceSelectClassName,
} from '../components/workspace/WorkspaceChrome';
import WorkspaceModeBanner from '../components/WorkspaceModeBanner';
import WorkspaceQuickActions from '../components/WorkspaceQuickActions';
import PromptDialog from '../components/PromptDialog';
import BackupPanel from '../components/BackupPanel';
import UndoToast from '../components/UndoToast';
import { formatRelativeTime } from '../lib/relativeTime';
import {
  getCalibrationGateSummary,
} from '../lib/workspaceRecovery';
import { readActiveCalibrationProfileId } from '../lib/workspaceVault';

import { savedDesignThumbnail } from '../papercraft/papercraftThumbnail';
import { markSyncDeletion } from '../lib/sync/syncJournal';
import { useVaultCommit } from '../lib/useVaultCommit';
import { useT } from '../lib/i18n';
import { downloadJson } from '../lib/projectUtils';
import { readStudio2Local, studio2Versions, type Studio2Local } from '../lib/studio2Local';
import { studio2Vault } from '../lib/studio2Vault';
import type { Studio2Design } from '../lib/studio2Project';

type StudioFilter = 'combine' | 'garment' | 'all' | 'rhinestone' | 'htv' | 'papercraft';
type SortMode = 'recent' | 'name' | 'favorites';

interface RenameTarget {
  studio: 'rhinestone' | 'htv' | 'papercraft';
  id: string;
  name: string;
}

interface UndoState {
  toastId: number;
  message: string;
  undo: () => void;
}

export default function DesignsPage() {
  const t = useT();
  const router = useRouter();
  const [vault, setVault] = useState<WorkspaceVault>(EMPTY_WORKSPACE_VAULT);
  const { persistVault, saveError, setSaveError } = useVaultCommit(vault, setVault);
  const [rhinestoneDesigns, setRhinestoneDesigns] = useState<TemplateLibraryEntry[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [studioFilter, setStudioFilter] = useState<StudioFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [renameTarget, setRenameTarget] = useState<RenameTarget | null>(null);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [local, setLocal] = useState<Studio2Local[]>([]);
  const [unreadable, setUnreadable] = useState(false);
  const [projectNotice, setProjectNotice] = useState('');

  const studio2 = studio2Versions(vault.studio2Designs ?? [], local);
  const projects = new Set(studio2.map(({ entry }) => entry.designId)).size;
  const localOnly = studio2.some(item => !item.inBackup);
  const [layouts, setLayouts] = useState<SavedLayout[]>([]);
  const combined = (studioFilter === 'all' || studioFilter === 'combine') && statusFilter !== 'archived'
    ? layouts.filter(p => p.name.toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a,b) => sortMode === 'name' ? a.name.localeCompare(b.name) : Date.parse(b.updatedAt) - Date.parse(a.updatedAt)) : [];
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const visiblePlans = (studioFilter === 'all' || studioFilter === 'garment') && statusFilter !== 'archived'
    ? plans.filter(plan => [plan.name, plan.stoneSize, plan.zoneId].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a, b) => sortMode === 'name' ? a.name.localeCompare(b.name) : Date.parse(b.updatedAt) - Date.parse(a.updatedAt)) : [];
  const savedCount = layouts.length + plans.length + rhinestoneDesigns.length + projects + vault.htvDesigns.length + vault.papercraftDesigns.length;
  const visibleStudio2 = (studioFilter === 'all' || studioFilter === 'rhinestone') && statusFilter !== 'archived'
    ? studio2.filter(({ entry }) => entry.snapshot.doc.name.toLowerCase().includes(query.trim().toLowerCase()))
      .sort(({ entry: a }, { entry: b }) => sortMode === 'name' ? a.snapshot.doc.name.localeCompare(b.snapshot.doc.name) : Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    : [];
  const calibrationGate = useMemo(
    () => getCalibrationGateSummary(vault, activeProfileId),
    [activeProfileId, vault],
  );

  useEffect(() => {
    let generation = 0;
    const refresh = () => {
      const request = ++generation;
      setVault(readWorkspaceVault()); setPlans(readPlans()); setLayouts(readLayouts());
      setActiveProfileId(readActiveCalibrationProfileId());
      setNow(new Date());
      void readStudio2Local().then(result => {
        if (generation !== request) return;
        setLocal(result.projects);
        setUnreadable(result.unreadable);
      }).catch(() => { if (generation === request) setUnreadable(true); });
    };
    queueMicrotask(refresh);
    const repository = new LocalStorageTemplateLibraryRepository();
    void repository.list().then((record) => {
      setRhinestoneDesigns(record.userTemplates);
    });
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      generation++;
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const retryProject = async (entry: Studio2Design) => {
    try {
      const result = await readStudio2Local();
      setLocal(result.projects);
      const latest = result.projects.find(row => row.entry.designId === entry.designId);
      if (latest?.entry.revisionId !== entry.revisionId) {
        setProjectNotice(t('The local project changed. Check its latest version.'));
      } else {
        const status = studio2Vault.save(latest.entry, latest.baseToken);
        setProjectNotice(status === 'ok' ? t('Version {revision} will be included in the next backup.', { revision: entry.revision }) :
          status === 'conflict' ? t('Another version exists. Open the project and save a separate copy.') :
            t('The workspace could not save this version. Download the project file and check available space.'));
      }
      setVault(readWorkspaceVault()); setPlans(readPlans()); setLayouts(readLayouts());
    } catch {
      setUnreadable(true);
    }
  };

  const visibleDesigns = useMemo(() => {
    const loweredQuery = query.trim().toLowerCase();
    const combined = [
      ...rhinestoneDesigns.map((design) => ({
        id: design.templateId,
        studio: 'rhinestone' as const,
        name: design.name,
        tags: design.tags,
        favorite: design.favorite,
        archived: getDesignArchived(vault, `rhinestone:${design.templateId}`),
        updatedAt: design.updatedAt,
        createdAt: design.createdAt,
        meta: design,
      })),
      ...vault.htvDesigns.map((design) => ({
        id: design.designId,
        studio: 'htv' as const,
        name: design.name,
        tags: design.tags,
        favorite: design.favorite,
        archived: design.archived,
        updatedAt: design.updatedAt,
        createdAt: design.createdAt,
        meta: design,
      })),
      ...vault.papercraftDesigns.map((design) => ({
        id: design.designId,
        studio: 'papercraft' as const,
        name: design.name,
        tags: design.tags,
        favorite: design.favorite,
        archived: design.archived,
        updatedAt: design.updatedAt,
        createdAt: design.createdAt,
        meta: design,
      })),
    ];

    return combined
      .filter((design) => {
        if (studioFilter !== 'all' && design.studio !== studioFilter) return false;
        if (statusFilter === 'active' && design.archived) return false;
        if (statusFilter === 'archived' && !design.archived) return false;
        if (!loweredQuery) return true;
        return `${design.name} ${design.tags.join(' ')}`.toLowerCase().includes(loweredQuery);
      })
      .sort((left, right) => {
        if (sortMode === 'name') return left.name.localeCompare(right.name);
        if (sortMode === 'favorites' && left.favorite !== right.favorite) {
          return Number(right.favorite) - Number(left.favorite);
        }
        return right.updatedAt.localeCompare(left.updatedAt);
      });
  }, [query, rhinestoneDesigns, sortMode, statusFilter, studioFilter, vault]);

  const updateDesignArchived = (designKey: string, archived: boolean) => {
    const nextPref: DesignPreference = { designKey, archived };
    persistVault({
      ...vault,
      designPreferences: [...vault.designPreferences.filter((item) => item.designKey !== designKey), nextPref],
    });
  };

  const submitRename = async (nextName: string) => {
    const target = renameTarget;
    setRenameTarget(null);
    if (!target) return;
    if (target.studio === 'rhinestone') {
      const repository = new LocalStorageTemplateLibraryRepository();
      try { await repository.rename(target.id, nextName); } catch { setSaveError(true); return; }
      const record = await repository.list();
      setRhinestoneDesigns(record.userTemplates);
    } else if (target.studio === 'papercraft') {
      updatePapercraftDesign(target.id, (current) => ({ ...current, name: nextName, snapshot: { ...current.snapshot, projectName: nextName }, updatedAt: new Date().toISOString() }));
    } else {
      updateHtvDesign(target.id, (current) => ({ ...current, name: nextName, snapshot: { ...current.snapshot, projectName: nextName }, updatedAt: new Date().toISOString() }));
    }
  };

  const showUndo = (message: string, undo: () => void) => {
    setUndoState((current) => ({ toastId: (current?.toastId ?? 0) + 1, message, undo }));
  };

  const favoriteRhinestoneDesign = async (templateId: string, favorite: boolean) => {
    const repository = new LocalStorageTemplateLibraryRepository();
    try { await repository.favorite(templateId, favorite); } catch { setSaveError(true); return; }
    const record = await repository.list();
    setRhinestoneDesigns(record.userTemplates);
  };

  const deleteRhinestoneDesign = async (entry: TemplateLibraryEntry) => {
    const repository = new LocalStorageTemplateLibraryRepository();
    try {
      await repository.delete(entry.templateId);
      if (await repository.get(entry.templateId)) throw Error('Delete failed');
      setSaveError(!markSyncDeletion('template', entry.templateId));
    } catch { setSaveError(true); return; }
    const record = await repository.list();
    setRhinestoneDesigns(record.userTemplates);
    showUndo(`Deleted “${entry.name}”.`, () => {
      void (async () => {
        try {
          if (!await repository.get(entry.templateId)) await repository.save({ ...entry, updatedAt: new Date().toISOString() });
        } catch { setSaveError(true); return; }
        const restored = await repository.list();
        setRhinestoneDesigns(restored.userTemplates);
      })();
    });
  };

  const deleteHtvDesign = (entry: HtvDesignEntry) => {
    if (!persistVault({ ...vault, htvDesigns: vault.htvDesigns.filter((item) => item.designId !== entry.designId) })) return;
    if (!markSyncDeletion('htv', entry.designId)) setSaveError(true);
    showUndo(`Deleted “${entry.name}”.`, () => {
      // Restore from the latest stored vault so changes made meanwhile are kept.
      const latest = readWorkspaceVault();
      if (latest.htvDesigns.some((item) => item.designId === entry.designId)) return;
      persistVault({ ...latest, htvDesigns: [{ ...entry, updatedAt: new Date().toISOString() }, ...latest.htvDesigns] }, latest);
    });
  };

  const deletePapercraftDesign = (entry: PapercraftDesignEntry) => {
    if (!persistVault({ ...vault, papercraftDesigns: vault.papercraftDesigns.filter((item) => item.designId !== entry.designId) })) return;
    if (!markSyncDeletion('papercraft', entry.designId)) setSaveError(true);
    showUndo(`Deleted “${entry.name}”.`, () => {
      // Restore from the latest stored vault so changes made meanwhile are kept.
      const latest = readWorkspaceVault();
      if (latest.papercraftDesigns.some((item) => item.designId === entry.designId)) return;
      persistVault({ ...latest, papercraftDesigns: [{ ...entry, updatedAt: new Date().toISOString() }, ...latest.papercraftDesigns] }, latest);
    });
  };

  const updatePapercraftDesign = (designId: string, updater: (design: PapercraftDesignEntry) => PapercraftDesignEntry) => {
    persistVault({
      ...vault,
      papercraftDesigns: vault.papercraftDesigns.map((design) => (design.designId === designId ? updater(design) : design)),
    });
  };

  const updateHtvDesign = (designId: string, updater: (design: HtvDesignEntry) => HtvDesignEntry) => {
    persistVault({
      ...vault,
      htvDesigns: vault.htvDesigns.map((design) => (design.designId === designId ? updater(design) : design)),
    });
  };

  return (
    <WorkspacePage tone="neutral">
      {saveError && <p role="alert" className="sticky top-0 z-30 bg-danger-50 p-3 text-danger-700">{t('Not saved. Check storage space or reload to see changes from another tab.')}</p>}
      <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-6">
        <WorkspaceQuickActions
          actions={[
            {
              label: 'Setup & calibration',
              description: 'Verify calibration before reopening a saved production job.',
              href: '/setup',
              icon: FolderHeart,
              tone: 'brand',
            },
            {
              label: 'Rhinestone studio',
              description: 'Resume an active rhinestone layout with the latest saved context.',
              href: studioStart,
              icon: Gem,
              tone: 'default',
            },
            {
              label: 'HTV studio',
              description: 'Jump to the garment workflow for the next cut or placement pass.',
              href: '/htv',
              icon: SwatchBook,
              tone: 'neutral',
            },
            {
              label: 'Papercraft studio',
              description: 'Open a 3D paper model, or start one from a built-in shape or your own file.',
              href: '/papercraft',
              icon: Box,
              tone: 'neutral',
            },
            {
              label: 'Production settings',
              description: 'Tune material defaults and quality checks before export.',
              href: '/settings',
              icon: Search,
              tone: 'neutral',
            },
          ]}
        />

        <WorkspaceModeBanner
          mode="My Designs"
          status={localOnly || unreadable ? 'Warning' : 'Ready'}
          project="Saved in this browser"
          guidance={t('Workspace backups include saved projects. Download local-only versions separately.')}
        />

        <WorkspaceHero
          eyebrow="My Designs"
          title={t('My Designs')}
          description={t('Open a saved design to keep working on it. Mark favourites and archive the ones you no longer need.')}
          tone="neutral"
        />

        {studio3Default && (
          <Link prefetch={false} href="/studio3?tool=projects" className="font-semibold text-violet-700 underline underline-offset-4">
            Öppna Studio 3-projekt och deras säkerhetskopior
          </Link>
        )}
        <section className="grid gap-4 md:grid-cols-5">
          <WorkspaceMetricCard label={t('Total saved')} value={savedCount} />
          <WorkspaceMetricCard label={t('Rhinestone')} value={rhinestoneDesigns.length + projects} />
          <WorkspaceMetricCard label={t('HTV')} value={vault.htvDesigns.length} />
          <WorkspaceMetricCard label={t('Papercraft')} value={vault.papercraftDesigns.length} />
          <WorkspaceMetricCard label={t('Calibration')} value={calibrationGate.approvedCalibrationCount > 0 ? `${calibrationGate.approvedCalibrationCount} approved` : 'Pending'} />
        </section>

        <BackupPanel
          onRestored={() => {
            setVault(readWorkspaceVault()); setPlans(readPlans()); setLayouts(readLayouts());
            void new LocalStorageTemplateLibraryRepository().list().then((record) => setRhinestoneDesigns(record.userTemplates));
          }}
        />

        <WorkspaceSurface className="p-5">
          <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
            <label className="flex items-center gap-3">
              <Search className="h-4 w-4 text-ink-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('Search by name or tag')} aria-label={t('Search designs')}
                className={workspaceInputClassName}
              />
            </label>
            <select value={studioFilter} onChange={(event) => setStudioFilter(event.target.value as StudioFilter)} className={workspaceSelectClassName} aria-label={t('Filter by studio')}>
              <option value="all">{t('All studios')}</option>
              <option value="rhinestone">{t('Rhinestone')}</option>
              <option value="combine">{t('Vinyl and stones')}</option>
              <option value="garment">{t('Garment plans')}</option>
              <option value="htv">{t('HTV')}</option>
              <option value="papercraft">{t('Papercraft')}</option>
            </select>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className={workspaceSelectClassName} aria-label={t('Filter by status')}>
              <option value="active">{t('Active')}</option>
              <option value="archived">{t('Archived')}</option>
              <option value="all">{t('All statuses')}</option>
            </select>
            <select value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)} className={workspaceSelectClassName} aria-label={t('Sort designs')}>
              <option value="recent">{t('Recently updated')}</option>
              <option value="name">{t('Name (A–Z)')}</option>
              <option value="favorites">{t('Favorites first')}</option>
            </select>
          </div>
        </WorkspaceSurface>

        {unreadable && <p role="alert">{t('Some local Studio 2 projects could not be read. Check My Projects in the editor before clearing storage.')}</p>}
        {combined.length > 0 && <WorkspaceSurface className="p-5">
          <h2 className="font-semibold text-ink">{t('Vinyl and stones')}</h2>
          <div className="mt-3 max-h-80 divide-y divide-border overflow-auto">
            {combined.map(v => <Link key={v.id} href={'/combine?layout=' + encodeURIComponent(v.id)}
              className="flex flex-wrap items-center justify-between gap-3 px-2 py-3 hover:bg-surface">
              <span className="min-w-0 break-words font-medium">{v.name}</span>
              <span className="text-sm">{v.size} · {new Date(v.updatedAt).toLocaleString()} · {t('Open')}</span>
            </Link>)}
          </div>
        </WorkspaceSurface>}
        {visiblePlans.length > 0 && <WorkspaceSurface className="p-5">
          <h2 className="font-semibold text-ink">{t('Garment plans')}</h2>
          <p className="mt-1 text-sm text-ink-secondary">{t('Plans include measurements only. Open a plan to check calibration on this device.')}</p>
          <div className="mt-3 max-h-80 divide-y divide-border overflow-auto">
            {visiblePlans.map(plan => <Link key={plan.id} href={'/garment?plan=' + encodeURIComponent(plan.id)}
              className="flex flex-wrap items-center justify-between gap-3 px-2 py-3 hover:bg-surface">
              <span className="min-w-0 break-words font-medium">{plan.name}</span>
              <span className="text-sm">{plan.ownW && plan.ownH ? plan.ownW + ' × ' + plan.ownH + ' mm · ' : ''}{plan.stoneSize} · {new Date(plan.updatedAt).toLocaleDateString()} · {t('Open')}</span>
            </Link>)}
          </div>
        </WorkspaceSurface>}
        {visibleStudio2.length > 0 && (
          <WorkspaceSurface className="p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink"><Gem className="h-4 w-4" /> Rhinestone Studio 2.0</h2>
            {localOnly && (
              <p className="mt-2 text-sm leading-6 text-amber-700">
                {t('Download local-only versions first. Back up the workspace and check the files. To free space, remove unneeded V1, HTV or Papercraft designs you have backed up, then retry saving. Keep browser data intact.')}
              </p>
            )}
            {projectNotice && <p role="status" className="mt-2 text-sm">{projectNotice}</p>}
            <div className="mt-3 max-h-80 divide-y divide-border overflow-auto">
              {visibleStudio2.map(({ entry: d, inBackup, retry }) => (
                <article key={d.designId + '/' + d.revisionId} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <button type="button" className="flex min-w-0 flex-1 basis-64 items-center gap-3 text-left hover:text-brand-600"
                    onClick={() => router.push('/rhinestone/studio/?project=' + encodeURIComponent(d.designId))}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{d.snapshot.doc.name}</span>
                      <span className={inBackup ? 'text-xs text-ink-muted' : 'text-xs font-medium text-amber-700'}>
                        v{d.revision} · {new Date(d.updatedAt).toLocaleString()} · {inBackup ? t('Included in the next backup') : t('Local only · excluded from backup')}
                      </span>
                    </span>
                    <span className="text-sm font-semibold">{t('Open')}</span>
                  </button>
                  <button type="button" className="min-h-10 text-sm font-medium underline"
                    onClick={() => downloadJson((d.snapshot.doc.name || 'Studio') + ' · v' + d.revision + '.studio.json', JSON.stringify(d.snapshot))}>
                    {t('Download project file')}
                  </button>
                  {retry && <button type="button" className="min-h-10 text-sm font-medium underline"
                    onClick={() => void retryProject(d)}>{t('Retry saving to workspace')}</button>}
                </article>
              ))}
            </div>
          </WorkspaceSurface>
        )}

        <section className="grid gap-5 xl:grid-cols-2">
          {visibleDesigns.map((design) => (
            <article key={`${design.studio}:${design.id}`} className="rounded-[2rem] border border-border/80 bg-[rgba(255,255,255,0.92)] p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-ink-secondary">
                    {design.studio === 'rhinestone' ? <Gem className="h-3.5 w-3.5" /> : design.studio === 'papercraft' ? <Box className="h-3.5 w-3.5" /> : <SwatchBook className="h-3.5 w-3.5" />}
                    {design.studio}
                  </div>
                  <h2 className="mt-4 text-2xl font-semibold text-ink">{design.name}</h2>
                </div>
                <button
                  onClick={() => {
                    if (design.studio === 'rhinestone') {
                      void favoriteRhinestoneDesign(design.id, !design.favorite);
                    } else if (design.studio === 'papercraft') {
                      updatePapercraftDesign(design.id, (current) => ({ ...current, favorite: !current.favorite, updatedAt: new Date().toISOString() }));
                    } else {
                      updateHtvDesign(design.id, (current) => ({ ...current, favorite: !current.favorite, updatedAt: new Date().toISOString() }));
                    }
                  }}
                  aria-label={design.favorite ? `Remove ${design.name} from favorites` : `Add ${design.name} to favorites`}
                  aria-pressed={design.favorite}
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl transition ${design.favorite ? 'bg-warning-50 text-warning-600' : 'bg-surface text-ink-muted hover:text-ink'}`}
                >
                  <Star className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 overflow-hidden rounded-[1.5rem] border border-border bg-surface">
                {design.studio === 'rhinestone' && (design.meta as TemplateLibraryEntry).previewRef ? (
                  // eslint-disable-next-line @next/next/no-img-element -- client-generated data: URI thumbnail
                  <img
                    src={(design.meta as TemplateLibraryEntry).previewRef ?? undefined}
                    alt={`Preview of ${design.name}`}
                    className="h-36 w-full bg-white object-contain p-2"
                  />
                ) : design.studio === 'papercraft' && savedDesignThumbnail(design.meta as PapercraftDesignEntry) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- picture of the model made in the browser (a data: SVG)
                  <img
                    src={savedDesignThumbnail(design.meta as PapercraftDesignEntry) ?? undefined}
                    alt={`Preview of ${design.name}`}
                    className="h-36 w-full bg-white object-contain p-2"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-white px-4 text-center text-lg font-semibold text-ink-secondary">
                    {design.studio === 'htv' ? (design.meta as HtvDesignEntry).previewText || design.name : design.name}
                  </div>
                )}
                <div className="border-t border-border px-5 py-3">
                  {design.studio === 'rhinestone' ? (
                    <>
                      <div className="text-sm font-medium text-ink">{(design.meta as TemplateLibraryEntry).stoneCount} stones</div>
                      <div className="mt-1 text-xs text-ink-secondary">Sizes: {(design.meta as TemplateLibraryEntry).stoneSizes.join(', ') || '—'}</div>
                    </>
                  ) : design.studio === 'papercraft' ? (
                    <>
                      <div className="text-sm font-medium text-ink">{(design.meta as PapercraftDesignEntry).sourceLabel}</div>
                      <div className="mt-1 text-xs text-ink-secondary">{(design.meta as PapercraftDesignEntry).sizeLabel}</div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-medium text-ink">{(design.meta as HtvDesignEntry).layerCount} layers</div>
                      <div className="mt-1 text-xs text-ink-secondary">{(design.meta as HtvDesignEntry).garmentLabel}</div>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {design.tags.map((tag) => (
                  <WorkspaceTag key={tag}>{tag}</WorkspaceTag>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  onClick={() => router.push(`/${design.studio}?designId=${design.id}`)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[linear-gradient(135deg,var(--color-brand-600),var(--color-accent-600))] px-4 py-3 text-sm font-semibold text-ink-inverse"
                >
                  <FolderHeart className="h-4 w-4" />
                  {t('Open and continue')}
                </button>
                <button
                  onClick={() => setRenameTarget({ studio: design.studio, id: design.id, name: design.name })}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-ink-secondary transition hover:text-ink"
                >
                  <Pencil className="h-4 w-4" />
                  {t('Rename')}
                </button>
                <button
                  onClick={() => {
                    if (design.studio === 'rhinestone') {
                      updateDesignArchived(`rhinestone:${design.id}`, !design.archived);
                    } else if (design.studio === 'papercraft') {
                      updatePapercraftDesign(design.id, (current) => ({ ...current, archived: !current.archived, updatedAt: new Date().toISOString() }));
                    } else {
                      updateHtvDesign(design.id, (current) => ({ ...current, archived: !current.archived, updatedAt: new Date().toISOString() }));
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-ink-secondary transition hover:text-ink"
                >
                  <Archive className="h-4 w-4" />
                  {design.archived ? 'Restore' : 'Archive'}
                </button>
                <button
                  onClick={() => {
                    if (design.studio === 'rhinestone') {
                      void deleteRhinestoneDesign(design.meta as TemplateLibraryEntry);
                    } else if (design.studio === 'papercraft') {
                      deletePapercraftDesign(design.meta as PapercraftDesignEntry);
                    } else {
                      deleteHtvDesign(design.meta as HtvDesignEntry);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-danger-50 px-4 py-3 text-sm font-medium text-danger-600 transition hover:bg-danger-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                  {t('Delete')}
                </button>
              </div>

              <div className="mt-4 text-xs text-ink-muted" title={new Date(design.updatedAt).toLocaleString()}>
                Updated {now ? formatRelativeTime(design.updatedAt, now) : '…'}
              </div>
            </article>
          ))}
        </section>

        {visibleDesigns.length === 0 && visibleStudio2.length === 0 && visiblePlans.length === 0 && combined.length === 0 && (
          savedCount === 0 ? (
            <WorkspaceEmptyState
              title={t('No saved designs yet')}
              description={t('Press Save in the Rhinestone, HTV or Papercraft studio to keep a design in this browser. It will appear here. Autosave only protects your current session, so it is not listed.')}
            />
          ) : (
            <WorkspaceEmptyState
              title={t('No designs match the current filters')}
              description={t('Switch studio or status filters, or clear the search to see everything again. Archived designs are hidden under the Active filter.')}
            />
          )
        )}
      </div>

      <PromptDialog
        open={renameTarget !== null}
        title={t('Rename design')}
        label={t('Design name')}
        initialValue={renameTarget?.name ?? ''}
        confirmLabel={t('Rename')}
        onSubmit={(value) => { void submitRename(value); }}
        onCancel={() => setRenameTarget(null)}
      />
      <UndoToast
        message={undoState?.message ?? null}
        toastId={undoState?.toastId ?? 0}
        onUndo={() => {
          undoState?.undo();
          setUndoState(null);
        }}
        onDismiss={() => setUndoState(null)}
      />
    </WorkspacePage>
  );
}
