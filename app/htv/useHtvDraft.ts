'use client';

import { useEffect, useRef } from 'react';
import { readDraft, storeDraft } from '../papercraft/draftStorage';
import { parseHtvDesign, serializeHtvDesign } from './htvDesignFile';
import type { HtvState } from './HtvState';

const key = 'rt-htv-draft-v1';

export function readHtvDraft() {
  const raw = readDraft(key);
  if (!raw) return null;
  const draft = parseHtvDesign(raw);
  return draft.ok && draft.state.layers.length ? draft.state : null;
}

/** One recovery copy in this browser. Never touch the workspace vault, or replace a draft by just opening a file. */
export function useHtvDraft(state: HtvState, warn: () => void) {
  const { layers, garment, history, projectName } = state;
  const latest = useRef(state);
  useEffect(() => { latest.current = state; }, [state]);
  useEffect(() => {
    if (!layers.length || (!history.past.length && !history.future.length)) return;
    const raw = serializeHtvDesign(latest.current);
    // Pointer gestures commit once on release. Persist that edit before a client-side navigation.
    if (raw.length > 500_000 || !parseHtvDesign(raw).ok || !storeDraft(key, raw)) warn();
  }, [layers, garment, projectName, history, warn]);
}
