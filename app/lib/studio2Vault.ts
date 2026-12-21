import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { DEFAULT_TEMPLATE_LIBRARY_STORAGE_KEY, LocalStorageTemplateLibraryRepository } from '@/src/lib/rhinestone-engine/templateLibrary/repository';
import { inspectWorkspaceVault, WORKSPACE_VAULT_STORAGE_KEY, writeStudio2Designs } from './workspaceVault';
import { dataFingerprint } from './sync/localItems';
import { createBrowserSyncDeps, SYNC_STATE_STORAGE_KEY } from './sync/syncClient';
import { savedConflicts } from './sync/syncJournal';
import { getSyncSnapshot, runSyncNow, subscribeSync, type SyncPhase } from './sync/syncStore';
import { isStudio2Design, readStudio2Project, STUDIO2_VERSION, type Studio2Design } from './studio2Project';

type Result = 'ok' | 'conflict' | 'damaged' | 'unavailable' | 'failed';
type Legacy = { name: string; source: string; data: unknown; href?: string };

function read() {
  const { status, vault } = inspectWorkspaceVault();
  return { status, designs: vault.studio2Designs ?? [] };
}

/** A local commit comes first. A different head in the shared vault must never be silently replaced. */
function save(entry: Studio2Design, expected: string | null): Result {
  if (!isStudio2Design(entry)) return 'failed';
  const { status, vault } = inspectWorkspaceVault();
  if (status === 'damaged' || status === 'unavailable') return status;
  const items = vault.studio2Designs ?? [];
  const previous = items.find(d => d.designId === entry.designId);
  if (previous?.revisionId === entry.revisionId) return JSON.stringify(previous) === JSON.stringify(entry) ? 'ok' : 'conflict';
  if ((previous?.revisionId ?? null) !== expected ||
      (previous && (previous.revision >= entry.revision || Date.parse(previous.updatedAt) >= Date.parse(entry.updatedAt)))) return 'conflict';
  const next = previous ? items.map(d => d === previous ? entry : d) : [...items, entry];
  if (writeStudio2Designs(next, vault)) return 'ok';
  const latest = read().designs.find(d => d.designId === entry.designId);
  return (latest?.revisionId ?? null) !== expected ? 'conflict' : 'failed';
}

function enabled() {
  return process.env.NEXT_PUBLIC_SYNC_ENABLED === '1' && getSyncSnapshot().phase !== 'disabled';
}

/** The global indicator can be green while this particular revision is still waiting for its first upload. */
function phase(designId: string, revisionId: string): SyncPhase {
  if (!enabled()) return 'disabled';
  const state = getSyncSnapshot().phase;
  if (state !== 'ok' && state !== 'unknown') return state;
  const design = read().designs.find(d => d.designId === designId);
  if (design?.revisionId !== revisionId) return 'conflict';
  const receipts: Record<string, string> = {};
  const times = createBrowserSyncDeps().loadSynced(receipts);
  const key = 'studio2:' + designId;
  return times[key] === design.updatedAt && receipts[key] === dataFingerprint(JSON.stringify(design)) ? 'ok' : 'pending';
}

function subscribe(listener: () => void) {
  const stop = subscribeSync(listener);
  const changed = (event: StorageEvent) => {
    if (!event.key || event.key === WORKSPACE_VAULT_STORAGE_KEY || event.key === SYNC_STATE_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', changed);
  return () => {
    stop();
    window.removeEventListener('storage', changed);
  };
}

async function legacy(): Promise<Legacy[]> {
  const designs: Legacy[] = [];
  const { userTemplates } = await new LocalStorageTemplateLibraryRepository().list();
  for (const item of userTemplates) {
    if (!item.builtIn && !item.readOnly) designs.push({
      name: item.name, source: 'Rhinestone v1', data: item.snapshot.project,
      href: withBasePath('/rhinestone/?designId=' + encodeURIComponent(item.templateId)),
    });
  }
  const autosave = localStorage.getItem(DEFAULT_TEMPLATE_LIBRARY_STORAGE_KEY + '-autosave');
  if (autosave) {
    try {
      const entry = JSON.parse(autosave);
      if (entry?.snapshot?.project) designs.push({
        name: entry.name, source: 'Senaste utkastet i v1', data: entry.snapshot.project, href: withBasePath('/rhinestone/'),
      });
    } catch { /* Leave a damaged autosave untouched for recovery in the original editor. */ }
  }
  return designs;
}

function conflicts(): Legacy[] {
  const entries: Legacy[] = [];
  for (const [key, data] of Object.entries(savedConflicts())) {
    if (!key.startsWith('studio2:')) continue;
    try {
      const copy = JSON.parse(data);
      if (isStudio2Design(copy)) entries.push({
        name: copy.snapshot.doc.name, source: 'Synkkonflikt · v' + copy.revision, data: copy.snapshot,
      });
    } catch { /* The raw conflict download in My Designs still includes this record. */ }
  }
  return entries;
}

/** All browser state stays in the hosting page's existing workspace and sync manager. */
export const studio2Vault = {
  version: STUDIO2_VERSION, read, save, phase, subscribe, legacy, conflicts, enabled,
  parse: readStudio2Project,
  backupUrl: withBasePath('/designs/#workspace-backup'),
  classicUrl: withBasePath('/rhinestone/'),
  async sync() {
    if (enabled()) await runSyncNow(true);
    return getSyncSnapshot().phase;
  },
};
