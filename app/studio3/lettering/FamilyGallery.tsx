import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Star } from 'lucide-react';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { getOutlineFontDefinition } from '@/src/lib/rhinestone-engine/textOutline/fontRegistry';
import { useFontCatalogRevision } from '../../lib/useFontCatalog';
import { fonts, scripts, localDefinition, localId, visibleLibrary } from './fonts';
import { type Family, groupFaces, libraryFamilies, searchFamilies } from './group';
import c from '../Studio.module.css';
import s from './FamilyGallery.module.css';

const builtIn = groupFaces(Object.entries(fonts).map(([id, name]) => ({ id, name })));
const starsKey = 'studio3.fontStars';
let sessionStars: string | undefined;
function subscribe(listener: () => void) {
  window.addEventListener(starsKey, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(starsKey, listener);
    window.removeEventListener('storage', listener);
  };
}
function snapshot() {
  if (sessionStars !== undefined) return sessionStars;
  try {
    return localStorage.getItem(starsKey) ?? '[]';
  } catch {
    return '[]';
  }
}
function stars(raw: string): string[] {
  try {
    const ids: unknown = JSON.parse(raw);
    if (Array.isArray(ids)) return ids.filter((k) => typeof k === 'string');
  } catch {}
  return [];
}
const toggleStar = (key: string) => {
  const latest = stars(snapshot());
  const next = JSON.stringify(latest.includes(key) ? latest.filter((k) => k !== key) : [...latest, key]);
  try {
    localStorage.setItem(starsKey, next);
    sessionStars = undefined;
  } catch {
    sessionStars = next;
  }
  window.dispatchEvent(new Event(starsKey));
};

export function useFamilies() {
  const revision = useFontCatalogRevision();
  return useMemo(() => {
    const library = visibleLibrary();
    return { revision, library, groups: [...builtIn, ...libraryFamilies(library)] };
  }, [revision]);
}

function urlFor(id: string) {
  if (localId(id)) return localDefinition(id).assetUrl;
  if (Object.hasOwn(scripts, id))
    return withBasePath('/studio3-fonts/' + id + '/' + scripts[id as keyof typeof scripts].file);
  return getOutlineFontDefinition(id).assetUrl;
}
function Sample({ id, word }: { id: string; word: string }) {
  const node = useRef<HTMLSpanElement>(null);
  const name = 'studioPreview' + useId().replace(/\W/g, '');
  useEffect(() => {
    const span = node.current;
    if (!span || typeof FontFace === 'undefined') return;
    let current = true,
      face: FontFace | undefined;
    async function draw() {
      try {
        const url = urlFor(id);
        if (!url) return;
        face = await new FontFace(name, 'url(' + JSON.stringify(url) + ')').load();
        if (current && span) {
          document.fonts.add(face);
          span.style.fontFamily = name;
          span.dataset.loaded = 'true';
        }
      } catch {
        if (current && span) span.dataset.loaded = 'error';
      }
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          void draw();
        }
      },
      { rootMargin: '80px' }
    );
    observer.observe(span);
    return () => {
      current = false;
      observer.disconnect();
      if (face) document.fonts.delete(face);
      span.style.removeProperty('font-family');
      delete span.dataset.loaded;
    };
  }, [id, name]);
  return (
    <span aria-hidden="true" className={s.sample} ref={node}>
      {word.trim().slice(0, 20) || 'Studio'}
    </span>
  );
}
export function VariantSelect({
  groups,
  value,
  set,
}: {
  groups: Family[];
  value: string;
  set: (id: string) => void;
}) {
  const group = groups.find((g) => g.variants.some((v) => v.id === value));
  if (!group || group.variants.length < 2) return null;
  return (
    <label className={c.input}>
      Stil · {group.name}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {group.variants.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function FamilyGallery({
  groups,
  word,
  value,
  set,
}: {
  groups: Family[];
  word: string;
  value: string;
  set: (id: string) => void;
}) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => '[]');
  const saved = useMemo(() => stars(raw), [raw]);
  const [only, toggle] = useState(false);
  const [query, search] = useState('');
  const [max, more] = useState(10);
  const matches = useMemo(
    () => searchFamilies(only ? groups.filter((g) => saved.includes(g.key)) : groups, query),
    [groups, query, only, saved]
  );
  return (
    <div className={s.gallery}>
      <div className={s.search}>
        <input
          aria-label="Sök typsnitt och stilar"
          placeholder="Sök typsnitt och stilar"
          type="search"
          value={query}
          onChange={(e) => {
            more(10);
            search(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
        <button
          type="button"
          aria-label="Visa favoriter"
          title="Visa favoriter"
          aria-pressed={only}
          onClick={() => {
            toggle(!only);
            more(10);
          }}
        >
          <Star size={18} fill={only ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className={s.list}>
        {!matches.length && (
          <small>
            {only && !saved.length
              ? 'Tryck på stjärnan vid ett typsnitt för att spara det här.'
              : 'Inga träffar. Prova ett annat namn.'}
          </small>
        )}
        {matches.slice(0, max).map((group) => {
          const chosen = group.variants.find((v) => v.id === value);
          const face =
            chosen ??
            group.variants.find(
              (v) =>
                query.trim() && (v.name + ' ' + v.label).toLowerCase().includes(query.trim().toLowerCase())
            ) ??
            group.variants[0];
          const star = saved.includes(group.key);
          return (
            <div key={group.key} className={s.item} data-current={!!chosen}>
              <button type="button" aria-pressed={!!chosen} onClick={() => set(face.id)}>
                <span className={s.name}>
                  {group.name}
                  {group.variants.length > 1 && <small>{group.variants.length} stilar</small>}
                </span>
                <Sample id={face.id} word={word} />
              </button>
              <button
                type="button"
                aria-label={'Favorit · ' + group.name}
                aria-pressed={star}
                onClick={() => toggleStar(group.key)}
              >
                <Star size={16} fill={star ? 'currentColor' : 'none'} />
              </button>
            </div>
          );
        })}
        {max < matches.length && (
          <button className={s.more} type="button" onClick={() => more(max + 20)}>
            Visa fler ({matches.length - max} kvar)
          </button>
        )}
      </div>
    </div>
  );
}
