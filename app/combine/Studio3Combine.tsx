import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { listDrafts, readableDraft, type Draft } from '../studio3/storage';
import { currentProject, savedHtv, sourceWarnings } from '../studio3/registration/handoff';
import { CutProfileProvider, readCut } from '../studio3/production/CutProfile';
import Results from '../studio3/registration/Results';
import s from '../studio3/registration/Registration.module.css';

type Props = { projectKey: string; revision: string; htv: string; close: () => void };

export default function Studio3Combine({ projectKey, revision, htv, close }: Props) {
  const [token, setToken] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [notice, tell] = useState('');
  const [shown, select] = useState<Draft>();
  const [designs, setDesigns] = useState<ReturnType<typeof savedHtv>>([]);
  const selected = useRef<Draft | undefined>(undefined);
  const [readFailure, failed] = useState(false);

  function choose(d?: Draft) {
    select(d);
    selected.current = d;
    tell('');
    const url = new URL(location.href);
    setToken(null);
    url.searchParams.delete('cut');
    url.searchParams.set('studio3', d?.key ?? '');
    url.searchParams.set('revision', d?.revision ?? '');
    if (htv) url.searchParams.set('htv', htv);
    window.history.replaceState(window.history.state, '', url);
  }
  useEffect(() => {
    let request = 0;
    async function load() {
      const n = ++request;
      try {
        const rows = (await listDrafts()).filter(readableDraft);
        if (n !== request) return;
        failed(false);
        setDrafts(rows);
        setDesigns(savedHtv());
        if (!selected.current) {
          const d = projectKey ? rows.find((item) => item.key === projectKey) : rows[0];
          if (!d && projectKey) tell('Det överförda projektet finns inte i den här webbläsaren.');
          else if (d) {
            setToken(new URLSearchParams(location.search).get('cut'));
            selected.current = d;
            select(d);
            if (revision && revision !== d.revision)
              tell('Projektet hann ändras efter överföringen. Kontrollera den nya versionen nedan.');
          }
        } else if (!currentProject(rows, selected.current))
          tell('Projektet har ändrats i Studio 3. Läs in den senaste versionen innan du hämtar provpaketet.');
      } catch {
        if (n === request) {
          failed(true);
          tell('Kunde inte läsa lokala projekt.');
        }
      } finally {
        if (n === request) setLoaded(true);
      }
    }
    void load();
    window.addEventListener('focus', load);
    window.addEventListener('storage', load);
    return () => {
      request++;
      window.removeEventListener('focus', load);
      window.removeEventListener('storage', load);
    };
  }, [projectKey, revision]);
  async function verify() {
    if (!shown) return false;
    const rows = (await listDrafts()).filter(readableDraft);
    if (selected.current !== shown) return false;
    setDrafts(rows);
    setDesigns(savedHtv());
    if (currentProject(rows, shown)) return true;
    tell('Studio 3 har ändrats. Läs in den senaste versionen.');
    return false;
  }
  const settings = token && shown ? readCut(shown.key, shown.revision, token) : undefined;
  const latest = drafts.find((d) => d.key === shown?.key);
  const query = new URLSearchParams({ tool: 'registration' });
  if (shown) query.set('project', shown.key);
  if (htv) query.set('htv', htv);
  const blocked = shown ? sourceWarnings(shown.project, designs) : [];
  if (
    htv &&
    !shown?.project.registration?.sources.some(
      (s) => s.designId === htv && shown.project.layers.some((l) => s.ids.includes(l.id) && !l.hidden),
    )
  )
    blocked.push('Kopiera det valda HTV-projektet till plagget via Passning i Studio 3.');
  if (notice) blocked.push(notice);
  if (token && !settings)
    blocked.push(
      'Skärinställningarna hör till en annan version eller flik. Kontrollera startmåtten innan du fortsätter.',
    );
  return (
    <div className={s.combine} data-no-translate="">
      <div className={s.view}>
        <header className={s.header}>
          <h1>Vinyl och strass · Studio 3</h1>
          <button onClick={close}>Till Studio 2-kombinationer</button>
        </header>
        <p>
          Välj ett lokalt projekt. Båda sidor och alla synliga lager följer med i skala 1:1. Redigera
          placering och färger på plagget i Studio 3.
        </p>
        {!loaded && <p role="status">Läser projekt…</p>}
        {loaded && drafts.length > 0 && (
          <label>
            Studio 3-projekt
            <select
              value={latest?.key ?? ''}
              onChange={(e) => choose(drafts.find((d) => d.key === e.target.value))}
            >
              <option value="" disabled>
                Välj projekt
              </option>
              {drafts.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.project.name} · {new Date(d.changed).toLocaleString('sv-SE')}
                </option>
              ))}
            </select>
          </label>
        )}
        {loaded && !drafts.length && (
          <p>Inga läsbara Studio 3-projekt hittades. Spara projektet lokalt i samma webbläsare.</p>
        )}
        {!shown && notice && (
          <p role="alert" className={s.warn}>
            {notice}
          </p>
        )}
        <div className={s.header}>
          <Link href={'/studio3?' + query}>
            Öppna Passning i Studio 3 <ArrowUpRight size={15} />
          </Link>
          {shown && latest && notice && !readFailure && (
            <button onClick={() => choose(latest)}>
              <RefreshCw size={15} />
              Läs in senaste versionen
            </button>
          )}
        </div>
        {token && !settings && shown && (
          <button onClick={() => choose(shown)}>Använd standardmatta och projektets hålmått</button>
        )}
        {shown && (
          <CutProfileProvider
            key={shown.key + '-' + shown.revision}
            session={shown.revision}
            initial={settings}
          >
            <Results p={shown.project} blocked={blocked} verify={verify} />
          </CutProfileProvider>
        )}
      </div>
    </div>
  );
}
