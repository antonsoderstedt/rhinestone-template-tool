import type { PapercraftDraft } from './papercraftDraft';
import { deserializePapercraft, snapshotText } from './papercraftSnapshot';
import { initialPapercraftState, type PapercraftState } from './papercraftState';
import type { PapercraftDesignEntry, WorkspaceVault } from '../lib/workspaceVault';

export interface PapercraftBoot {
  state: PapercraftState;
  activeId: string | null;
  from: 'design' | 'draft' | 'new' | 'missing-design';
  alternative?: PapercraftState;
  entry?: PapercraftDesignEntry;
}

function readState(text: string) {
  try {
    return deserializePapercraft(JSON.parse(text));
  } catch {
    return null;
  }
}

/** A matching working copy opens first, unless the saved project has since changed. Keep the other choice available. */
export function bootPapercraft(search: string, vault: Pick<WorkspaceVault, 'papercraftDesigns'>, draft: PapercraftDraft | null): PapercraftBoot {
  const wanted = new URLSearchParams(search).get('designId');
  const entry = vault.papercraftDesigns.find((d) => d.designId === (wanted || draft?.activeId));
  const saved = entry && deserializePapercraft(entry.snapshot);
  const edited = draft && (!wanted || draft.activeId === wanted) && readState(draft.snapshotText);
  if (saved && entry) {
    const base = { entry, activeId: entry.designId };
    if (!edited || snapshotText(edited) === snapshotText(saved)) return { ...base, state: saved, from: 'design' };
    if (draft.baseUpdatedAt && draft.baseUpdatedAt !== entry.updatedAt) return { ...base, state: saved, from: 'design', alternative: edited };
    return { ...base, state: edited, from: 'draft', alternative: saved };
  }
  if (edited) return { state: edited, activeId: null, from: 'draft' };
  return { state: initialPapercraftState(), activeId: null, from: wanted ? 'missing-design' : 'new' };
}

/** A pre-edit revision is required even though the vault itself is read afresh for each write. */
export function mayReplacePapercraft(entry: PapercraftDesignEntry | undefined, savedAt: string | null, savedText: string | null): boolean {
  if (!entry || entry.updatedAt !== savedAt) return false;
  const saved = deserializePapercraft(entry.snapshot);
  return saved !== null && snapshotText(saved) === savedText;
}
