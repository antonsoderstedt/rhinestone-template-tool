'use client';

import { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { measured, models } from '../../../studio2/wardrobe';
import { useJob } from '../jobs';
import { nice, type Project } from '../project';
import { garmentName, type Garment } from '../preview/ground';
import {
  applyGarment,
  deleteOwnGarment,
  garmentWithLabel,
  listOwnGarments,
  saveOwnGarments,
  type GarmentRecord,
  type OwnGarment,
} from './garments';
import c from '../Studio.module.css';
import s from './Garments.module.css';

type Props = {
  project: Project;
  apply: (p: Project) => void;
  preview: (g: Garment) => React.ReactNode;
  busy: boolean;
  writing: (value: boolean) => void;
};

const labels = ['H&M', 'Pull&Bear', 'Bershka', 'Zara'];
type Pair = { w: string; h: string };
const pair = (value?: OwnGarment['measurement']): Pair => ({
  w: value ? String(value.w).replace('.', ',') : '',
  h: value ? String(value.h).replace('.', ',') : '',
});
const number = (text: string) =>
  /^\d+(?:[.,]\d+)?$/.test(text.trim()) ? Number(text.replace(',', '.')) : NaN;
const parse = ({ w, h }: Pair) => ({ w: number(w), h: number(h) });
const message = (error: unknown) =>
  error instanceof Error && !(error instanceof DOMException)
    ? error.message
    : 'Kontrollera att det finns plats och att webbläsaren tillåter lokal lagring.';

function Dimensions({ value, change, side }: { value: Pair; change: (size: Pair) => void; side: string }) {
  return (
    <div className={c.cols}>
      <label className={c.input}>
        Bredd{side} (mm)
        <input
          inputMode="decimal"
          value={value.w}
          onChange={(e) => change({ ...value, w: e.target.value })}
        />
      </label>
      <label className={c.input}>
        Höjd{side} (mm)
        <input
          inputMode="decimal"
          value={value.h}
          onChange={(e) => change({ ...value, h: e.target.value })}
        />
      </label>
    </div>
  );
}

function description(g: OwnGarment) {
  const dimensions = ({ w, h }: OwnGarment['measurement']) => nice(w, 2) + ' × ' + nice(h, 2) + ' mm';
  const front = g.photos?.front ?? g.measurement;
  const back = g.photos?.back ?? g.measurement;
  const text =
    front.w === back.w && front.h === back.h
      ? dimensions(front)
      : 'Fram ' + dimensions(front) + ' · Bak ' + dimensions(back);
  return models[g.model][0] + ' · ' + text + (g.photos || g.photo ? ' · Med foto' : '');
}

export default function MyGarments({ project, apply, preview, busy, writing }: Props) {
  const g = project.garment;
  const other = g.side === 'front' ? 'back' : 'front';
  const [items, update] = useState<GarmentRecord[]>();
  const [editing, edit] = useState(false);
  const [remove, confirm] = useState('');
  const [query, filter] = useState('');
  const [error, report] = useState('');
  const [warning, warn] = useState('');
  const [status, tell] = useState('');
  const [label, set] = useState(g.label ?? { brand: '', name: '', size: g.size });
  const [size, resize] = useState(() => pair(g.photos?.[g.side] ?? g.measurement));
  const [reverse, adjust] = useState(() => pair(g.photos?.[other] ?? g.measurement));
  const [checked, verify] = useState(false);
  const begin = useJob(project);
  const separate = !!(g.photos?.front || g.photos?.back);
  const hasSize = measured(parse(size)),
    hasReverse = measured(parse(reverse));
  const validSize = hasSize && (!separate || hasReverse);
  const valid = validSize && !!label.name.trim() && !!label.size.trim() && checked;
  const matches = (items ?? []).filter(({ garment }) =>
    (garmentName(garment) + ' ' + models[garment.model][0])
      .toLocaleLowerCase('sv')
      .includes(query.trim().toLocaleLowerCase('sv'))
  );

  useEffect(() => {
    let active = true;
    listOwnGarments()
      .then(({ items, warning }) => {
        if (active) {
          update(items);
          warn(warning);
          edit(!items.length);
        }
      })
      .catch(() => {
        if (active)
          report('Dina plagg kunde inte läsas. Kontrollera lokal lagring och öppna Mina plagg igen.');
      });
    return () => {
      active = false;
    };
  }, []);

  async function write(task: () => Promise<() => void>) {
    const current = begin();
    writing(true);
    report('');
    tell('');
    try {
      const finish = await task();
      if (current()) finish();
    } catch (e) {
      if (current()) report(message(e));
    } finally {
      writing(false);
    }
  }
  function save(use: boolean) {
    if (!valid || busy) return;
    void write(async () => {
      const garment = garmentWithLabel(g, label, parse(size), separate ? parse(reverse) : undefined);
      const next = use ? applyGarment(project, garment) : undefined;
      const rows = await saveOwnGarments([garment]);
      return () => {
        if (next) return apply(next);
        update((previous) => [...rows, ...(previous ?? [])]);
        edit(false);
        filter('');
        verify(false);
        tell('Sparat i Mina plagg. Projektet är oförändrat.');
      };
    });
  }

  return (
    <div className={c.stack}>
      {warning && <p className={c.warn} role="alert">{warning}</p>}
      {items && (
        <div className={c.segments}>
          <button
            disabled={busy}
            aria-pressed={!editing}
            onClick={() => {
              edit(false);
              report('');
            }}
          >
            Sparade ({items.length})
          </button>
          <button
            disabled={busy}
            aria-pressed={editing}
            onClick={() => {
              edit(true);
              confirm('');
              tell('');
              report('');
            }}
          >
            <Plus size={14} /> Spara aktuellt plagg
          </button>
        </div>
      )}
      {items && editing && (
        <fieldset className={s.form} disabled={busy}>
          <div className={s.item}>
            {preview(g)}
            <div>
              <strong>
                {models[g.model][0]} · {g.size}
              </strong>
              <small>Grundmodell i studion. Välj ett liknande plagg under Plagg innan du börjar.</small>
            </div>
          </div>
          <label className={c.input}>
            Märke (valfritt)
            <input
              value={label.brand}
              maxLength={50}
              placeholder="Välj nedan eller skriv ett eget"
              onChange={(e) => set({ ...label, brand: e.target.value })}
            />
          </label>
          <div className={s.brands}>
            {labels.map((brand) => (
              <button
                key={brand}
                aria-pressed={brand === label.brand}
                onClick={() => set({ ...label, brand: label.brand === brand ? '' : brand })}
              >
                {brand}
              </button>
            ))}
          </div>
          <div className={s.names}>
            <label className={c.input}>
              Modellnamn
              <input
                value={label.name}
                maxLength={70}
                placeholder="Namn eller artikelnummer"
                onChange={(e) => set({ ...label, name: e.target.value })}
              />
            </label>
            <label className={c.input}>
              Etikettstorlek
              <input
                value={label.size}
                maxLength={24}
                placeholder="T.ex. W28/L32"
                onChange={(e) => set({ ...label, size: e.target.value })}
              />
            </label>
          </div>
          <p>
            Mät plagget plant från ytterkant till ytterkant. Ange 40–1 200 mm. Märket ger inga automatiska
            mått.
          </p>
          <Dimensions
            value={size}
            change={(v) => {
              resize(v);
              verify(false);
            }}
            side={separate ? (g.side === 'front' ? ' fram' : ' bak') : ''}
          />
          {separate && (
            <>
              <Dimensions
                value={reverse}
                change={(v) => {
                  adjust(v);
                  verify(false);
                }}
                side={other === 'front' ? ' fram' : ' bak'}
              />
              <button
                className={c.link}
                disabled={!hasSize && !hasReverse}
                onClick={() => {
                  if (hasSize) adjust(size);
                  else resize(reverse);
                  verify(false);
                }}
              >
                Använd måtten {hasSize === (g.side === 'front') ? 'fram' : 'bak'} på båda sidor
              </button>
            </>
          )}
          <label className={c.check}>
            <input
              type="checkbox"
              checked={checked}
              disabled={!validSize}
              onChange={(e) => verify(e.target.checked)}
            />
            Jag har kontrollerat måtten på plagget
          </label>
          <small>
            Grundmodell, färg, etikett och mått sparas lokalt utan motiv.{' '}
            {g.photo || g.photos ? 'Plaggfoton och konturer ingår. ' : ''}Varje sparning skapar en ny kopia.
          </small>
          {(!label.name.trim() || !label.size.trim() || !validSize) && (
            <small role="status">
              {!label.name.trim() || !label.size.trim()
                ? 'Ange modellnamn och etikettstorlek.'
                : 'Fyll i alla mått mellan 40 och 1 200 mm för att kunna bekräfta dem.'}
            </small>
          )}
          <div className={c.cols}>
            <button className={c.secondary} disabled={!valid} onClick={() => save(false)}>
              Spara kopia
            </button>
            <button className={c.primary} disabled={!valid} onClick={() => save(true)}>
              Spara och använd
            </button>
          </div>
        </fieldset>
      )}
      {items && !editing && (
        <>
          {items.length > 0 && (
            <>
              <label className={c.input}>
                Sök bland mina plagg
                <input
                  type="search"
                  value={query}
                  disabled={busy}
                  placeholder="Märke, modell eller storlek"
                  onChange={(e) => {
                    filter(e.target.value);
                    confirm('');
                  }}
                />
              </label>
              <small>
                Bytet ersätter projektets plagg och foton. Motiven anpassas till placeringen. Kontrollera båda
                sidor. Du kan ångra bytet.
              </small>
            </>
          )}
          {!matches.length && (
            <p>
              {items.length
                ? 'Inga plagg matchar sökningen.'
                : 'Välj ett plagg i garderoben och tryck på Spara aktuellt plagg.'}
            </p>
          )}
          {matches.map(({ key, garment }) => (
            <div className={s.item} key={key}>
              {preview(garment)}
              <div>
                <strong>{garmentName(garment)}</strong>
                <small>{description(garment)}</small>
                {remove === key ? (
                  <>
                    <p>Ta bort från Mina plagg? Befintliga projekt behåller sina kopior.</p>
                    <div className={c.between}>
                      <button className={c.link} disabled={busy} onClick={() => confirm('')}>
                        Avbryt
                      </button>
                      <button
                        className={c.secondary}
                        disabled={busy}
                        onClick={() =>
                          void write(async () => {
                            await deleteOwnGarment(key);
                            return () => {
                              update((current) => current?.filter((row) => row.key !== key));
                              confirm('');
                              tell('Plagget togs bort ur Mina plagg.');
                            };
                          })
                        }
                      >
                        Ta bort
                      </button>
                    </div>
                  </>
                ) : (
                  <div className={c.between}>
                    <button
                      className={c.link}
                      disabled={busy}
                      onClick={() => {
                        try {
                          apply(applyGarment(project, garment));
                        } catch (e) {
                          report(message(e));
                        }
                      }}
                    >
                      <Check size={14} /> Använd i projekt
                    </button>
                    <button
                      className={c.icon}
                      disabled={busy}
                      aria-label={'Ta bort ' + garmentName(garment)}
                      onClick={() => confirm(key)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          <small>
            Projekt → Flytta profil → Mina plagg tar med valda plagg och deras foton till en annan dator.
          </small>
        </>
      )}
      {error && (
        <p className={c.warn} role="alert">
          {error}
        </p>
      )}
      {(status || busy || (!items && !error)) && (
        <p role="status">{busy ? 'Sparar…' : status || 'Läser Mina plagg…'}</p>
      )}
    </div>
  );
}
