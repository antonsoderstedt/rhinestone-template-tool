'use client';
import { useEffect, useState } from 'react';
import { HardDrive, RotateCcw } from 'lucide-react';
import { listDrafts, type Draft } from '../storage';
import { useJob } from '../jobs';
import { parseProject, restoredProject, type Project } from '../project';
import c from '../Studio.module.css';

type Copy = Pick<Draft, 'key' | 'revision' | 'changed'> & { label: string; name: string };
type Extra = { status: 'off' | 'ready' | 'failed'; count?: number; checked?: number };
type Archive = { rows: Copy[]; healthy: boolean; extra?: Extra };
type State = { outstanding?: number; status: 'off' | 'running' | 'ready' | 'failed'; rows: Copy[]; extra?: Extra };
const saved = 'studio3.copies';
let state: State = { status: 'off', rows: [] };
const listeners = new Set<() => void>();
let active: Promise<boolean> | undefined;
function broadcast(next: State) {
  state = { ...next, outstanding: queued + pending.size };
  for (const fn of listeners) fn();
}
function enabled() {
  return (
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(location.hostname) &&
    ['3033', '3031'].includes(location.port)
  );
}
async function available() {
  if (!enabled()) return false;
  if (!active)
    active = fetch('/_studio3/ready', {
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
      .then((r) => r.ok && r.headers.get('X-Studio-Archive') === '1')
      .catch(() => false);
  const result = await active;
  if (!result) active = undefined;
  return result;
}
async function api<T>(action: string, data: object = {}): Promise<T> {
  if (!(await available())) throw Error();
  let profile = localStorage.getItem(saved);
  if (!profile) {
    profile = crypto.randomUUID();
    localStorage.setItem(saved, profile);
  }
  const reply = await fetch('/_studio3/archive', {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Studio-Local': '1' },
    body: JSON.stringify({ action, profile, ...data }),
    signal: AbortSignal.timeout(30000),
  });
  if (!reply.ok) throw Error();
  return reply.json();
}
let queue = Promise.resolve();
let queued = 0;
function reportQueue() {
  broadcast({...state, outstanding: queued + pending.size});
}
function sync(row?: Draft) {
  if (!enabled()) return;
  queued++;
  reportQueue();
  queue = queue
    .then(async () => {
      if (!(await available())) {
        broadcast({ status: 'failed', rows: [] });
        return;
      }
      // After a failure only a full pass can clear the warning. Saving a
      // different draft says nothing about the failed project's copy.
      const full = !row || state.status === 'failed';
      broadcast({ ...state, status: 'running' });
      const drafts = full ? await listDrafts() : [row];
      const original = await api<Archive>('list');
      let needsRefresh = false;
      let complete = true;
      for (const draft of drafts) {
        if (
          original.rows.some(
            (r) => r.key === draft.key && r.label === 'latest' && r.revision === draft.revision
          )
        )
          continue;
        try {
          parseProject(JSON.stringify(draft.project));
          const { key, revision, changed, project } = draft;
          const reply = await api<{ revision: string }>('save', { key, revision, changed, project });
          if (reply.revision !== revision) complete = false;
          needsRefresh = true;
        } catch {
          complete = false;
        }
      }
      const { rows, healthy, extra } = needsRefresh ? await api<Archive>('list') : original;
      const latest = new Map(rows.filter((r) => r.label === 'latest').map((r) => [r.key, r.revision]));
      const verified = complete && drafts.every((d) => latest.get(d.key) === d.revision);
      broadcast({
        extra,
        rows: rows.sort((a, b) => b.changed - a.changed || b.label.localeCompare(a.label)),
        status: healthy && verified ? 'ready' : 'failed',
      });
    })
    .catch(() => broadcast({ ...state, status: 'failed' }))
    .finally(() => { queued--; reportQueue(); });
}
const pending = new Map<string, ReturnType<typeof setTimeout>>();
export function copyDraft(row: Draft) {
  if (!enabled()) return;
  clearTimeout(pending.get(row.key));
  pending.set(
    row.key,
    setTimeout(() => {
      pending.delete(row.key);
      sync(row);
    }, 450)
  );
  reportQueue();
}
export function useArchive() {
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!enabled()) return;
    const listen = () => fail(state.status === 'failed');
    listeners.add(listen);
    const imported = () => sync();
    window.addEventListener('studio3:restored', imported);
    sync();
    const retry = () => {
      if (!document.hidden) sync();
    };
    document.addEventListener('visibilitychange', retry);
    const timer = setInterval(retry, 15 * 60 * 1000);
    return () => {
      window.removeEventListener('studio3:restored', imported);
      clearInterval(timer);
      listeners.delete(listen);
      document.removeEventListener('visibilitychange', retry);
    };
  }, []);
  return failed;
}
export function LocalCopies({ p, restore }: { p: Project; restore: (p: Project) => void }) {
  const begin = useJob(p);
  const [view, set] = useState(state);
  const [current, select] = useState('');
  const [error, report] = useState('');
  const [busy, wait] = useState(false);
  const [message, show] = useState('');
  useEffect(() => {
    const listen = () => set(state);
    listeners.add(listen);
    listen();
    return () => {
      listeners.delete(listen);
    };
  }, []);
  if (view.status === 'off') return null;
  const rows = view.rows;
  const selected = rows.find((r) => r.key + '/' + r.label === current) ?? rows[0];
  const label = view.status === 'failed' ? 'Kontrollera' : view.outstanding ? 'Kopierar…' : 'Aktiv';
  return (
    <details className={c.stack}>
      <summary>
        <HardDrive size={15} /> Nattlig säkerhetskopia · {label}
      </summary>
      <p role="status">{view.outstanding
        ? 'Väntar på bekräftelse för ' + view.outstanding + ' kopieringsjobb. Listan visar senast bekräftade versioner.'
        : 'Bekräftade projektkopior på datorn · ' + rows.filter(r=>r.label==='latest').length}</p>
      <p>
        Senaste projektversionen sparas på din Mac. Klockan 02 eller vid nästa start sparas en dagskopia. Du
        kan gå tillbaka 14 sparade dagar.
      </p>
      {view.status === 'failed' && (
        <p role="alert">
          Kopieringen behöver kontrolleras. Hämta projektfilen och kontrollera att den lokala studion körs.
        </p>
      )}
      <p>
        Gå till mapp i Finder med ⇧⌘G. Projektfilerna ligger i{' '}
        <code style={{ overflowWrap: 'anywhere' }}>
          ~/Library/Application Support/Rhinestone Studio/Projektkopior/
        </code>
        . Bilder i projektet följer med. Använd Flytta profil för inställningar och samlingar.
      </p>
      <button
        className={c.secondary}
        disabled={view.status === 'running' || busy}
        onClick={() => {
          report('');
          sync();
        }}
      >
        Kontrollera kopior nu
      </button>
      {view.extra && (
        <>
          <strong>Extrakopior i en annan mapp</strong>
          <p>
            Högerklicka på Rhinestone Studio i Dock och välj <b>Välj mapp för extrakopior</b>. Välj en privat
            mapp i iCloud Drive, Google Drive för datorn eller på en annan disk.
          </p>
          <p>
            Bara dagskopior följer med. Ändringar efter dagens kopia kommer med nästa dygn. Äldre extrakopior
            ligger kvar tills du tar bort dem själv.
          </p>
          <p role={view.extra.status === 'failed' ? 'alert' : 'status'}>
            {view.extra.status === 'ready'
              ? 'Kontrollerade dagskopior i mappen för alla profiler · ' +
                view.extra.count +
                (view.extra.checked ? ' · ' + new Date(view.extra.checked).toLocaleString('sv-SE') : '') +
                '. Kontrollera uppladdningen i Finder.'
              : view.extra.status === 'off'
                ? 'Extrakopior är avstängda.'
                : 'En eller flera extrakopior kunde inte kontrolleras. Kontrollera mappen, åtkomsten och ledigt utrymme.'}
          </p>
          <button
            className={c.secondary}
            disabled={view.status === 'running' || busy}
            onClick={async () => {
              wait(true);
              show('Kontrollerar mappen…');
              try {
                const extra = await api<Extra>('checkExtra');
                broadcast({ ...state, extra });
                show(extra.status === 'off' ? 'Välj en mapp i Dock för att aktivera extrakopior.' : '');
                sync();
              } catch {
                show('Kontrollen tog för lång tid eller avbröts. Försök igen.');
              } finally {
                wait(false);
              }
            }}
          >
            Kontrollera extrakopior
          </button>
          {message && <p role="status">{message}</p>}
        </>
      )}
      {selected && (
        <>
          <label>
            Projekt och kopia
            <select
              style={{ width: '100%' }}
              value={selected.key + '/' + selected.label}
              onChange={(e) => select(e.target.value)}
            >
              {rows.map((r) => (
                <option key={r.key + '/' + r.label} value={r.key + '/' + r.label}>
                  {r.name} ·{' '}
                  {r.label === 'latest' ? 'Senaste ' + new Date(r.changed).toLocaleString('sv-SE') : r.label}{' '}
                  · {r.key.slice(0, 5)}
                </option>
              ))}
            </select>
          </label>
          <button
            className={c.secondary}
            disabled={busy}
            onClick={async () => {
              const current = begin();
              wait(true);
              report('');
              try {
                const { project } = await api<{ project: Project }>('open', {
                  key: selected.key,
                  label: selected.label,
                });
                const copy = parseProject(JSON.stringify(project));
                if (current())
                  restore(restoredProject(copy));
              } catch {
                report('Kopian gick inte att läsa. Försök med ett annat datum.');
              } finally {
                wait(false);
              }
            }}
          >
            <RotateCcw size={15} /> Öppna som ny kopia
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
