/**
 * One round of syncing this browser with the server. The parts that touch the world (the server, this device's stores, the saved
 * state) are passed in, so the logic can be tested with two pretend devices and an in-memory server.
 */

import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { nextSyncedState, planSync, itemKey, isKnownKind, type ItemRef, type RemoteRef, type SyncKind } from './syncPlan';
import { deletionFor, clearDeletion, preserveConflict } from './syncJournal';
import { applyRemoteItem, dataFingerprint, storesReadable, deleteLocalItem, listLocalItems, privateProjectCopy, readLocalItemData } from './localItems';

export interface SyncDeps {
  /** null when this site has no sync server (GitHub Pages, local development). */
  fetchManifest(): Promise<RemoteRef[] | null>;
  putItem(kind: SyncKind, id: string, updatedAt: string, data: string | null, expected?: string): Promise<void>;
  getItem(kind: SyncKind, id: string): Promise<{ data: string; updatedAt: string } | null>;
  listLocal(fingerprints?: Record<string, string>): ItemRef[];
  readLocal(kind: SyncKind, id: string): string | null;
  privateCopy?(kind: SyncKind, id: string): string | null;
  applyLocal(kind: SyncKind, id: string, data: string, updatedAt: string): boolean;
  deleteLocal(kind: SyncKind, id: string): boolean;
  loadSynced(receipts?: Record<string, string>): Record<string, string>;
  saveSynced(state: Record<string, string>, receipts?: Record<string, string>): boolean | void;
  readable?(): boolean;
  deletionFor?(key: string): string | null;
  clearDeletion?(key: string, stamp: string): void;
  preserveConflict?(key: string, updatedAt: string, data: string): boolean;
  now(): string;
}

export interface SyncOutcome {
  status: 'disabled' | 'ok' | 'partial' | 'conflict' | 'damaged' | 'clock';
  pushed: number;
  pulled: number;
  removedHere: number;
  removedThere: number;
  failed: number;
}

const EMPTY: SyncOutcome = { status: 'disabled', pushed: 0, pulled: 0, removedHere: 0, removedThere: 0, failed: 0 };

class Conflict extends Error {}
class ClockAhead extends Error {}

export async function syncOnce(deps: SyncDeps): Promise<SyncOutcome> {
  const remote = await deps.fetchManifest();
  if (remote === null) return EMPTY;
  if (deps.readable && !deps.readable()) return { ...EMPTY, status: 'damaged', failed: 1 };

  const receipts: Record<string, string> = {};
  const fingerprints: Record<string, string> = {};
  const synced = deps.loadSynced(receipts);
  const local = deps.listLocal(fingerprints);
  const localTimes = nextSyncedState(local);
  const remoteByKey = new Map(remote.map(r => [itemKey(r.kind, r.id), r]));
  const acknowledged = { ...synced };
  const deletions: Record<string,string> = {};
  const verify = new Set<string>();
  const hasReceipt = (key: string) =>
    !!fingerprints[key] && receipts[key] === fingerprints[key] && synced[key] === localTimes[key];
  for (const [key, r] of remoteByKey) {
    if (key === 'settings:active-calibration') continue;
    const deletion = deps.deletionFor?.(key);
    if (deletion) {
      if (localTimes[key] || r.deleted) deps.clearDeletion?.(key, deletion);
      else deletions[key] = deletion;
    }
    // A v1 time on its own is not proof of equal edits on two offline devices.
    // Compare the actual data once. Only verified, unchanged revisions use the fast path.
    if (!r.deleted && isKnownKind(r.kind) && localTimes[key] &&
        Date.parse(r.updatedAt) === Date.parse(localTimes[key]!) &&
        (!hasReceipt(key) || r.updatedAt !== synced[key])) verify.add(key);
  }
  const actions = planSync(local, remote, synced, deps.now(), deletions);
  for (const key of verify) {
    const { kind, id } = remoteByKey.get(key)!;
    actions.push({ type: 'pull', kind, id });
  }
  const outcome: SyncOutcome = { ...EMPTY, status: 'ok' };
  let clockAhead = false;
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
      const localChanged = localTimes[key] !== synced[key] || (!!fingerprints[key] && !hasReceipt(key));
      const diverged = previous && previous.updatedAt !== synced[key] && localChanged;
      if (action.type === 'delete-local' && before !== null && previous) {
        const privateCopy = deps.privateCopy?.(kind, id);
        if (privateCopy || localChanged || Date.parse(previous.updatedAt) === Date.parse(localTimes[key]!)) {
          keep(localTimes[key]!, privateCopy ?? before);
        }
      }
      if (action.type === 'pull' || (diverged && action.type === 'push' && !previous?.deleted)) {
        const item = await deps.getItem(kind,id);
        if (!item) throw Error('Download failed');
        if (item.updatedAt !== previous?.updatedAt || deps.readLocal(kind,id) !== before) {
          keep(item.updatedAt, item.data);
          throw new Conflict();
        }
        check();
        if (action.type === 'pull') {
          let saved = item.data;
          if (before !== item.data) {
            // A backup can restore a photo during download without changing
            // the wire form. Read the full copy after the last await.
            const privateCopy = before && deps.privateCopy?.(kind, id);
            if (before !== null && (privateCopy || verify.has(key) || diverged) && localTimes[key] &&
                !(kind === 'settings' && Date.parse(localTimes[key]!) === 0)) {
              keep(localTimes[key]!, privateCopy ?? before);
            }
            if (!deps.applyLocal(kind,id,item.data,item.updatedAt)) throw Error('Local write failed');
            // The vault normalizes old profiles, preferences and fonts. Keep
            // the receipt for the resulting local form to avoid an endless
            // conflict when an older device supplied no optional fields.
            if (kind === 'font' || kind === 'calibration' || kind === 'studio2' || kind === 'fontpref' || kind === 'designpref' || kind === 'settings') {
              const normalized = deps.readLocal(kind, id);
              if (normalized === null) throw Error('Readback failed');
              saved = normalized;
            }
            outcome.pulled++;
          }
          acknowledged[key] = item.updatedAt;
          receipts[key] = dataFingerprint(saved);
        } else keep(item.updatedAt,item.data);
      }
      if (action.type === 'push' || action.type === 'push-delete') {
        check();
        if (action.type === 'push' && before === null) throw new Conflict();
        await deps.putItem(kind,id,action.updatedAt,before,previous?.updatedAt ?? '');
        if (action.type === 'push') {
          acknowledged[key] = action.updatedAt;
          receipts[key] = dataFingerprint(before!);
          outcome.pushed++;
        } else {
          delete acknowledged[key];
          delete receipts[key];
          outcome.removedThere++;
        }
        check();
      }
      if (action.type === 'delete-local') {
        check();
        if (!deps.deleteLocal(kind,id)) throw Error('Local delete failed');
        delete acknowledged[key];
        delete receipts[key];
        outcome.removedHere++;
      }
      if (deletions[key]) deps.clearDeletion?.(key,deletions[key]!);
    } catch (error) {
      if (error instanceof Conflict) outcome.status = 'conflict';
      if (error instanceof ClockAhead) clockAhead = true;
      outcome.failed++;
    }
  }
  if (deps.saveSynced(acknowledged, receipts) === false) outcome.failed++;
  if (outcome.failed > 0 && outcome.status === 'ok') outcome.status = 'partial';
  if (clockAhead) outcome.status = 'clock';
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
      if (!Array.isArray(body.items) || body.items.some(item =>
        !item || typeof item.kind !== 'string' || typeof item.id !== 'string' ||
        typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.updatedAt)) ||
        typeof item.deleted !== 'boolean'
      )) throw Error('Invalid manifest');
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
      if (response.status === 422 && (await response.json() as { code?: string }).code === 'clock_ahead')
        throw new ClockAhead('Check the device clock and retry sync.');
      if (!response.ok) throw new Error(`Upload failed (${response.status})`);
      // A login page reached by a redirect can return HTTP 200 too.
      const receipt = await response.json() as { ok?: boolean; updatedAt?: string };
      if (receipt.ok !== true || receipt.updatedAt !== updatedAt) throw new Conflict();
    },
    async getItem(kind, id) {
      const response = await fetcher(itemUrl(kind, id), { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) return null;
      const updatedAt = response.headers.get('x-sync-updated-at');
      return updatedAt ? { data: await response.text(), updatedAt } : null;
    },
    listLocal: listLocalItems,
    readLocal: readLocalItemData,
    privateCopy: privateProjectCopy,
    applyLocal: applyRemoteItem,
    deleteLocal: deleteLocalItem,
    loadSynced(receipts) {
      try {
        const raw = globalThis.localStorage?.getItem(SYNC_STATE_STORAGE_KEY);
        const parsed = raw ? (JSON.parse(raw) as { items?: Record<string, string>; receipts?: Record<string, string> }) : null;
        if (receipts && parsed?.receipts && typeof parsed.receipts === 'object') {
          for (const [key, value] of Object.entries(parsed.receipts)) {
            if (key.includes(':') && typeof value === 'string') receipts[key] = value;
          }
        }
        return parsed && typeof parsed.items === 'object' && parsed.items ? parsed.items : {};
      } catch {
        return {};
      }
    },
    saveSynced(state, receipts) {
      try {
        const payload = JSON.stringify({ version: 1, syncedAt: new Date().toISOString(), items: state, receipts });
        globalThis.localStorage?.setItem(SYNC_STATE_STORAGE_KEY, payload);
        return globalThis.localStorage?.getItem(SYNC_STATE_STORAGE_KEY) === payload;
      } catch {
        return false;
      }
    },
    now: () => new Date().toISOString(),
  };
}
