'use client';

import { useState } from 'react';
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
import { kitFiles } from './kit';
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
      const files = kitFiles(face.id, d.ss, d, d.factor, series);
      const edition = daggSeries.find((s) => s.id === series);
      const name = [face.label, edition?.label, d.ss, 'alfabet'].filter(Boolean).join('-');
      download(archive(files), 'application/zip', name + '.zip');
    } catch (e) {
      show(e instanceof Error ? e.message : 'Kunde inte skapa alfabetet. Kontrollera kortmåtten.');
    }
  }
  return (
    <div className={m.kit}>
      <strong>
        {face.label} · {d.ss} · {kitCharacters.length} kort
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
