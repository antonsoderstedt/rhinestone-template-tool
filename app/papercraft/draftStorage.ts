import { writeStorageItem } from '../lib/storageQuota';

// Storage can deny access even when looking up the property on window.
function storage(area: 'sessionStorage' | 'localStorage') {
  try {
    return globalThis[area];
  } catch {
    return undefined;
  }
}

function read(area: Storage | undefined, key: string) {
  try {
    return area?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function readDraft(key: string, persistentOnly = false) {
  if (persistentOnly) return read(storage('localStorage'), key);
  return read(storage('sessionStorage'), key) ?? read(storage('localStorage'), key);
}

/** A parked alternative must be durable. A temporary fallback would duplicate it on each failed edit. */
export function storeNewDraft(key: string, value: string): boolean {
  const local = storage('localStorage');
  return read(local, key) === null && read(storage('sessionStorage'), key) === null &&
    writeStorageItem(local, key, value) === 'ok' && read(local, key) === value;
}

/** A temporary copy survives same-tab navigation. Only confirmed persistent saves count as success. */
export function storeDraft(key: string, value: string): boolean {
  const local = storage('localStorage');
  const session = storage('sessionStorage');
  if (writeStorageItem(local, key, value) !== 'ok' || read(local, key) !== value) {
    writeStorageItem(session, key, value);
    return false;
  }
  try {
    session?.removeItem(key);
  } catch {
    return read(session, key) === null;
  }
  return true;
}

/** A tab that has lost the persistent draft race must never write the other tab's key. */
export function temporaryDraft(key: string, value: string) {
  writeStorageItem(storage('sessionStorage'), key, value);
}

/** Include same-tab recovery copies, even when persistent storage is unavailable. */
export function draftKeys(prefix: string): string[] {
  const result = new Set<string>();
  for (const area of [storage('sessionStorage'), storage('localStorage')]) {
    if (!area) continue;
    try {
      for (let i = 0; i < area.length; i++) {
        const key = area.key(i);
        if (key?.startsWith(prefix)) result.add(key);
      }
    } catch { /* The other storage area may still be readable. */ }
  }
  return [...result];
}

/** A successful save should only remove this exact working copy. */
export function retireDraft(key: string, expected: string) {
  for (const area of [storage('sessionStorage'), storage('localStorage')]) {
    try {
      if (read(area, key) === expected) area?.removeItem(key);
    } catch { /* Leaving a recoverable duplicate is preferable to losing it. */ }
  }
}
