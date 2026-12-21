import { writeStorageItem } from '../storageQuota';
import { itemKey, type SyncKind } from './syncPlan';

const DELETE_PREFIX = 'rt-delete-intent:';
const CONFLICT_PREFIX = 'rt-sync-conflict:';

function put(key: string, value: string): boolean {
  try {
    return writeStorageItem(globalThis.localStorage, key, value) === 'ok' && localStorage.getItem(key) === value;
  } catch {
    return false;
  }
}

/** Record an explicit, successful user action only. Missing data can never authorize a deletion. */
export function markSyncDeletion(kind: SyncKind, id: string): boolean {
  return put(DELETE_PREFIX + itemKey(kind,id), new Date().toISOString());
}

export function deletionFor(key: string) {
  return globalThis.localStorage?.getItem(DELETE_PREFIX + key) ?? null;
}

export function clearDeletion(key: string, stamp: string) {
  if (deletionFor(key) === stamp) globalThis.localStorage.removeItem(DELETE_PREFIX + key);
}

/** Keep an independent local copy before any conflicting update. No storage room means no overwrite. */
export function preserveConflict(key: string, updatedAt: string, data: string): boolean {
  // Older servers could change the transport timestamp on every retry.
  // The actual version is in the payload. Keep only one identical copy.
  if (key.startsWith('studio2:')) {
    const prefix = CONFLICT_PREFIX + key + ':';
    const storage = globalThis.localStorage;
    if (!storage) return false;
    for (let i = 0; i < storage.length; i++) {
      const candidate = storage.key(i);
      if (candidate?.startsWith(prefix) && storage.getItem(candidate) === data) return true;
    }
  }
  const name = CONFLICT_PREFIX + key + ':' + updatedAt;
  // A retry or several conflicts within one millisecond must neither fill
  // storage with duplicates nor overwrite another version in the journal.
  for (let i = 0; ; i++) {
    const slot = i === 0 ? name : name + ':' + i;
    const existing = globalThis.localStorage?.getItem(slot);
    if (existing === data) return true;
    if (existing == null) return put(slot, data);
  }
}

export function savedConflicts(): Record<string,string> {
  const result: Record<string,string> = {};
  const store = globalThis.localStorage;
  for (let i=0; i<store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(CONFLICT_PREFIX)) result[key.slice(CONFLICT_PREFIX.length)] = store.getItem(key) ?? '';
  }
  return result;
}
