/**
 * One round of syncing this browser with the server. The parts that touch the world (the server, this device's stores, the saved
 * state) are passed in, so the logic can be tested with two pretend devices and an in-memory server.
 */

import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { nextSyncedState, planSync, itemKey, type ItemRef, type RemoteRef, type SyncKind } from './syncPlan';
import { deletionFor, clearDeletion, preserveConflict } from './syncJournal';
import { applyRemoteItem, storesReadable, deleteLocalItem, listLocalItems, readLocalItemData } from './localItems';

export interface SyncDeps {
  /** null when this site has no sync server (GitHub Pages, local development). */
  fetchManifest(): Promise<RemoteRef[] | null>;
  putItem(kind: SyncKind, id: string, updatedAt: string, data: string | null, expected?: string): Promise<void>;
  getItem(kind: SyncKind, id: string): Promise<{ data: string; updatedAt: string } | null>;
  listLocal(): ItemRef[];
  readLocal(kind: SyncKind, id: string): string | null;
  applyLocal(kind: SyncKind, id: string, data: string, updatedAt: string): boolean;
  deleteLocal(kind: SyncKind, id: string): boolean;
  loadSynced(): Record<string, string>;
  saveSynced(state: Record<string, string>): boolean | void;
  readable?(): boolean;
  deletionFor?(key: string): string | null;
  clearDeletion?(key: string, stamp: string): void;
  preserveConflict?(key: string, updatedAt: string, data: string): boolean;
  now(): string;
}

export interface SyncOutcome {
  status: 'disabled' | 'ok' | 'partial' | 'conflict' | 'damaged';
  pushed: number;
  pulled: number;
  removedHere: number;
  removedThere: number;
  failed: number;
}

const EMPTY: SyncOutcome = { status: 'disabled', pushed: 0, pulled: 0, removedHere: 0, removedThere: 0, failed: 0 };

class Conflict extends Error {}

export async function syncOnce(deps: SyncDeps): Promise<SyncOutcome> {
  const remote = await deps.fetchManifest();
  if (remote === null) return EMPTY;
  if (deps.readable && !deps.readable()) return { ...EMPTY, status: 'damaged', failed: 1 };

  const synced = deps.loadSynced();
  const local = deps.listLocal();
  const localTimes = nextSyncedState(local);
  const remoteByKey = new Map(remote.map(r => [itemKey(r.kind, r.id), r]));
  const acknowledged = { ...synced };
  const deletions: Record<string,string> = {};
  for (const [key, r] of remoteByKey) {
    const deletion = deps.deletionFor?.(key);
    if (deletion) {
      if (localTimes[key] || r.deleted) deps.clearDeletion?.(key, deletion);
      else deletions[key] = deletion;
    }
    if (r.updatedAt === localTimes[key] && !r.deleted) acknowledged[key] = r.updatedAt;
  }
  const actions = planSync(local, remote, synced, deps.now(), deletions);
  const outcome: SyncOutcome = { ...EMPTY, status: 'ok' };
  const jobs = actions.map(action => ({ action, before: deps.readLocal(action.kind, action.id) }));
  for (const {action, before} of jobs) {
    const {kind,id} = action;
    const key = itemKey(kind,id);
    const previous = remoteByKey.get(key);
    const check = () => {
      if (deps.readable && !deps.readable()) throw Error('Unreadable local store');
      if (deps.readLocal(kind,id) !== before || (deps.deletionFor?.(key) ?? null) !== (deletions[key] ?? null)) throw new Conflict();
    };
    const keep = (updatedAt: string, value: string) => {
      if (deps.preserveConflict && !deps.preserveConflict(key, updatedAt, value)) throw Error('No room for conflict copy');
      outcome.status = 'conflict';
    };
    try {
      check();
      // Re-read the server revision before risking either side of an offline edit.
      const diverged = previous && synced[key] && previous.updatedAt !== synced[key] && localTimes[key] !== synced[key];
      if (diverged && before !== null && localTimes[key]) keep(localTimes[key]!,before);
      if (action.type === 'pull' || (diverged && action.type === 'push' && !previous?.deleted)) {
        const item = await deps.getItem(kind,id);
        if (!item) throw Error('Download failed');
        if (item.updatedAt !== previous?.updatedAt || deps.readLocal(kind,id) !== before) {
          keep(item.updatedAt, item.data);
          throw new Conflict();
        }
        check();
        if (action.type === 'pull') {
          if (!deps.applyLocal(kind,id,item.data,item.updatedAt)) throw Error('Local write failed');
          acknowledged[key] = item.updatedAt;
          outcome.pulled++;
        } else keep(item.updatedAt,item.data);
      }
      if (action.type === 'push' || action.type === 'push-delete') {
        check();
        if (action.type === 'push' && before === null) throw new Conflict();
        await deps.putItem(kind,id,action.updatedAt,before,previous?.updatedAt ?? '');
        if (action.type === 'push') {
          acknowledged[key] = action.updatedAt;
          outcome.pushed++;
        } else {
          delete acknowledged[key];
          outcome.removedThere++;
        }
        check();
      }
      if (action.type === 'delete-local') {
        check();
        if (!deps.deleteLocal(kind,id)) throw Error('Local delete failed');
        delete acknowledged[key];
        outcome.removedHere++;
      }
      if (deletions[key]) deps.clearDeletion?.(key,deletions[key]!);
    } catch (error) {
      if (error instanceof Conflict) outcome.status = 'conflict';
      outcome.failed++;
    }
  }
  if (deps.saveSynced(acknowledged) === false) outcome.failed++;
  if (outcome.failed > 0 && outcome.status === 'ok') outcome.status = 'partial';
  return outcome;
}

// ─── The real thing ───────────────────────────────────────────────────────────

export const SYNC_STATE_STORAGE_KEY = 'rhinestone-sync-state-v1';

const itemUrl = (kind: string, id: string, extra = '') =>
  withBasePath(`/api/sync/item?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}${extra}`);

export function createBrowserSyncDeps(fetcher: typeof fetch = fetch): SyncDeps {
  return {
    readable: storesReadable, deletionFor, clearDeletion, preserveConflict,
    async fetchManifest() {
      const response = await fetcher(withBasePath('/api/sync/manifest'), { cache: 'no-store', credentials: 'same-origin' });
      if (response.status === 404) return null;
      if (!response.ok || !(response.headers.get('content-type') ?? '').includes('application/json')) {
        if (response.status === 401 || response.status === 403) throw new Error('Not signed in');
        throw Error('Manifest unavailable');
      }
      const body = (await response.json()) as { items?: RemoteRef[] };
      if (!Array.isArray(body.items)) throw Error('Invalid manifest');
      return body.items;
    },
    async putItem(kind, id, updatedAt, data, expected) {
      const deleted = data === null;
      const response = await fetcher(itemUrl(kind, id, `&updatedAt=${encodeURIComponent(updatedAt)}${deleted ? '&deleted=1' : ''}`), {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'text/plain; charset=utf-8', ...(expected === undefined ? {} : { 'x-sync-expected': expected || 'absent' }) },
        body: deleted ? '' : data,
      });
      if (response.status === 409) throw new Conflict();
      if (!response.ok) throw new Error(`Upload failed (${response.status})`);
    },
    async getItem(kind, id) {
      const response = await fetcher(itemUrl(kind, id), { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) return null;
      const updatedAt = response.headers.get('x-sync-updated-at');
      return updatedAt ? { data: await response.text(), updatedAt } : null;
    },
    listLocal: listLocalItems,
    readLocal: readLocalItemData,
    applyLocal: applyRemoteItem,
    deleteLocal: deleteLocalItem,
    loadSynced() {
      try {
        const raw = globalThis.localStorage?.getItem(SYNC_STATE_STORAGE_KEY);
        const parsed = raw ? (JSON.parse(raw) as { items?: Record<string, string> }) : null;
        return parsed && typeof parsed.items === 'object' && parsed.items ? parsed.items : {};
      } catch {
        return {};
      }
    },
    saveSynced(state) {
      try {
        const payload = JSON.stringify({ version: 1, syncedAt: new Date().toISOString(), items: state });
        globalThis.localStorage?.setItem(SYNC_STATE_STORAGE_KEY, payload);
        return globalThis.localStorage?.getItem(SYNC_STATE_STORAGE_KEY) === payload;
      } catch {
        return false;
      }
    },
    now: () => new Date().toISOString(),
  };
}
