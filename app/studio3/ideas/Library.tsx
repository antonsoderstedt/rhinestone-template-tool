import { useEffect, useMemo, useRef, useState, memo, type KeyboardEvent } from 'react';
import { ArrowLeft, Heart, Search, X } from 'lucide-react';
import { library, loadBundle, search, onMac, type Entry } from './ideas';
import { sizes } from '../../../studio2/atelierRecipes';
import { holes, nice } from '../project';
import { libraryOption } from './ideas';
import { filterEntries, measuredItem, type Filters } from './libraryFilters';
import SearchOptions from './SearchOptions';
import TryOn, { type LibraryContext, type Trial } from './TryOn';
import { dragCard, endDrag } from './libraryDrop';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { Apply, Preview, Result, type Actions } from './Preview';
import c from './ideas.module.css';

const key = 'studio3.library.favorites.v1';
const collectionKey = 'studio3.library.collections.v1';
function collections() {
  const map = new Map<string, string[]>();
  try {
    const data = JSON.parse(localStorage.getItem(collectionKey) ?? '[]');
    if (Array.isArray(data)) {
      for (const row of data) {
        if (
          Array.isArray(row) &&
          typeof row[0] === 'string' &&
          Array.isArray(row[1]) &&
          row[1].length &&
          row[1].every((v: unknown) => typeof v === 'string' && v.length <= 60)
        )
          map.set(row[0], row[1]);
      }
    }
  } catch {
    /* A local list is optional. */
  }
  return map;
}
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
  compare,
  included,
  full,
  project,
}: {
  entry: Entry;
  active: boolean;
  open: (trial: Trial, assign?: boolean) => void;
  favorite: (id: string) => void;
  compare?: (trial: Trial) => void;
  included: boolean;
  full: boolean;
  project?: LibraryContext['p'];
}) {
  const { item, error } = useMemo(() => {
    try {
      return { item: entry.create() };
    } catch (reason) {
      return { error: reason instanceof Error ? reason.message : 'Kunde inte läsas' };
    }
  }, [entry]);
  const summary = useMemo(() => item && measuredItem(item), [item]);
  return (
    <div className={c.stack}>
      <div className={c.card}>
        <button
          type="button"
          data-library-id={entry.id}
          draggable={!!project && !!item && !item.review}
          onDragStart={(e) => {
            if (!item || item.review || !project) return e.preventDefault();
            dragCard(e.dataTransfer, project, item);
          }}
          onDragEnd={endDrag}
          aria-label={entry.name + ' ' + (item?.review ? 'Anpassad kopia' : entry.source)}
          aria-keyshortcuts={compare ? 'F S P' : 'F S'}
          onClick={() => item && open({ id: entry.id, item })}
          disabled={!item}
          onKeyDown={(e) => {
            if (!item || e.altKey || e.ctrlKey || e.metaKey) return;
            switch (e.key.toLowerCase()) {
              case 'f':
                e.preventDefault();
                favorite(entry.id);
                break;
              case 'p':
                if (compare) {
                  e.preventDefault();
                  compare({ id: entry.id, item });
                }
                break;
              case 's':
                e.preventDefault();
                open({ id: entry.id, item }, true);
                break;
            }
          }}
        >
          {item ? <Preview item={item} small /> : <span>{error}</span>}
          <strong title={entry.name}>{entry.name}</strong>
          <small>{item?.review ? 'Anpassad kopia' : entry.source}</small>
          {summary && (
            <small>
              {nice(summary.count)} st · {nice(summary.width ?? 0)} × {nice(summary.height ?? 0)} mm
            </small>
          )}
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
      {compare && item && (
        <button
          type="button"
          className={c.chip}
          aria-label={'Jämför · ' + entry.name}
          aria-pressed={included}
          disabled={full && !included}
          onClick={() => compare({ id: entry.id, item })}
        >
          {included ? 'Valt för jämförelse' : 'Jämför'}
        </button>
      )}
    </div>
  );
});

export default function Library({
  libraryContext,
  ...actions
}: Actions & { libraryContext?: LibraryContext }) {
  const [query, setQuery] = useState('');
  const [bundle, setBundle] = useState<Entry[]>([]);
  const [group, setGroup] = useState('');
  const [source, setSource] = useState('');
  const [only, setOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [warning, setWarning] = useState('');
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState<Trial | null>(null);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [trying, setTrying] = useState(false);
  const [savedGroups, setSavedGroups] = useState(new Map<string, string[]>());
  const [collection, setCollection] = useState('');
  const [notice, setNotice] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const queryRef = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const groupEditor = useRef<HTMLInputElement>(null);
  const restore = useRef<string | undefined>(undefined);
  const assigning = useRef(false);
  const [filters, setFilters] = useState<Filters>({});
  const [stock, setStock] = useState<Record<string, number>>({});
  const [version, setVersion] = useState<{ trial: Trial; ss: string; compact: boolean; result: Trial }>();
  const selected = version?.trial === current ? version : undefined;
  const [variantError, setVariantError] = useState('');
  function adjust(ss: string, compact: boolean) {
    if (!current) return;
    try {
      const item = libraryOption(current.item, ss, compact);
      setVersion({ trial: current, ss, compact, result: { ...current, item } });
      setVariantError('');
    } catch (e) {
      setVariantError(e instanceof Error ? e.message : 'Prova en annan storlek.');
    }
  }
  const choice = selected?.result.item ?? current?.item;
  const showResult = !!choice;
  const [limit, setLimit] = useState(16);
  useEffect(() => {
    const ctrl = new AbortController();
    const load = async () => {
      await Promise.resolve();
      if (ctrl.signal.aborted) return;
      setFavorites(saved());
      setSavedGroups(collections());
      try {
        // Cloudflare Access protects the catalogue with a same-origin session.
        // No model or local filesystem endpoints are needed to read it.
        const privateSite = process.env.NEXT_PUBLIC_STUDIO_PRIVATE === '1';
        if (!privateSite && !onMac()) return;
        const res = await fetch(withBasePath('/design-library/studio2/catalog.json'), {
          mode: 'same-origin',
          redirect: 'error',
          credentials: privateSite ? 'same-origin' : 'omit',
          signal: ctrl.signal,
        });
        if (!res.ok) throw Error();
        const items = loadBundle(await res.json());
        if (!ctrl.signal.aborted) setBundle(items);
      } catch {
        if (!ctrl.signal.aborted)
          setWarning('Mallpaketet kunde inte läsas. Kontrollera anslutningen och öppna Bibliotek igen. Studio-motiven finns kvar.');
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => ctrl.abort();
  }, []);
  useEffect(() => {
    if (showResult) {
      const target = assigning.current && !trying ? groupEditor.current : back.current;
      target?.focus();
      assigning.current = false;
    } else if (restore.current) {
      const cards = [
        ...(list.current?.querySelectorAll<HTMLButtonElement>('button[data-library-id]:enabled') ?? []),
      ];
      (cards.find((a) => a.dataset.libraryId === restore.current) ?? cards[0] ?? queryRef.current)?.focus();
      restore.current = undefined;
    }
  }, [showResult, trying, favorites]);
  function open(selection: Trial, assign = false) {
    setVersion(undefined);
    setVariantError('');
    assigning.current = assign;
    setCurrent(selection);
    setNotice('');
  }
  function returnToList() {
    restore.current = current?.id;
    setCurrent(null);
    setTrying(false);
    setNotice('');
  }
  function compare(selection: Trial) {
    if (trials.some((t) => t.id === selection.id)) setTrials(trials.filter((t) => t.id !== selection.id));
    else if (trials.length < 3) setTrials([...trials, selection]);
    else setWarning('Du kan jämföra tre motiv åt gången. Avmarkera ett först.');
  }
  function move(e: KeyboardEvent<HTMLDivElement>) {
    const tile = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-library-id]');
    if (!tile || e.altKey || e.ctrlKey || e.metaKey) return;
    const cards = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-library-id]:enabled')];
    const i = cards.indexOf(tile);
    const target: Record<string, number> = {
      ArrowUp: i - 2,
      ArrowDown: i + 2,
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      Home: 0,
      End: cards.length - 1,
    };
    if (!Object.hasOwn(target, e.key)) return;
    e.preventDefault();
    cards[Math.min(cards.length - 1, Math.max(0, target[e.key]))]?.focus();
  }
  function toggle(id: string) {
    if (only && favorites.includes(id)) restore.current = id;
    const next = favorites.includes(id) ? favorites.filter((i) => i !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setWarning('Favoriterna sparas bara medan panelen är öppen.');
    }
  }
  const all = useMemo(() => [...library, ...bundle], [bundle]);
  const myGroups = [...new Set([...savedGroups.values()].flat())].sort((a, b) => a.localeCompare(b, 'sv'));
  const entries = all.filter(
    (a) =>
      (!source || a.source === source) &&
      (!only || favorites.includes(a.id)) &&
      (!collection || savedGroups.get(a.id)?.includes(collection))
  );
  const results = filterEntries(
    search(
      entries.filter((a) => !group || a.group === group),
      query
    ),
    filters,
    actions.available,
    stock
  );
  const groups = [...new Set(entries.map((a) => a.group))].sort((a, b) => a.localeCompare(b, 'sv'));
  function reset() {
    setGroup('');
    setLimit(16);
  }
  if (current && choice)
    return (
      <div
        className={c.panel}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
            e.preventDefault();
            returnToList();
          }
        }}
      >
        <button ref={back} type="button" className={c.secondary} onClick={returnToList}>
          <ArrowLeft size={16} />
          Tillbaka till träffarna
        </button>
        {trying && libraryContext ? (
          <TryOn
            context={libraryContext}
            choice={selected?.result ?? current}
            choose={setCurrent}
            trials={trials.some((t) => t.id === current.id) ? trials : [current]}
            onApply={actions.onApply}
          />
        ) : (
          <>
            <Result item={choice} />
            <label>
              Prova stenstorlek
              <select
                value={selected?.ss ?? ''}
                onChange={(e) => adjust(e.target.value, !!selected?.compact)}
              >
                <option value="">Original</option>
                {Object.keys(choice.recipe ? sizes : holes).map((ss) => (
                  <option key={ss}>{ss}</option>
                ))}
              </select>
            </label>
            {choice.dots && (
              <label className={c.check}>
                <input
                  type="checkbox"
                  checked={!!selected?.compact}
                  onChange={(e) => adjust(selected?.ss ?? '', e.target.checked)}
                />
                Minsta mått med samma antal stenar
              </label>
            )}
            {variantError && (
              <p className={c.alert} role="alert">
                {variantError} Föregående val visas.
              </p>
            )}
            {libraryContext && (
              <button type="button" className={c.secondary} onClick={() => setTrying(true)}>
                Prova på plagget
              </button>
            )}
            {choice.review && (
              <div className={c.alert}>
                Anpassad kopia. {choice.review.omitted} av {choice.review.total} stenar har utelämnats för att
                undvika överlapp. Originalet finns kvar. Granska motivet innan du lägger till det.
              </div>
            )}
            {choice.dots && (
              <small>
                {selected?.ss
                  ? 'Alla stenar får vald storlek och motsvarande håldiameter.'
                  : 'Täta mallar får större mellanrum. Håldiametern behålls.'}
              </small>
            )}
            <Apply items={[choice]} {...actions} />
            <form
              className={c.stack}
              onSubmit={(e) => {
                e.preventDefault();
                const labels = [
                  ...new Set(
                    (groupEditor.current?.value ?? '')
                      .split(',')
                      .map((v) => v.trim())
                      .filter(Boolean)
                  ),
                ];
                if (labels.some((v) => v.length > 60)) return setNotice('Använd högst 60 tecken per namn.');
                const next = new Map(savedGroups);
                if (labels.length) next.set(current.id, labels);
                else next.delete(current.id);
                setSavedGroups(next);
                if (collection && !labels.includes(collection)) {
                  setCollection('');
                  reset();
                }
                try {
                  localStorage.setItem(collectionKey, JSON.stringify([...next]));
                  setNotice(labels.length ? 'Sparat i dina motivsamlingar.' : 'Motivet har inga samlingar.');
                } catch {
                  setNotice('Samlingarna sparas bara medan panelen är öppen.');
                }
              }}
            >
              <label>
                Motivsamlingar
                <input
                  ref={groupEditor}
                  type="text"
                  placeholder="Jeans, Sommar"
                  maxLength={360}
                  defaultValue={savedGroups.get(current.id)?.join(', ') ?? ''}
                />
              </label>
              <small>
                Separera namn med kommatecken. Spara ett tomt fält för att ta bort motivet ur samlingarna.
              </small>
              <button className={c.secondary}>Spara samlingar lokalt</button>
              {notice && <small role="status">{notice}</small>}
            </form>
          </>
        )}
      </div>
    );
  return (
    <div className={c.panel}>
      <label className={c.search}>
        <Search size={16} />
        <input
          type="search"
          ref={queryRef}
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
      {!!myGroups.length && (
        <select
          aria-label="Motivsamling"
          value={collection}
          onChange={(e) => {
            setCollection(e.target.value);
            reset();
          }}
        >
          <option value="">Alla motivsamlingar</option>
          {myGroups.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      )}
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
      <SearchOptions
        filters={filters}
        change={(next) => {
          setFilters(next);
          setLimit(16);
        }}
        area={actions.available}
        stock={stock}
        countStock={setStock}
      />
      {loading && <small role="status">Läser mallar…</small>}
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
              setCollection('');
              setFilters({});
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
      {!!trials.length && libraryContext && (
        <div
          className={c.stack}
          style={{ position: 'sticky', top: 0, zIndex: 2, background: '#fff', paddingBlock: 5 }}
        >
          <div className={c.row}>
            {trials.map((t) => (
              <button
                key={t.id}
                type="button"
                className={c.chip}
                aria-label={'Avmarkera ' + t.item.name}
                onClick={() => compare(t)}
              >
                {t.item.name}
                <X size={12} />
              </button>
            ))}
          </div>
          <button
            type="button"
            className={c.primary}
            onClick={() => {
              open(trials[0]);
              setTrying(true);
            }}
          >
            {trials.length === 1 ? 'Prova på plagget' : 'Jämför ' + trials.length + ' motiv på plagget'}
          </button>
        </div>
      )}
      {!!results.length && (
        <small>
          {libraryContext &&
            'Dra ett motiv till plagget eller öppna kortet. Anpassade kopior granskas först. '}
          Piltangenter byter motiv. F för favorit, S för samling
          {libraryContext && ', P för jämförelse av högst tre'}.
        </small>
      )}
      <div className={c.cols} ref={list} onKeyDown={move}>
        {results.slice(0, limit).map((e) => (
          <Card
            key={e.id}
            entry={e}
            project={libraryContext?.p}
            active={favorites.includes(e.id)}
            open={open}
            favorite={toggle}
            compare={libraryContext ? compare : undefined}
            included={trials.some((t) => t.id === e.id)}
            full={trials.length >= 3}
          />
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
