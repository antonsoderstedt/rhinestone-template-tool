import { useEffect, useMemo, useState, memo } from 'react';
import { ArrowLeft, Heart, Search, X } from 'lucide-react';
import { library, loadBundle, search, onMac, type Entry, type IdeaItem } from './ideas';
import { Apply, Preview, Result, type Actions } from './Preview';
import c from './ideas.module.css';

const key = 'studio3.library.favorites.v1';
function saved(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
const Card = memo(function Card({
  entry,
  active,
  open,
  favorite,
}: {
  entry: Entry;
  active: boolean;
  open: (item: IdeaItem) => void;
  favorite: (id: string) => void;
}) {
  const { item, error } = useMemo(() => {
    try {
      return { item: entry.create() };
    } catch (reason) {
      return { error: reason instanceof Error ? reason.message : 'Kunde inte läsas' };
    }
  }, [entry]);
  return (
    <div className={c.card}>
      <button type="button" onClick={() => item && open(item)} disabled={!item}>
        {item ? <Preview item={item} small /> : <span>{error}</span>}
        <strong title={entry.name}>{entry.name}</strong>
        <small>{item?.review ? 'Anpassad kopia' : entry.source}</small>
      </button>
      <button
        type="button"
        disabled={!item}
        aria-label={'Favorit · ' + entry.name}
        aria-pressed={active}
        onClick={() => favorite(entry.id)}
      >
        <Heart size={14} fill={active ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
});

export default function Library(actions: Actions) {
  const [query, setQuery] = useState('');
  const [bundle, setBundle] = useState<Entry[]>([]);
  const [group, setGroup] = useState('');
  const [source, setSource] = useState('');
  const [only, setOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [warning, setWarning] = useState('');
  const [loading, setLoading] = useState(true);
  const [choice, setChoice] = useState<IdeaItem | null>(null);
  const [limit, setLimit] = useState(16);
  useEffect(() => {
    const ctrl = new AbortController();
    const load = async () => {
      await Promise.resolve();
      if (ctrl.signal.aborted) return;
      setFavorites(saved());
      try {
        if (!onMac()) return;
        const res = await fetch('/design-library/studio2/catalog.json', {
          mode: 'same-origin',
          redirect: 'error',
          credentials: 'omit',
          signal: ctrl.signal,
        });
        if (!res.ok) throw Error();
        const items = loadBundle(await res.json());
        if (!ctrl.signal.aborted) setBundle(items);
      } catch {
        if (!ctrl.signal.aborted)
          setWarning('Det lokala mallpaketet kunde inte läsas. Studio-motiven finns kvar.');
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => ctrl.abort();
  }, []);
  function toggle(id: string) {
    const next = favorites.includes(id) ? favorites.filter((i) => i !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setWarning('Favoriterna sparas bara medan panelen är öppen.');
    }
  }
  const all = useMemo(() => [...library, ...bundle], [bundle]);
  const entries = all.filter((a) => (!source || a.source === source) && (!only || favorites.includes(a.id)));
  const results = search(
    entries.filter((a) => !group || a.group === group),
    query,
  );
  const groups = [...new Set(entries.map((a) => a.group))].sort((a, b) => a.localeCompare(b, 'sv'));
  function reset() {
    setGroup('');
    setLimit(16);
  }
  if (choice)
    return (
      <div className={c.panel}>
        <button type="button" className={c.secondary} onClick={() => setChoice(null)}>
          <ArrowLeft size={16} />
          Tillbaka till träffarna
        </button>
        <Result item={choice} />
        {choice.review && (
          <div className={c.alert}>
            Anpassad kopia. {choice.review.omitted} av {choice.review.total} stenar har utelämnats för att undvika
            överlapp. Originalet finns kvar. Granska motivet innan du lägger till det.
          </div>
        )}
        {choice.dots && <small>Täta mallar får större mellanrum. Håldiametern behålls.</small>}
        <Apply items={[choice]} {...actions} />
      </div>
    );
  return (
    <div className={c.panel}>
      <label className={c.search}>
        <Search size={16} />
        <input
          type="search"
          aria-label="Sök motiv"
          placeholder="Sök fjäril, jeans, Y2K…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(16);
          }}
        />
      </label>
      <div className={c.cols}>
        <select
          aria-label="Källa"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            reset();
          }}
        >
          <option value="">Alla källor</option>
          {[...new Set(all.map((e) => e.source))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Kategori"
          value={group}
          onChange={(e) => {
            setGroup(e.target.value);
            setLimit(16);
          }}
        >
          <option value="">Alla kategorier</option>
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </div>
      <div className={c.row}>
        <button
          className={c.chip}
          type="button"
          aria-pressed={only}
          onClick={() => {
            setOnly(!only);
            reset();
          }}
        >
          <Heart size={14} fill={only ? 'currentColor' : 'none'} />
          Favoriter
        </button>
        <small aria-live="polite">{results.length.toLocaleString('sv-SE')} motiv</small>
      </div>
      {loading && <small role="status">Läser lokala mallar…</small>}
      {warning && <small role="status">{warning}</small>}
      {!results.length && (
        <div className={c.stack}>
          <p>
            {only && !favorites.length
              ? 'Tryck på hjärtat vid ett motiv för att spara en favorit.'
              : 'Inga motiv matchar sökningen.'}
          </p>
          <button
            className={c.secondary}
            type="button"
            onClick={() => {
              reset();
              setQuery('');
              setSource('');
              setOnly(false);
            }}
          >
            <X size={14} />
            Rensa filter
          </button>
        </div>
      )}
      <div className={c.cols}>
        {results.slice(0, limit).map((e) => (
          <Card key={e.id} entry={e} active={favorites.includes(e.id)} open={setChoice} favorite={toggle} />
        ))}
      </div>
      {limit < results.length && (
        <button type="button" className={c.secondary} onClick={() => setLimit(limit + 16)}>
          Visa fler
        </button>
      )}
    </div>
  );
}
