'use client';
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, History, Trash2 } from 'lucide-react';
import type { Project } from '../project';
import { journal, resumeSketch, type Journal } from './journal';
import { lastDrawing } from './free/session';
import c from './Crystal.module.css';

type Snapshot = { key: string; data?: Journal; failed?: boolean };
const failure = 'Lokal historik är inte tillgänglig. Du kan fortsätta arbeta i den här fliken.';

export function useNotebook(key: string | undefined, p: Project) {
  const [row, setRow] = useState<Snapshot>();
  const data = row?.key === key ? row?.data : undefined;
  const preview = useMemo(() => resumeSketch(data?.preview, p), [data?.preview, p]);
  const applied = useMemo(() => resumeSketch(data?.applied, p), [data?.applied, p]);
  useEffect(() => {
    if (!key) return;
    let active = true;
    journal(key)
      .then((data) => {
        if (active) setRow({ key, data });
      })
      .catch(() => {
        if (active) setRow({ key, failed: true });
      });
    return () => {
      active = false;
    };
  }, [key]);
  function save(note: NonNullable<Parameters<typeof journal>[1]>) {
    if (!key) return;
    journal(key, note)
      .then((data) => setRow({ key, data }))
      .catch(() => setRow({ key, failed: true }));
  }
  return {
    data,
    save,
    preview,
    applied: key && !row?.failed ? applied : lastDrawing(p),
    error: row?.key === key && row?.failed ? failure : '',
  };
}

export default function Notebook({
  log,
  reuse,
  clear,
  disabled,
}: {
  log: ReturnType<typeof useNotebook>;
  reuse: (text: string) => void;
  clear: () => void;
  disabled: boolean;
}) {
  const [confirm, ask] = useState(false);
  const { data, preview, applied, error } = log;
  if (!data?.turns.length && !data?.preview && !data?.applied && !error) return null;
  return (
    <details className={c.tips}>
      <summary>
        <History size={15} />
        Samtal och skisser ({data?.turns.length ?? 0})<ChevronDown size={15} />
      </summary>
      <p>
        De senaste 32 svaren, senaste skissen och det senaste godkända mönstret sparas bara i den här
        webbläsaren.
      </p>
      {error && <small role="alert">{error}</small>}
      {((data?.preview && !preview) || (data?.applied && !applied)) && (
        <p>
          Projektet har ändrats. En tidigare skiss är pausad för att skydda dina ändringar. Du kan använda
          texten igen.
        </p>
      )}
      <div className={c.transcript}>
        {data?.turns.map((row, i) => (
          <div key={i}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => reuse(row.prompt)}
              title="Använd texten igen"
            >
              {row.prompt}
            </button>
            <p>{row.answer}</p>
          </div>
        ))}
      </div>
      {confirm ? (
        <>
          <p>Radera samtal och sparade skisser för det här projektet? Plagget och dina lager finns kvar.</p>
          <div className={c.actions}>
            <button className={c.link} onClick={() => ask(false)}>
              Behåll
            </button>
            <button
              className={c.link}
              disabled={disabled}
              onClick={() => {
                log.save('clear');
                clear();
                ask(false);
              }}
            >
              Radera historiken
            </button>
          </div>
        </>
      ) : (
        <button className={c.link} disabled={disabled} onClick={() => ask(true)}>
          <Trash2 size={14} />
          Rensa historik för projektet
        </button>
      )}
    </details>
  );
}
