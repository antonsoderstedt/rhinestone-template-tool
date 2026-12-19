'use client';

import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { TemplateLibraryEntry, TemplateLibraryRepository } from '@/src/lib/rhinestone-engine/index';
import { clearDeletion, deletionFor, markSyncDeletion } from '../../lib/sync/syncJournal';
import { itemKey } from '../../lib/sync/syncPlan';
import { removeVersions } from '../../lib/versionHistory';

export interface Toast {
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  action?: { label: string; onClick: () => void };
}
export interface NamePrompt {
  mode: 'rename' | 'duplicate';
  templateId: string;
  initialValue: string;
}

/**
 * The actions on one entry of My Designs: favourite, delete (with Undo), rename and duplicate. They only touch the library and say what happened in a toast, so
 * they live outside the editor shell (which is large).
 */
export function useLibraryActions({
  repositoryRef,
  refresh,
  setToast,
  namePrompt,
  setNamePrompt,
  activeLibraryTemplateId,
  onRenameActive,
  buildCurrentLibraryEntry,
}: {
  repositoryRef: MutableRefObject<TemplateLibraryRepository | null>;
  refresh: () => Promise<void>;
  setToast: Dispatch<SetStateAction<Toast | null>>;
  namePrompt: NamePrompt | null;
  setNamePrompt: Dispatch<SetStateAction<NamePrompt | null>>;
  activeLibraryTemplateId: string | null;
  onRenameActive?: (name: string) => void;
  buildCurrentLibraryEntry: (templateId: string, name: string, createdAt: string, favorite: boolean) => TemplateLibraryEntry | null;
}) {
  const favorite = useCallback(async (templateId: string, isFavorite: boolean) => {
    if (!repositoryRef.current) return;
    await repositoryRef.current.favorite(templateId, isFavorite);
    await refresh();
  }, [refresh, repositoryRef]);

  const remove = useCallback(async (templateId: string) => {
    const repository = repositoryRef.current;
    if (!repository) return;
    const entry = await repository.get(templateId);
    await repository.delete(templateId);
    const key = itemKey('template', templateId);
    const deletion = markSyncDeletion('template', templateId) ? deletionFor(key) : null;
    removeVersions(window.localStorage, templateId);
    await refresh();
    setToast({
      message: entry ? `Deleted “${entry.name}”.` : 'Design deleted.',
      tone: 'info',
      action: entry
        ? {
            label: 'Undo',
            onClick: () => {
              void (async () => {
                await repository.save(entry);
                if (deletion) clearDeletion(key, deletion);
                await refresh();
                setToast({ message: `Restored “${entry.name}”.`, tone: 'success' });
              })();
            },
          }
        : undefined,
    });
  }, [refresh, repositoryRef, setToast]);

  const askRename = useCallback(async (templateId: string) => {
    const entry = await repositoryRef.current?.get(templateId);
    if (!entry) return;
    setNamePrompt({ mode: 'rename', templateId, initialValue: entry.name });
  }, [repositoryRef, setNamePrompt]);

  const askDuplicate = useCallback(async (templateId: string) => {
    const entry = await repositoryRef.current?.get(templateId);
    if (!entry) return;
    setNamePrompt({ mode: 'duplicate', templateId, initialValue: `${entry.name} copy` });
  }, [repositoryRef, setNamePrompt]);

  const submitNamePrompt = useCallback(async (nextName: string) => {
    const prompt = namePrompt;
    const repository = repositoryRef.current;
    setNamePrompt(null);
    if (!prompt || !repository) return;

    if (prompt.mode === 'rename') {
      await repository.rename(prompt.templateId, nextName);
      if (prompt.templateId === activeLibraryTemplateId) onRenameActive?.(nextName);
      await refresh();
      setToast({ message: 'Design renamed.', tone: 'success' });
      return;
    }

    const nextTemplateId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `library-${crypto.randomUUID()}`
      : `library-${Date.now()}`;

    if (activeLibraryTemplateId === prompt.templateId) {
      const duplicate = buildCurrentLibraryEntry(nextTemplateId, nextName, new Date().toISOString(), false);
      if (duplicate) {
        await repository.save(duplicate);
      }
    } else {
      await repository.duplicate(prompt.templateId, nextTemplateId, nextName);
    }

    await refresh();
    setToast({ message: 'Design duplicated.', tone: 'success' });
  }, [activeLibraryTemplateId, onRenameActive, buildCurrentLibraryEntry, namePrompt, refresh, repositoryRef, setNamePrompt, setToast]);

  return { favorite, remove, askRename, askDuplicate, submitNamePrompt };
}
