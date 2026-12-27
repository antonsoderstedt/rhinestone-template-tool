'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, Gem, Image as ImageIcon, LibraryBig, Search, Star, SwatchBook, Trash2, Upload } from 'lucide-react';
import {
  type WorkspaceAsset,
  type WorkspaceVault,
  EMPTY_WORKSPACE_VAULT,
  makeWorkspaceId,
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
import UndoToast from '../components/UndoToast';
import {
  DEFAULT_ASSET_UPLOAD_MAX_SIZE_BYTES,
  validateAssetUpload,
} from '@/src/lib/rhinestone-engine/index';

import { markSyncDeletion } from '../lib/sync/syncJournal';
import { useVaultCommit } from '../lib/useVaultCommit';
import { useT } from '../lib/i18n';
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

async function fileToAsset(file: File, svgTextOverride?: string | null): Promise<WorkspaceAsset> {
  const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
  const svgText = isSvg ? (typeof svgTextOverride === 'string' ? svgTextOverride : await file.text()) : null;
  const sourceDataUrl = isSvg
    ? `data:image/svg+xml;utf8,${encodeURIComponent(svgText ?? '')}`
    : await readFileAsDataUrl(file);
  const now = new Date().toISOString();

  return {
    assetId: makeWorkspaceId('asset'),
    name: file.name.replace(/\.[^.]+$/, ''),
    fileName: file.name,
    kind: isSvg ? 'svg' : 'image',
    mimeType: file.type || (isSvg ? 'image/svg+xml' : 'application/octet-stream'),
    sizeBytes: file.size,
    tags: [isSvg ? 'vector' : 'raster'],
    favorite: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
    previewDataUrl: sourceDataUrl,
    sourceDataUrl,
    svgText,
  };
}

function getUploadRejectionMessage(code: ReturnType<typeof validateAssetUpload>['code']): string {
  switch (code) {
    case 'not_a_valid_svg':
      return 'not a valid SVG';
    case 'no_supported_shapes':
      return 'no supported shapes';
    case 'file_too_large':
      return 'file too large';
    case 'unsafe_content':
      return 'unsafe content (an embedded picture, script or outside link)';
    default:
      return 'upload failed';
  }
}

export default function LibraryPage() {
  const t = useT();
  const router = useRouter();
  const [vault, setVault] = useState<WorkspaceVault>(EMPTY_WORKSPACE_VAULT);
  const { persistVault, saveError, setSaveError } = useVaultCommit(vault, setVault);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'svg' | 'image'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'favorites'>('recent');
  const [tagFilter, setTagFilter] = useState('all');
  const [undoState, setUndoState] = useState<{ toastId: number; message: string; asset: WorkspaceAsset } | null>(null);
  const [uploadSummary, setUploadSummary] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
    details: string[];
  } | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      setVault(readWorkspaceVault());
      const find = new URLSearchParams(window.location.hash.slice(1)).get('find');
      if (find) setQuery(find);
    });
  }, []);

  const allTags = useMemo(
    () => Array.from(new Set(vault.assets.flatMap((asset) => asset.tags))).sort((a, b) => a.localeCompare(b)),
    [vault.assets],
  );

  const visibleAssets = useMemo(() => {
    const loweredQuery = query.trim().toLowerCase();
    const filtered = vault.assets.filter((asset) => {
      if (kindFilter !== 'all' && asset.kind !== kindFilter) return false;
      if (statusFilter === 'active' && asset.archived) return false;
      if (statusFilter === 'archived' && !asset.archived) return false;
      if (tagFilter !== 'all' && !asset.tags.includes(tagFilter)) return false;
      if (!loweredQuery) return true;
      return `${asset.name} ${asset.fileName} ${asset.tags.join(' ')}`.toLowerCase().includes(loweredQuery);
    });

    filtered.sort((left, right) => {
      if (sortBy === 'name') return left.name.localeCompare(right.name);
      if (sortBy === 'favorites') {
        if (left.favorite !== right.favorite) return Number(right.favorite) - Number(left.favorite);
      }
      return right.updatedAt.localeCompare(left.updatedAt);
    });
    return filtered;
  }, [kindFilter, query, sortBy, statusFilter, tagFilter, vault.assets]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const nextAssets: WorkspaceAsset[] = [];
    const details: string[] = [];
    const rejectionReasons: string[] = [];

    for (const file of Array.from(files)) {
      const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
      const svgText = isSvg ? await file.text().catch(() => null) : null;
      const validation = validateAssetUpload({
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        svgText,
        maxSizeBytes: DEFAULT_ASSET_UPLOAD_MAX_SIZE_BYTES,
      });

      if (!validation.valid) {
        const reason = getUploadRejectionMessage(validation.code);
        rejectionReasons.push(reason);
        details.push(`${file.name} — rejected: ${reason}`);
        continue;
      }

      try {
        const asset = await fileToAsset(file, svgText);
        nextAssets.push(asset);
        details.push(`${file.name} — added`);
      } catch {
        rejectionReasons.push('could not read file');
        details.push(`${file.name} — rejected: could not read file`);
      }
    }

    if (nextAssets.length > 0) {
      const nextVault = {
        ...vault,
        assets: [...nextAssets, ...vault.assets],
      };
      if (!persistVault(nextVault)) { setUploadSummary(null); return; }
    }

    const addedCount = nextAssets.length;
    const rejectedCount = details.length - addedCount;
    const distinctReasons = Array.from(new Set(rejectionReasons));
    const message = rejectedCount > 0
      ? `${addedCount} added, ${rejectedCount} rejected: ${distinctReasons.join(', ')}`
      : `${addedCount} added`;
    setUploadSummary({
      tone: rejectedCount === 0 ? 'success' : addedCount > 0 ? 'warning' : 'error',
      message,
      details,
    });
  };

  const updateAsset = (assetId: string, updater: (asset: WorkspaceAsset) => WorkspaceAsset) => {
    const nextVault = {
      ...vault,
      assets: vault.assets.map((asset) => (asset.assetId === assetId ? updater(asset) : asset)),
    };
    persistVault(nextVault);
  };

  const deleteAsset = (asset: WorkspaceAsset) => {
    if (!persistVault({ ...vault, assets: vault.assets.filter((item) => item.assetId !== asset.assetId) })) return;
    if (!markSyncDeletion('asset', asset.assetId)) setSaveError(true);
    setUndoState((current) => ({ toastId: (current?.toastId ?? 0) + 1, message: `Deleted “${asset.name}”.`, asset }));
  };

  const undoDeleteAsset = () => {
    if (!undoState) return;
    // Restore into the latest stored vault so edits made in the meantime are kept.
    const latest = readWorkspaceVault();
    if (!latest.assets.some((item) => item.assetId === undoState.asset.assetId)) {
      if (!persistVault({ ...latest, assets: [{ ...undoState.asset, updatedAt: new Date().toISOString() }, ...latest.assets] }, latest)) return;
    }
    setUndoState(null);
  };

  return (
    <WorkspacePage tone="brand">
      {saveError && <p role="alert" className="sticky top-0 z-30 bg-danger-50 p-3 text-danger-700">{t('Not saved. Check storage space or reload to see changes from another tab.')}</p>}
      <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-6">
        <WorkspaceHero
          eyebrow="Library"
          title={t('Library')}
          description={t('Keep your SVG and image files here and open them in the studio. Vector files go to Rhinestone, pictures can be traced for HTV.')}
          tone="brand"
          actions={(
            <label className="inline-flex cursor-pointer items-center gap-3 rounded-2xl bg-ink px-5 py-3 text-sm font-semibold text-ink-inverse shadow-lg shadow-sand-900/15 transition hover:bg-sand-800">
              <Upload className="h-4 w-4" />
              {t('Bulk upload assets')}
              <input
                type="file"
                accept=".svg,.png,.jpg,.jpeg,image/svg+xml,image/png,image/jpeg"
                multiple
                className="hidden"
                onChange={(event) => {
                  void handleUpload(event.target.files);
                  event.target.value = '';
                }}
              />
            </label>
          )}
        />

        <section className="grid gap-4 md:grid-cols-3">
          <WorkspaceMetricCard label={t('Assets')} value={vault.assets.length} />
          <WorkspaceMetricCard label={t('Vectors')} value={vault.assets.filter((asset) => asset.kind === 'svg').length} />
          <WorkspaceMetricCard label={t('Favorited')} value={vault.assets.filter((asset) => asset.favorite).length} />
        </section>

        <WorkspaceSurface className="p-5">
          {uploadSummary && (
            <div
              role="status"
              className={`mb-4 rounded-2xl border px-4 py-3 text-sm ${
                uploadSummary.tone === 'success'
                  ? 'border-success-500/30 bg-success-50 text-success-700'
                  : uploadSummary.tone === 'warning'
                    ? 'border-warning-500/30 bg-warning-50 text-warning-700'
                    : 'border-danger-500/30 bg-danger-50 text-danger-700'
              }`}
            >
              <p className="font-semibold">{uploadSummary.message}</p>
              <ul className="mt-2 space-y-1 text-xs">
                {uploadSummary.details.map((detail, index) => (
                  <li key={`${index}-${detail}`}>{detail}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-3 lg:grid-cols-[1.8fr_repeat(4,minmax(0,1fr))]">
            <label className="flex items-center gap-3">
              <Search className="h-4 w-4 text-ink-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                type="search"
                aria-label={t('Search by name, filename, or tag')}
                placeholder={t('Search by name, filename, or tag')}
                className={workspaceInputClassName}
              />
            </label>
            <select value={kindFilter} onChange={(event) => setKindFilter(event.target.value as typeof kindFilter)} className={workspaceSelectClassName} aria-label={t('Filter by kind')}>
              <option value="all">{t('All kinds')}</option>
              <option value="svg">{t('SVG only')}</option>
              <option value="image">{t('Image only')}</option>
            </select>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className={workspaceSelectClassName} aria-label={t('Filter by status')}>
              <option value="active">{t('Active')}</option>
              <option value="archived">{t('Archived')}</option>
              <option value="all">{t('All statuses')}</option>
            </select>
            <select value={tagFilter} onChange={(event) => setTagFilter(event.target.value)} className={workspaceSelectClassName} aria-label={t('Filter by tag')}>
              <option value="all">{t('All tags')}</option>
              {allTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
            </select>
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className={workspaceSelectClassName} aria-label={t('Sort assets')}>
              <option value="recent">{t('Recently updated')}</option>
              <option value="name">{t('Name')}</option>
              <option value="favorites">{t('Favorites first')}</option>
            </select>
          </div>
        </WorkspaceSurface>

        <section className="grid gap-5 xl:grid-cols-2">
          {visibleAssets.map((asset) => (
            <article key={asset.assetId} className="group overflow-hidden rounded-[2rem] border border-border/80 bg-[rgba(255,255,255,0.92)] shadow-sm transition hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md">
              <div className="flex min-h-[280px] items-center justify-center bg-[linear-gradient(180deg,#ffffff,#f7f2ea)] p-5">
                {asset.kind === 'image' ? (
                  // eslint-disable-next-line @next/next/no-img-element -- asset previews are client-side data URLs, not remote media
                  <img src={asset.previewDataUrl} alt={asset.name} className="max-h-64 rounded-2xl object-contain shadow-md shadow-sand-900/10" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- asset previews are client-side SVG data URLs
                  <img src={asset.previewDataUrl} alt={asset.name} className="max-h-64 rounded-2xl object-contain" />
                )}
              </div>

              <div className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-ink-secondary">
                    {asset.kind === 'svg' ? <LibraryBig className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />}
                    {asset.kind}
                  </div>
                  <div className="text-xs text-ink-muted">Updated {new Date(asset.updatedAt).toLocaleDateString()}</div>
                </div>

                <input
                  value={asset.name}
                  onChange={(event) => updateAsset(asset.assetId, (current) => ({ ...current, name: event.target.value, updatedAt: new Date().toISOString() }))}
                  className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-lg font-semibold text-ink focus:border-accent-300"
                />

                <label className="block space-y-2 text-sm text-ink-secondary">
                  <span className="font-medium text-ink">{t('Tags')}</span>
                  <input
                    value={asset.tags.join(', ')}
                    onChange={(event) => updateAsset(asset.assetId, (current) => ({
                      ...current,
                      tags: event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean),
                      updatedAt: new Date().toISOString(),
                    }))}
                    className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink focus:border-accent-300"
                    placeholder="competition, bride, mascot, chrome"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  {asset.tags.map((tag) => (
                    <WorkspaceTag key={tag}>{tag}</WorkspaceTag>
                  ))}
                </div>

                <div className="grid gap-2 md:grid-cols-2">
                  <button
                    onClick={() => router.push(`/rhinestone?asset=${asset.assetId}`)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm font-semibold text-ink transition hover:border-accent-300 hover:text-accent-600"
                  >
                    <Gem className="h-4 w-4" />
                    {t('Open in Rhinestone')}
                  </button>
                  <button
                    onClick={() => router.push(`/htv?asset=${asset.assetId}`)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm font-semibold text-ink transition hover:border-brand-300 hover:text-brand-600"
                  >
                    <SwatchBook className="h-4 w-4" />
                    {t('Open in HTV')}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                  <button
                    onClick={() => updateAsset(asset.assetId, (current) => ({ ...current, favorite: !current.favorite, updatedAt: new Date().toISOString() }))}
                    className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${asset.favorite ? 'bg-warning-50 text-warning-600' : 'bg-surface text-ink-secondary hover:bg-surface-raised hover:text-ink'}`}
                  >
                    <Star className="h-4 w-4" />
                    {asset.favorite ? 'Favorited' : 'Favorite'}
                  </button>
                  <button
                    onClick={() => updateAsset(asset.assetId, (current) => ({ ...current, archived: !current.archived, updatedAt: new Date().toISOString() }))}
                    className="inline-flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm font-medium text-ink-secondary transition hover:bg-surface-raised hover:text-ink"
                  >
                    <Archive className="h-4 w-4" />
                    {asset.archived ? 'Restore' : 'Archive'}
                  </button>
                  <button
                    onClick={() => deleteAsset(asset)}
                    className="inline-flex items-center gap-2 rounded-xl bg-danger-50 px-3 py-2 text-sm font-medium text-danger-600 transition hover:bg-danger-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                    {t('Delete')}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>

        {visibleAssets.length === 0 && (
          <WorkspaceEmptyState
            title={t('No assets match the current filters')}
            description={t('Upload a batch of SVGs, PNGs, or JPGs, or change the filters to bring archived items back into view.')}
          />
        )}
      </div>

      <UndoToast
        message={undoState?.message ?? null}
        toastId={undoState?.toastId ?? 0}
        onUndo={undoDeleteAsset}
        onDismiss={() => setUndoState(null)}
      />
    </WorkspacePage>
  );
}