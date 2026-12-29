import FontWorkshop from './FontWorkshop';
import { useMemo, useRef, useState } from 'react';
import SheetImport from './SheetImport';
import { upload, type Picture } from '../ideas/pictures';
import { NumberBox, Options } from '../Inspector';
import { holes } from '../project';
import { download } from '../storage';
import type { LetterDesign } from './data';
import { Dots, mm } from './Preview';
import { makeGlyphs, partitions, pictureDots, loadAlphabet } from './source';
import c from '../Studio.module.css';
import m from './Letters.module.css';

type Props = { design: LetterDesign; patch: (d: Partial<LetterDesign>) => void };
function SplitRow({ design, patch, picture, close }: Props & { picture: Picture; close: () => void }) {
  const { ss, glyphs } = design;
  const [keys, setKeys] = useState('');
  const [width, setWidth] = useState(180);
  const [baseline, setBaseline] = useState(84);
  const [manual, setManual] = useState<number[] | null>(null);
  const [dotted, setDotted] = useState(!!picture.pattern);
  const [invert, setInvert] = useState(picture.initial?.invert ?? false);
  const [threshold, setThreshold] = useState(picture.initial?.threshold ?? 130);
  const chars = Array.from(keys.normalize('NFC'));
  const height = (width * picture.image.heightPx) / picture.image.widthPx;
  const guide = (height * baseline) / 100;
  const { points, issue } = useMemo(() => {
    try {
      return { points: pictureDots(picture, width, ss, dotted, threshold, invert), issue: '' };
    } catch (e) {
      return { points: [], issue: (e as Error).message };
    }
  }, [picture, width, ss, dotted, threshold, invert]);
  const edges = manual ?? partitions(keys, width, points, ss);
  const review = useMemo(() => {
    if (!keys.trim() || issue) return null;
    try {
      return { glyphs: makeGlyphs(keys, points, edges, guide, ss, glyphs), error: '' };
    } catch (e) {
      return { glyphs: [], error: (e as Error).message };
    }
  }, [edges, glyphs, guide, issue, keys, points, ss]);
  const replaced = glyphs.filter((g) => chars.includes(g.character)).map((g) => g.character);
  const uncertain = dotted ? picture.scan?.candidates.filter((c) => c.uncertain).length : 0;
  const baselineLabel = 'Baslinje · ' + mm(guide) + ' mm från överkant';
  return (
    <div className={c.stackSm}>
      <label className={c.input}>
        Tecken från vänster till höger
        <input
          value={keys}
          maxLength={64}
          onChange={(e) => {
            setKeys(e.target.value);
            setManual(null);
          }}
          placeholder="ÅÄÖЖ"
          spellCheck={false}
        />
      </label>
      <div className={c.cols}>
        <Options
          value={dotted ? 'dots' : 'filled'}
          label="Underlag"
          values={{ dots: 'Prickar', filled: 'Fylld text' }}
          onChange={(v) => {
            setDotted(v === 'dots');
            setManual(null);
          }}
        />
        <NumberBox
          label="Bildbredd (mm)"
          value={width}
          min={10}
          max={1200}
          onChange={(n) => {
            setWidth(n);
            setManual(null);
          }}
        />
      </div>
      {!dotted && (
        <>
          <label className={c.input}>
            Tröskel · {threshold}
            <input
              type="range"
              min={0}
              max={255}
              value={threshold}
              onChange={(e) => setThreshold(+e.target.value)}
            />
          </label>
          <label className={c.check}>
            <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} />
            Ljus text på mörk bakgrund
          </label>
        </>
      )}
      <svg
        className={m.sheet}
        viewBox={'0 0 ' + width + ' ' + height}
        role="img"
        aria-label="Bokstavsmallar med baslinje och indelning"
      >
        <image href={picture.preview} x="0" y="0" width={width} height={height} opacity=".7" />
        <g fill="#7144eb" stroke="#fff" strokeWidth=".25">
          <Dots points={points} d={holes[ss]} />
        </g>
        <path d={'M0 ' + guide + 'h' + width} stroke="#e11167" strokeWidth={width / 225} />
        {edges.slice(1, -1).map((x, i) => (
          <path key={i} d={'M' + x + ' 0v' + height} stroke="#15a884" strokeWidth={width / 225} />
        ))}
      </svg>
      <span className={m.info}>
        {points.length} stenar · {ss}
        {uncertain ? ' · ' + uncertain + ' osäkra prickar. Granska placeringen.' : ''}
      </span>
      <label className={c.input}>
        {baselineLabel}
        <input
          type="range"
          min={0}
          max={100}
          step={0.1}
          value={baseline}
          onChange={(e) => setBaseline(+e.target.value)}
        />
      </label>
      {edges.length > 2 && (
        <details>
          <summary>Justera gränser mellan tecken</summary>
          <div className={c.stackSm}>
            {edges.slice(1, -1).map((x, i) => (
              <label key={i} className={c.input}>
                Mellan {chars[i]} och {chars[i + 1]} · {mm(x)} mm
                <input
                  type="range"
                  value={x}
                  step={0.01}
                  min={edges[i] + 0.01}
                  max={edges[i + 2] - 0.01}
                  onChange={(e) => {
                    const updated = edges.slice();
                    updated[i + 1] = +e.target.value;
                    setManual(updated);
                  }}
                />
              </label>
            ))}
            <button className={c.secondary} onClick={() => setManual(null)}>
              Föreslå gränser igen
            </button>
          </div>
        </details>
      )}
      {issue || review?.error ? (
        <div className={c.warn} role="status">
          {issue || review?.error}
        </div>
      ) : null}
      {replaced.length > 0 && (
        <span className={m.info}>Ersätter {replaced.join(', ')} i alfabetet när du godkänner.</span>
      )}
      <div className={c.cols}>
        <button className={c.secondary} onClick={close}>
          Avbryt
        </button>
        <button
          className={c.primary}
          disabled={!review?.glyphs.length}
          onClick={() => {
            if (!review?.glyphs.length) return;
            patch({ glyphs: review.glyphs, ...(!glyphs.length ? { word: keys.normalize('NFC') } : {}) });
            close();
          }}
        >
          Använd raden
        </button>
      </div>
    </div>
  );
}

export default function AlphabetSource({ design, patch }: Props) {
  const { glyphs, ss, tracking } = design;
  const file = useRef<HTMLInputElement>(null);
  const sheetFile = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState(false);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [busy, setBusy] = useState(false),
    [issue, setIssue] = useState('');
  const [loaded, setLoaded] = useState<ReturnType<typeof loadAlphabet> | null>(null);
  async function read(source: File, whole = false) {
    setSheet(whole);
    setBusy(true);
    setIssue('');
    try {
      if (source.name.toLowerCase().endsWith('.json')) {
        if (source.size > 1600000) throw Error('Alfabetfilen är för stor.');
        setLoaded(loadAlphabet(await source.text()));
      } else setPicture(await upload(source));
    } catch (e) {
      setIssue(e instanceof SyntaxError ? 'Välj en alfabetfil från Studio 3.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (picture && sheet)
    return <SheetImport picture={picture} close={() => setPicture(null)} design={design} patch={patch} />;
  if (picture)
    return <SplitRow picture={picture} close={() => setPicture(null)} design={design} patch={patch} />;
  if (loaded)
    return (
      <div className={c.stackSm}>
        <span className={m.info}>
          {loaded.glyphs.length} tecken · {loaded.ss} · {loaded.glyphs.map((g) => g.character).join(' ')}
          {glyphs.length ? ' · Ersätter nuvarande alfabet.' : ''}
        </span>
        <div className={c.cols}>
          <button className={c.secondary} onClick={() => setLoaded(null)}>
            Avbryt
          </button>
          <button
            className={c.primary}
            onClick={() => {
              patch({
                ...loaded,
                word: loaded.glyphs
                  .slice(0, 8)
                  .map((g) => g.character)
                  .join(''),
              });
              setLoaded(null);
            }}
          >
            Öppna alfabet
          </button>
        </div>
      </div>
    );
  return (
    <div className={c.stackSm}>
      <span className={m.info}>
        Med Font Studio kan du läsa in flera rader med prickade bokstäver från samma bild.
      </span>
      <FontWorkshop design={design} patch={patch} />
      <input type="file" hidden ref={sheetFile} accept="image/png,image/jpeg,image/webp"
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void read(f, true);
        }} />
      <button className={c.primary} disabled={busy} onClick={() => sheetFile.current?.click()}>
        Font Studio · Välj alfabetbild
      </button>
      <input
        ref={file}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,.json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void read(f);
        }}
      />
      <button className={c.secondary} disabled={busy} onClick={() => file.current?.click()}>
        {busy ? 'Läser fil…' : 'Välj bild eller alfabet'}
      </button>
      {issue && (
        <div role="alert" className={c.warn}>
          {issue}
        </div>
      )}
      {glyphs.length > 0 && (
        <>
          <span className={m.info}>Infoga ett tecken i slutet av ordet</span>
          <div className={m.keys}>
            {glyphs.map((g) => (
              <button
                key={g.character}
                className={c.secondary}
                disabled={design.word.length + g.character.length > 64}
                onClick={() => patch({ word: design.word + g.character })}
              >
                {g.character}
              </button>
            ))}
          </div>
          <button
            className={c.secondary}
            onClick={() =>
              download(
                JSON.stringify({ type: 'studio3-alphabet-1', ss, tracking, glyphs }),
                'application/json',
                'strassalfabet-' + ss + '.json',
              )
            }
          >
            Spara alfabet som fil
          </button>
        </>
      )}
    </div>
  );
}
