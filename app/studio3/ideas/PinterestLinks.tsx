import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Pencil, Plus, X } from 'lucide-react';
import { onMac } from './ideas';
import { boardKey, boardStorageKey, mergeBoards, parseBoards, type BoardLink } from './pinterest';
import c from './ideas.module.css';
import styles from './Techniques.module.css';

const readError = 'Tavlorna kunde inte läsas. Välj en JSON-fil med namn och Pinterest-länkar.';
const maxFile = 120_000;
function decode(text: string, origin: 'file' | 'local' = 'file') {
  if (text.length > maxFile) throw Error(readError);
  return parseBoards(JSON.parse(text), origin);
}

export default function Pinterest({
  current,
  filter,
  source,
  activeSource,
}: {
  current: string;
  filter: (group: string) => void;
  source?: (url: string) => void;
  activeSource?: string;
}) {
  const [boards, setBoards] = useState<BoardLink[]>([]);
  const [requested, setRequested] = useState(false);
  const [status, setStatus] = useState('Läser lokala tavlor…');
  const [edit, setEdit] = useState<BoardLink>();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const upload = useRef<HTMLInputElement>(null);
  const version = useRef<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!requested) return;
    const ctrl = new AbortController();
    const load = async () => {
      await Promise.resolve();
      if (ctrl.signal.aborted) return;
      try {
        const local = localStorage.getItem(boardStorageKey);
        version.current = local;
        if (local !== null) return setBoards(decode(local, 'local'));
        // Optional private installation data. Do not resolve or prefetch any remote URL.
        if (!onMac()) return;
        const response = await fetch('/design-library/studio2/boards.json', {
          mode: 'same-origin',
          redirect: 'error',
          credentials: 'omit',
          cache: 'no-store',
          signal: ctrl.signal,
        });
        if (response.ok && !ctrl.signal.aborted) {
          const items = decode(await response.text());
          if (!ctrl.signal.aborted) setBoards(items);
        }
      } catch {
        if (!ctrl.signal.aborted)
          setError('Lokala tavlor kunde inte läsas. Du kan fortfarande använda sparade bilder.');
      } finally {
        if (!ctrl.signal.aborted) setStatus('');
      }
    };
    void load();
    return () => ctrl.abort();
  }, [requested]);

  function open(item?: BoardLink) {
    setEdit(item);
    setName(item?.name ?? '');
    setUrl(item?.url ?? '');
    setError('');
    if (item) nameInput.current?.focus();
  }
  const save = (items: BoardLink[]) => {
    try {
      if (version.current !== localStorage.getItem(boardStorageKey)) {
        setError('Tavlorna har ändrats i en annan flik. Öppna Inspiration igen.');
        return;
      }
      const raw = JSON.stringify(items);
      localStorage.setItem(boardStorageKey, raw);
      version.current = raw;
      setBoards(items);
      if (edit && edit.url === activeSource && !items.some((b) => b.url === edit.url && b.name === edit.name)) {
        source?.('');
        if (current === edit.name) filter('');
      }
      open();
    } catch {
      setError('Tavlorna kunde inte sparas. Kontrollera lokal lagring.');
    }
  };
  const submit = () => {
    try {
      const item = parseBoards([{ name, url }]);
      if (boards.some((b) => b !== edit && boardKey(b.url) === boardKey(item[0].url))) {
        setError('Tavlan finns redan. Öppna den för att ändra namnet.');
        return;
      }
      save(
        mergeBoards(
          boards.filter((b) => b !== edit),
          item
        )
      );
    } catch {
      setError('Ange namn och en länk till en tavla, t.ex. https://se.pinterest.com/namn/tavla/.');
    }
  };
  const readFile = async (file: File) => {
    setStatus('Läser fil…');
    try {
      if (file.size > maxFile) throw Error(readError);
      save(mergeBoards(boards, decode(await file.text())));
    } catch {
      setError(readError);
    } finally {
      setStatus('');
    }
  };
  function download() {
    const object = URL.createObjectURL(
      new Blob([JSON.stringify(boards, null, 2)], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = object;
    link.download = 'pinterest-tavlor.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(object), 1000);
  }
  return (
    <details
      className={styles.links}
      onToggle={(e) => {
        if (e.currentTarget.open) setRequested(true);
      }}
    >
      <summary>
        Pinterest
        {boards.length
          ? ' · ' + boards.length + (boards.length === 1 ? ' tavla' : ' tavlor')
          : ' · Mina tavlor'}
      </summary>
      <div className={c.stack}>
        <small>
          Öppna en tavla online. Välj sedan en lokal samling och släpp dina sparade bilder här. Bilderna finns
          kvar offline. Inga pins hämtas automatiskt.
        </small>
        {status && <small role="status">{status}</small>}
        {boards.map((board) => (
          <div className={styles.linkRow} key={board.url}>
            <a href={board.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
              {board.name}
              <ExternalLink size={13} />
            </a>
            <button
              className={c.chip}
              type="button"
              aria-label={'Välj samling · ' + board.name}
              aria-pressed={board.name === current}
              onClick={() => {
                filter(board.name === current ? '' : board.name);
                source?.(board.name === current ? '' : board.url);
              }}
            >
              Samling
            </button>
            <button
              className={c.chip}
              aria-label={'Ändra tavla · ' + board.name}
              type="button"
              onClick={() => open(board)}
            >
              <Pencil size={13} />
            </button>
          </div>
        ))}
        <label>
          Tavlans namn
          <input
            ref={nameInput}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tekniker"
          />
        </label>
        <label>
          Länk till tavlan
          <input
            type="url"
            maxLength={2048}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://se.pinterest.com/…"
          />
        </label>
        {error && (
          <small role="alert" className={c.alert}>
            {error}
          </small>
        )}
        <button
          type="button"
          className={c.secondary}
          disabled={!!status || !name.trim() || !url.trim()}
          onClick={submit}
        >
          {!edit && <Plus size={15} />}
          {edit ? 'Spara tavla' : 'Lägg till tavla'}
        </button>
        {edit && (
          <>
            <small>Ändringarna gäller genvägen. Lokala bilder behåller sina samlingsnamn.</small>
            <div className={c.row}>
              <button type="button" className={c.link} onClick={() => open()}>
                Avbryt
              </button>
              <button
                type="button"
                className={c.link}
                disabled={!!status}
                onClick={() => save(boards.filter((b) => b !== edit))}
              >
                <X size={14} />
                Ta bort genvägen
              </button>
            </div>
          </>
        )}
        <input
          ref={upload}
          type="file"
          aria-label="Välj JSON med tavlor"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void readFile(file);
          }}
        />
        <div className={c.row}>
          <button
            type="button"
            className={c.link}
            disabled={!!status}
            onClick={() => upload.current?.click()}
          >
            Läs in tavlor
          </button>
          <button type="button" className={c.link} disabled={!boards.length} onClick={download}>
            Spara länkar som fil
          </button>
        </div>
      </div>
    </details>
  );
}
