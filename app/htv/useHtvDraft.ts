'use client';

import { useCallback, useEffect, useRef } from 'react';
import { readDraft, storeDraft } from '../papercraft/draftStorage';
import { makeWorkspaceId } from '../lib/workspaceVault';
import { checkedHtvDesign, parseHtvDesign } from './htvDesignFile';
import type { HtvState } from './HtvState';

const legacy = 'rt-htv-draft-v1';
const prefix = 'rt-htv-draft-v2:';
type Draft = { key: string; state: HtvState; saved: number };

export function listHtvDrafts(): Draft[] {
  const keys = new Set([legacy]);
  for (const area of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = globalThis[area];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix)) keys.add(key);
      }
    } catch { /* Storage access may be denied independently for each area. */ }
  }
  const drafts: Draft[] = [];
  for (const key of keys) {
    const raw = readDraft(key);
    if (!raw) continue;
    const draft = parseHtvDesign(raw);
    if (!draft.ok || !draft.state.layers.length) continue;
    const saved = JSON.parse(raw).draftSavedAt;
    drafts.push({ key, state: draft.state, saved: Number.isFinite(saved) ? saved : 0 });
  }
  return drafts.sort((a, b) => b.saved - a.saved);
}

export function retireHtvDraft(slot: string) {
  for (const area of ['sessionStorage', 'localStorage'] as const) {
    try { globalThis[area]?.removeItem(prefix + slot); } catch { /* Preserve the recovery copy. */ }
  }
}

export function recordHtvEdit(slot: string, previous: HtvState, state: HtvState): boolean {
  if (!state.layers.length || (state.layers === previous.layers && state.garment === previous.garment &&
      state.projectName === previous.projectName)) return true;
  const raw = checkedHtvDesign(state);
  return !!raw && storeDraft(prefix + slot, JSON.stringify({ ...JSON.parse(raw), draftSavedAt: Date.now() }));
}

/** One slot per document opening, including simultaneous edits of a saved design in different tabs. */
export function useHtvDraft(state: HtvState, warn: () => void) {
  const current = useRef<{ slot: string; previous: HtvState } | null>(null);
  const begin = useCallback((next: HtvState, saved = false) => {
    if (saved && current.current) retireHtvDraft(current.current.slot);
    current.current = { slot: makeWorkspaceId('htv'), previous: next };
  }, []);
  useEffect(() => {
    if (!current.current) begin(state);
    const document = current.current!;
    if (!recordHtvEdit(document.slot, document.previous, state)) warn();
    document.previous = state;
  }, [state, warn, begin]);
  return begin;
}
