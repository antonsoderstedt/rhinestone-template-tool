'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Bookmark, ChevronDown, ImagePlus, Images, Plus, ScanEye, X } from 'lucide-react';
import { listReferences, originalFile } from '../../ideas/board';
import { useSavedStyle } from '../../ideas/StyleProfileView';
import { swatches } from '../../project';
import { sanitizeTaste, tasteLimit, useTaste, writeTaste, type Taste } from '../styleMemory';
import {
  analyzeReference,
  combinedTaste,
  readReference,
  roleName,
  roles,
  type ReferenceImage,
  type Role,
} from './referenceStyle';
import c from './References.module.css';

type Props = {
  vision: boolean;
  disabled: boolean;
  onChange: (taste: Taste | undefined) => void;
  onBusy: (busy: boolean) => void;
};

export default function References({ vision, disabled, onChange, onBusy }: Props) {
  const memory = useTaste();
  const saved = useSavedStyle();
  const [open, expand] = useState(false);
  const [favorites, setFavorites] = useState<{ id: string; name: string }[]>([]);
  const [rows, setRows] = useState<ReferenceImage[]>([]);
  const [profile, setProfile] = useState<Taste>();
  const [edits, edit] = useState<Partial<Taste>>({});
  const [progress, show] = useState('');
  const [error, fail] = useState('');
  const [message, tell] = useState('');
  const running = useRef<AbortController | null>(null);
  const locked = !!progress || disabled;
  const source = useMemo(() => combinedTaste(rows, profile), [rows, profile]);
  const value = useMemo(() => source && { ...source, ...edits }, [source, edits]);
  const notify = useEffectEvent((next?: Taste) => onChange(next));
  const release = useEffectEvent(() => {
    if (running.current) {
      running.current.abort();
      running.current = null;
      onBusy(false);
    }
  });
  useEffect(() => notify(sanitizeTaste(value)), [value]);
  useEffect(() => () => release(), []);
  useEffect(() => {
    if (!open) return;
    let active = true;
    listReferences()
      .then((cards) => {
        if (active) setFavorites(cards.filter((card) => card.favorite).map(({ id, name }) => ({ id, name })));
      })
      .catch(() => {
        if (active) setFavorites([]);
      });
    return () => {
      active = false;
    };
  }, [open]);

  function reset(next: ReferenceImage[], keepPalette = false) {
    setRows(next);
    edit(keepPalette && edits.palette ? { palette: edits.palette } : {});
    fail('');
    tell('');
  }
  function update(next: Partial<Taste>) {
    edit({ ...edits, ...next });
    fail('');
    tell('');
  }
  function stop() {
    running.current?.abort();
    running.current = null;
    show('');
    onBusy(false);
  }
  async function run(job: (signal: AbortSignal) => Promise<void>) {
    if (disabled || running.current) return;
    const controller = new AbortController();
    running.current = controller;
    onBusy(true);
    fail('');
    tell('');
    try {
      await job(controller.signal);
    } catch (e) {
      if (!controller.signal.aborted) fail(e instanceof Error ? e.message : 'Kunde inte läsa bilden.');
    } finally {
      if (running.current === controller) stop();
    }
  }
  function add(files: (File | string)[]) {
    if (!files.length || locked) return;
    if (files.length + rows.length > 3) {
      fail('Välj högst tre bilder sammanlagt.');
      return;
    }
    void run(async (signal) => {
      const next = [...rows];
      for (const item of files) {
        show('Läser bild ' + (next.length + 1) + '…');
        const file = typeof item === 'string' ? await originalFile(item) : item;
        signal.throwIfAborted();
        const role = roles.find((r) => !next.some((row) => row.role === r))!;
        next.push(await readReference(file, role));
        signal.throwIfAborted();
      }
      reset(next);
    });
  }
  function analyze() {
    if (!vision || !rows.length) return;
    void run(async (signal) => {
      const next: ReferenceImage[] = [],
        failed: number[] = [];
      for (const [i, row] of rows.entries()) {
        show('Analyserar bild ' + (i + 1) + ' av ' + rows.length + '…');
        try {
          next.push(await analyzeReference(row, signal));
        } catch {
          signal.throwIfAborted();
          next.push(row);
          failed.push(i + 1);
        }
      }
      signal.throwIfAborted();
      if (failed.length < rows.length) reset(next, true);
      tell(
        failed.length
          ? 'Bild ' + failed.join(', ') + ' kunde inte tolkas. Tidigare stilord är kvar.'
          : 'Klart. Granska stilorden innan du skapar förslaget.'
      );
    });
  }
  function save(taste: Taste | null) {
    fail('');
    tell('');
    try {
      writeTaste(taste);
      tell(
        taste
          ? 'Stilorden och färgerna är sparade i den här webbläsaren.'
          : 'Stilminnet är raderat. Ditt aktuella urval ligger kvar.'
      );
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <details className={c.panel} onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>
        <Images size={16} />
        <span>Referensbilder och stil</span>
        {rows.length ? <small>{rows.length}/3</small> : profile && <small>På</small>}
        <ChevronDown size={15} />
      </summary>
      <div className={c.content}>
        <small>Välj upp till tre bilder. Bara stilord och färger följer med till det nya motivet.</small>
        {rows.length < 3 && (
          <label
            className={c.upload}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              add(Array.from(e.dataTransfer.files));
            }}
          >
            <ImagePlus size={17} /> Lägg till referensbilder
            <input
              aria-label="Lägg till referensbilder"
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              disabled={locked}
              onChange={(e) => {
                add(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
          </label>
        )}
        {rows.length < 3 && favorites.length > 0 && (
          <select
            aria-label="Välj favorit från Inspiration"
            disabled={locked}
            value=""
            onChange={(e) => {
              if (e.target.value) add([e.target.value]);
            }}
          >
            <option value="">Välj favorit från Inspiration</option>
            {favorites.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
        {(saved || profile) && (
          <button
            type="button"
            aria-pressed={!!profile}
            disabled={locked}
            onClick={() => {
              reset(rows);
              setProfile(profile ? undefined : sanitizeTaste(saved));
            }}
          >
            Min stil från Inspiration
          </button>
        )}
        {rows.map((row, i) => {
          const n = i + 1;
          const replace = (patch: Partial<ReferenceImage>) =>
            reset(
              rows.map((r, j) => (i === j ? { ...r, ...patch } : r)),
              !patch.role
            );
          return (
            <div className={c.card} key={i}>
              <Image unoptimized src={row.reference} alt={'Referensbild ' + n} width={54} height={54} />
              <div className={c.line}>
                <select
                  aria-label={'Roll för bild ' + n}
                  value={row.role}
                  disabled={locked}
                  onChange={(e) => {
                    const role = e.target.value as Role;
                    replace({ role, words: row.local[role], reviewed: false });
                  }}
                >
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {roleName[r]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={locked}
                  aria-label={'Ta bort bild ' + n}
                  onClick={() => reset(rows.filter((_, j) => i !== j))}
                >
                  <X size={16} />
                </button>
              </div>
              <div className={c.line}>
                <button
                  type="button"
                  className={c.chips}
                  aria-label={'Välj paletten från bild ' + n}
                  disabled={locked}
                  onClick={() => update({ palette: row.palette })}
                >
                  {row.palette.map((hex) => (
                    <i key={hex} title={hex} style={{ backgroundColor: hex }} />
                  ))}
                </button>
                <small>
                  {row.reviewed ? 'Lokal AI' : row.words === row.local[row.role] ? 'Utan AI' : 'Egen text'}
                </small>
              </div>
              <input
                className={c.words}
                type="text"
                maxLength={70}
                aria-label={'Stilord för bild ' + n}
                value={row.words}
                disabled={locked}
                onChange={(e) => replace({ words: e.target.value, reviewed: false })}
              />
            </div>
          );
        })}
        {rows.length > 0 &&
          (vision ? (
            <>
              <button type="button" disabled={locked} onClick={analyze}>
                <ScanEye size={16} /> Analysera med lokal AI
              </button>
              <small>
                Qwen3-VL får en förminskad bild i taget när du väljer analys. Granska de föreslagna stilorden.
              </small>
            </>
          ) : (
            <small>
              Stilorden bygger på bildens fördelning, kontrast och färger. Lokal AI är inte ansluten.
            </small>
          ))}
        {progress && (
          <div className={c.line}>
            <span role="status">{progress}</span>
            <button type="button" aria-label="Avbryt analys" onClick={stop}>
              Avbryt
            </button>
          </div>
        )}
        {value && (
          <div className={c.final}>
            <label>
              Stilord för förslaget
              <textarea
                disabled={locked}
                rows={3}
                maxLength={tasteLimit}
                value={value.words}
                onChange={(e) => update({ words: e.target.value })}
              />
            </label>
            <div className={c.colors}>
              {value.palette.map((hex, i) => (
                <div key={i}>
                  <input
                    type="color"
                    value={hex}
                    aria-label={'Förslagets färg ' + (i + 1)}
                    title={hex}
                    disabled={locked}
                    onChange={(e) =>
                      update({ palette: value.palette.map((v, j) => (i === j ? e.target.value : v)) })
                    }
                  />
                  <button
                    type="button"
                    disabled={locked}
                    aria-label={'Ta bort förslagets färg ' + (i + 1)}
                    onClick={() => update({ palette: value.palette.filter((_, j) => i !== j) })}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {value.palette.length < 5 && (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() =>
                    update({
                      palette: [...value.palette, swatches.find((hex) => !value.palette.includes(hex))!],
                    })
                  }
                >
                  <Plus size={14} /> Färg
                </button>
              )}
            </div>
            {!value.words.trim() && <small>Skriv några stilord för att använda urvalet.</small>}
            {!!Object.keys(edits).length && (
              <button type="button" disabled={locked} onClick={() => reset(rows)}>
                Återställ från källorna
              </button>
            )}
            <button type="button" disabled={locked || !sanitizeTaste(value)} onClick={() => save(value)}>
              <Bookmark size={14} /> Spara i Crystals stilminne
            </button>
          </div>
        )}
        {memory && (
          <button type="button" disabled={locked} onClick={() => save(null)}>
            Glöm Crystals stilminne
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  );
}
