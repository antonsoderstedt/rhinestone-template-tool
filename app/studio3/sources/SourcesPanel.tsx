'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import StudyPanel from './StudyPanel';
import { studyDefaults } from './study';
import {type Project, fills, holes, shapes, type Layer } from '../project';
import { renderLayer } from '../scene';
import { listReferences, type Reference } from '../ideas/board';
import { initialTechnique, techniqueLayer, type Technique } from '../ideas/techniques';
import {
  importPins,
  loadSources,
  readSources,
  searchSources,
  sourceKey,
  writeSources,
  type SourceNote,
} from './data';
import c from '../Studio.module.css';
import w from '../Workshop.module.css';

const empty: SourceNote = { board: '', url: '', title: '', format: 'Bild', tags: '', notes: '', frames: [] };
const message = (e: unknown) => (e instanceof Error ? e.message : 'Kunde inte läsa lokala källor.');
function Details({
  item,open,
  save,
  back,
  pictures,
  place,
}: {
  item: SourceNote;open:(p:Project)=>void;
  save: (item?: SourceNote) => void;
  back: () => void;
  pictures: Reference[];
  place: (l: Layer) => void;
}) {
  const [row, set] = useState(item);
  const [frame, choose] = useState({ title: '', seconds: 0, index: item.frames.length + 1, ref: '' });
  const [remove, confirm] = useState(false);
  const [tech, update] = useState(item.technique ?? initialTechnique);
  const [active, activate] = useState(!!item.technique);
  const [error, warn] = useState('');
  const example = useMemo(() => {
    if (!active) return;
    try {
      const layer = techniqueLayer(tech);
      const dots = renderLayer(layer).local;
      if (!dots.length) throw Error('Den här ytan är för liten. Prova en större bredd.');
      return { layer, dots };
    } catch (e) {
      return { error: message(e) };
    }
  }, [active, tech]);
  const field = (
    key: 'board' | 'url' | 'title' | 'format' | 'tags' | 'notes',
    label: string,
    long = false,
  ) => {
    const props = {
      value: row[key],
      onChange: (e: { target: { value: string } }) => set({ ...row, [key]: e.target.value }),
    };
    return (
      <label className={c.input}>
        {label}
        {long ? <textarea className={w.text} {...props} /> : <input {...props} />}
      </label>
    );
  };
  const validFrame =
    Number.isInteger(frame.index) &&
    frame.index > 0 &&
    frame.index <= 9999 &&
    Number.isFinite(frame.seconds) &&
    frame.seconds >= 0 &&
    frame.seconds <= 86400;
  function addFrame() {
    const pic = pictures.find((f) => f.id === frame.ref);
    const title = frame.title.trim() || pic?.name;
    if (!title || !validFrame)
      return warn('Välj en bild eller ange en beskrivning samt ett giltigt nummer och en tidpunkt.');
    set({
      ...row,
      frames: [
        ...row.frames,
        { title, index: frame.index, seconds: frame.seconds, ...(pic && { ref: pic.id }) },
      ],
    });
    choose({ title: '', index: frame.index + 1, seconds: 0, ref: '' });
    warn('');
  }
  function commit() {
    try {
      save(readSources([{ ...row, technique: active ? tech : undefined }])[0]);
    } catch (e) {
      warn(message(e));
    }
  }
  return (
    <div className={c.stack}>
      <button className={c.link} onClick={back}>
        ← Till listan utan att spara
      </button>
      {item.url && (
        <a href={item.url} target="_blank" rel="noreferrer">
          Öppna källan på {item.url.startsWith('https://www.etsy.com/')?'Etsy':'Pinterest'} ↗
        </a>
      )}
      {field('title', 'Visuell observation', true)}
      {field('tags', 'Tekniker och sökord', true)}
      {field('notes', 'Arbetsgång och anteckningar', true)}
      <label className={c.check}><input type="checkbox" checked={!!row.study} onChange={e=>set({...row,study:e.target.checked?studyDefaults:undefined})}/>Prova bokstäver och krans</label>
      {row.study && <StudyPanel value={row.study} change={study=>set({...row,study})} open={open}/>}
      <details open={!item.url}>
        <summary>
          {row.board || 'Källa'} · {row.format}
        </summary>
        {field('url', 'Pinterest eller Etsy-produkt (valfri)')}
        {field('board', 'Tavla eller egen samling')}
        {field('format', 'Format')}
        <small>
          För en egen källa räcker observation och samling. Använd en unik observation i varje samling.
        </small>
      </details>
      <details>
        <summary>Stillbilder och serie · {row.frames.length}</summary>
        <div className={c.stackSm}>
          {row.frames.map((f, i) => {
            const picture = pictures.find((p) => p.id === f.ref);
            return (
              <div key={i} className={w.frame}>
                {picture && (
                  <div
                    role="img"
                    aria-label={f.title}
                    style={{
                      height: 90,
                      background: 'center / contain no-repeat url("' + picture.thumbnail + '")',
                    }}
                  />
                )}
                <small>
                  {f.index} · {f.seconds} s · {f.title}
                  {!picture ? ' · utan bildfil' : ''}
                </small>
                <button
                  className={c.link}
                  onClick={() => set({ ...row, frames: row.frames.filter((_, j) => j !== i) })}
                >
                  Ta bort koppling
                </button>
              </div>
            );
          })}
          <label className={c.input}>
            Egen bild från Inspiration
            <select value={frame.ref} onChange={(e) => choose({ ...frame, ref: e.target.value })}>
              <option value="">Endast anteckning</option>
              {pictures.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.group} · {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className={c.input}>
            Beskrivning
            <input
              value={frame.title}
              maxLength={180}
              onChange={(e) => choose({ ...frame, title: e.target.value })}
            />
          </label>
          <div className={c.cols}>
            {(['index', 'seconds'] as const).map((k) => (
              <label key={k} className={c.input}>
                {k === 'seconds' ? 'Sekunder' : 'Bildnummer'}
                <input
                  type="number"
                  step={k === 'seconds' ? '0.1' : '1'}
                  min={k === 'seconds' ? 0 : 1}
                  value={Number.isFinite(frame[k]) ? frame[k] : ''}
                  onChange={(e) => choose({ ...frame, [k]: e.target.valueAsNumber })}
                />
              </label>
            ))}
          </div>
          <button className={c.secondary} disabled={row.frames.length >= 64} onClick={addFrame}>
            Knyt bild eller tidpunkt
          </button>
        </div>
      </details>
      <label className={c.check}>
        <input type="checkbox" checked={active} onChange={(e) => activate(e.target.checked)} />
        Spara egna inställningar
      </label>
      {active && (
        <div className={w.frame}>
          <small>Prova tekniken med en annan form. Placeringen använder dina inställningar.</small>
          {example?.dots && (
            <svg
              className={w.preview}
              style={{ height: 150 }}
              role="img"
              aria-label="Teknik på ny form"
              viewBox={[-tech.width * 0.65, -tech.width * 0.65, tech.width * 1.3, tech.width * 1.3].join(' ')}
            >
              {example.dots.map((d, i) => (
                <circle key={i} cx={d.x} cy={d.y} r={d.d / 2} fill={d.color} />
              ))}
            </svg>
          )}
          {example?.error && <small role="alert">{example.error}</small>}
          {(['shape', 'style', 'ss'] as const).map((k) => (
            <label className={c.input} key={k}>
              {k === 'shape' ? 'Form' : k === 'style' ? 'Fyllning' : 'Storlek'}
              <select value={tech[k]} onChange={(e) => update({ ...tech, [k]: e.target.value } as Technique)}>
                {Object.entries(k === 'shape' ? shapes : k === 'style' ? fills : holes).map(([v, name]) => (
                  <option key={v} value={v}>
                    {k === 'ss' ? v : name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div className={c.cols}>
            {(['width', 'extra', 'color', 'accent'] as const).map((k) => {
              const color = k === 'color' || k === 'accent';
              return (
                <label key={k} className={c.input}>
                  {{ width: 'Bredd (mm)', extra: 'Extra (mm)', color: 'Färg', accent: 'Accent' }[k]}
                  <input
                    type={color ? 'color' : 'number'}
                    step="any"
                    value={color || Number.isFinite(tech[k]) ? tech[k] : ''}
                    onChange={(e) =>
                      update({ ...tech, [k]: color ? e.target.value : e.target.valueAsNumber })
                    }
                  />
                </label>
              );
            })}
          </div>
          {example?.layer && (
            <button className={c.secondary} onClick={() => place(example.layer)}>
              Lägg på plagget · {example.dots.length}
            </button>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className={w.error}>
          {error}
        </div>
      )}
      <button className={c.primary} disabled={active && !example?.layer} onClick={commit}>
        Spara källa och teknik
      </button>
      {item.title && (
        <button className={c.link} onClick={() => (remove ? save() : confirm(true))}>
          {remove ? 'Bekräfta borttagning av källposten' : 'Ta bort källa'}
        </button>
      )}
    </div>
  );
}

type Preview = ReturnType<typeof importPins>;
export default function SourcesPanel({
  place,open,
  onReference,
}: {
  place: (l: Layer) => void;
  onReference: () => void;
  open:(p:Project)=>void;
}) {
  const [data, setData] = useState<SourceNote[]>([]);
  const [draft, edit] = useState<SourceNote>();
  const [query, search] = useState('');
  const [preview, show] = useState<Preview>();
  const [pictures, setPictures] = useState<Reference[]>([]);
  const [warning, warn] = useState('');
  const [notice, tell] = useState('');
  const [limit, more] = useState(16);
  const [busy, wait] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let live = true;
    void Promise.resolve()
      .then(() => {
        if (live) setData(loadSources());
      })
      .catch((e) => {
        if (live) warn(message(e));
      });
    void listReferences()
      .then((v) => {
        if (live) setPictures(v);
      })
      .catch(() => {
        if (live) warn('Kunde inte läsa inspirationsbilderna.');
      });
    return () => {
      live = false;
    };
  }, []);
  const filtered = useMemo(() => searchSources(data, query), [data, query]);
  function save(rows: SourceNote[], status: string) {
    try {
      setData(writeSources(rows, data));
      tell(status);
      warn('');
      show(undefined);
      edit(undefined);
    } catch (e) {
      warn(message(e));
    }
  }
  async function parse(f: File) {
    show(undefined);
    warn('');
    tell('');
    wait(true);
    try {
      if (f.size > 6000000) throw Error('Välj en CSV på högst 6 MB.');
      show(importPins(await f.text(), data));
    } catch (e) {
      warn(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className={c.stack}>
      {warning && (
        <div role="alert" className={w.error}>
          {warning}
        </div>
      )}
      {notice && (
        <div role="status" className={w.note}>
          {notice}
        </div>
      )}
      {draft ? (
        <Details
          item={draft} open={open}
          back={() => edit(undefined)}
          pictures={pictures}
          place={place}
          save={(row) =>
            save(
              [...(row ? [row] : []), ...data.filter((a) => a !== draft)],
              row ? 'Källa sparad.' : 'Källa borttagen. Bilderna finns kvar.',
            )
          }
        />
      ) : (
        <>
          <small>
            Sök lokalt bland egna tekniker, bilder och videoanteckningar. Länkarna öppnas bara när du klickar
            på dem.
          </small>
          <div className={w.tools}>
            <button
              className={c.primary}
              disabled={busy}
              onClick={() => {
                edit(empty);
                show(undefined);
                tell('');
              }}
            >
              Ny källa
            </button>
            <button className={c.secondary} disabled={busy} onClick={() => file.current?.click()}>
              Läs Pins.csv
            </button>
          </div>
          <input
            ref={file}
            aria-label="Läs tekniklista"
            hidden
            type="file"
            accept=".csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void parse(f);
            }}
          />
          {busy && <small role="status">Läser listan…</small>}
          {preview && (
            <div className={w.frame}>
              <b>
                {preview.total} lästa · {preview.added.length} nya
              </b>
              <small>
                {preview.skipped} redan med · {preview.failed.length} fel. Samma länk på en annan tavla
                bevaras.
              </small>
              {!!preview.failed.length && (
                <details>
                  <summary>Visa fel</summary>
                  {preview.failed.map((s) => (
                    <p key={s}>{s}</p>
                  ))}
                </details>
              )}
              <button
                className={c.primary}
                disabled={!preview.added.length}
                onClick={() =>
                  save([...preview.added, ...data], 'Sparade ' + preview.added.length + ' nya källor.')
                }
              >
                Importera {preview.added.length} källor
              </button>
              <button className={c.link} onClick={() => show(undefined)}>
                Avbryt import
              </button>
            </div>
          )}
          <button className={c.link} onClick={onReference}>
            Lägg egna stillbilder i Inspiration
          </button>
          {!data.length && (
            <div className={w.note}>
              Välj Pins.csv från Pinterest-granskningen eller skriv en egen anteckning. Listan behöver
              kolumnerna Tavla, Källänk och Visuell observation med semikolon emellan.
            </div>
          )}
          <label className={c.input}>
            Sök i {data.length} källor
            <input
              type="search"
              value={query}
              placeholder="Tavla, teknik eller bildnummer"
              onChange={(e) => {
                search(e.target.value);
                more(16);
              }}
            />
          </label>
          <small>{filtered.length === 1 ? '1 träff' : filtered.length + ' träffar'}</small>
          <div className={w.list}>
            {filtered.slice(0, limit).map((r) => (
              <button
                key={sourceKey(r)}
                onClick={() => {
                  edit(r);
                  show(undefined);
                  tell('');
                }}
              >
                <small>
                  {r.board} · {r.format}
                  {r.study && ' · '+r.study.word+' '+r.study.ss}
                  {r.technique ? ' · Sparad teknik' : ''}
                </small>
                <strong>{r.title}</strong>
                <small>{r.tags}</small>
              </button>
            ))}
          </div>
          {limit < filtered.length && (
            <button className={c.secondary} onClick={() => more(limit + 24)}>
              Visa fler
            </button>
          )}
        </>
      )}
    </div>
  );
}
