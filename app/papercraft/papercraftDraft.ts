import { readDraft, storeDraft } from './draftStorage';

/**
 * The work in progress, kept so that a reload or a closed tab does not lose it. It is not a saved design (that is Save, in My Designs)
 * and it is not synced: it is this screen's working copy. `activeId` is the saved design it was opened from, if any.
 */
export const PAPERCRAFT_DRAFT_KEY = 'rhinestone-papercraft-draft';

export interface PapercraftDraft {
  activeId: string | null;
  snapshotText: string;
}

export function readPapercraftDraft(): PapercraftDraft | null {
  try {
    const raw = readDraft(PAPERCRAFT_DRAFT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<PapercraftDraft>;
    if (typeof data.snapshotText !== 'string' || (data.activeId !== null && typeof data.activeId !== 'string')) return null;
    return { activeId: data.activeId ?? null, snapshotText: data.snapshotText };
  } catch {
    return null;
  }
}

/** False when the browser's storage is full. */
export function writePapercraftDraft(draft: PapercraftDraft): boolean {
  return storeDraft( PAPERCRAFT_DRAFT_KEY, JSON.stringify(draft));
}
