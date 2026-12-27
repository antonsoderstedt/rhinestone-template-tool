import { makeWorkspaceId } from '../lib/workspaceVault';
import { draftKeys, readDraft, retireDraft, storeDraft, storeNewDraft, temporaryDraft } from './draftStorage';

/** The last document pointer also accepts the original, single-draft format. */
export const PAPERCRAFT_DRAFT_KEY = 'rhinestone-papercraft-draft';
const LOCAL_PREFIX = PAPERCRAFT_DRAFT_KEY + ':new:';
const PREVIOUS_KEY = PAPERCRAFT_DRAFT_KEY + ':new';

export interface PapercraftDraft {
  activeId: string | null;
  /** Local identity of one unsaved import, separate from all vault IDs. */
  draftId?: string;
  /** Empty after a successful save. In that case reopen from the vault without duplicating the mesh. */
  snapshotText: string;
  /** The saved revision this edit started from, never the revision seen at autosave. */
  baseUpdatedAt?: string;
}

const projectKey = (id: string) => PAPERCRAFT_DRAFT_KEY + ':project:' + id;
const localKey = (id: string) => id === 'legacy' ? PREVIOUS_KEY : LOCAL_PREFIX + id;

function parse(raw: string | null): PapercraftDraft | null {
  try {
    const d = raw && JSON.parse(raw);
    if (typeof d?.snapshotText !== 'string' || (d.activeId !== null && typeof d.activeId !== 'string')) return null;
    return { activeId: d.activeId, snapshotText: d.snapshotText,
      ...(d.activeId === null && typeof d.draftId === 'string' ? { draftId: d.draftId } : {}),
      ...(typeof d.baseUpdatedAt === 'string' ? { baseUpdatedAt: d.baseUpdatedAt } : {}) };
  } catch {
    return null;
  }
}

export function readLocalModel(id: string, persistentOnly = false): PapercraftDraft | null {
  if (!id) return null;
  if (id === 'original') {
    const original = parse(readDraft(PAPERCRAFT_DRAFT_KEY, persistentOnly));
    if (original?.activeId === null) return { ...original, draftId: id };
  }
  const local = parse(readDraft(localKey(id), persistentOnly));
  return local?.activeId === null && (!local.draftId || local.draftId === id) ? { ...local, draftId: id } : null;
}

/** Read the key list on demand, avoiding a second index to keep in sync or write on boot. */
export function localModelIds(): string[] {
  const ids = new Set(draftKeys(LOCAL_PREFIX).map(key => key.slice(LOCAL_PREFIX.length)));
  if (readLocalModel('legacy')) ids.add('legacy');
  if (readLocalModel('original')) ids.add('original');
  return [...ids];
}

export function finishLocalModel(expected: PapercraftDraft | null) {
  if (!expected?.draftId || expected.activeId !== null) return;
  const key = localKey(expected.draftId);
  const raw = readDraft(key);
  if (raw && parse(raw)?.snapshotText === expected.snapshotText) retireDraft(key, raw);
}

export function readPapercraftDraft(id?: string | null, persistentOnly = false): PapercraftDraft | null {
  const raw = readDraft(PAPERCRAFT_DRAFT_KEY, persistentOnly);
  const legacy = parse(raw);
  if (legacy && (id === undefined || id === legacy.activeId)) {
    return legacy.activeId === null ? { ...legacy, draftId: 'original' } : legacy;
  }
  if (id === undefined) {
    try {
      const pointer = raw && JSON.parse(raw);
      if (typeof pointer?.draftId === 'string') return readLocalModel(pointer.draftId, persistentOnly);
      if (typeof pointer?.last !== 'string' || !pointer.last) return null;
      id = pointer.last;
    } catch {
      return null;
    }
  }
  if (!id) return readLocalModel('legacy', persistentOnly);
  const draft = parse(readDraft(projectKey(id), persistentOnly));
  return draft?.activeId === id ? draft : null;
}

export function addressedDraft(search: string) {
  const params = new URLSearchParams(search);
  const designId = params.get('designId');
  const local = params.get('draftId');
  if (designId) return readPapercraftDraft(designId);
  return local !== null ? readLocalModel(local) : readPapercraftDraft();
}

/** Do not silently replace another tab's edits. A private emergency copy survives same-tab reload. */
export function writePapercraftDraft(
  draft: PapercraftDraft,
  expected?: PapercraftDraft | null,
  source?: { editing: string; justSaved?: string },
): boolean {
  const justSaved = source?.justSaved;
  const raw = JSON.stringify(draft);
  const key = draft.activeId ? projectKey(draft.activeId) : draft.draftId ? localKey(draft.draftId) : PAPERCRAFT_DRAFT_KEY;
  const pointer = JSON.stringify(draft.draftId ? { draftId: draft.draftId } : { last: draft.activeId });
  const keepInTab = () => {
    temporaryDraft(key, raw);
    if (key !== PAPERCRAFT_DRAFT_KEY) temporaryDraft(PAPERCRAFT_DRAFT_KEY, pointer);
    return false;
  };
  const changed = () => {
    const found = draft.draftId ? readLocalModel(draft.draftId, true) : readPapercraftDraft(draft.activeId, true);
    return found?.activeId !== expected?.activeId || found?.snapshotText !== expected?.snapshotText
      || found?.baseUpdatedAt !== expected?.baseUpdatedAt || found?.draftId !== expected?.draftId;
  };
  if (expected !== undefined && changed()) return keepInTab();
  // A matching storage revision can still belong to a different working copy.
  // Preserve the unopened branch before either autosave or an explicit Save.
  if (source && expected?.activeId && expected.snapshotText && expected.snapshotText !== source.editing &&
      expected.snapshotText !== draft.snapshotText && expected.snapshotText !== justSaved) {
    const draftId = makeWorkspaceId('model');
    const copy = { activeId: null, draftId, snapshotText: expected.snapshotText };
    const parked = localModelIds().some(id => readLocalModel(id, true)?.snapshotText === copy.snapshotText);
    if ((!parked && !storeNewDraft(localKey(draftId), JSON.stringify(copy))) || changed()) return keepInTab();
  }
  // Keep both old slots (the original root and :new) reachable on migration.
  const legacy = parse(readDraft(PAPERCRAFT_DRAFT_KEY, true));
  if (legacy && key !== PAPERCRAFT_DRAFT_KEY) {
    const oldKey = legacy.activeId ? projectKey(legacy.activeId) : localKey('original');
    if (oldKey !== key && legacy.snapshotText !== justSaved && !storeDraft(oldKey, JSON.stringify(legacy))) return false;
  }
  if (!storeDraft(key, raw)) {
    if (key !== PAPERCRAFT_DRAFT_KEY) temporaryDraft(PAPERCRAFT_DRAFT_KEY, pointer);
    return false;
  }
  return key === PAPERCRAFT_DRAFT_KEY || storeDraft(PAPERCRAFT_DRAFT_KEY, pointer);
}
