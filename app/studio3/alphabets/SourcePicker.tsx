'use client';

import { useEffect, useState } from 'react';
import { holes, bounds } from '../project';
import { initialDesign, sources, sizes, type LetterDesign } from './data';
import { daggSeries } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { editLetters, planLetters } from './build';
import { OpenKit } from './AlphabetKit';
import AlphabetCompare from './AlphabetCompare';
import c from '../Studio.module.css';
import s from './SourcePicker.module.css';

import { studioColor } from './studioFonts';
import { groups, defaultGroup, matchFace, categories, querySize, withoutSize, type Face } from './categories';
type Example = { box: string; layers: [number, string][]; d: number };
const targetFor = (face: Face, size: string) =>
  face.sizes.includes(size) ? size : face.sizes.find((k) => sizes.includes(k))!;
async function example(face: Face, ss: string, text: string, large: boolean): Promise<Example> {
  const d = holes[ss];
  const result = await planLetters(
    editLetters(initialDesign, { source: face.id, word: text, ss, large: large ? true : undefined }),
  );
  if (result.kind !== 'cards') throw Error('Välj ett alfabet.');
  const dots = result.dots;
  const b = dots.length ? bounds(dots) : { x: 0, y: 0, w: 1, h: 1 };
  const box = [b.x - b.w / 2 - d, b.y - b.h / 2 - d, b.w + 2 * d, b.h + 2 * d].join(' ');
  const layers = new Map<number, string[]>();
  for (const pt of dots) {
    const channel = pt.channel ?? 0;
    const paths = layers.get(channel) ?? [];
    paths.push('M' + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2) + 'h.001');
    layers.set(channel, paths);
  }
  return {
    box,
    layers: Array.from(layers, ([channel, paths]) => [channel, paths.join('')]),
    d,
  };
}
const samples = new Map<string, Promise<Example>>();
function Sample({ face, ss, word, large }: { face: Face; ss: string; word: string; large: boolean }) {
  const [data, setData] = useState<Example | string>();
  useEffect(() => {
    let live = true;
    const key = face.id + ' ' + ss + (large ? ' large' : '');
    const fixed = word === face.sample;
    const load = window.setTimeout(
      () => {
        const pending = (fixed ? samples.get(key) : undefined) ?? example(face, ss, word, large);
        if (fixed) samples.set(key, pending);
        pending.then(
          (result) => {
            if (fixed && !result.layers.length) samples.delete(key);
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
  }, [face, ss, word, large]);
  if (!data || typeof data === 'string') return <span className={s.dots}>{data ?? '…'}</span>;
  if (!data.layers.length) return <span className={s.dots}>Inga tecken</span>;
  return (
    <>
      <svg className={s.dots} role="img" aria-label={word + ' i ' + face.label} viewBox={data.box}>
        {data.layers.map(([channel, path]) => (
          <path
            key={channel}
            d={path}
            stroke={studioColor({ channel }, '#ffffff')}
            strokeLinecap="round"
            strokeWidth={data.d}
            fill="none"
          />
        ))}
      </svg>
      {data.layers.length > 1 && <span>{data.layers.length} färglager</span>}
    </>
  );
}
export default function SourcePicker({
  design,
  patch,
  children,
  copies = 1,
  comparison,
}: {
  design: LetterDesign;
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
  const matches = sources.filter((face) =>
    filtering ? matchFace(face, query, category, size) : defaultGroup(face.id) === group,
  );
  const select = (face: Face, trial = false) => {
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
          design={design}
          copies={copies}
          initial={{ group: filtering ? '' : group, category, query, size }}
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
            {groups[k]} · {sources.filter((f) => defaultGroup(f.id) === k).length}
          </button>
        ))}
      </div>
      <div className={s.catalog} role="group" aria-label="Välj alfabet">
        {matches.map((face) => {
          const ss = targetFor(face, size || design.ss);
          const word = mine && design.word.trim() ? design.word.trim().slice(0, 64) : face.sample;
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
                {face.id.startsWith('original:')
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
