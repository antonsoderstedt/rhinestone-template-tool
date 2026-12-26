'use client';

import { toolLink } from '../components/StudioToolSearch';

import { useState } from 'react';
import { Search, Star } from 'lucide-react';
import { translate, useLanguage, useT } from '../lib/i18n';
import { readDraft, storeDraft } from './draftStorage';
import ModelThumb from './ModelThumb';
import { BUILT_IN_MODELS, MODEL_GROUPS } from './papercraftModels';

const storageKey = 'rt-papercraft-favourites-v1';
function loadFavourites(): string[] {
  try {
    const raw: unknown = JSON.parse(readDraft(storageKey) ?? '[]');
    return Array.isArray(raw) ? BUILT_IN_MODELS.filter((model) => raw.includes(model.id)).map((model) => model.id) : [];
  } catch {
    return [];
  }
}

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const searchable = BUILT_IN_MODELS.map((model, index) => {
  const values = [model.name, model.description, MODEL_GROUPS.find((g) => g.id === model.group)!.label];
  return { model, index, search: normalize([...values, ...values.map((text) => translate('sv', text))].join(' ')) };
});

export default function ModelFinder({ active, choose }: { active: string | null; choose: (id: string) => void }) {
  const t = useT();
  const sv = useLanguage() === 'sv';
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [favourites, setFavourites] = useState(loadFavourites);
  const [temporary, setTemporary] = useState(false);
  const terms = normalize(query.trim()).split(/\s+/);
  const matches = searchable.filter(({ model, search }) =>
    (!category || (category === 'starred' ? favourites.includes(model.id) : model.group === category))
    && terms.every((term) => search.includes(term)));
  const toggle = (id: string) => {
    const next = favourites.includes(id) ? favourites.filter((key) => key !== id) : [...favourites, id];
    setFavourites(next);
    setTemporary(!storeDraft(storageKey, JSON.stringify(next)));
  };
  return (
    <>
      <label className="flex items-center gap-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-well)] px-2.5 focus-within:ring-2 focus-within:ring-violet-400">
        <Search aria-hidden size={15} />
        <input {...toolLink('Sök bland modeller', 'Search models', 'modellbibliotek favorit djur föremål kub cube template')} type="search" className="h-9 min-w-0 flex-1 bg-transparent text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          value={query} onChange={(event) => setQuery(event.target.value)}
          aria-label={sv ? 'Sök modell' : 'Find a model'} placeholder={sv ? 'Sök bland modeller' : 'Search models'} />
        <span className="text-xs tabular-nums text-[var(--studio-ink-muted)]" aria-live="polite">{matches.length}/{searchable.length}</span>
      </label>
      <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label={sv ? 'Modellkategori' : 'Model category'}
        className="h-9 w-full rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-2 text-sm text-[var(--studio-ink)]">
        <option value="">{sv ? 'Alla modeller' : 'All models'}</option>
        <option value="starred">{sv ? 'Favoriter' : 'Favourites'} ({favourites.length})</option>
        {MODEL_GROUPS.map((group) => <option key={group.id} value={group.id}>{t(group.label)}</option>)}
      </select>
      {temporary && <p role="status" className="text-xs">{sv ? 'Favoriter sparas bara tillfälligt.' : 'Favourites are temporary in this browser.'}</p>}
      {!matches.length && <div className="space-y-2 text-sm">
        <p>{category === 'starred' && !favourites.length
          ? (sv ? 'Markera stjärnan på en modell för att spara den här.' : 'Select the star on a model to keep it here.')
          : (sv ? 'Inga modeller matchar sökningen.' : 'No models match your search.')}</p>
        <button type="button" className="font-medium underline" onClick={() => { setQuery(''); setCategory(''); }}>
          {sv ? 'Visa alla modeller' : 'Show all models'}
        </button>
      </div>}
      {MODEL_GROUPS.map((group) => {
        const items = matches.filter(({ model }) => model.group === group.id);
        if (!items.length) return null;
        return (
          <div key={group.id}>
            <h3 className="mb-1.5 text-xs font-medium text-[var(--studio-ink-muted)]">{t(group.label)}</h3>
            <div className="grid grid-cols-2 gap-2">
              {items.map(({ model, index }) => {
                const starred = favourites.includes(model.id);
                return (
                  <div className="relative min-w-0" key={model.id}>
                    <button type="button" aria-pressed={model.id === active} title={t(model.description)}
                      onClick={() => choose(model.id)}
                      className="flex h-full w-full flex-col items-center gap-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-well)] px-1.5 pb-2 pt-4 text-center text-xs font-medium text-[var(--studio-ink)] hover:border-[var(--studio-border-strong)] aria-pressed:border-violet-400 aria-pressed:bg-violet-500/15">
                      <ModelThumb model={model} index={index} />
                      <span className="max-w-full break-words leading-tight">{t(model.name)}</span>
                    </button>
                    <button type="button" onClick={() => toggle(model.id)} aria-pressed={starred}
                      aria-label={`${sv ? 'Favorit' : 'Favourite'} · ${t(model.name)}`}
                      className="absolute right-0 top-0 rounded-full p-1.5 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-surface)]">
                      <Star aria-hidden size={15} fill={starred ? '#fbbf24' : 'none'} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}
