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

export function readDraft(key: string) {
  return read(storage('sessionStorage'), key) ?? read(storage('localStorage'), key);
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
