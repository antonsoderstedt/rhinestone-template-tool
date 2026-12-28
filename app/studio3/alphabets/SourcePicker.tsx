'use client';

import { useState } from 'react';
import { sources, sizes, type LetterDesign } from './data';
import { daggSeries } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { familyDesign } from './families';
import { OpenKit } from './AlphabetKit';
import AlphabetCompare from './AlphabetCompare';
import c from '../Studio.module.css';
import s from './SourcePicker.module.css';

import { Sample } from './Sample';
import {
  localSources,
  groups,
  defaultGroup,
  matchFace,
  categories,
  querySize,
  withoutSize,
  type Face,
} from './categories';
const targetFor = (face: Face, size: string) =>
  face.sizes.includes(size) ? size : face.sizes.find((k) => sizes.includes(k))!;
export default function SourcePicker({
  design,
  example,
  patch,
  children,
  copies = 1,
  comparison,
}: {
  design: LetterDesign;
  example?: boolean;
  copies?: number;
  comparison?: { active: boolean; set: (active: boolean) => void };
  children?: React.ReactNode;
  patch: (d: Partial<LetterDesign>) => void;
}) {
  const [group, setGroup] = useState(() => defaultGroup(design.source));
  const [query, search] = useState('');
  const [mine, setMine] = useState(group === 'original');
  const [localOpen, setLocal] = useState(false);
  const compare = comparison?.active ?? localOpen;
  const open = comparison?.set ?? setLocal;
  const [notice, tell] = useState('');
  const current = sources.find((a) => a.id === design.source);
  const [category, setCategory] = useState('');
  const [selectedSize, setSize] = useState('');
  const size = querySize(query) || selectedSize;
  const filtering = !!(query.trim() || category || size);
  // Four Sport variations share one catalog entry. When filtering for a
  // specific variation, select that variation on the family card.
  const matches: Face[] = [...localSources, ...sources]
    .filter((face) => (filtering ? matchFace(face, query, category, size) : defaultGroup(face.id) === group))
    .filter(
      (face, index, all) =>
        !face.id.startsWith('family:') || all.findIndex((f) => f.label === face.label) === index,
    );
  const select = (face: Face, trial = false) => {
    if (face.localId) {
      patch(familyDesign(example ? { ...design, word: face.sample } : design, face.localId));
      return;
    }
    const ss = targetFor(face, size || design.ss);
    tell(
      ss !== design.ss
        ? face.label + ' finns i ' + face.sizes.join(' och ') + '. Storleken ändrades till ' + ss + '.'
        : '',
    );
    patch({ source: face.id, ss, ...(trial ? { word: face.sample } : {}) });
    setGroup(defaultGroup(face.id));
  };
  return (
    <div className={c.stackSm}>
      <div className={c.between}>
        <label className={c.check}>
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Jämför med min text
        </label>

        {(!comparison || filtering) && (
          <button className={c.link} onClick={() => open(true)} aria-haspopup="dialog">
            {comparison ? 'Jämför träffar' : 'Jämför stort'}
          </button>
        )}
      </div>
      {compare && (
        <AlphabetCompare
          design={
            example && matches.length === 1 && matches[0].localId
              ? { ...design, word: matches[0].sample }
              : design
          }
          copies={copies}
          initial={{
            group: filtering ? '' : group,
            category,
            query,
            size: size || (matches.length && matches.every((f) => f.localId) ? 'SS10' : ''),
          }}
          close={() => open(false)}
          choose={(choice) => {
            patch(choice);
            setGroup(defaultGroup(choice.source));
            setSize('');
            setCategory('');
            search('');
            setMine(true);
            tell('');
            open(false);
          }}
        />
      )}
      {children}
      <label className={c.input}>
        Sök i alla alfabet
        <input
          type="search"
          value={query}
          placeholder="Skrivstil, tröjnummer, SS6 …"
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className={s.controls}>
        <label className={c.input}>
          Stil
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Alla stilar</option>
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className={c.input}>
          Finns i
          <select
            value={size}
            onChange={(e) => {
              search(withoutSize(query));
              setSize(e.target.value);
            }}
          >
            <option value="">Alla SS</option>
            {sizes.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>
      <div className={s.groups}>
        {(Object.keys(groups) as (keyof typeof groups)[]).map((k) => (
          <button
            key={k}
            className={c.secondary}
            aria-pressed={!filtering && k === group}
            onClick={() => {
              setSize('');
              setCategory('');
              setGroup(k);
              search('');
            }}
          >
            {groups[k]} ·{' '}
            {sources.filter((f) => defaultGroup(f.id) === k).length +
              (k === 'font' ? new Set(localSources.map((f) => f.label)).size : 0)}
          </button>
        ))}
      </div>
      <div className={s.catalog} role="group" aria-label="Välj alfabet">
        {matches.map((face) => {
          const ss = targetFor(face, size || design.ss);
          const word =
            mine && design.word.trim() && !(face.localId && example)
              ? design.word.trim().slice(0, 64)
              : face.sample;
          return (
            <button
              key={face.id}
              className={s.face}
              onClick={() => select(face)}
              aria-pressed={design.source === face.id && design.ss === ss}
            >
              <Sample
                key={ss + ' ' + word + String(design.large)}
                large={!!design.large && face.id.startsWith('original:')}
                face={face}
                ss={ss}
                word={word}
              />
              <strong>{face.label}</strong>
              <span>
                {face.localId || face.id.startsWith('original:')
                  ? face.style + ' · ' + ss
                  : face.id.startsWith('studio:')
                    ? groups[defaultGroup(face.id)] + ' · ' + ss
                    : (face.id.startsWith('svg:') ? 'SVG' : 'Strass') + ' · ' + face.sizes.join(' / ')}
              </span>
            </button>
          );
        })}
      </div>
      {!matches.length && (
        <small role="status">Inga träffar. Sök på namnet eller prova en annan stenstorlek.</small>
      )}
      {current && (
        <div className={s.chosen}>
          <b>
            {current.label} ·{' '}
            {current.id.startsWith('original:') ? current.style : groups[defaultGroup(current.id)]} ·{' '}
            {design.ss}
          </b>
          <button className={c.link} onClick={() => select(current, true)}>
            Prova ”{current.sample}”
          </button>
        </div>
      )}
      {current?.id === 'original:line' && (
        <div className={s.supplements}>
          <span>Prova Dagg</span>
          {daggSeries.map((item) => (
            <button
              key={item.id}
              className={c.link}
              aria-label={'Prova ' + item.label.toLowerCase() + ' · ' + item.sample}
              onClick={() => {
                patch({ word: item.sample });
                setMine(true);
              }}
            >
              {item.sample}
            </button>
          ))}
        </div>
      )}
      {notice && <small role="status">{notice}</small>}
      <OpenKit
        apply={(d) => {
          patch(d);
          setGroup('original');
          search('');
          setCategory('');
          setSize('');
          setMine(true);
          tell('Kontrollerade kortmått inlästa.');
        }}
      />
    </div>
  );
}
