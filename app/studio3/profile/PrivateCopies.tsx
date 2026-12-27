'use client';
import { useState } from 'react';
import { Cloud, CloudUpload, RotateCcw } from 'lucide-react';
import { useJob } from '../jobs';
import type { Project } from '../project';
import {
  hasProjectPhoto, listPrivateCopies, openPrivateCopy, privateArchiveEnabled, savePrivateCopy, type PrivateList,
} from './privateStorage';
import c from '../Studio.module.css';

export function PrivateCopies({ p, restore }: { p: Project; restore: (project: Project) => void }) {
  const begin = useJob(p);
  const [list, setList] = useState<PrivateList>();
  const [id, select] = useState('');
  const [busy, wait] = useState(false);
  const [result, setResult] = useState<{ p: Project; error?: boolean; text: string }>();
  if (!privateArchiveEnabled()) return null;
  const selected = list?.copies.find(copy => copy.id === id);
  const photo = hasProjectPhoto(p);

  async function run(action: 'save' | 'list' | 'open') {
    const current = begin();
    wait(true);
    setResult(undefined);
    try {
      if (action === 'save') {
        const copy = await savePrivateCopy(p);
        if (!current()) return;
        // Do not mix a fresh Access session with an earlier account's list.
        setList(undefined);
        setResult({ p, text: 'Sparad och kontrollerad · ' + copy.name + ' · ' + new Date(copy.updatedAt).toLocaleString('sv-SE') });
      } else if (action === 'list') {
        setList(undefined);
        const result = await listPrivateCopies();
        if (!current()) return;
        setList(result);
        select(result.copies[0]?.id ?? '');
      } else if (selected) {
        const project = await openPrivateCopy(selected);
        if (current()) restore(project);
      }
    } catch (cause) {
      if (current()) setResult({ p, error: true, text: cause instanceof Error && !(cause instanceof SyntaxError) && !(cause instanceof DOMException)
        ? cause.message : 'Kunde inte kontrollera kopian. Kontrollera inloggningen och försök igen.' });
    } finally {
      wait(false);
    }
  }

  return (
    <details className={c.stack}>
      <summary><Cloud size={16} /> Privata projektkopior</summary>
      <p>
        Utkast sparas i webbläsaren. Med knappen nedan sparar du den öppna versionen i ditt privata
        webbarkiv. Namn, plaggmått och alla lager, även dolda, följer med. Varje kopia sparas separat.
      </p>
      {photo && <p className={c.warn}>Egna plaggfoton stannar här. Välj Spara projektfil för att ta med hela projektet.</p>}
      <button className={c.secondary} disabled={busy || photo} onClick={() => void run('save')}>
        <CloudUpload size={16} /> Spara privat kopia
      </button>
      <button className={c.secondary} disabled={busy} onClick={() => void run('list')}>
        {list ? 'Uppdatera listan' : 'Visa sparade kopior'}
      </button>
      {busy && <p role="status">Kontrollerar arkivet…</p>}
      {result?.p === p && <p role={result.error ? 'alert' : 'status'}>{result.text}</p>}
      {list && list.unreadable > 0 && <p role="alert">Oläsliga kopior i arkivet · {list.unreadable}</p>}
      {list && !list.copies.length && !list.unreadable && <p role="status">Inga privata projektkopior ännu.</p>}
      {selected && list && (
        <>
          <label className={c.input}>
            Kopia i webbarkivet
            <select disabled={busy} value={id} onChange={e => select(e.target.value)}>
              {list.copies.map(copy => (
                <option key={copy.id} value={copy.id}>
                  {copy.name} · {new Date(copy.updatedAt).toLocaleString('sv-SE')} · {copy.id.slice(0, 5)}
                </option>
              ))}
            </select>
          </label>
          <button className={c.secondary} disabled={busy} onClick={() => void run('open')}>
            <RotateCcw size={16} /> Öppna som ny kopia
          </button>
        </>
      )}
    </details>
  );
}
