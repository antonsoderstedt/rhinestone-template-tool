import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, Bookmark, Check, Heart, ImageUp, Search, Trash2 } from 'lucide-react';
import {
  boardEntry,
  boardError,
  changeReference,
  deleteReference,
  filterBoard,
  listReferences,
  originalFile,
  saveReference,
  type Reference,
} from './board';
import { makeThumbnail, pictureFile, upload, type Picture } from './pictures';
import type { IdeaRequest } from './Preview';
import c from './ideas.module.css';
import { StyleBoard } from './StyleProfileView';
import { fills } from '../project';
import Pinterest from './PinterestLinks';
import { prepareBatch, pinId } from './pinImport';
import { dotTechnique } from './dotTechnique';
import { initialTechnique } from './techniques';
import { download } from '../storage';
import Techniques, { type PlaceTechnique } from './TechniqueLab';
import styles from './Techniques.module.css';

type Reuse = (input: Omit<IdeaRequest, 'version'>) => void;
function fromPicture(picture: Picture, thumbnail: string, prompt?: string, group?: string) {
  const name = prompt || picture.name.replace(/\.(png|jpg|jpeg|webp)$/i, '') || 'Bild';
  return boardEntry(
    { name, group: group || (prompt ? 'AI-bilder' : 'Mina bilder'), tags: '', prompt },
    thumbnail
  );
}

export function SavePicture({ picture, prompt }: { picture: Picture; prompt?: string }) {
  const [state, setState] = useState<{ target: Picture; done?: boolean; error?: string }>();
  const current = state?.target === picture ? state : undefined;
  async function save() {
    setState({ target: picture });
    try {
      const thumb = await makeThumbnail(picture.preview);
      await saveReference(fromPicture(picture, thumb, prompt), pictureFile(picture));
      setState({ target: picture, done: true });
    } catch (e) {
      setState({ target: picture, error: boardError(e) });
    }
  }
  return (
    <div className={c.stack}>
      {current?.done ? (
        <small role="status" className={c.status}>
          <Check size={14} />
          Sparad lokalt i Bibliotek → Inspiration
        </small>
      ) : (
        <button type="button" className={c.link} disabled={!!current && !current.error} onClick={save}>
          <Bookmark size={14} />
          {current && !current.error
            ? 'Sparar…'
            : prompt
              ? 'Spara AI-bild och beskrivning i Inspiration'
              : picture.correction
                ? 'Spara kopian i Inspiration'
                : 'Spara min bild i Inspiration'}
        </button>
      )}
      {current?.error && (
        <small className={c.alert} role="alert">
          {current.error}
        </small>
      )}
    </div>
  );
}

function Detail({
  card,
  back,
  update,
  remove,
  reuse,
  groups,
  onTechnique,
}: {
  card: Reference;
  back: () => void;
  update: (entry: Reference) => Promise<void>;
  remove: () => Promise<void>;
  reuse: Reuse;
  groups: string[];
  onTechnique?: PlaceTechnique;
}) {
  const [name, setName] = useState(card.name);
  const [group, setGroup] = useState(card.group);
  const [tags, setTags] = useState(card.tags.join(', '));
  const [pin, setPin] = useState(card.pin ?? '');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function run(task: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await task();
    } catch (e) {
      if (active.current) setError(boardError(e));
    } finally {
      if (active.current) setBusy(false);
    }
  }
  function open(mode: 'image' | 'reference') {
    run(async () => {
      const file = await originalFile(card.id);
      if (active.current) reuse({ mode, file, prompt: mode === 'image' ? (card.prompt ?? '') : undefined });
    });
  }
  return (
    <>
      <button type="button" className={c.link} onClick={back}>
        <ArrowLeft size={15} />
        Alla inspirationsbilder
      </button>
      <Image
        unoptimized
        src={card.thumbnail}
        alt={card.name}
        className={c.boardPreview}
        width={300}
        height={270}
      />
      <strong>{card.name}</strong>
      {card.pin && (
        <a
          className={styles.pin}
          href={card.pin}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
        >
          Öppna källan på Pinterest ↗
        </a>
      )}
      <div className={c.stack}>
        <button className={c.primary} type="button" disabled={busy} onClick={() => open('reference')}>
          Använd för strass
        </button>
        <button className={c.secondary} type="button" disabled={busy} onClick={() => open('image')}>
          Använd som AI-referens
        </button>
        {card.prompt && (
          <>
            <small>{card.prompt}</small>
            <button
              className={c.link}
              type="button"
              disabled={busy}
              onClick={() => reuse({ mode: 'image', prompt: card.prompt })}
            >
              Återanvänd bara beskrivningen
            </button>
          </>
        )}
      </div>
      {onTechnique && (
        <details className={styles.links}>
          <summary>
            {card.technique ? 'Min teknik · ' + fills[card.technique.style] : 'Prova en teknik från bilden'}
          </summary>
          <small>
            Jämför fyllningar på en ny form. Koppla en teknik för att minnas valet till nästa gång.
          </small>
          <Techniques
            place={onTechnique}
            card={card}
            remember={(technique) => update({ ...card, technique })}
          />
        </details>
      )}
      <label>
        Namn
        <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Samling
        <input
          list="studio3-collections"
          value={group}
          maxLength={60}
          placeholder="Mina bilder"
          onChange={(e) => setGroup(e.target.value)}
        />
      </label>
      <datalist id="studio3-collections">
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
      <label>
        Taggar
        <input
          value={tags}
          maxLength={300}
          placeholder="Jeans, rosa, Y2K"
          onChange={(e) => setTags(e.target.value)}
        />
      </label>
      <label>
        Pinterest-länk (valfritt)
        <input
          type="url"
          value={pin}
          maxLength={2048}
          placeholder="Länk till en pin eller tavla"
          onChange={(e) => setPin(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className={c.alert}>
          {error}
        </p>
      )}
      <button
        className={c.secondary}
        type="button"
        disabled={busy || !name.trim()}
        onClick={() =>
          run(async () => {
            const changed = boardEntry(
              {
                name,
                group,
                tags,
                prompt: card.prompt,
                favorite: card.favorite,
                pin: pin.trim(),
                technique: card.technique,
              },
              card.thumbnail
            );
            await update({ ...changed, id: card.id, changed: card.changed });
            back();
          })
        }
      >
        Spara ändringar
      </button>
      {confirm ? (
        <div className={c.alert}>
          Ta bort den sparade kopian av ”{card.name}”? Dina projekt och filen på datorn finns kvar.
          <div className={c.cols}>
            <button type="button" className={c.chip} disabled={busy} onClick={() => setConfirm(false)}>
              Behåll
            </button>
            <button type="button" className={c.chip} disabled={busy} onClick={() => run(remove)}>
              Ta bort kopian
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={c.link} disabled={busy} onClick={() => setConfirm(true)}>
          <Trash2 size={14} />
          Ta bort från Inspiration
        </button>
      )}
    </>
  );
}

export default function Inspiration({
  reuse,
  request,
  onTechnique,
}: {
  reuse: Reuse;
  request?: IdeaRequest;
  onTechnique?: PlaceTechnique;
}) {
  const [cards, setCards] = useState<Reference[]>([]);
  const [selected, setSelected] = useState('');
  const [query, setQuery] = useState(request?.prompt?.slice(0, 100) ?? '');
  const [group, setGroup] = useState('');
  const [source, setSource] = useState('');
  const [analyze, wantAnalysis] = useState(false);
  const [favorites, setFavorites] = useState(false);
  const [pending, setPending] = useState(request?.file);
  const [busy, setBusy] = useState('Öppnar inspiration…');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    let cancelled = false;
    listReferences()
      .then((result) => {
        if (!cancelled) setCards(result);
      })
      .catch((e) => {
        if (!cancelled) setError(boardError(e));
      })
      .finally(() => {
        if (!cancelled) setBusy('');
      });
    return () => {
      cancelled = true;
      active.current = false;
    };
  }, []);
  async function importFiles(files: File[]) {
    if (!files.length || busy) return;
    setError('');
    setNotice('');
    let n = 0,
      skipped = 0,
      techniques = 0;
    const errors: string[] = [];
    setBusy('Kontrollerar dina filer…');
    let batch;
    try {
      batch = await prepareBatch(files, source);
    } catch (e) {
      setError(boardError(e));
      setBusy('');
      return;
    }
    const existing = new Set(cards.map((card) => pinId(card.pin)).filter(Boolean));
    const thumbs = new Set(cards.map((card) => card.thumbnail));
    for (const [i, { file, fields }] of batch.entries()) {
      if (!active.current) break;
      setBusy('Sparar bild ' + (i + 1) + ' av ' + batch.length + '…');
      try {
        const id = pinId(fields.pin);
        if (id && existing.has(id)) {
          skipped++;
          continue;
        }
        const picture = await upload(file);
        const thumbnail = await makeThumbnail(picture.preview);
        if (fields.pin && thumbs.has(thumbnail)) {
          skipped++;
          continue;
        }
        const match = analyze && picture.pattern && dotTechnique(picture.pattern.points);
        const card = boardEntry(
          {
            name: fields.name || picture.name.replace(/\.(png|jpg|jpeg|webp)$/i, '') || 'Bild',
            group: fields.group || group,
            tags: fields.tags || '',
            pin: fields.pin,
            technique: match ? { ...initialTechnique, style: match.first } : undefined,
          },
          thumbnail
        );
        if (!active.current) break;
        if (await saveReference(card, file) === false) {
          skipped++;
          continue;
        }
        if (id) existing.add(id);
        thumbs.add(thumbnail);
        if (match) techniques++;
        setCards((items) => [card, ...items]);
        n++;
        if (file === pending) setPending(undefined);
      } catch (e) {
        errors.push(file.name + ' · ' + boardError(e));
      }
    }
    if (n || skipped) {
      setQuery('');
      setFavorites(false);
      if (batch.some(({ fields }) => fields.group && fields.group !== group)) {
        setGroup('');
        setSource('');
      } else if (pinId(source)) setSource('');
      setNotice(
        [
          n === 1 ? 'En bild sparad lokalt' : n + ' bilder sparade lokalt',
          skipped && skipped + ' redan sparade',
          techniques && techniques + ' med teknikförslag',
        ]
          .filter(Boolean)
          .join(' · ')
      );
    }
    if (errors.length)
      setError(errors.slice(0, 2).join(' · ') + (errors.length > 2 ? ' Fler bilder kunde inte sparas.' : ''));
    setBusy('');
  }
  async function update(entry: Reference) {
    const saved = await changeReference(entry);
    setCards((items) => items.map((c) => (c.id === entry.id ? saved : c)));
    setError('');
    setNotice('Ändringar sparade');
  }
  const groups = [...new Set([...cards.map((card) => card.group), ...(group ? [group] : [])])].sort((a, b) =>
    a.localeCompare(b, 'sv')
  );
  const current = group;
  const chosen = cards.find((card) => card.id === selected);
  const results = filterBoard(cards, query, current, favorites);
  if (chosen)
    return (
      <div className={c.panel}>
        <Detail
          card={chosen}
          groups={groups}
          reuse={reuse}
          onTechnique={onTechnique}
          back={() => setSelected('')}
          update={update}
          remove={async () => {
            await deleteReference(chosen);
            setCards((items) => items.filter((card) => card.id !== chosen.id));
            setSelected('');
            setNotice('Kopian har tagits bort.');
          }}
        />
      </div>
    );
  return (
    <div
      className={c.panel}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          void importFiles(Array.from(e.dataTransfer.files));
        }
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          e.stopPropagation();
          void importFiles(Array.from(e.clipboardData.files));
        }
      }}
    >
      <Pinterest
        current={group}
        source={setSource}
        activeSource={source}
        filter={(value) => {
          setGroup(value);
          setFavorites(false);
          setQuery('');
          setNotice('');
        }}
      />
      {group && (
        <div className={c.row}>
          <small>
            Spara i samlingen <strong>{group}</strong>
          </small>
          <button
            className={c.link}
            type="button"
            onClick={() => {
              setGroup('');
              setSource('');
            }}
          >
            Visa alla
          </button>
        </div>
      )}
      <p>Spara dina referenser i den här webbläsaren. Ingen synk. Behåll originalen på datorn.</p>
      <input
        ref={input}
        hidden
        multiple
        type="file"
        accept="image/jpeg,image/png,image/webp,.json"
        aria-label="Välj inspirationsbilder"
        onChange={(e) => {
          void importFiles(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <details className={styles.links}>
        <summary>{source ? 'Pinterest-källa vald · ändra' : 'Importera pins med källor'}</summary>
        <div className={c.stack}>
          <label>
            Källa till nya bilder (valfritt)
            <input
              type="url"
              maxLength={2048}
              value={source}
              disabled={!!busy}
              placeholder="Länk till en pin eller tavla"
              onChange={(e) => setSource(e.target.value)}
            />
          </label>
          <small>
            Välj en pin för en bild eller en tavla för flera. Spara sedan bilderna nedan. Dubbletter med samma
            pin eller miniatyr hoppas över.
          </small>
          <small>
            Olika källor? Välj bilderna och en ifylld JSON-lista samtidigt, upp till 250 bilder. Listan
            kopplar varje filnamn till en länk.
          </small>
          <button
            className={c.secondary}
            type="button"
            onClick={() =>
              download(
                JSON.stringify(
                  [
                    {
                      file: 'bild.jpg',
                      url: 'https://www.pinterest.com/pin/123456/',
                      name: 'Ringar',
                      group: 'Tekniker',
                      tags: ['cirkel'],
                    },
                  ],
                  null,
                  2
                ),
                'application/json',
                'pins-mall.json'
              )
            }
          >
            Hämta mall för källor
          </button>
        </div>
      </details>
      <label className={c.row}>
        <input
          type="checkbox"
          checked={analyze}
          disabled={!!busy}
          onChange={(e) => wantAnalysis(e.target.checked)}
        />
        Föreslå och spara teknik från prickarna
      </label>
      {pending && (
        <div className={c.stack}>
          <strong>{pending.name}</strong>
          <button
            className={c.primary}
            type="button"
            disabled={!!busy}
            onClick={() => void importFiles([pending])}
          >
            Spara den här bilden
          </button>
        </div>
      )}
      <button
        aria-label="Spara bilder lokalt"
        aria-describedby="studio3-board-accepts"
        className={c.upload}
        type="button"
        disabled={!!busy}
        onClick={() => input.current?.click()}
      >
        <ImageUp size={17} />
        Spara bilder lokalt
        <small id="studio3-board-accepts">
          Släpp eller klistra in här
          <br />
          PNG, JPG eller WebP · max 12 MB per bild
        </small>
      </button>
      {busy ? <small role="status">{busy}</small> : notice && <small role="status">{notice}</small>}
      {error && (
        <p role="alert" className={c.alert}>
          {error}
        </p>
      )}
      {(!!cards.length || !!query) && (
        <>
          <label className={c.search}>
            <Search size={15} />
            <input
              type="search"
              aria-label="Sök inspiration"
              placeholder="Sök namn, teknik eller tagg"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className={c.cols}>
            <select
              aria-label="Filtrera samling"
              value={current}
              onChange={(e) => {
                setGroup(e.target.value);
                setSource('');
              }}
            >
              <option value="">Alla samlingar</option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <button
              type="button"
              className={c.chip}
              aria-pressed={favorites}
              onClick={() => setFavorites(!favorites)}
            >
              <Heart size={14} />
              Favoriter
            </button>
          </div>
          <StyleBoard cards={results} />
          {!results.length && (
            <button
              type="button"
              className={c.secondary}
              onClick={() => {
                setFavorites(false);
                setGroup('');
                setSource('');
                setQuery('');
              }}
            >
              Inga träffar · visa alla
            </button>
          )}
          <div className={c.board}>
            {results.map((card) => (
              <div key={card.id} className={c.card}>
                <button type="button" aria-label={'Öppna ' + card.name} onClick={() => setSelected(card.id)}>
                  <Image unoptimized loading="lazy" src={card.thumbnail} alt="" width={180} height={180} />
                  <strong>{card.name}</strong>
                  <small>{card.group}</small>
                  {card.technique && <small>{fills[card.technique.style]}</small>}
                </button>
                <button
                  type="button"
                  aria-label={'Favorit · ' + card.name}
                  aria-pressed={card.favorite}
                  onClick={() =>
                    update({ ...card, favorite: !card.favorite }).catch((e) => setError(boardError(e)))
                  }
                >
                  <Heart size={14} fill={card.favorite ? 'currentColor' : 'none'} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {!cards.length && !query && !busy && <StyleBoard cards={[]} />}
      {!cards.length && !busy && !error && (
        <small>
          Välj en sparad bild för att skapa strass, rita en ny AI-variant eller ordna bilder i samlingar.
        </small>
      )}
    </div>
  );
}
