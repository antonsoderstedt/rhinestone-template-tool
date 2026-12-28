'use client';

import { useState, useRef } from 'react';
import { Download } from 'lucide-react';
import {
  originalFaces,
  kitCharacters,
  kitSections,
  daggSeries,
  type DaggSeries,
} from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { archive } from '../export';
import { download } from '../storage';
import type { LetterDesign } from './data';
import { kitFiles, readKit } from './kit';
import c from '../Studio.module.css';
import m from './Letters.module.css';

export default function AlphabetKit({ d, measuring }: { d: LetterDesign; measuring: boolean }) {
  const [issue, show] = useState('');
  const face = originalFaces.find((f) => f.id === d.source);
  if (!face || d.mode !== 'registered') return null;
  const extraText = face.id === 'original:line' && /[\p{Script=Greek}\p{Script=Cyrillic}]/u.test(d.word);
  function save(series?: DaggSeries) {
    if (!face) return;
    show('');
    try {
      const files = kitFiles(face.id, d.ss, d, d.factor, series, d.large);
      const edition = daggSeries.find((s) => s.id === series);
      const name = [face.label, edition?.label, d.large ? 'Stor' : '', d.ss, 'alfabet']
        .filter(Boolean)
        .join('-');
      download(archive(files), 'application/zip', name + '.zip');
    } catch (e) {
      show(e instanceof Error ? e.message : 'Kunde inte skapa alfabetet. Kontrollera kortmåtten.');
    }
  }
  return (
    <div className={m.kit}>
      <strong>
        {face.label}
        {d.large ? ' · Stor' : ''} · {d.ss} · {kitCharacters.length} kort
      </strong>
      <span className={m.info}>
        A–Ö, a–ö, {kitSections.Tecken.slice(0, 10)} och {Array.from(kitSections.Tecken.slice(10)).join(' ')}
      </span>
      <button className={c.secondary} onClick={() => save()} disabled={measuring}>
        <Download size={15} aria-hidden="true" />{' '}
        {extraText ? 'Hämta A–Ö och symboler i ZIP' : 'Hämta hela alfabetet i ZIP'}
      </button>
      {face.id === 'original:line' && (
        <>
          <strong>Fler alfabet i Dagg</strong>
          <span className={m.info}>
            Skriv på grekiska, ukrainska eller ryska direkt i Din text. Hämta extra kort i samma storlek.
          </span>
          {daggSeries.map((item) => (
            <button key={item.id} className={c.secondary} onClick={() => save(item.id)} disabled={measuring}>
              <Download size={15} aria-hidden="true" /> {item.label} · {item.groups.join('').length} kort
            </button>
          ))}
        </>
      )}
      <span className={m.info}>
        Ett kort per tecken med valt stenavstånd och samma baslinje. För flera likadana bokstäver, skriv ordet
        och välj Klippark.
      </span>
      {face.id === 'original:script' && (
        <span className={m.info}>
          Välj Helt ord för sammanhängande skrivstil. Lösa kort har marginaler runt varje bokstav.
        </span>
      )}
      {issue && (
        <div className={c.warn} role="alert">
          {issue} Justera under Klippark.
        </div>
      )}
    </div>
  );
}

export function OpenKit({ apply }: { apply: (d: Partial<LetterDesign>) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [entry, set] = useState<ReturnType<typeof readKit>>();
  const [busy, wait] = useState(false);
  const [problem, warn] = useState('');
  return (
    <div className={c.stackSm}>
      <button className={c.secondary} disabled={busy} onClick={() => input.current?.click()}>
        Öppna alfabetspaket
      </button>
      <input
        type="file"
        hidden
        accept=".json"
        ref={input}
        aria-label="Läs alfabet.studio3.json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          wait(true);
          warn('');
          set(undefined);
          try {
            if (f.size > 4000000) throw Error('Välj en alfabet.studio3.json på högst 4 MB.');
            set(readKit(await f.text()));
          } catch (error) {
            warn(
              error instanceof Error && !(error instanceof SyntaxError)
                ? error.message
                : 'Välj alfabet.studio3.json ur den uppackade ZIP-filen.',
            );
          } finally {
            wait(false);
          }
        }}
      />
      {problem && (
        <span role="alert" className={c.warn}>
          {problem}
        </span>
      )}
      {entry && (
        <div className={m.kit}>
          <strong>
            {entry.label} · {entry.settings.ss} · {entry.sheets.flatMap((s) => s.cards).length} kort
          </strong>
          <small>
            Ramar, baslinjer och hål stämmer. Vill du prova korten med {entry.word}? Lager på plagget ändras
            först när du väljer att uppdatera.
          </small>
          <button
            className={c.primary}
            onClick={() => {
              apply({
                large: undefined,
                ...entry.settings,
                word: entry.word,
                layout: 'cards',
                widthOverride: 0,
                bend: 0,
                pairs: [],
              });
              set(undefined);
            }}
          >
            Använd kortmåtten
          </button>
          <button className={c.link} onClick={() => set(undefined)}>
            Avbryt
          </button>
        </div>
      )}
    </div>
  );
}
