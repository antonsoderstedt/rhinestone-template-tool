import { parseDoc, serializeDoc, type DrawDoc } from '@/src/lib/papercraft-engine';
import { readDraft, storeDraft } from '../draftStorage';

/** The drawing in progress, kept for the next visit (a reload or a closed tab loses nothing). It is this browser's working copy: not synced. */
export const DRAW_DRAFT_KEY = 'rhinestone-papercraft-draw-draft';

export function readDrawDraft(): DrawDoc | null {
  try {
    const raw = readDraft(DRAW_DRAFT_KEY);
    return raw ? parseDoc(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeDrawDraft(doc: DrawDoc): boolean {
  return storeDraft( DRAW_DRAFT_KEY, JSON.stringify(serializeDoc(doc)));
}
