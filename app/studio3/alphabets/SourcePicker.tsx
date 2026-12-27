'use client';

import { useEffect, useState } from 'react';
import { holes, bounds } from '../project';
import { initialDesign, sources, sizes, type LetterDesign } from './data';
import { daggSeries } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { editLetters, planLetters } from './build';
import AlphabetCompare from './AlphabetCompare';
import c from '../Studio.module.css';
import s from './SourcePicker.module.css';

type Face = (typeof sources)[number];
type Example = { box: string; path: string; d: number };
const groups = {
  original: 'Studio 3 · Typsnitt och schabloner',
  font: 'Strasstypsnitt',
  svg: 'SVG-schabloner',
  old: 'Studio 2 · Typsnitt',
  stencil: 'Studio 2 · Schabloner',
};
const defaultGroup = (source: string) =>
  source.startsWith('original:')
    ? 'original'
    : source.startsWith('svg:')
      ? 'svg'
      : source.startsWith('studio:stencil')
        ? 'stencil'
        : source.startsWith('studio:')
          ? 'old'
          : 'font';
const targetFor = (face: Face, size: string) =>
  face.sizes.includes(size) ? size : face.sizes.find((k) => sizes.includes(k))!;
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[-_ ]/g, '');
const style: Record<string, string> = {
  Block: 'Block',
  Script: 'Skrivstil',
  Varsity: 'Sport',
  Digits: 'Siffror',
  Retro: 'Retro',
  Line: 'Enkelrad',
  Gothic: 'Gotisk',
  Bubble: 'Bubblor',
};

async function example(face: Face, ss: string, text: string): Promise<Example> {
  const d = holes[ss];
  const result = await planLetters(editLetters(initialDesign, { source: face.id, word: text, ss }));
  if (result.kind !== 'cards') throw Error('Välj ett alfabet.');
  const dots = result.dots;
  const b = dots.length ? bounds(dots) : { x: 0, y: 0, w: 1, h: 1 };
  const box = [b.x - b.w / 2 - d, b.y - b.h / 2 - d, b.w + 2 * d, b.h + 2 * d].join(' ');
  return {
    box,
    path: dots.map((pt) => 'M' + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2) + 'h.001').join(''),
    d,
  };
}
const samples = new Map<string, Promise<Example>>();
function Sample({ face, ss, word }: { face: Face; ss: string; word: string }) {
  const [data, setData] = useState<Example | string>();
  useEffect(() => {
    let live = true;
    const key = face.id + ' ' + ss;
    const fixed = word === face.sample;
    const load = window.setTimeout(
      () => {
        const pending = (fixed ? samples.get(key) : undefined) ?? example(face, ss, word);
        if (fixed) samples.set(key, pending);
        pending.then(
          (result) => {
            if (fixed && !result.path) samples.delete(key);
            if (live) setData(result);
          },
          (error: unknown) => {
            samples.delete(key);
            const missing =
              error instanceof Error && error.message.match(/^Alfabetet saknar (.+?)\. (?:Prova|Byt)/u);
            if (live) setData(missing ? 'Saknar ' + missing[1] : 'Ej tillgängligt');
          },
        );
      },
      fixed || face.id.startsWith('original:') ? 10 : 350,
    );
    return () => {
      live = false;
      window.clearTimeout(load);
    };
  }, [face, ss, word]);
  if (!data || typeof data === 'string') return <span className={s.dots}>{data ?? '…'}</span>;
  if (!data.path) return <span className={s.dots}>Inga tecken</span>;
  return (
    <svg className={s.dots} role="img" aria-label={word + ' i ' + face.label} viewBox={data.box}>
      <path d={data.path} stroke="white" strokeLinecap="round" strokeWidth={data.d} fill="none" />
    </svg>
  );
}
export default function SourcePicker({
  design,
  patch,
}: {
  design: LetterDesign;
  patch: (d: Partial<LetterDesign>) => void;
}) {
  const [group, setGroup] = useState(() => defaultGroup(design.source));
  const [query, search] = useState('');
  const [mine, setMine] = useState(group === 'original');
  const [compare, open] = useState(false);
  const [notice, tell] = useState('');
  const current = sources.find((a) => a.id === design.source);
  const terms = query.trim().split(/\s+/).map(fold).filter(Boolean);
  const matches = sources.filter((a) => {
    if (!terms.length) return defaultGroup(a.id) === group;
    const description = fold(
      [
        a.label,
        a.id,
        a.style,
        a.tags,
        style[a.style],
        groups[defaultGroup(a.id)],
        a.sizes.join(' '),
        a.id.startsWith('original:')
          ? 'strasstypsnitt rhinestone typsnitt fonts SVG schabloner stencils åäö hjärta siffror'
          : a.id.startsWith('font:')
            ? 'rhinestone typsnitt fonts'
            : a.id.startsWith('svg:') || a.style === 'Schablon'
              ? 'stencils'
              : '',
      ].join(' '),
    );
    return terms.every((term) => description.includes(term));
  });
  const select = (face: Face, trial = false) => {
    const ss = targetFor(face, design.ss);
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
      <div className={s.groups}>
        {(Object.keys(groups) as (keyof typeof groups)[]).map((k) => (
          <button
            key={k}
            className={c.secondary}
            aria-pressed={!query.trim() && k === group}
            onClick={() => {
              setGroup(k);
              search('');
            }}
          >
            {groups[k]} · {sources.filter((f) => defaultGroup(f.id) === k).length}
          </button>
        ))}
      </div>
      <label className={c.input}>
        Sök i alla alfabet
        <input
          type="search"
          value={query}
          placeholder="Skrivstil, tröjnummer, SS6 …"
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className={c.between}>
        <label className={c.check}>
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Jämför med min text
        </label>
        {group === 'original' && (
          <button className={c.link} onClick={() => open(true)} aria-haspopup="dialog">
            Jämför stort
          </button>
        )}
      </div>
      {compare && (
        <AlphabetCompare
          design={design}
          close={() => open(false)}
          choose={(choice) => {
            patch(choice);
            setGroup('original');
            search('');
            setMine(true);
            tell('');
            open(false);
          }}
        />
      )}
      <div
        className={s.catalog}
        data-originals={group === 'original' && !query.trim()}
        role="group"
        aria-label="Välj alfabet"
      >
        {matches.map((face) => {
          const ss = targetFor(face, design.ss);
          const word = mine && design.word.trim() ? design.word.trim().slice(0, 64) : face.sample;
          return (
            <button
              key={face.id}
              className={s.face}
              onClick={() => select(face)}
              aria-pressed={design.source === face.id}
            >
              <Sample key={ss + ' ' + word} face={face} ss={ss} word={word} />
              <strong>{face.label}</strong>
              <span>
                {face.id.startsWith('original:')
                  ? face.style + ' · ' + ss
                  : face.id.startsWith('studio:')
                    ? face.style + ' · ' + face.sizes.length + ' storlekar'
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
    </div>
  );
}
