import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, ScanText } from 'lucide-react';
import { useFontCatalogRevision } from '../../lib/useFontCatalog';
import { type Picture, upload } from '../ideas/pictures';
import { bounds, fonts, gap, holes, nice, type Point, type Layer, type Stone } from '../project';
import { path, renderLayer } from '../scene';
import { makeText } from '../lettering';
import { fontName, localId, visibleLibrary, scriptFonts, straightFonts } from './fonts';
import { compareFonts, photoSample } from './match';
import { openingCheck, type Guide } from './path';
import c from '../Studio.module.css';
import s from './Lettering.module.css';

function Word({ rings, title, dots }: { rings: Point[][]; title?: string; dots?: Stone[] }) {
  const { x, y, w, h } = bounds(rings.flat());
  const inset = Math.max(w, h) * 0.025;
  return (
    <svg
      aria-label={title}
      role={title ? 'img' : undefined}
      aria-hidden={!title}
      viewBox={[x - w / 2 - inset, y - h / 2 - inset, w + 2 * inset, h + 2 * inset].join(' ')}
    >
      <path d={path(rings)} fillRule="evenodd" fill={dots ? '#dedeee' : 'currentColor'} />
      {dots?.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.d / 2} fill="currentColor" />
      ))}
    </svg>
  );
}

export function LetterPreview({
  text,
  width,
  font,
  curve,
  ss,
  guide,
  material,
  initial,
}: {
  text: string;
  width: number;
  font: string;
  curve: number;
  ss: string;
  guide?: Guide;
  material: Layer['material'];
  initial?: Layer;
}) {
  type View = { rings: Point[][]; dots?: Stone[]; info: string; warning: string };
  const [result, show] = useState<{ key: string; view?: View; error?: string }>();
  const key = JSON.stringify([
    text,
    width,
    font,
    curve,
    ss,
    guide?.points,
    guide?.anchor?.width,
    material,
    initial?.id,
  ]);
  useEffect(() => {
    if (!text.trim()) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const layer = await makeText(text, width, font, curve, ss, guide);
        if (!active) return;
        const rings = layer.rings!;
        const { w, h } = bounds(rings.flat());
        const local =
          material === 'stone'
            ? renderLayer({ ...layer, ...initial, material, rings, width: layer.width }).local
            : undefined;
        const { count, tight, smallest, absent } = openingCheck(rings, holes[ss] + gap, local);
        const stones = local?.length;
        const measure = nice(w) + ' × ' + nice(h) + ' mm';
        const info =
          measure +
          (stones !== undefined ? ' · ' + stones + ' stenar' : '') +
          (count ? ' · minsta öppning ca ' + nice(smallest) + ' mm' : '');
        const warning = absent
          ? 'Vissa delar saknar stenar. Prova bredare text eller vinyl.'
          : tight && material === 'stone'
            ? 'Små öppningar kan försvinna. Granska texten innan du skär.'
            : '';
        const dense = !!local && local.length > 2500;
        show({
          key,
          view: { info: dense ? info + ' · Konturvy' : info, rings, dots: dense ? undefined : local, warning },
        });
      } catch (e) {
        if (active) show({ key, error: (e as Error).message });
      }
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [text, width, font, curve, ss, guide, key, initial, material]);
  if (!text.trim()) return null;
  if (result?.key !== key)
    return (
      <div className={s.preview} aria-busy="true">
        <small>Förbereder text…</small>
      </div>
    );
  if (!result.view)
    return (
      <div className={s.preview}>
        <small className={c.warn}>{result.error}</small>
      </div>
    );
  return (
    <div className={s.preview}>
      <Word title={'Förhandsvisning av ' + text} rings={result.view.rings} dots={result.view.dots} />
      <small>{result.view.info}</small>
      {result.view.warning && <small className={c.warn}>{result.view.warning}</small>}
    </div>
  );
}

type Picker = { word: string; value: string; set: (font: string) => void };
type Result = Awaited<ReturnType<typeof compareFonts>>;
function Match({ word, value, set, library }: Picker & { library: Record<string, string> }) {
  const scoreId = useId();
  const [photo, choose] = useState<Pick<Picture, 'preview' | 'image'>>();
  const [problem, warn] = useState('');
  const [inverted, invert] = useState(false);
  const [extra, include] = useState(false);
  const [paused, pause] = useState(false);
  const [scan, update] = useState<{ word: string; progress?: string; result?: Result; error?: string }>();
  const [open, expand] = useState(false);
  const job = useRef(0);
  useEffect(() => {
    if (!photo || !open || !word.trim() || paused) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      try {
        const input = photoSample(photo.image, inverted);
        const ids = [...Object.keys(fonts), ...(extra ? Object.keys(library) : [])];
        const result = await compareFonts(input, word, ids, signal, (n) => {
          if (!signal.aborted) update({ word, progress: n + ' av ' + ids.length });
        });
        if (!signal.aborted) update({ word, result });
      } catch (e) {
        if (!signal.aborted) update({ word, error: (e as Error).message });
      }
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [word, photo, inverted, extra, library, open, paused]);
  function restart() {
    pause(false);
    update(undefined);
  }
  const latest = scan?.word === word ? scan : undefined;
  const result = latest?.result;
  return (
    <details className={s.details} onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>
        <ScanText size={16} />
        Matcha från foto
        <ChevronDown size={15} />
      </summary>
      <div className={s.body}>
        <small>
          Skriv samma ord som på fotot, med rätt versaler. Ta med hela ordet och lite luft runtom.
          Du får förslag på liknande typsnitt från din dator.
        </small>
        <label className={c.input}>
          Foto av text
          <input
            type="file"
            accept="image/jpeg,image/webp,image/png"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              const token = ++job.current;
              warn('');
              try {
                const { preview, image } = await upload(file);
                if (token !== job.current) return;
                restart();
                invert(false);
                choose({ preview, image });
              } catch (err) {
                if (token === job.current) warn((err as Error).message);
              }
            }}
          />
        </label>
        {problem && (
          <small role="alert" className={c.warn}>
            {problem} {photo ? 'Föregående foto är kvar.' : ''}
          </small>
        )}
        {photo && (
          <>
            <div
              className={s.reference}
              role="img"
              aria-label="Foto för jämförelse"
              style={{ backgroundImage: 'url(' + photo.preview + ')' }}
            />
            <label className={c.check}>
              <input
                type="checkbox"
                checked={inverted}
                onChange={(e) => {
                  restart();
                  invert(e.target.checked);
                }}
              />
              Byt ljus och mörk text
            </label>
            {!!Object.keys(library).length && (
              <label className={c.check}>
                <input
                  type="checkbox"
                  checked={extra}
                  onChange={(e) => {
                    restart();
                    include(e.target.checked);
                  }}
                />
                Jämför även biblioteket ({nice(Object.keys(library).length, 0)})
              </label>
            )}
            {!word.trim() ? (
              <small role="status">Skriv ordet i Din text ovan.</small>
            ) : paused ? (
              <button type="button" className={s.choice} onClick={restart}>
                Jämför igen
              </button>
            ) : latest?.error ? (
              <small role="alert" className={c.warn}>
                {latest.error}
              </small>
            ) : !result ? (
              <button type="button" className={s.choice} onClick={() => pause(true)}>
                Avbryt jämförelse {latest?.progress}
              </button>
            ) : (
              <>
                <small role="status" className={result.advice.uncertain ? c.warn : undefined}>
                  {result.advice.uncertain && <strong>Osäker matchning. </strong>}
                  {result.advice.message}
                </small>
                <small>
                  {result.checked === 1 ? '1 stil jämförd. ' : result.checked + ' stilar jämförda. '}
                  {result.skipped ? result.skipped + ' kunde inte visa ordet. ' : ''}
                  Högre poäng betyder mer lika bokstavsformer. Välj en stil för att prova den.
                </small>
                {result.best.map(({ id, rings, score }, i) => (
                  <button
                    type="button"
                    className={s.sample}
                    key={id}
                    aria-labelledby={scoreId + '-name-' + i}
                    aria-describedby={scoreId + '-score-' + i}
                    aria-pressed={value === id}
                    onClick={() => set(id)}
                  >
                    <Word rings={rings} />
                    <span className={s.rank}>
                      <span id={scoreId + '-name-' + i}>{i + 1}. {fontName(id)}</span>
                      <span id={scoreId + '-score-' + i}>{Math.round(score * 100)} av 100</span>
                    </span>
                  </button>
                ))}
              </>
            )}
            <button
              type="button"
              className={c.link}
              onClick={() => {
                job.current++;
                choose(undefined);
                warn('');
                restart();
              }}
            >
              Ta bort fotot
            </button>
          </>
        )}
      </div>
    </details>
  );
}

export function FontPicker({ word, value, set }: Picker) {
  const revision = useFontCatalogRevision();
  const { library } = useMemo(() => ({ revision, library: visibleLibrary() }), [revision]);
  const [query, search] = useState('');
  const [expanded, open] = useState(false);
  const matches = useMemo(() => {
    if (!expanded) return [];
    const q = query.trim().toLocaleLowerCase('sv');
    return Object.entries(library).filter(([, name]) => name.toLocaleLowerCase('sv').includes(q));
  }, [library, expanded, query]);
  const choices = (values: Record<string, string>) =>
    Object.entries(values).map(([k, label]) => (
      <option key={k} value={k}>
        {label}
      </option>
    ));
  return (
    <>
      <label className={c.input}>
        Typsnitt
        <select value={value} onChange={(e) => set(e.target.value)}>
          {localId(value) && <option value={value}>{fontName(value)}</option>}
          <optgroup label="Kalligrafi och handstil">{choices(scriptFonts)}</optgroup>
          <optgroup label="Övriga stilar">{choices(straightFonts)}</optgroup>
        </select>
      </label>
      {!!Object.keys(library).length && (
        <details className={s.details} onToggle={(e) => open(e.currentTarget.open)}>
          <summary>
            Mina typsnitt · {nice(Object.keys(library).length, 0)}
            <ChevronDown size={15} />
          </summary>
          {expanded && (
            <div className={s.body}>
              <label className={c.input}>
                Sök i biblioteket
                <input
                  type="search"
                  value={query}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {matches.length ? (
                <select
                  aria-label="Typsnitt från biblioteket"
                  className={s.library}
                  size={6}
                  value={value}
                  onChange={(e) => set(e.target.value)}
                >
                  {matches.map(([k, label]) => (
                    <option value={k} key={k}>
                      {label}
                    </option>
                  ))}
                </select>
              ) : (
                <small>Inga matchande typsnitt.</small>
              )}
            </div>
          )}
        </details>
      )}
      <Match word={word} value={value} set={set} library={library} />
    </>
  );
}
