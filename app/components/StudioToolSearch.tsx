'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { isKeyHandlingWidget, isModalOpen } from '../lib/studioShortcuts';

/** Opt a specific focusable control into search. Never index project text, links or arbitrary buttons. */
export function toolLink(sv: string, en: string, terms = '') {
  return { 'data-tool-sv': sv, 'data-tool-en': en, 'data-tool-terms': terms };
}

export type ToolLink = ReturnType<typeof toolLink>;
type View = { sv: string; en: string; terms: string; show: () => void };
type Result = Omit<View, 'show'> & { target: HTMLElement; section: string };
type Hit = View | Result;

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const skip = new Set('hur kan jag vill var hittar min mitt ett en till pa att och for med how do i to the my a'.split(' '));
function filterTools(items: Hit[], query: string) {
  const phrase = normalize(query);
  if (!phrase) return items;
  const words = phrase.split(' ').filter(word => !skip.has(word));
  if (!words.length) words.push(phrase);
  return items.map(item => {
    const title = normalize(item.sv + ' ' + item.en);
    const aliases = normalize(item.terms);
    let score = title.includes(phrase) ? 10 : 0;
    for (const word of words) {
      if (title.includes(word)) score += 3;
      else if (aliases.includes(word)) score++;
      else return { item, score: 0 };
    }
    return { item, score };
  }).filter(hit => hit.score).sort((a, b) => b.score - a.score).map(hit => hit.item);
}

interface Props {
  examples: string;
  /** Only non-destructive view changes belong here. */
  views?: View[];
  revealPanel?: (panel: string) => void;
  compact?: boolean;
}

export default function StudioToolSearch({ examples, views = [], revealPanel, compact = true }: Props) {
  const sv = useLanguage() === 'sv';
  const title = sv ? 'Hitta verktyg' : 'Find tools';
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const focusNext = useRef<HTMLElement | null>(null);
  const [targets, setTargets] = useState<Result[] | null>(null);
  const [query, setQuery] = useState('');
  const open = useCallback(() => {
    const scope = trigger.current?.closest('[data-tool-scope]');
    if (!scope || isModalOpen() || document.querySelector('dialog[open]')) return;
    const controls = scope.querySelectorAll<HTMLElement>('[data-tool-sv]:not(:disabled)');
    setTargets(Array.from(controls, target => ({
      sv: target.dataset.toolSv!,
      en: target.dataset.toolEn!,
      terms: target.dataset.toolTerms ?? '',
      section: target.closest('aside')?.getAttribute('aria-label') ?? '',
      target,
    })));
    setQuery('');
  }, []);

  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || !(e.ctrlKey || e.metaKey) ||
          e.key !== '/' || isKeyHandlingWidget(e.target)) return;
      e.preventDefault();
      open();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [open]);

  useLayoutEffect(() => {
    if (targets) {
      dialog.current?.showModal();
      input.current?.focus();
      return;
    }
    // The host has committed the mobile panel change before moving keyboard focus.
    const target = focusNext.current;
    focusNext.current = null;
    if (!target?.isConnected) return;
    let parent = target.closest('details');
    while (parent) {
      parent.open = true;
      parent = parent.parentElement?.closest('details') ?? null;
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [targets]);

  function close() {
    dialog.current?.close();
    setTargets(null);
  }

  function choose(item: Hit) {
    close();
    if ('show' in item) return item.show();
    focusNext.current = item.target;
    const panel = item.target.closest<HTMLElement>('[data-tool-panel]')?.dataset.toolPanel;
    if (panel) revealPanel?.(panel);
  }

  const hits = targets ? filterTools([...targets, ...views], query) : [];
  return (
    <>
      <button ref={trigger} type="button" onClick={open} aria-haspopup="dialog" aria-label={title}
        aria-keyshortcuts="Meta+/ Control+/" title={title + ' (⌘/ · Ctrl+/)'}
        className={compact
          ? 'inline-flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-well)] text-xs font-medium text-[var(--studio-ink)] hover:bg-[var(--studio-hover-overlay)] lg:size-9 xl:w-auto xl:px-3'
          : 'mt-3 inline-flex items-center gap-2 rounded-xl border border-border bg-surface-raised px-3 py-2 text-sm font-semibold text-accent-700 hover:bg-accent-50'}>
        <Search aria-hidden size={17} />
        <span className={compact ? 'hidden xl:inline' : ''}>{title}</span>
      </button>
      {targets && <dialog ref={dialog} role="dialog" aria-modal="true" aria-labelledby={id} data-no-translate=""
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); close(); }
        }} onCancel={close}
        className="m-auto w-[min(94vw,31rem)] overflow-hidden rounded-2xl border border-border bg-surface-raised text-ink shadow-xl backdrop:bg-black/40">
        <div className="flex max-h-[80dvh] flex-col p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id={id} className="text-base font-semibold">{title}</h2>
            <button type="button" onClick={close} aria-label={sv ? 'Stäng' : 'Close'} className="rounded-lg p-2 hover:bg-surface-sunken"><X aria-hidden size={17} /></button>
          </div>
          <input ref={input} type="search" value={query} aria-label={sv ? 'Sök verktyg eller uppgift' : 'Find a tool or task'}
            maxLength={120} placeholder={(sv ? 'Sök ' : 'Search ') + examples + '…'} aria-controls={id + '-list'}
            className="my-2 w-full shrink-0 rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-base"
            onChange={e => { setQuery(e.target.value); if (list.current) list.current.scrollTop = 0; }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing || e.repeat || !hits.length) return;
              if (e.key === 'Enter') { e.preventDefault(); choose(hits[0]); }
              if (e.key === 'ArrowDown') { e.preventDefault(); list.current?.querySelector('button')?.focus(); }
            }} />
          <div className="mb-2 flex flex-wrap justify-between gap-1 text-xs text-ink-secondary">
            <span role="status">{hits.length} {sv ? (hits.length === 1 ? 'träff' : 'träffar') : (hits.length === 1 ? 'result' : 'results')}</span>
            {hits.length > 0 && <span>{sv ? 'Enter öppnar första träffen' : 'Enter opens the first result'}</span>}
          </div>
          <ul ref={list} id={id + '-list'} className="min-h-0 overflow-y-auto overscroll-contain">
            {hits.map(hit =>
              <li key={hit.en}>
                <button type="button" onClick={() => choose(hit)}
                  className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-accent-50 focus-visible:bg-accent-50 focus-visible:outline-offset-[-2px]"
                  onKeyDown={e => {
                    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                    e.preventDefault();
                    const row = e.currentTarget.parentElement;
                    if (e.key === 'ArrowUp') (row?.previousElementSibling?.querySelector('button') ?? input.current)?.focus();
                    else row?.nextElementSibling?.querySelector('button')?.focus();
                  }}>
                  <span className="flex-1">{sv ? hit.sv : hit.en}</span>
                  <span className="text-xs text-ink-muted">{'section' in hit ? hit.section : sv ? 'Vy' : 'View'}</span>
                  <ArrowRight aria-hidden size={15} className="shrink-0 text-accent-600" />
                </button>
              </li>
            )}
          </ul>
          {!hits.length && <div className="py-4 text-sm">
            {sv ? 'Prova ett kortare ord.' : 'Try a shorter search.'}{' '}
            <button type="button" className="text-accent-700 underline" onClick={() => { setQuery(''); input.current?.focus(); }}>
              {sv ? 'Visa alla verktyg' : 'Show all tools'}
            </button>
          </div>}
        </div>
      </dialog>}
    </>
  );
}
